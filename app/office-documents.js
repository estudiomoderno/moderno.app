/* Bridge between the existing studio permissions and the isolated document editor. */
window.ModernoOfficeDocuments = (() => {
  let selected = '';
  let guard = null;
  let active = null;
  const allowed = () => !_accessLoading && !state.portalAnon && !!ESTUDIO_ID && !!state.sessionUser?.id && dgAllowed();
  const accessMessage = () => dgAllowed()
    ? 'Abre un estudio con tu cuenta para acceder a Documentos.'
    : 'Documentos está disponible para administradores del estudio.';
  const projects = () => byBrand((state.projects || []).filter(project => !project.tpl))
    .filter(project => wsVisible(project.brand) && canView('proyecto'));
  const validProject = id => projects().find(project => String(project.id) === String(id));
  const owner = () => JSON.stringify([ESTUDIO_ID, state.sessionUser?.id]);

  function close() {
    const current = active;
    active = null;
    guard = null;
    if (current) {
      current.host.remove();
      queueMicrotask(() => current.component?.unmount());
    }
  }

  function chooseProject(id) {
    selected = validProject(id) ? String(id) : '';
    if (state.view !== 'documentos') go('documentos');
    else refresh();
  }

  function prepare() {
    if (state.view !== 'documentos' || !allowed() || active?.owner !== owner()) {
      if (state.view !== 'documentos' || !allowed()) selected = '';
      close();
    } else active?.host.remove();
  }

  function context(entry) {
    const valid = () => allowed() && active === entry && entry.owner === owner() && state.view === 'documentos';
    const available = projects();
    const knownProjects = available.map(project => ({
      id: String(project.id), name: [project.num, project.name].filter(Boolean).join(' · '),
      address: project.addr || '', reference: project.num || '',
    }));
    const directory = byBrand((state.clients || []).filter(Boolean))
      .filter(contact => !contact.brand || contact.brand === 'both' || wsVisible(contact.brand));
    const contacts = directory.map((contact, index) => ({
      id: String(contact.id ?? index), name: contact.name || contact.company || '',
      address: [contact.addr || contact.address, contact.city].filter(Boolean).join(', '),
      email: contact.email || contact.mail || '', taxId: contact.nif || contact.taxId || '',
    })).filter(contact => contact.name);
    const documents = byBrand(state.docs || []).flatMap((record, index) => {
      if (record.brand && record.brand !== 'both' && !wsVisible(record.brand)) return [];
      const projectId = String(record.generator?.projectId || '');
      if (projectId && !validProject(projectId)) return [];
      return [{
        id: 'legacy-' + (record.id ?? index), name: record.name || 'Documento sin título',
        template: !record.generator || !!record.generator.template, projectId,
        open: () => {
          if (!valid()) return;
          const current = (state.docs || []).indexOf(record);
          if (current < 0 || projectId && !validProject(projectId)) return;
          if (record.generator) dgLoad(current);
          else dgOpenLegacy(current);
        },
      }];
    });
    const attachments = available.flatMap(project => (project.files || []).flatMap((file, index) => {
      if (ModernoProjectDocuments.category(file) !== 'archivos' || file.docKind || file.docRef || !fileOk(file)) return [];
      return [{
        id: 'file-' + project.id + '-' + (file.id ?? index), projectId: String(project.id), name: file.name || 'Archivo',
        open: async () => {
          const current = () => validProject(project.id)?.files?.indexOf(file) ?? -1;
          if (!valid() || current() === -1) return;
          if (ModernoProjectDocuments.type(file) === 'application/pdf') {
            const url = await fileResolveForView(file);
            const stillCurrent = () => valid() && current() !== -1;
            if (url && stillCurrent() && window.ModernoDocumentEditor?.openAttachment({
              url, title: file.name || 'Archivo', filename: file.name, valid: stillCurrent,
            })) return;
          }
          if (valid() && current() !== -1) fileView(project.id, current());
        },
      }];
    }));
    const selectedProject = validProject(selected);
    const brand = selectedProject?.brand || (state.brandFilter !== 'all' ? state.brandFilter : visibleWsOrder()[0]);
    const fiscal = BRAND[brand]?.fiscal || state.emitter || state.account || {};
    return {
      owner: entry.owner, author: state.sessionUser.name || '', valid,
      canAutosave: () => valid() && !window.ModernoUnsavedChanges?.active(),
      projects: knownProjects, contacts, documents, attachments,
      projectId: selectedProject ? String(selectedProject.id) : '',
      study: { name: fiscal.legalName || fiscal.name || BRAND[brand]?.name || state.account?.name || '',
        address: [fiscal.addr || fiscal.address, fiscal.city].filter(Boolean).join(', '), email: fiscal.email || fiscal.mail || state.account?.email || '', taxId: fiscal.nif || fiscal.taxId || '' },
      async loadLogo() {
        const source = state.logos?.[brand];
        if (!source || !valid() || !wsVisible(brand)) return null;
        const url = await fileResolveForView({ data: source });
        if (!url || !valid()) return null;
        const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
        if (!response.ok || !valid()) return null;
        const blob = await response.blob();
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type) || blob.size > 5 * 1024 * 1024 || !valid()) return null;
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        return valid() ? canvas.toDataURL('image/png') : null;
      },
      register(value) { if (active === entry) guard = value; },
      confirm: actions => window.ModernoUnsavedChanges.show(actions),
      preview: spec => window.ModernoDocumentEditor?.openLocalPdf(spec) ?? false,
      selectProject: chooseProject,
      closeProject: () => chooseProject(''),
    };
  }

  function refresh() {
    const slot = document.getElementById('office-documents');
    if (!slot || state.view !== 'documentos' || !allowed()) { close(); return; }
    if (active && active.owner !== owner()) close();
    if (active) {
      slot.append(active.host);
      active.component?.update(context(active));
      return;
    }
    const host = document.createElement('div');
    host.textContent = 'Cargando biblioteca…';
    slot.append(host);
    const entry = { host, owner: owner(), component: null };
    active = entry;
    const failure = () => {
      if (active !== entry) return;
      close();
      slot.textContent = 'No se pudo abrir la biblioteca de documentos. Vuelve a abrir la sección.';
    };
    import('/brand/office-documents/index.js?v=1').then(module => {
      if (!context(entry).valid()) return;
      host.textContent = '';
      entry.component = module.mount(host, context(entry), failure);
    }).catch(failure);
  }

  return {
    allowed, accessMessage, prepare, refresh,
    navigate(next) { return guard?.leave(next) ?? false; },
    dirty() { return guard?.dirty() ?? false; },
    project(id) { if (allowed()) chooseProject(id); },
  };
})();
