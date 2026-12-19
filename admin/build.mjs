import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile, writeFile, mkdir, copyFile, rm} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {build} from '../ui/team-profile/node_modules/esbuild/lib/main.js'
const repo=fileURLToPath(new URL('../',import.meta.url))
const dir=path.join(repo,'ui/team-profile'), out=path.join(repo,'admin/dist'), root=path.join(repo,'app')
const from=p=>readFile(path.join(repo,p),'utf8')
await mkdir(out,{recursive:true})
const dest=p=>path.join(out,p)
const dependencies=path.join(dir,'node_modules')
const alias={'reui':path.join(dir,'vendor/reui'),'@/app/(create)/components/icon-placeholder':path.join(dir,'icon-placeholder.tsx'),'@/registry/bases/base/ui':path.join(dir,'vendor/reui')}
await build({entryPoints:[path.join(repo,'admin/index.tsx')],outfile:dest('panel.js'),alias,nodePaths:[dependencies],bundle:true,jsx:'automatic',format:'iife',target:'es2022',minify:true,legalComments:'linked',define:{'process.env.NODE_ENV':'"production"'}})
const css=await from('ui/team-profile/component.css')
const theme=css.slice(css.indexOf('@custom-variant dark'),css.indexOf(':host {display:inline-block'))
const source=['@import "tailwindcss" source(none);','@import "tw-animate-css";','@import "./vendor/reui/theme.css";','@import "./vendor/reui/style-nova.css" layer(base);','@import "./vendor/reui/moderno-controls.css";','@source "../../admin/*.tsx";','@source "./finance-summary/chart.tsx";','@source "./vendor/reui/*.tsx";',theme,await from('admin/shell.css')].join('\n')
const input=path.join(dir,'.admin-tw.css')
await writeFile(input,source)
try{execFileSync(process.execPath,[path.join(dependencies,'@tailwindcss/cli/dist/index.mjs'),'-i',input,'-o',dest('panel.css'),'--minify'],{cwd:dir,stdio:'inherit'})}finally{await rm(input)}
// Reuse the licensed, compiled Moderno App Shell 2 inside the same product. Only change labels and asset paths.
let shell=await from('app/reui-app-shell.js')
for(const [token,value] of [['label:"Proyectos"','label:"Clientes y negocio"'],['label:"Oficina"','label:"Plataforma"'],['"Workspace"','"Administración"'],['/brand/moderno_app_simbolo_','./moderno_app_simbolo_'],['/brand/main-menu-icons/','./menu-']]){
 if(!shell.includes(token))throw Error('Revisar el contrato de ReUI App Shell: '+token)
 shell=shell.replaceAll(token,value)
}
await writeFile(dest('shell.js'),shell)
for(const name of ['calendario','mail','oficina','proyectos','secretario','tareas']){
 for(const state of ['activo','inactivo']){
  const icon=name+'-'+state+'.svg'
  await copyFile(path.join(root,'brand/main-menu-icons',icon),dest('menu-'+icon))
 }
}
await writeFile(dest('font.css'),(await from('app/brand/reui/font.css')).replaceAll('/brand/reui/','./'))
for(const file of ['moderno-palette.css','reui-app-shell.css','moderno_app_simbolo_blanco.svg','moderno_app_simbolo_negro.svg','reui/manrope-variable.woff2','reui/LICENSE-Manrope.txt','reui/LICENSE-ReUI.txt','reui/THIRD-PARTY-LICENSES.txt'])await copyFile(path.join(root,'brand',file),dest(path.basename(file)))
const version=createHash('sha256').update(await readFile(dest('panel.js'))).update(await readFile(dest('panel.css'))).update(shell).digest('hex').slice(0,12)
await writeFile(dest('index.html'),(await from('admin/index.html')).replaceAll('__VERSION__',version))
console.log('Moderno Admin',version)
