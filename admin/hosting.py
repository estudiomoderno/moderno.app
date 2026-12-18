# Only /admin may receive files. Prove its HTTPS mapping before replacing anything.
import ftplib, io, os, posixpath, ssl, secrets, urllib.request, hashlib, pathlib, sys
url = 'https://admin.moderno.app/'
def http(path):
    with urllib.request.urlopen(urllib.request.Request(url + path,headers={"User-Agent":"Mozilla/5.0 (compatible; ModernoAdminCheck/1.0)"}), timeout=15) as response:
        if response.geturl() != url + path or response.status != 200:
            raise RuntimeError('Destino HTTPS incorrecto')
        return response.read(10_000_000)
tls=ssl.create_default_context()
def report():
    try:
        index=http('')
        import re
        title=re.search(rb'<title[^>]*>([^<]{0,80})</title>',index,re.I)
        print('Elementos de acceso:',len(re.findall(b'<form',index)),b'password' in index, b'supabase' in index.lower(),b'localStorage' in index)
        print('Título público:',title[1].decode('utf8','ignore') if title else 'sin título')
        print('Entrada de admin:', 'propia' if b'moderno-staff' in index else 'inicio del proveedor' if any(k in index.lower() for k in (b'hostinger',b'ionos',b'default.htm',b'default page',b'hosting',b'parking')) else 'sin identificar',len(index),'bytes',hashlib.sha256(index).hexdigest())
    except Exception as exc:
        print('Entrada sin identificar:',type(exc).__name__,getattr(exc,'code',''))
report()
host,user,password=[os.getenv(k,'') for k in ('HOST','USER_FTP','PASS_FTP')]
if not all((host,user,password)):
    sys.exit('Falta el acceso FTPS del repositorio')
import socket
def addresses(name):
    try:
        return {r[4][0] for r in socket.getaddrinfo(name,21)}
    except OSError:
        return set()
def connect():
    fqdn=addresses(host)
    print('Coincide con DNS admin:',bool(fqdn & addresses("admin.moderno.app")))
    for name in dict.fromkeys([host,*aliases]):
        if name!=host and not (addresses(name) & fqdn): continue
        ftp=ftplib.FTP_TLS(context=tls, timeout=16)
        try:
            ftp.connect(name)
            ftp.auth()
        except ssl.SSLCertVerificationError as exc:
            print("Verificación TLS:",exc.verify_code)
            ftp.close()
            continue
        except Exception as exc:
            print("FTPS no disponible:",type(exc).__name__)
            ftp.close()
            continue
        ftp.login(user,password)
        ftp.prot_p()
        return ftp
    sys.exit('FTPS requiere el nombre certificado del servidor de alojamiento.')
import subprocess, re
# Read certificate metadata only (no login or passwords). Show provider suffixes, never account IDs.
cmd=['openssl','s_client','-starttls','ftp','-connect',host+':21','-servername',host,'-showcerts']
raw=subprocess.run(cmd,input=b'',capture_output=True,timeout=10)
cert=subprocess.run(['openssl','x509','-noout','-ext','subjectAltName'],input=raw.stdout,capture_output=True)
def suffix(name): return '.'.join(name.split('.')[-2:]) if re.fullmatch(r'[*.a-zA-Z0-9-]+',name) and not name[-1].isdigit() else 'IP'
print('Proveedor FTPS:',suffix(host))
print('Dominios del certificado:',sorted(set(suffix(n) for n in re.findall(r'DNS:([^,\s]+)',cert.stdout.decode()))))
try: print("Resolución inversa del alojamiento:",suffix(socket.gethostbyaddr(host)[0]))
except OSError: pass
aliases=[n for n in re.findall(r'DNS:([^,\s]+)',cert.stdout.decode()) if re.fullmatch(r'[.a-zA-Z0-9-]+\.dondominio\.com',n)]
try:
    ptr=socket.gethostbyaddr(host)[0].lower()
    if ptr.endswith('.dondominio.net'): aliases.extend([ptr[:-3]+'com','ftp.'+ptr[:-3]+'com'])
except OSError: pass
print("Nombres del servicio:",[n for n in aliases if n.endswith(".dondominio.com")])
ftp=connect()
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
    ftp.cwd(origin)
    print("Visibles en el inicio FTPS:",[n for n in ('admin','public_html','app','www','index.html','index.php','htdocs','web','webs') if n in [posixpath.basename(x) for x in ftp.nlst()]])
    sys.exit('El acceso FTPS no encuentra una carpeta admin. Se necesita ADMIN_FTP_DIR o un usuario con permisos.')
names=select_admin()
ftp.quit()
