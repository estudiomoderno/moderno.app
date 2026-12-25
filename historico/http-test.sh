set -eu
cd dist-historico
cat > ../router-test.php <<'PHP'
<?php
$_SERVER['HTTPS']='on';
require __DIR__.'/dist-historico/index.php';
PHP
php -S 127.0.0.1:8809 ../router-test.php >../server-test.log 2>&1 &
server=$!
trap 'kill "$server"' EXIT
sleep 1
request() {
  test "$(curl -sS -H 'Host: historico.moderno.app' -w '%{http_code}' -o ../answer "http://127.0.0.1:8809$1")" = "$2"
}
request / 200
grep -q 'Histórico privado' ../answer
! grep -q 'CLOUD_BLOCKS' ../answer
request /index.html 200
request /index.php 403
request /studio-login.js 403
request /brand/identity.css 403
request /api/ 403
request /es/proyectos 403
test "$(curl -s -w '%{http_code}' -o /dev/null http://127.0.0.1:8809/)" = 403
test "$(curl -s -H 'Host: historico.moderno.app' -H 'Origin: https://historico.moderno.app' -d 'invalid' -w '%{http_code}' -o /dev/null http://127.0.0.1:8809/acceso)" = 401
echo "OK: acceso HTTP cerrado, formulario separado, rutas y recursos protegidos"
# Sólo una copia desechable de pruebas recibe una identidad simulada. El paquete no cambia.
mkdir -p ../test-only
python3 - <<'PY'
from pathlib import Path
import hashlib
src=Path('index.php').read_bytes()
head, tail=src.split(b'__halt_compiler();',1)
a=head.index(b'    if (!function_exists')
b=head.index(b'    if(!ownerAccepted',a)
head=head[:a]+b"""    $user=['role'=>'authenticated','id'=>'fixture','email_confirmed_at'=>'2020-01-01T00:00:00Z','email'=>$token===str_repeat('a',64)?'owner@example.invalid':'guest@example.invalid'];
"""+head[b:]
head=head.replace(b'20b2ff6a33c3651de50a4eb1ee554c4deaf86a113f6b085629c80ef70d790505',hashlib.sha256(b'owner@example.invalid').hexdigest().encode())
Path('../test-only/index.php').write_bytes(head+b'__halt_compiler();'+tail)
PY
sed 's/dist-historico/test-only/' ../router-test.php >../router-auth.php
php -S 127.0.0.1:8810 ../router-auth.php >../server-auth.log 2>&1 &
authserver=$!
trap 'kill "$server" "$authserver"' EXIT
sleep 1
node --input-type=module <<'JS'
import http from 'node:http';
import assert from 'node:assert/strict';
let cookie='';
async function check(path,status,data,expected){
 const body=await new Promise((resolve,reject)=>{
 const req=http.request({hostname:'127.0.0.1',port:8810,path,method:data?'POST':'GET',headers:{Host:'historico.moderno.app',Origin:'https://historico.moderno.app',Cookie:cookie,'Content-Type':'application/x-www-form-urlencoded'}},res=>{
 assert.equal(res.statusCode,status,path);
 if(res.headers['set-cookie'])cookie=res.headers['set-cookie'].at(-1).split(';')[0];
 let text='';res.on('data',x=>text+=x);res.on('end',()=>resolve(text))});
 req.on('error',reject);req.end(data?new URLSearchParams(data.match(/[\s\S]{1,1024}/g).map(s=>['parts[]',s])).toString():undefined)});
 if(expected)assert.ok(body.includes(expected),path);
}
await check('/',200,null,'Histórico privado');
await check('/acceso',401,'a'.repeat(64)+'\r\n');
await check('/acceso',401,'a'.repeat(16385));
await check('/acceso',403,'a'.repeat(20000)+'.bbb.ccc');
await check('/acceso',403,'a'.repeat(1200)+'.bbb.ccc');
await check('/acceso',403,'b'.repeat(64));
await check('/es/proyectos',403);
await check('/acceso',204,'a'.repeat(64));
await check('/',200,null,'CLOUD_BLOCKS');
await check('/es/',200,null,'CLOUD_BLOCKS');
await check('/studio-login.js',200,null,'function');
await check('/salir',204,'out');
await check('/es/proyectos',403);
console.log('OK: identidad ficticia, sesión, recursos y cierre');
JS
