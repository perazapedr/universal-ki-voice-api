(() => {
  const state = {
    catalog: null,
    search: '',
    category: 'Alle',
    qrModes: new Map(), // itemId -> 'dl' | 'raw'
    activeQrModal: null, // { title, modeLabel, url, filenameBase }
    activePreviewItem: null,
  };

  const els = {
    siteTitle: document.getElementById('site-title'),
    siteSubtitle: document.getElementById('site-subtitle'),
    repoLink: document.getElementById('repo-link'),
    hubQrBtn: document.getElementById('hub-qr-btn'),
    directSection: document.getElementById('direct-download-section'),
    directBadge: document.getElementById('direct-badge'),
    directTitle: document.getElementById('direct-title'),
    directPath: document.getElementById('direct-path'),
    directDescription: document.getElementById('direct-description'),
    directStatus: document.getElementById('direct-status'),
    directDownloadBtn: document.getElementById('direct-download-btn'),
    directCopyBtn: document.getElementById('direct-copy-btn'),
    directPreviewBtn: document.getElementById('direct-preview-btn'),
    directRawLink: document.getElementById('direct-raw-link'),
    directBackBtn: document.getElementById('direct-back-btn'),
    toolbar: document.getElementById('toolbar'),
    searchInput: document.getElementById('search-input'),
    categoryFilters: document.getElementById('category-filters'),
    statusMessage: document.getElementById('status-message'),
    cardsGrid: document.getElementById('cards-grid'),
    qrModal: document.getElementById('qr-modal'),
    qrModalMode: document.getElementById('qr-modal-mode'),
    qrModalTitle: document.getElementById('qr-modal-title'),
    qrModalCanvas: document.getElementById('qr-modal-canvas'),
    qrModalUrl: document.getElementById('qr-modal-url'),
    qrModalCopyUrl: document.getElementById('qr-modal-copy-url'),
    qrModalDownloadSvg: document.getElementById('qr-modal-download-svg'),
    previewModal: document.getElementById('preview-modal'),
    previewModalPath: document.getElementById('preview-modal-path'),
    previewModalTitle: document.getElementById('preview-modal-title'),
    previewContent: document.getElementById('preview-content'),
    previewCopyBtn: document.getElementById('preview-copy-btn'),
    previewDownloadBtn: document.getElementById('preview-download-btn'),
  };

  function getBaseUrl() {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    return url.toString();
  }

  function getItemDownloadPageUrl(item) {
    const url = new URL(getBaseUrl());
    url.searchParams.set('dl', item.id);
    return url.toString();
  }

  function getItemRawUrl(item) {
    return new URL(item.path, getBaseUrl()).toString();
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }

  function createQrSvgString(text, cellSize = 6, margin = 2) {
    if (typeof window.qrcode !== 'function') {
      return '';
    }
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize, margin, scalable: true });
  }

  function renderQrInto(container, text) {
    const svg = createQrSvgString(text, 6, 2);
    if (!svg) {
      container.textContent = 'QR-Generator nicht geladen.';
      return;
    }
    container.innerHTML = svg;
    const svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('aria-label', `QR-Code für ${text}`);
      svgEl.setAttribute('role', 'img');
    }
  }

  function triggerBlobDownload(blob, filename) {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
  }

  const DOWNLOAD_ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

  function setDownloadButtonLabel(btn, label, withIcon = true) {
    btn.innerHTML = withIcon ? `${DOWNLOAD_ICON_SVG}<span></span>` : '<span></span>';
    btn.querySelector('span').textContent = label;
  }

  async function downloadItem(item, { statusEl = null, buttonEl = null, defaultLabel = '' } = {}) {
    if (statusEl) {
      statusEl.textContent = `Lade ${item.filename} herunter…`;
    }
    if (buttonEl) {
      setDownloadButtonLabel(buttonEl, 'Wird geladen…', false);
    }
    try {
      const response = await fetch(item.path, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const rawBuffer = await response.arrayBuffer();
      const blob = new Blob([rawBuffer], { type: 'application/octet-stream' });
      triggerBlobDownload(blob, item.filename);
      if (statusEl) {
        statusEl.textContent = `Download für „${item.filename}“ wurde gestartet. Falls dein Browser den Download blockiert, tippe unten auf „Jetzt herunterladen“.`;
      }
      if (buttonEl && defaultLabel) {
        setDownloadButtonLabel(buttonEl, 'Heruntergeladen ✓', false);
        window.setTimeout(() => setDownloadButtonLabel(buttonEl, defaultLabel, true), 2000);
      }
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = `Automatischer Download fehlgeschlagen (${err.message}). Nutze bitte „Rohdatei öffnen“.`;
      }
      if (buttonEl && defaultLabel) {
        setDownloadButtonLabel(buttonEl, defaultLabel, true);
      }
      window.open(item.path, '_blank', 'noopener,noreferrer');
    }
  }

  async function copyTextWithFeedback(text, buttonEl, defaultLabel) {
    try {
      await navigator.clipboard.writeText(text);
      buttonEl.textContent = 'Kopiert!';
    } catch {
      buttonEl.textContent = 'Kopieren blockiert';
    }
    window.setTimeout(() => {
      buttonEl.textContent = defaultLabel;
    }, 1800);
  }

  async function copyItemContent(item, buttonEl, defaultLabel) {
    try {
      const res = await fetch(item.path, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      await copyTextWithFeedback(text, buttonEl, defaultLabel);
    } catch {
      buttonEl.textContent = 'Fehler beim Laden';
      window.setTimeout(() => {
        buttonEl.textContent = defaultLabel;
      }, 1800);
    }
  }

  function downloadQrSvg(url, filenameBase) {
    const svg = createQrSvgString(url, 10, 4);
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, `${filenameBase}-qr.svg`);
  }

  function openQrModal({ title, modeLabel, url, filenameBase }) {
    state.activeQrModal = { title, modeLabel, url, filenameBase };
    els.qrModalMode.textContent = modeLabel;
    els.qrModalTitle.textContent = title;
    els.qrModalUrl.textContent = url;
    renderQrInto(els.qrModalCanvas, url);
    els.qrModal.classList.remove('hidden');
  }

  async function openPreviewModal(item) {
    state.activePreviewItem = item;
    els.previewModalTitle.textContent = item.title;
    els.previewModalPath.textContent = item.path;
    els.previewContent.textContent = 'Lade Dateiinhalt…';
    els.previewModal.classList.remove('hidden');
    try {
      const res = await fetch(item.path, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      els.previewContent.textContent = await res.text();
    } catch (err) {
      els.previewContent.textContent = `Fehler beim Laden der Vorschau: ${err.message}`;
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('hidden');
  }

  function renderDirectDownload(item) {
    els.directSection.classList.remove('hidden');
    els.directBadge.textContent = item.category || 'Direkt-Download';
    els.directTitle.textContent = item.title;
    els.directPath.textContent = `${item.path} · ${formatBytes(item.sizeBytes)}`;
    els.directDescription.textContent = item.description;
    const directLabel = `${item.filename} jetzt herunterladen`;
    setDownloadButtonLabel(els.directDownloadBtn, directLabel, true);
    els.directRawLink.href = item.path;

    els.directDownloadBtn.onclick = () =>
      downloadItem(item, {
        statusEl: els.directStatus,
        buttonEl: els.directDownloadBtn,
        defaultLabel: directLabel,
      });

    if (item.isText) {
      els.directCopyBtn.classList.remove('hidden');
      els.directPreviewBtn.classList.remove('hidden');
      els.directCopyBtn.onclick = () =>
        copyItemContent(item, els.directCopyBtn, 'Inhalt kopieren');
      els.directPreviewBtn.onclick = () => openPreviewModal(item);
    } else {
      els.directCopyBtn.classList.add('hidden');
      els.directPreviewBtn.classList.add('hidden');
    }

    downloadItem(item, { statusEl: els.directStatus });
  }

  function getFilteredItems() {
    const items = state.catalog?.items || [];
    const q = state.search.trim().toLowerCase();
    return items.filter((item) => {
      if (state.category !== 'Alle' && item.category !== state.category) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.title,
        item.filename,
        item.path,
        item.description,
        item.category,
        ...(item.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderFilters() {
    const items = state.catalog?.items || [];
    if (items.length <= 1) {
      els.toolbar.classList.add('hidden');
      return;
    }

    els.toolbar.classList.remove('hidden');
    const categories = ['Alle', ...new Set(items.map((i) => i.category).filter(Boolean))];
    els.categoryFilters.innerHTML = '';

    if (categories.length <= 2) return;

    categories.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill${state.category === cat ? ' active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        state.category = cat;
        renderFilters();
        renderCards();
      });
      els.categoryFilters.appendChild(btn);
    });
  }

  function buildCard(item) {
    const mode = state.qrModes.get(item.id) || 'dl';
    const qrUrl = mode === 'raw' ? getItemRawUrl(item) : getItemDownloadPageUrl(item);
    const modeLabel = mode === 'raw' ? 'Direktdatei-QR' : 'Download-QR';

    const card = document.createElement('article');
    card.className = 'file-card';

    // Left info column
    const infoCol = document.createElement('div');
    infoCol.className = 'card-info';

    const metaRow = document.createElement('div');
    metaRow.className = 'card-meta-row';

    const catPill = document.createElement('span');
    catPill.className = 'pill pill-accent';
    catPill.textContent = item.category || 'Datei';
    metaRow.appendChild(catPill);

    const extPill = document.createElement('span');
    extPill.className = 'pill pill-ext';
    extPill.textContent = item.ext;
    metaRow.appendChild(extPill);

    if (item.sizeBytes) {
      const sizePill = document.createElement('span');
      sizePill.className = 'pill';
      sizePill.textContent = formatBytes(item.sizeBytes);
      metaRow.appendChild(sizePill);
    }

    const titleEl = document.createElement('h2');
    titleEl.className = 'card-title';
    titleEl.textContent = item.title;

    const pathEl = document.createElement('p');
    pathEl.className = 'mono-path';
    pathEl.textContent = item.path;

    const descEl = document.createElement('p');
    descEl.className = 'card-desc';
    descEl.textContent = item.description;

    infoCol.append(metaRow, titleEl, pathEl, descEl);

    if (Array.isArray(item.tags) && item.tags.length > 0) {
      const tagsRow = document.createElement('div');
      tagsRow.className = 'tags-row';
      item.tags.forEach((t) => {
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = t;
        tagsRow.appendChild(tag);
      });
      infoCol.appendChild(tagsRow);
    }

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const dlLabel = `${item.filename} herunterladen`;
    const dlBtn = document.createElement('a');
    dlBtn.href = item.path;
    dlBtn.download = item.filename;
    dlBtn.className = 'btn btn-primary';
    setDownloadButtonLabel(dlBtn, dlLabel, true);
    dlBtn.addEventListener('click', (e) => {
      e.preventDefault();
      downloadItem(item, { buttonEl: dlBtn, defaultLabel: dlLabel });
    });
    actions.appendChild(dlBtn);

    if (item.isText) {
      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn btn-secondary';
      previewBtn.textContent = 'Vorschau';
      previewBtn.addEventListener('click', () => openPreviewModal(item));
      actions.appendChild(previewBtn);

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary';
      copyBtn.textContent = 'Kopieren';
      copyBtn.addEventListener('click', () => copyItemContent(item, copyBtn, 'Kopieren'));
      actions.appendChild(copyBtn);
    }

    infoCol.appendChild(actions);

    // Compact curl snippet for developers
    const rawUrl = getItemRawUrl(item);
    const curlCmd = `curl -fsSL "${rawUrl}" -o "${item.filename}"`;
    const cliBox = document.createElement('div');
    cliBox.className = 'cli-box';
    const cliCode = document.createElement('code');
    cliCode.textContent = curlCmd;
    cliCode.title = curlCmd;
    const cliCopyBtn = document.createElement('button');
    cliCopyBtn.type = 'button';
    cliCopyBtn.className = 'btn btn-ghost btn-sm';
    cliCopyBtn.textContent = 'curl';
    cliCopyBtn.title = 'Terminal-Downloadbefehl kopieren';
    cliCopyBtn.addEventListener('click', () => copyTextWithFeedback(curlCmd, cliCopyBtn, 'curl'));
    cliBox.append(cliCode, cliCopyBtn);
    infoCol.appendChild(cliBox);

    // Right QR column
    const qrCol = document.createElement('div');
    qrCol.className = 'qr-panel';

    const qrBox = document.createElement('div');
    qrBox.className = 'qr-box';
    qrBox.title = 'Klicken für Beamer-/Vollbildansicht';
    qrBox.tabIndex = 0;
    qrBox.setAttribute('role', 'button');
    qrBox.setAttribute('aria-label', `QR-Code für ${item.title} vergrößern`);
    renderQrInto(qrBox, qrUrl);

    const openModalForCard = () => {
      const currentMode = state.qrModes.get(item.id) || 'dl';
      const activeUrl = currentMode === 'raw' ? getItemRawUrl(item) : getItemDownloadPageUrl(item);
      const activeLabel = currentMode === 'raw' ? 'Direktdatei-QR' : 'Download-QR';
      openQrModal({
        title: item.title,
        modeLabel: activeLabel,
        url: activeUrl,
        filenameBase: `${item.id}-${currentMode}`,
      });
    };

    qrBox.addEventListener('click', openModalForCard);
    qrBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openModalForCard();
      }
    });

    const toggleWrap = document.createElement('div');
    toggleWrap.className = 'qr-mode-toggle';

    const dlModeBtn = document.createElement('button');
    dlModeBtn.type = 'button';
    dlModeBtn.className = `qr-mode-btn${mode === 'dl' ? ' active' : ''}`;
    dlModeBtn.textContent = 'Download-QR';
    dlModeBtn.title = 'QR-Code startet den Dateidownload';

    const rawModeBtn = document.createElement('button');
    rawModeBtn.type = 'button';
    rawModeBtn.className = `qr-mode-btn${mode === 'raw' ? ' active' : ''}`;
    rawModeBtn.textContent = 'Rohdatei-QR';
    rawModeBtn.title = 'QR-Code zeigt direkt auf die Datei-URL';

    const setMode = (nextMode) => {
      state.qrModes.set(item.id, nextMode);
      dlModeBtn.classList.toggle('active', nextMode === 'dl');
      rawModeBtn.classList.toggle('active', nextMode === 'raw');
      const nextUrl = nextMode === 'raw' ? getItemRawUrl(item) : getItemDownloadPageUrl(item);
      renderQrInto(qrBox, nextUrl);
    };

    dlModeBtn.addEventListener('click', () => setMode('dl'));
    rawModeBtn.addEventListener('click', () => setMode('raw'));
    toggleWrap.append(dlModeBtn, rawModeBtn);

    const subActions = document.createElement('div');
    subActions.className = 'qr-sub-actions';

    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'btn btn-ghost btn-sm';
    zoomBtn.textContent = 'Groß';
    zoomBtn.addEventListener('click', openModalForCard);

    const svgBtn = document.createElement('button');
    svgBtn.type = 'button';
    svgBtn.className = 'btn btn-ghost btn-sm';
    svgBtn.textContent = 'QR SVG';
    svgBtn.addEventListener('click', () => {
      const currentMode = state.qrModes.get(item.id) || 'dl';
      const activeUrl = currentMode === 'raw' ? getItemRawUrl(item) : getItemDownloadPageUrl(item);
      downloadQrSvg(activeUrl, `${item.id}-${currentMode}`);
    });

    subActions.append(zoomBtn, svgBtn);
    qrCol.append(qrBox, toggleWrap, subActions);

    card.append(infoCol, qrCol);
    return card;
  }

  function renderCards() {
    const items = getFilteredItems();
    els.cardsGrid.innerHTML = '';

    if (items.length === 0) {
      els.statusMessage.textContent = 'Keine passenden Dateien gefunden.';
      els.statusMessage.classList.remove('hidden');
      return;
    }

    els.statusMessage.classList.add('hidden');
    items.forEach((item) => {
      els.cardsGrid.appendChild(buildCard(item));
    });
  }

  function findRequestedItem(items) {
    const params = new URLSearchParams(window.location.search);
    const dl = params.get('dl') || params.get('download');
    const file = params.get('file');
    if (dl) {
      return items.find((item) => item.id === dl || item.relPath === dl) || null;
    }
    if (file) {
      return items.find((item) => item.relPath === file || item.path === file) || null;
    }
    return null;
  }

  function bindGlobalEvents() {
    els.searchInput.addEventListener('input', (e) => {
      state.search = e.target.value;
      renderCards();
    });

    els.hubQrBtn.addEventListener('click', () => {
      openQrModal({
        title: els.siteTitle.textContent,
        modeLabel: 'Übersichtsseite',
        url: getBaseUrl(),
        filenameBase: 'hub-seite',
      });
    });

    els.directBackBtn.addEventListener('click', () => {
      const cleanUrl = getBaseUrl();
      window.history.replaceState({}, '', cleanUrl);
      els.directSection.classList.add('hidden');
    });

    els.qrModalCopyUrl.addEventListener('click', () => {
      if (state.activeQrModal) {
        copyTextWithFeedback(state.activeQrModal.url, els.qrModalCopyUrl, 'Link kopieren');
      }
    });

    els.qrModalDownloadSvg.addEventListener('click', () => {
      if (state.activeQrModal) {
        downloadQrSvg(state.activeQrModal.url, state.activeQrModal.filenameBase);
      }
    });

    els.previewCopyBtn.addEventListener('click', () => {
      if (state.activePreviewItem) {
        copyItemContent(state.activePreviewItem, els.previewCopyBtn, 'Kopieren');
      }
    });

    els.previewDownloadBtn.addEventListener('click', () => {
      if (state.activePreviewItem) {
        downloadItem(state.activePreviewItem);
      }
    });

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        closeModal(el.getAttribute('data-close-modal'));
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('qr-modal');
        closeModal('preview-modal');
      }
    });
  }

  async function init() {
    bindGlobalEvents();
    try {
      const res = await fetch('catalog.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const catalog = await res.json();
      state.catalog = catalog;

      if (catalog.site?.title) {
        els.siteTitle.textContent = catalog.site.title;
        document.title = catalog.site.title;
      }
      if (catalog.site?.subtitle) {
        els.siteSubtitle.textContent = catalog.site.subtitle;
      }
      if (catalog.site?.repoUrl) {
        els.repoLink.href = catalog.site.repoUrl;
      }

      const items = catalog.items || [];
      const requested = findRequestedItem(items);
      if (requested) {
        renderDirectDownload(requested);
      }

      renderFilters();
      renderCards();
    } catch (err) {
      els.statusMessage.textContent = `Katalog konnte nicht geladen werden: ${err.message}`;
      els.statusMessage.classList.remove('hidden');
    }
  }

  init();
})();
