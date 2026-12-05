import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Pattern} from './pattern';
import {Notifications} from './notifications';
import {ProjectSettings} from './project-settings';
import {ProjectWindows} from './project-windows';
import {FinanceToolbar,PageBreadcrumbs} from './page-breadcrumbs';
import {ShoppingDelete} from './shopping-delete';
import {MailDelete} from './mail-delete';
import {ShoppingAdd} from './shopping-add';
import {NewProject} from './new-project';
import {EditProject} from './edit-project';
import {MailEmoji} from './mail-emoji';
import {MailProjectPicker} from './mail-project-picker';
import {MailSettings} from './mail-settings';
import {MailSignature} from './mail-signature';
import {FinanceGridPattern} from './finance-grid';
import {InvoiceOverview,ProjectFinanceGrid} from './finance-insights';
import {AgendaGrid} from './agenda-grid';
import {ServiceCatalog} from './service-catalog';
import {CatalogPicker} from './catalog-picker';
import {DocumentPdfViewer} from './document-pdf-viewer';
import {DocumentForm} from './document-form';
import {ProjectStudioControls} from './project-studio';
import {UnsavedChangesDialog} from './unsaved-changes-dialog';
import {ProjectsOverview} from './projects-overview';

export function mountComponent(host:HTMLElement,Component:React.ComponentType<any>,onError?:()=>void,onReady?:()=>void){
 const shadow=host.attachShadow({mode:'open'});
 const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/brand/reui/team-profile.css?v=2043';
 const frame=document.createElement('div');frame.className='style-nova';
 const content=document.createElement('div'),portals=document.createElement('div');portals.className='reui-portals';frame.append(content,portals);
 host.style.visibility='hidden';let revealed=false;const reveal=()=>{if(revealed)return;revealed=true;host.style.visibility='';host.dataset.reuiReady='true';onReady?.();};
 sheet.addEventListener('load',reveal);sheet.addEventListener('error',()=>onError?.());shadow.append(sheet,frame);queueMicrotask(()=>{if(sheet.sheet)reveal();});
 const root=createRoot(content,{onUncaughtError:()=>{console.warn('Perfil ReUI no disponible; se recupera el menú anterior.');onError?.();}});
 const theme=()=>{const dark=document.body.classList.contains('dark');host.classList.toggle('dark',dark);frame.classList.toggle('dark',dark);};
 const observer=new MutationObserver(theme);observer.observe(document.body,{attributes:true,attributeFilter:['class']});theme();
 return {update(props:any){flushSync(()=>root.render(<Component {...props} container={portals}/>));},unmount(){observer.disconnect();flushSync(()=>root.unmount());}};
}
export function mount(host:HTMLElement,onError?:()=>void){return mountComponent(host,Pattern,onError);}
export function mountNotifications(host:HTMLElement,onError?:()=>void){return mountComponent(host,Notifications,onError);}
export function mountProjectSettings(host:HTMLElement,onError?:()=>void){return mountComponent(host,ProjectSettings,onError);}
export function mountProjectWindows(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ProjectWindows,onError,onReady);}

export function mountBreadcrumbs(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,PageBreadcrumbs,onError,onReady);}
export function mountFinanceToolbar(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,FinanceToolbar,onError,onReady);}
export function mountFinanceGrid(host:HTMLElement,onError?:()=>void,onReady?:()=>void){host.style.display='block';host.style.width='100%';return mountComponent(host,FinanceGridPattern,onError,onReady);}
export function mountProjectFinanceGrid(host:HTMLElement,onError?:()=>void){return mountComponent(host,ProjectFinanceGrid,onError);}
export function mountFinanceOverview(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,InvoiceOverview,onError,onReady);}
export function mountAgenda(host:HTMLElement,onError?:()=>void){return mountComponent(host,AgendaGrid,onError);}
export function mountServiceCatalog(host:HTMLElement,onError?:()=>void){return mountComponent(host,ServiceCatalog,onError);}
export function mountCatalogPicker(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,CatalogPicker,onError,onReady);}
export function mountShoppingDelete(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ShoppingDelete,onError,onReady);}
export function mountMailDelete(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailDelete,onError,onReady);}
export function mountMailEmoji(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailEmoji,onError,onReady);}
export function mountMailProjectPicker(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailProjectPicker,onError,onReady);}
export function mountMailSettings(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailSettings,onError,onReady);}
export function mountMailSignature(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailSignature,onError,onReady);}
export function mountShoppingAdd(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ShoppingAdd,onError,onReady);}

export function mountNewProject(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,NewProject,onError,onReady);}

export function mountEditProject(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,EditProject,onError,onReady);}

export function mountDocumentForm(host:HTMLElement,onError?:()=>void){return mountComponent(host,DocumentForm,onError);}
export function mountDocumentPdfViewer(host:HTMLElement,onError?:()=>void){return mountComponent(host,DocumentPdfViewer,onError);}

export function mountUnsavedChanges(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,UnsavedChangesDialog,onError,onReady);}

export function mountProjectStudio(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ProjectStudioControls,onError,onReady);}

export function mountProjectsOverview(host:HTMLElement,onError?:()=>void){host.style.display='block';return mountComponent(host,ProjectsOverview,onError);}
