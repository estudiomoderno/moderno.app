"""Publica únicamente la entrega aprobada en la raíz FTPS restringida a /admin/."""
from contextlib import closing
from ftplib import FTP_TLS, error_perm, error_temp
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from secrets import token_hex
import json
import os
import ssl
import sys
import urllib.error
import urllib.request

SITE = 'https://admin.moderno.app/'
API = 'https://chsilowzrtumbcofspwv.supabase.co/functions/v1/moderno-admin'
PREVIOUS = '37f378341c8c'
ENTRY_TEMPLATE = Path('admin/index.html').read_bytes()
OLD = sha256(ENTRY_TEMPLATE.replace(b'__VERSION__', PREVIOUS.encode())).hexdigest()
VERSION = 'pending'
STATIC = ('panel.js', 'panel.css', 'shell.js', 'font.css', 'moderno-palette.css', 'reui-app-shell.css')
ENTRY = 'index.html'


class Stop(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Stop(reason)


class Strict(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise Stop('Redirección inesperada')


opener = urllib.request.build_opener(Strict())


def get(url):
    request = urllib.request.Request(url, headers={'Cache-Control': 'no-cache', 'User-Agent': 'ModernoAdminCheck/1.0'})
    with opener.open(request, timeout=16) as response:
        require(response.status == 200 and response.url == url, 'Destino HTTPS distinto del previsto')
        return response.read(8_000_000)


def public(path=''):
    return get(SITE + path + '?release=' + VERSION + '-' + token_hex(6))


def package():
    global VERSION
    folder = Path('admin/dist')
    files = {f.name: f.read_bytes() for f in folder.iterdir() if f.is_file() and not f.is_symlink()}
    expected = {ENTRY, *STATIC, 'LICENSE-Manrope.txt', 'LICENSE-ReUI.txt', 'THIRD-PARTY-LICENSES.txt',
                'moderno_app_simbolo_blanco.svg', 'moderno_app_simbolo_negro.svg',
                'manrope-variable.woff2', 'panel.js.LEGAL.txt'}
    expected.update(f'menu-{name}-{state}.svg' for name in ('calendario','mail','oficina','proyectos','secretario','tareas') for state in ('activo','inactivo'))
    require(files.keys() == expected, 'Inventario inesperado en el paquete')
    VERSION = sha256(files['panel.js'] + files['panel.css'] + files['shell.js']).hexdigest()[:12]
    require(files[ENTRY] == ENTRY_TEMPLATE.replace(b'__VERSION__', VERSION.encode()), 'Entrada distinta del paquete')
    require(API.encode() in files['panel.js'] and b'Configurar sin escanear' in files['panel.js'], 'Revisar el acceso')
    # Las pestañas abiertas siguen usando los recursos de la versión anterior.
    for name in STATIC:
        versioned = f'{VERSION}-{name}'
        needle = f'./{name}?v={VERSION}'.encode()
        require(files[ENTRY].count(needle) == 1, 'Revisar referencias del documento')
        files[ENTRY] = files[ENTRY].replace(needle, f'./{versioned}'.encode())
        files[versioned] = files.pop(name)
    print('Paquete verificado:', VERSION, len(files), 'archivos')
    return files


def check_api():
    for op, expected in [('health', 200), ('read', 403)]:
        req = urllib.request.Request(API, json.dumps({'op': op}).encode(),
                                     headers={'Content-Type': 'application/json', 'Origin': SITE.rstrip('/')})
        try:
            with opener.open(req, timeout=15) as result:
                require(result.status == expected and op == 'health', 'Revisar el bloqueo sin sesión')
                require(json.load(result).get('environment') == 'Moderno Prueba', 'Entorno equivocado')
        except urllib.error.HTTPError as error:
            require(error.code == expected, 'La API de pruebas no ha superado el control')
    print('Moderno Prueba verificado. Acceso sin sesión bloqueado.')


class Delivery(FTP_TLS):
    """Identificar la operación rechazada sin exponer argumentos ni mensajes del servidor."""
    def putcmd(self, line):
        self.operation = line.partition(' ')[0]
        return super().putcmd(line)

    def getresp(self):
        try:
            return super().getresp()
        except (error_perm, error_temp) as exc:
            code = str(exc)[:3]
            phase = getattr(self, 'operation', 'conexión')
            if phase in ('USER', 'PASS', 'ACCT'):
                phase = 'inicio de sesión'
            raise Stop('FTPS rechazó la operación ' + phase + ' (' + (code if code.isdigit() else 'sin código') + ')') from None


def read_file(ftp, name):
    buf = BytesIO()
    ftp.retrbinary('RETR ' + name, buf.write)
    return buf.getvalue()


def store_file(ftp, name, data):
    ftp.storbinary('STOR ' + name, BytesIO(data))
    require(read_file(ftp, name) == data, 'Copia FTPS incompleta')


def verify(files):
    require(public() == files[ENTRY] and get(SITE) == files[ENTRY], 'No se sirve la entrada nueva')
    for name in STATIC:
        asset = f'{VERSION}-{name}'
        require(get(SITE + asset) == files[asset], 'Verificación de recursos fallida')
    check_api()
    print('Publicación HTTPS verificada en admin.moderno.app', VERSION)


def publish(ftp, files, old):
    require(ftp.pwd().rstrip('/') in ('', '/admin'), 'La cuenta debe iniciar en el directorio del panel')
    names = {name.removeprefix('./').lstrip('/') for name in ftp.nlst()}
    require(not names.intersection({'app', 'public_html', 'www', 'mailer'}), 'La cuenta no está aislada')
    require(ENTRY in names and read_file(ftp, ENTRY) == old and sha256(old).hexdigest() == OLD,
            'No coincide la página anterior de /admin/')
    for name in files.keys() - {ENTRY}:
        if name in names:
            require(read_file(ftp, name) == files[name], 'Hay un recurso anterior distinto. No se sobrescribe.')
    print('Directorio e índice comprobados por FTPS.')
    # No se copia ni modifica un archivo existente hasta confirmar el mapeo por HTTPS.
    nonce = token_hex(16)
    probe = 'moderno-check-' + nonce + '.txt'
    require(probe not in names, 'Nombre de prueba ya utilizado')
    store_file(ftp, probe, nonce.encode())
    try:
        require(public(probe) == nonce.encode(), 'Destino FTPS incorrecto')
    finally:
        ftp.delete(probe)
    print('Correspondencia con el dominio confirmada. Se protegerá la copia.')
    backup = '.moderno-' + nonce + '/'
    ftp.mkd(backup.rstrip('/'))
    store_file(ftp, backup + '.htaccess', b'Require all denied\n')
    store_file(ftp, backup + 'check.txt', nonce.encode())
    try:
        public(backup + 'check.txt')
    except urllib.error.HTTPError as error:
        require(error.code in (403, 404), 'No se pudo proteger la copia')
    else:
        raise Stop('La copia de seguridad no quedaría protegida')
    ftp.delete(backup + 'check.txt')
    store_file(ftp, backup + 'index.previous', old)
    print('Copia de la entrada anterior verificada en carpeta protegida de /admin/.')
    for name in sorted(files.keys() - {ENTRY}):
        if name not in names:
            print('Instalando recurso del paquete', name)
            tmp = backup + name + '.part'
            store_file(ftp, tmp, files[name])
            ftp.rename(tmp, name)
        require(public(name) == files[name], 'Recurso incorrecto. Se mantiene la entrada anterior.')
    store_file(ftp, backup + 'index.new', files[ENTRY])
    require(read_file(ftp, ENTRY) == old and public() == old, 'La página cambió durante la publicación')
    try:
        ftp.rename(backup + 'index.new', ENTRY)
        verify(files)
    except Exception:
        if read_file(ftp, ENTRY) == files[ENTRY]:
            store_file(ftp, backup + 'index.restore', old)
            ftp.rename(backup + 'index.restore', ENTRY)
            require(public() == old, 'Comprobar la restauración de la entrada anterior')
            print('Restaurada la entrada anterior.')
        raise


def main():
    files = package()
    check_api()
    old = public()
    if old == files[ENTRY]:
        verify(files)
        return
    print('La versión solicitada aún no está publicada.')
    require(sha256(old).hexdigest() == OLD, 'La entrada pública ha cambiado desde la revisión. No se modifica.')
    print('El certificado y la entrada anterior coinciden con la revisión de /admin/.')
    user, password = os.getenv('ADMIN_FTP_USER'), os.getenv('ADMIN_FTP_PASSWORD')
    require(user and password, 'Falta configurar el acceso exclusivo a /admin/ en GitHub Actions.')
    user = user.strip()
    require(user and '\n' not in user and '\r' not in user, 'Revisar el formato del usuario FTPS')
    require('\n' not in password and '\r' not in password, 'Revisar los saltos de línea en el secreto FTPS')
    with closing(Delivery(context=ssl.create_default_context(), timeout=20)) as ftp:
        ftp.connect('ftp.dondominio.com', 21)
        ftp.login(user, password)
        ftp.prot_p()
        print('Sesión FTPS autenticada y canal protegido.')
        publish(ftp, files, old)


if __name__ == '__main__':
    try:
        main()
    except Stop as exc:
        sys.exit(str(exc))
    except Exception as exc:
        sys.exit('Publicación interrumpida: ' + type(exc).__name__ + ' ' + str(getattr(exc, 'code', '')))
