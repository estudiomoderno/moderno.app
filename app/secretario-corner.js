/* Shared, in-memory conversation for the two ReUI surfaces. */
window.ModernoSecretaryCorner = (() => {
  const firstThread = 'th_new';
  const emptyThread = (id = firstThread) => ({id, at:'Ahora', recency:'today', turns:[]});
  const listeners = new Set();
  const drafts = new Map();
  const destinations = new Map([['tareas','workspace'],['calendario','calendario'],['agenda','agenda'],['proyectos','proyectos'],
    ['mail','mail'],['productos','catalogo'],['servicios','biblioteca'],['finanzas','informes'],['secretario','home']]);
  let owner = '', view = null, host, asset, widget, failed = false, homeEngaged = false;
  let snapshot = {activeId:firstThread, threads:[emptyThread()], draft:'', pending:null, carryFromHome:false, navigation:0};

  const eligible = () => !_accessLoading && !!ESTUDIO_ID && !!state.sessionUser?.id
    && ['admin','miembro','colaborador'].includes(_accessRole) && !state.portalAnon
    && !['portalcli','portalobra'].includes(state.view) && !document.body.classList.contains('portalmode') && canView(state.view)
    && document.getElementById('loginScreen')?.style.display !== 'grid';
  const identity = () => eligible() ? JSON.stringify([ESTUDIO_ID,state.sessionUser.id,_accessRole]) : '';

  function publish(patch) {
    snapshot = {...snapshot,...patch};
    for (const listener of listeners) listener();
  }
  function updateTurns(threadId,update) {
    publish({threads:snapshot.threads.map(thread => thread.id === threadId ? {...thread,turns:update(thread.turns)} : thread)});
  }
  function clear() {
    drafts.clear();
    homeEngaged=false;
    publish({activeId:firstThread,threads:[emptyThread()],draft:'',pending:null,carryFromHome:false,navigation:0});
  }
  function findDestination(text) {
    const command=text.normalize('NFD').toLowerCase().replace(/\p{Diacritic}/gu,'').trim()
      .replace(/[.!?¿¡]+$/u,'').replace(/^(?:abre|abrir|ver|ir a|muestrame|llevame a)\s+(?:(?:el|la|los|las)\s+)?/u,'');
    return destinations.get(command);
  }
  function answer(threadId,lead,parts) {
    updateTurns(threadId,turns => [...turns,{id:crypto.randomUUID(),kind:'answer',lead,...parts}]);
  }
  async function send(text, sources = ['page']) {
    text = text.trim();
    if (!text || text.length > 6000 || snapshot.pending || identity() !== owner || !owner) return false;
    const id = snapshot.activeId, actor=owner, question=crypto.randomUUID();
    const thread = snapshot.threads.find(item => item.id === id);
    if (!thread) return false;
    drafts.delete(id);
    if(view==='home')homeEngaged=true;
    publish({draft:'',threads:[{...thread, at:'Ahora', recency:'today', turns:[...thread.turns,{id:question,kind:'asked',text,sources}]},
      ...snapshot.threads.filter(item => item.id !== id)]});
    const target=findDestination(text);
    if (target) {
      const opened=ModernoSecretary.corner.navigate(target);
      answer(id,opened?'Pantalla abierta.':'No se pudo abrir esa pantalla desde el Secretario.');
      return true;
    }
    if (!ModernoSecretary.corner.connected()) return true;
    if (!sources.includes('page')) {
      answer(id,'Añade la página actual para consultar este proyecto.');
      return true;
    }
    publish({pending:{id:question,threadId:id,label:'Consultando el proyecto…'}});
    try {
      const replies=await ModernoSecretary.corner.ask(text,id);
      if (identity() !== actor || snapshot.pending?.id !== question) return false;
      for (const reply of replies) answer(id,reply.lead,{actions:reply.actions,followUps:reply.followUps});
    } catch {
      if (identity()===actor && snapshot.pending?.id===question) answer(id,'No se pudo completar la consulta.');
    } finally {
      if (snapshot.pending?.id===question) publish({pending:null});
    }
    return true;
  }
  function stop() {
    const pending=snapshot.pending;
    if (!pending) return;
    ModernoSecretary.corner.stop();
    publish({pending:null});
    updateTurns(pending.threadId,turns => turns.map(turn => turn.id===pending.id ? {...turn,stopped:true} : turn));
  }

  const session = {
    getSnapshot:() => snapshot,
    subscribe(listener) {listeners.add(listener); return () => listeners.delete(listener);},
    setDraft(draft) {drafts.set(snapshot.activeId,draft);publish({draft});},
    setThreads(update) {publish({threads:update(snapshot.threads)});},
    setActiveId(id) {publish({activeId:id,draft:drafts.get(id)||''});},
    newChat() {
      stop();
      if (!snapshot.threads.find(thread=>thread.id===snapshot.activeId)?.turns.length) return;
      const id=crypto.randomUUID();
      publish({activeId:id,draft:'',threads:[emptyThread(id),...snapshot.threads.filter(thread=>thread.turns.length)]});
    },
    send,
    stop,
  };

  function recover(error,scope) {
    if (owner!==scope) return;
    failed=true;widget?.unmount();widget=null;host?.remove();host=null;
    document.body.classList.toggle('secretary-corner-visible',false);
    ModernoSecretary.corner.present(false);
    console.warn('Se conserva el Secretario de la aplicación.',error);
  }

  function sync() {
    const next=identity();
    if (next!==owner) {
      widget?.unmount();widget=null;
      host?.remove();host=null;
      owner=next;view=null;clear();
      ModernoSecretary.corner.present(false);
    }
    if (!next) {document.body.classList.toggle('secretary-corner-visible',false);return;}
    if (view!==state.view) {
      publish({carryFromHome:view==='home'&&Boolean(homeEngaged||snapshot.pending||snapshot.draft.trim()),navigation:snapshot.navigation+1});
      view=state.view;
      homeEngaged=false;
    }
    if (!host && view!=='home' && !failed) {
      asset ??= import('/reui-secretario-corner.js?v=2016');
      asset.then(async ({mountSecretaryCorner}) => {
        if (owner!==next || identity()!==next || host || failed || state.view==='home') return;
        const element=document.createElement('div');
        host=element;host.id='moderno-secretario-corner';host.hidden=true;
        document.body.append(host);
        const mounted=await mountSecretaryCorner(element,session,error=>recover(error,next));
        // Keep the existing Secretary clear of the project dock and save indicator.
        const placement=document.createElement('style');
        placement.textContent='.fixed.bottom-4{bottom:var(--project-secretary-bottom,16px)}[role="dialog"].fixed.bottom-4{bottom:var(--project-secretary-panel-bottom,var(--project-secretary-bottom,16px));--window-max-h:calc(100svh - var(--project-secretary-panel-bottom,var(--project-secretary-bottom,16px)) - 16px);--window-h:min(40rem,calc(100svh - var(--project-secretary-panel-bottom,var(--project-secretary-bottom,16px)) - 16px))}';
        element.shadowRoot.append(placement);
        if (owner!==next || host!==element) {mounted.unmount();return;}
        widget=mounted;
        ModernoSecretary.corner.present(true);
        sync();
      }).catch(error => recover(error,next));
    }
    const financePanel=ModernoSecretary.usesFinancePanel?.();
    if (widget) {
      host.classList.toggle('dark',document.body.classList.contains('dark'));
      host.hidden=view==='home'||Boolean(financePanel);
    }
    document.body.classList.toggle('secretary-corner-visible',Boolean(widget)&&view!=='home'&&!financePanel);
  }
  const previous=render;
  render=function(){const result=previous.apply(this,arguments);sync();return result;};
  new MutationObserver(()=>{
    if(host)host.classList.toggle('dark',document.body.classList.contains('dark'));
  }).observe(document.body,{attributes:true,attributeFilter:['class']});
  const login=document.getElementById('loginScreen');
  if(login)new MutationObserver(sync).observe(login,{attributes:true,attributeFilter:['style']});
  sync();
  return session;
})();

document.dispatchEvent(new Event('moderno:secretary-corner-ready'));
