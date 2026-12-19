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
import zipfile

SITE = 'https://admin.moderno.app/'
API = 'https://chsilowzrtumbcofspwv.supabase.co/functions/v1/moderno-admin'
PACKAGE = 'https://raw.githubusercontent.com/estudiomoderno/moderno.app/609c6585c481496fce7c6a96e6f163d0add6a13c/moderno-admin.zip'
DIGEST = '4758c93d7e3d70c625eb2effde23a6a894e3605d56e8089e5d2d2e1a221dee94'
OLD = 'af22ed57580a9ce1ca8813e02cc392627a29a98872be630769f9ce4347d024bd'
VERSION = '37f378341c8c'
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
    raw = get(PACKAGE)
    require(sha256(raw).hexdigest() == DIGEST, 'El paquete no coincide con el aprobado')
    with zipfile.ZipFile(BytesIO(raw)) as archive:
        files = {f.filename: archive.read(f) for f in archive.infolist()}
    require(all(Path(k).name == k and k.endswith(('.html', '.js', '.css', '.txt', '.svg', '.woff2'))
                for k in files), 'Contenido inesperado')
    require(('name="moderno-staff" content="' + VERSION + '"').encode() in files[ENTRY], 'Versión incorrecta')
    require(API.encode() in files['panel.js'] and b'Primer acceso' in files['panel.js'], 'Revisar el acceso')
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
    for name in ('panel.js', 'panel.css', 'shell.js', 'font.css', 'reui-app-shell.css'):
        require(get(SITE + name + '?v=' + VERSION) == files[name], 'Verificación de recursos fallida')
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
