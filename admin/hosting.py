# Only /admin may receive files. Prove its HTTPS mapping before replacing anything.
import ftplib, io, os, posixpath, ssl, secrets, urllib.request, hashlib, pathlib, sys
url = 'https://admin.moderno.app/'
def http(path):
    with urllib.request.urlopen(url + path, timeout=15) as response:
        if response.geturl() != url + path or response.status != 200:
            raise RuntimeError('Destino HTTPS incorrecto')
        return response.read(10_000_000)
tls=ssl.create_default_context()
def report():
    try:
        index=http('')
        print('Entrada de admin:', 'propia' if b'moderno-staff' in index else 'inicio del proveedor' if any(k in index.lower() for k in (b'hostinger',b'ionos',b'default.htm',b'default page',b'hosting',b'parking')) else 'sin identificar',len(index),'bytes',hashlib.sha256(index).hexdigest())
    except Exception as exc:
        print('Entrada sin identificar:',type(exc).__name__)
report()
host,user,password=[os.getenv(k,'') for k in ('HOST','USER_FTP','PASS_FTP')]
if not all((host,user,password)):
    sys.exit('Falta el acceso FTPS del repositorio')
ftp=ftplib.FTP_TLS(context=tls, timeout=30)
try:
    ftp.connect(host)
    ftp.login(user,password)
    ftp.prot_p()
except Exception as exc:
    sys.exit('Error al establecer FTPS: '+type(exc).__name__)
def select_admin():
    alias=os.getenv('ADMIN_DIR','').strip()
    app=os.getenv('APP_DIR','').rstrip('/')
    base=posixpath.basename(app).lower()
    sibling=posixpath.join(posixpath.dirname(app),'admin') if base in ('app','app.moderno.app') else ''
    origin=ftp.pwd()
    for path in dict.fromkeys([alias,sibling,'/admin','/public_html/admin']):
        if not path or '..' in path.split('/') or posixpath.basename(path.rstrip('/'))!='admin':
            continue
        try:
            ftp.cwd(origin)
            ftp.cwd(path)
            if posixpath.basename(ftp.pwd().rstrip('/'))!='admin': continue
            names={posixpath.basename(x) for x in ftp.nlst() if x not in ('.','..')}
            print('Carpeta admin localizada. Entradas:',len(names),'Índices:',[n for n in ('index.html','index.php','default.php','default.html','.htaccess') if n in names])
            return names
        except ftplib.error_perm:
            continue
    sys.exit('El acceso FTPS no encuentra una carpeta admin. Se necesita ADMIN_FTP_DIR o un usuario con permisos.')
names=select_admin()
ftp.quit()
