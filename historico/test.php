<?php
declare(strict_types=1);
require __DIR__.'/../dist-historico/index.php';
function check($ok){if(!$ok)throw new RuntimeException('Fallo de aislamiento');}
$expected=['role'=>'authenticated','email'=>'owner@example.invalid','email_confirmed_at'=>'2020-01-01T00:00:00Z','id'=>'ficticio'];
check(!ownerAccepted($expected));
check(!ownerAccepted(null));
check(!allowedSession([],100));
check(!allowedSession(['owner'=>false,'until'=>200],100));
check(!allowedSession(['owner'=>true,'until'=>100],100));
check(allowedSession(['owner'=>true,'until'=>101],100));
$src=file_get_contents(__DIR__.'/gate.php.in');
$begin=strpos($src,'function ownerAccepted');
$end=strpos($src,'function allowedSession');
$fn=substr($src,$begin,$end-$begin);
$fn=str_replace('ownerAccepted','syntheticOwner',$fn);
$fn=preg_replace('/[0-9a-f]{64}/',hash('sha256',$expected['email']),$fn,1,$count);
check($count===1);
file_put_contents(__DIR__.'/fake.generated.php',"<?php\n".$fn);
require __DIR__.'/fake.generated.php';
check(syntheticOwner($expected));
foreach([['email'=>'guest@example.invalid'],['email_confirmed_at'=>null],['role'=>'anon'],['is_anonymous'=>true],['banned_until'=>'tomorrow'],['deleted_at'=>'yesterday'],['id'=>null]] as $change) check(!syntheticOwner(array_replace($expected,$change)));
echo "OK: acceso restringido y caducidad con usuarios ficticios\n";
