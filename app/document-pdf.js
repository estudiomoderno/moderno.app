/* One A4 layout engine shared by the invoice and quote designs. */
window.ModernoDocumentPdf = (() => {
  const templates = [
    { value: 'minimalista', label: 'Minimalista' },
    { value: 'elegante', label: 'Elegante' },
    { value: 'profesional', label: 'Profesional' },
    { value: 'creativa', label: 'Creativa' },
  ];

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function party(label, fields) {
    const node = element('section', 'document-pdf-party');
    node.append(element('h3', '', label), element('strong', '', fields.name));
    for (const value of fields.details.filter(Boolean)) node.append(element('p', '', value));
    return node;
  }

  function header(model, logo, continuation) {
    const root = element('header', continuation ? 'document-pdf-header document-pdf-continuation' : 'document-pdf-header');
    const identity = element('div', 'document-pdf-identity');
    if (logo) identity.append(logo.cloneNode(true));
    else identity.append(element('strong', 'document-pdf-logo-name', model.brand));
    const detail = element('div', 'document-pdf-reference');
    detail.append(element(continuation ? 'strong' : 'h1', '', model.kind), element('p', 'document-pdf-number', model.reference));
    if (!continuation && model.project) detail.append(element('p', '', model.project));
    if (continuation) detail.append(element('p', '', 'Continuación'));
    else for (const row of model.dates.filter(row => row.value)) detail.append(element('p', '', row.label + ' · ' + row.value));
    root.append(identity, detail);
    if (!continuation) {
      const parties = element('div', 'document-pdf-parties');
      parties.append(party('Emisor', model.issuer), party('Destinatario', model.recipient));
      root.append(parties);
    }
    return root;
  }

  function table() {
    const out = element('table', 'document-pdf-table');
    const cols = element('colgroup');
    for (const name of ['concept', 'unit-price', 'quantity', 'amount']) cols.append(element('col', 'document-pdf-' + name));
    out.append(cols);
    const row = out.createTHead().insertRow();
    for (const title of ['Producto / servicio', 'Precio ud.', 'Cantidad', 'Importe']) {
      const cell = element('th', '', title);
      cell.scope = 'col';
      row.append(cell);
    }
    return out;
  }

  function chapterRow(chapter) {
    const row = element('tr', 'document-pdf-chapter');
    const cell = element('td');
    cell.colSpan = 4;
    const content = element('div');
    content.append(element('strong', '', chapter.label), element('span', '', chapter.subtotal));
    cell.append(content);
    row.append(cell);
    return row;
  }

  function lineRow(item, continuation) {
    const row = element('tr', continuation ? 'document-pdf-line is-continuation' : 'document-pdf-line');
    const concept = element('td');
    concept.append(element('strong', '', continuation ? 'Continuación de la partida' : item.name));
    const detail = element('div', 'document-pdf-detail');
    concept.append(detail);
    row.append(concept);
    for (const value of [item.price, item.quantity, item.total]) row.append(element('td', '', continuation ? '' : value));
    return { row, detail };
  }

  function amounts(title, rows, totals = false) {
    const root = element('section', totals ? 'document-pdf-totals' : 'document-pdf-block');
    if (title) root.append(element('h2', '', title));
    const list = element('dl', 'document-pdf-measures');
    for (const entry of rows) {
      const row = element('div');
      row.append(element('dt', '', entry.label), element('dd', '', entry.amount));
      list.append(row);
    }
    root.append(list);
    return root;
  }

  // Break only text. The price and quantity stay on the first fragment of a line.
  function consumeText(node, remaining, fits) {
    const characters = Array.from(remaining);
    node.textContent = remaining;
    if (fits()) return '';
    let low = 0;
    let high = characters.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      node.textContent = characters.slice(0, middle).join('');
      if (fits()) low = middle;
      else high = middle - 1;
    }
    let end = low;
    while (end > Math.max(0, low - 40) && !/\s/u.test(characters[end - 1])) end--;
    if (end === Math.max(0, low - 40)) end = low;
    node.textContent = characters.slice(0, end).join('').trimEnd();
    return characters.slice(end).join('').trimStart();
  }

  function render(model, variant, logo) {
    const template = templates.find(item => item.value === variant)?.value ?? templates[0].value;
    const probe = element('div', 'document-pdf-probe');
    document.body.append(probe);
    const pages = [];
    let page;
    let body;
    let lines;
    let rowCount = 0;
    let blockCount = 0;

    function nextPage() {
      page = element('article', 'document-pdf-page document-pdf-' + template);
      body = element('div', 'document-pdf-body');
      body.append(header(model, logo, pages.length > 0));
      page.append(body);
      page.append(element('footer', 'document-pdf-footer'));
      pages.push(page);
      probe.replaceChildren(page);
      lines = null;
      rowCount = 0;
      blockCount = 0;
    }

    function fits() {
      return body.lastElementChild.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom + 0.1;
    }

    function lineTable() {
      if (!lines) {
        const grid = table();
        lines = grid.createTBody();
        body.append(grid);
      }
      return lines;
    }

    function addLine(item, chapter) {
      let remainder = item.detail;
      let continuation = false;
      let heading = chapter;
      do {
        const target = lineTable();
        const chapterNode = heading ? chapterRow(heading) : null;
        if (chapterNode) target.append(chapterNode);
        const { row, detail } = lineRow(item, continuation);
        detail.textContent = remainder;
        target.append(row);
        if (!fits() && rowCount) {
          chapterNode?.remove();
          row.remove();
          nextPage();
          continue;
        }
        const previous = remainder;
        remainder = consumeText(detail, remainder, fits);
        if (!fits() || (previous && previous === remainder)) {
          chapterNode?.remove();
          row.remove();
          if (pages.length === 1) {
            if (!target.children.length) body.lastElementChild.remove();
            nextPage();
            continue;
          }
          throw Error('Una partida excede el área imprimible');
        }
        rowCount++;
        heading = null;
        continuation = true;
        if (remainder) nextPage();
      } while (remainder || !continuation);
    }

    function addBlock(node) {
      body.append(node);
      if (!fits()) {
        node.remove();
        nextPage();
        body.append(node);
      }
      if (!fits()) throw Error('Un bloque excede el área imprimible');
      blockCount++;
    }

    function addText(title, text) {
      let remainder = text;
      let continuation = false;
      while (remainder) {
        const node = element('section', 'document-pdf-block');
        node.append(element('h2', '', continuation ? title + ' · continuación' : title));
        const content = element('p', 'document-pdf-detail', remainder);
        node.append(content);
        body.append(node);
        if (!fits() && (rowCount || blockCount)) {
          node.remove();
          nextPage();
          continue;
        }
        const previous = remainder;
        remainder = consumeText(content, remainder, fits);
        if (previous === remainder) {
          node.remove();
          if (pages.length === 1) { nextPage(); continue; }
          throw Error('Las condiciones exceden el área imprimible');
        }
        continuation = true;
        blockCount++;
        if (remainder) nextPage();
      }
    }

    try {
      nextPage();
      for (const chapter of model.chapters) {
        chapter.items.forEach((item, index) => addLine(item, index === 0 && chapter.heading ? chapter : null));
      }
      const showSummary = model.chapterSummary && model.chapters.some(chapter => chapter.heading);
      if (showSummary) {
        if (rowCount) nextPage();
        for (const [index, chapter] of model.chapters.entries()) {
          addBlock(amounts(index === 0 ? 'Resumen por capítulos' : '', [{ label: chapter.label, amount: chapter.subtotal }]));
        }
      }
      addBlock(amounts('', model.summary, true));
      if (model.legend) addText('Condiciones', model.legend);
      if (model.payment || model.phone) {
        const contact = element('section', 'document-pdf-payment');
        if (model.payment) contact.append(party('Transferencia', { name: model.payment, details: [] }));
        if (model.phone) contact.append(party('Contacto', { name: model.phone, details: [] }));
        addBlock(contact);
      }
      const output = document.createDocumentFragment();
      for (const [index, sheet] of pages.entries()) {
        const footer = sheet.lastElementChild;
        footer.append(element('span', '', 'Generado con Moderno.app'), element('span', '', `Página ${index + 1} de ${pages.length}`));
        output.append(sheet);
      }
      return output;
    } finally {
      probe.remove();
    }
  }

  return { templates, render };
})();
