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
test "$(curl -s -H 'Host: historico.moderno.app' -H 'Origin: https://historico.moderno.app' -d 'invalid' -w '%{http_code}' -o /dev/null http://127.0.0.1:8809/acceso)" = 403
echo "OK: acceso HTTP cerrado, formulario separado, rutas y recursos protegidos"
