// Una petición ficticia a la ruta de caducidad comprueba la lista de destinos.
// No se siguen redirecciones, no se usan cuentas y no se envía ningún correo.
const panel='https://admin.moderno.app/'
const url=new URL('https://chsilowzrtumbcofspwv.supabase.co/auth/v1/verify')
url.searchParams.set('type','signup')
url.searchParams.set('token','invalid-test-link-no-user')
url.searchParams.set('redirect_to',panel)
const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)})
const location=res.headers.get('location')
if(!location)throw Error('No se pudo verificar el retorno de Auth. Estado '+res.status)
const target=new URL(location)
if(target.origin+'/'!==panel||target.pathname!=='/')throw Error('Supabase no ha redirigido al panel. Revisa Redirect URLs en Moderno Prueba.')
if(!target.hash.includes('error')&&!target.searchParams.has('error'))throw Error('Se esperaba el aviso de enlace no válido')
console.log('Auth devolvió el enlace de prueba caducado al panel por HTTPS.')
