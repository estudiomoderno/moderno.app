import assert from 'node:assert/strict'
async function call(op,origin='https://admin.moderno.app'){
 const res=await fetch('https://chsilowzrtumbcofspwv.supabase.co/functions/v1/moderno-admin',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({op})})
 console.log(op,res.status)
 return res
}
assert.equal((await (await call('health')).json()).environment,'Moderno Prueba')
assert.equal((await call('read')).status,403)
assert.equal((await call('health','https://invalid.example')).status,403)
