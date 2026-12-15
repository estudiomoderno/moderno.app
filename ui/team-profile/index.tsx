import {mountComponent} from './component-host';
import {IntegrationsCenter} from './integrations-center';
export {mountComponent} from './component-host';
import {Pattern} from './pattern';
import {ActionToasts, Notifications, SyncFeedback} from './notifications';
import {VersionUpdateFailure} from './save-failure-alert';
export {actionToast} from './notifications';
import {ProjectSettings} from './project-settings';
import {ProjectWindows} from './project-windows';
import {FinanceToolbar,PageBreadcrumbs} from './page-breadcrumbs';
import {ShoppingDelete} from './shopping-delete';
import {MailDelete} from './mail-delete';
import {ShoppingAdd} from './shopping-add';
import {ProjectForm,ProjectManagement} from './new-project';
import {MailEmoji} from './mail-emoji';
import {MailProjectPicker} from './mail-project-picker';
import {MailSettings} from './mail-settings';
import {MailSignature} from './mail-signature';
import {MailSetup,MailWelcome} from './mail-connection';
import {PasswordSheet} from './password-sheet';
import {FinanceGridPattern} from './finance-grid';
import {InvoiceOverview,ProjectFinanceGrid} from './finance-insights';
import {AgendaGrid} from './agenda-grid';
import {ServiceCatalog} from './service-catalog';
import {ProductLibrary} from './product-library';
import {CatalogPicker} from './catalog-picker';
import {DocumentPdfViewer} from './document-pdf-viewer';
import {DocumentForm} from './document-form';
import {DocumentLineSheet} from './document-line-sheet';
import {ExpenseSheet} from './expense-sheet';
import {WorkspaceTaskProjectSheet} from './workspace-task-project-sheet';
import {QuoteProductPicker} from './quote-product-picker';
import {PartsExportSheet} from './parts-export-sheet';
import {ProjectStudioControls} from './project-studio';
import {UnsavedChangesDialog} from './unsaved-changes-dialog';
import {ProjectsOverview,ProjectSearchResults} from './projects-overview';
import {SettingsWorkspace} from './settings-workspace';
import {SharedSurfaces} from './shared-surfaces';

export function mountSharedSurfaces(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,SharedSurfaces,onError,onReady);}
import {ControlledSurfaces} from './controlled-surfaces';

export function mountControlledSurfaces(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ControlledSurfaces,onError,onReady);}

import {ProjectShoppingForm} from './project-shopping-form';
export function mountShoppingForm(host:HTMLElement,onError?:()=>void){return mountComponent(host,ProjectShoppingForm,onError);}
export function mount(host:HTMLElement,onError?:()=>void){return mountComponent(host,Pattern,onError);}
export function mountNotifications(host:HTMLElement,onError?:()=>void){return mountComponent(host,Notifications,onError);}
export function mountSyncFeedback(host:HTMLElement,onError?:()=>void){return mountComponent(host,SyncFeedback,onError);}
export function mountVersionUpdateFailure(host:HTMLElement,onError?:()=>void,onReady?:()=>void){host.dataset.versionUpdateFailure='';return mountComponent(host,VersionUpdateFailure,onError,onReady);}
export function mountActionToasts(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ActionToasts,onError,onReady);}
export function mountProjectSettings(host:HTMLElement,onError?:()=>void){return mountComponent(host,ProjectSettings,onError);}
export function mountProjectWindows(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ProjectWindows,onError,onReady);}

export function mountBreadcrumbs(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,PageBreadcrumbs,onError,onReady);}
export function mountFinanceToolbar(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,FinanceToolbar,onError,onReady);}
export function mountFinanceGrid(host:HTMLElement,onError?:()=>void,onReady?:()=>void){host.style.display='block';host.style.width='100%';return mountComponent(host,FinanceGridPattern,onError,onReady);}
export function mountProjectFinanceGrid(host:HTMLElement,onError?:()=>void){return mountComponent(host,ProjectFinanceGrid,onError);}
export function mountFinanceOverview(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,InvoiceOverview,onError,onReady);}
export function mountAgenda(host:HTMLElement,onError?:()=>void){return mountComponent(host,AgendaGrid,onError);}
export function mountServiceCatalog(host:HTMLElement,onError?:()=>void){return mountComponent(host,ServiceCatalog,onError);}
export function mountProductLibrary(host:HTMLElement,onError?:()=>void){host.style.display='block';host.style.width='100%';return mountComponent(host,ProductLibrary,onError);}
export function mountCatalogPicker(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,CatalogPicker,onError,onReady);}
export function mountShoppingDelete(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ShoppingDelete,onError,onReady);}
export function mountMailDelete(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailDelete,onError,onReady);}
export function mountMailEmoji(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailEmoji,onError,onReady);}
export function mountMailProjectPicker(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailProjectPicker,onError,onReady);}
export function mountMailSettings(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailSettings,onError,onReady);}
export function mountMailSignature(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailSignature,onError,onReady);}
export function mountMailSetup(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailSetup,onError,onReady);}
export function mountMailWelcome(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,MailWelcome,onError,onReady);}
export function mountPasswordSheet(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,PasswordSheet,onError,onReady);}
export function mountShoppingAdd(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ShoppingAdd,onError,onReady);}

export function mountNewProject(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ProjectForm,onError,onReady);}

export function mountProjectManagement(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ProjectManagement,onError,onReady);}

export function mountDocumentForm(host:HTMLElement,onError?:()=>void){return mountComponent(host,DocumentForm,onError);}
export function mountExpenseSheet(host:HTMLElement,onError?:()=>void){return mountComponent(host,ExpenseSheet,onError);}
export function mountTaskProjectSheet(host:HTMLElement,onError?:()=>void){return mountComponent(host,WorkspaceTaskProjectSheet,onError);}
export function mountDocumentLineSheet(host:HTMLElement,onError?:()=>void){return mountComponent(host,DocumentLineSheet,onError);}
export function mountQuoteProductPicker(host:HTMLElement,onError?:()=>void){return mountComponent(host,QuoteProductPicker,onError);}
export function mountPartsExportSheet(host:HTMLElement,onError?:()=>void){return mountComponent(host,PartsExportSheet,onError);}
export function mountDocumentPdfViewer(host:HTMLElement,onError?:()=>void){return mountComponent(host,DocumentPdfViewer,onError);}

export function mountUnsavedChanges(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,UnsavedChangesDialog,onError,onReady);}

export function mountProjectStudio(host:HTMLElement,onError?:()=>void,onReady?:()=>void){return mountComponent(host,ProjectStudioControls,onError,onReady);}

export function mountProjectsOverview(host:HTMLElement,onError?:()=>void){host.style.display='block';return mountComponent(host,ProjectsOverview,onError);}

export function mountProjectSearchResults(host:HTMLElement,onError?:()=>void){host.style.display='block';return mountComponent(host,ProjectSearchResults,onError);}

export function mountAccountSettings(host:HTMLElement,onError?:()=>void){host.style.display='block';return mountComponent(host,SettingsWorkspace,onError);}

export function mountIntegrations(host:HTMLElement,onError?:()=>void){host.style.display='block';return mountComponent(host,IntegrationsCenter,onError);}
