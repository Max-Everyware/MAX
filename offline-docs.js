/* M.A.X. v2.0 — Offline Assistive Dictation & Document Workspace (window.MAX_DOCS) */

(function () {
  'use strict';

  const DRAFT_KEY = 'MAX_DOC_DRAFT_V2';

  let docTitle = 'MAX_Note';
  let docContent = '';
  let dictating = false;
  let drawerOpen = false;
  let templateState = null;

  const DEFAULT_TEMPLATES = {
    'leave letter': {
      label: 'Leave Letter',
      prompts: [
        { key: 'name', q: 'Me peru emiti bro? (Student or employee name)' },
        { key: 'days', q: 'Enni rojulu leave kavali, mari e date nunchi?' },
        { key: 'reason', q: 'Leave reason short ga cheppandi.' }
      ],
      build: (a) =>
        `Date: ${new Date().toLocaleDateString('en-IN')}\n\nTo,\nThe HOD / Manager,\n\nSubject: Request for Leave\n\nRespected Sir/Madam,\n\nI, ${a.name}, would like to request leave for ${a.days} due to ${a.reason}. I kindly request you to grant me permission and assure you that I will complete all pending work on my return.\n\nThank you.\n\nSincerely,\n${a.name}`
    },
    'medical note': {
      label: 'Medical Note',
      prompts: [
        { key: 'patient', q: 'Patient name cheppandi.' },
        { key: 'symptoms', q: 'Main symptoms or issue emiti?' },
        { key: 'meds', q: 'Existing medicines or allergies emaina unnaya?' }
      ],
      build: (a) =>
        `MEDICAL SUMMARY NOTE\nDate: ${new Date().toLocaleString('en-IN')}\n\nPatient: ${a.patient}\nSymptoms / Notes: ${a.symptoms}\nCurrent Medicines / Allergies: ${a.meds}\n\n(Generated offline on M.A.X. Assistive Workspace)`
    },
    'shopping list': {
      label: 'Shopping List',
      prompts: [
        { key: 'items', q: 'Items anni okesari comma tho or space tho cheppandi.' },
        { key: 'budget', q: 'Approximate budget entha?' }
      ],
      build: (a) => {
        const lines = a.items
          .split(/,|\band\b/i)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => `[ ] ${s}`);
        return `SHOPPING LIST (${new Date().toLocaleDateString('en-IN')})\n\n${lines.join('\n')}\n\nTarget Budget: ${a.budget}`;
      }
    },
    'emergency contact card': {
      label: 'Emergency Contact Card',
      prompts: [
        { key: 'owner', q: 'Card holder full name cheppandi.' },
        { key: 'blood', q: 'Blood group emiti?' },
        { key: 'contact', q: 'Emergency contact person name and phone number cheppandi.' }
      ],
      build: (a) =>
        `EMERGENCY CONTACT CARD\nName: ${a.owner}\nBlood Group: ${a.blood}\nPrimary Emergency Contact: ${a.contact}\n\nNote: Stored locally on device only.`
    }
  };

  function getTemplates() {
    const custom = window.MAX_COMMANDS?.docTemplates;
    return custom && typeof custom === 'object' ? { ...DEFAULT_TEMPLATES, ...custom } : DEFAULT_TEMPLATES;
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeFilename(name, ext) {
    const clean = String(name || 'MAX_Note').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
    return `${clean || 'MAX_Note'}.${ext}`;
  }

  function autosave() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ title: docTitle, content: docContent }));
    } catch (_) {}
  }

  function loadDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (saved) {
        docTitle = saved.title || docTitle;
        docContent = saved.content || docContent;
      }
    } catch (_) {}
  }

  function downloadBlob(filename, body, mime) {
    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function ensureDrawerStyles() {
    if (document.getElementById('max-doc-style')) return;
    const style = document.createElement('style');
    style.id = 'max-doc-style';
    style.textContent = `
      #max-doc-drawer {
        position: fixed; inset: 14px; z-index: 860; margin: auto;
        max-width: 680px; max-height: 82dvh;
        display: flex; flex-direction: column; gap: 10px; padding: 14px;
        border-radius: 22px; color: #F4FAFF;
        background: linear-gradient(155deg, rgba(255,255,255,0.09), rgba(1,8,20,0.88));
        backdrop-filter: blur(28px) saturate(185%);
        -webkit-backdrop-filter: blur(28px) saturate(185%);
        border: 1px solid rgba(255,255,255,0.18);
        border-top-color: rgba(255,255,255,0.44);
        box-shadow: 0 24px 70px rgba(0,0,0,0.82);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      #max-doc-drawer.hidden { display: none !important; }
      .max-doc-head { display: flex; align-items: center; gap: 8px; }
      .max-doc-title {
        flex: 1; min-width: 0; color: #FFFFFF; font-size: 0.9rem; font-weight: 700;
        padding: 7px 11px; border-radius: 12px; outline: none;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16);
      }
      .max-doc-badge {
        font-size: 0.62rem; font-weight: 700; padding: 4px 10px; border-radius: 999px;
        border: 1px solid rgba(56,236,255,0.42); background: rgba(56,236,255,0.14); color: #DCF8FF;
      }
      .max-doc-badge.live {
        border-color: rgba(46,255,170,0.65); background: rgba(46,255,170,0.22); color: #C5FFE5;
      }
      .max-doc-area {
        flex: 1; min-height: 180px; width: 100%; resize: none; outline: none;
        padding: 12px; border-radius: 14px; color: #F4FAFF; font-size: 0.88rem; line-height: 1.5;
        background: rgba(0,4,12,0.55); border: 1px solid rgba(255,255,255,0.14);
      }
      .max-doc-meta { font-size: 0.68rem; color: rgba(190,214,236,0.70); display: flex; justify-content: space-between; }
      .max-doc-bar { display: flex; flex-wrap: wrap; gap: 6px; }
      .max-doc-btn {
        border: 1px solid rgba(255,255,255,0.20); border-top-color: rgba(255,255,255,0.42);
        background: rgba(255,255,255,0.09); color: #FFFFFF; border-radius: 999px;
        padding: 6px 12px; font-size: 0.72rem; font-weight: 600; cursor: pointer;
      }
      .max-doc-btn.accent {
        background: linear-gradient(155deg, rgba(56,236,255,0.34), rgba(20,120,255,0.20));
        border-color: rgba(56,236,255,0.56);
      }
      .max-doc-btn.danger {
        background: rgba(255,82,117,0.22); border-color: rgba(255,116,146,0.45);
      }
    `;
    document.head.appendChild(style);
  }

  function ensureDrawer() {
    ensureDrawerStyles();
    let el = document.getElementById('max-doc-drawer');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'max-doc-drawer';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="max-doc-head">
        <input id="max-doc-title-input" class="max-doc-title" type="text" placeholder="Document title..." />
        <span id="max-doc-status" class="max-doc-badge">PAUSED</span>
        <button id="max-doc-close-btn" class="max-doc-btn danger" type="button">Close</button>
      </div>
      <textarea id="max-doc-textarea" class="max-doc-area" placeholder="Speak or type here... Say 'new paragraph', 'delete last word', 'read it back to me', or 'export pdf'."></textarea>
      <div class="max-doc-meta">
        <span id="max-doc-words">0 words</span>
        <span>Offline local draft autosave active</span>
      </div>
      <div class="max-doc-bar">
        <button id="max-doc-dictate-btn" class="max-doc-btn accent" type="button">Start Dictation</button>
        <button id="max-doc-read-btn" class="max-doc-btn" type="button">Read Aloud</button>
        <button id="max-doc-copy-btn" class="max-doc-btn" type="button">Copy</button>
        <button id="max-doc-txt-btn" class="max-doc-btn" type="button">.TXT</button>
        <button id="max-doc-md-btn" class="max-doc-btn" type="button">.MD</button>
        <button id="max-doc-html-btn" class="max-doc-btn" type="button">.HTML</button>
        <button id="max-doc-pdf-btn" class="max-doc-btn accent" type="button">.PDF</button>
      </div>
    `;
    document.body.appendChild(el);

    document.getElementById('max-doc-title-input')?.addEventListener('input', (e) => {
      docTitle = e.target.value;
      autosave();
    });
    document.getElementById('max-doc-textarea')?.addEventListener('input', (e) => {
      docContent = e.target.value;
      updateMeta();
      autosave();
    });
    document.getElementById('max-doc-close-btn')?.addEventListener('click', close);
    document.getElementById('max-doc-dictate-btn')?.addEventListener('click', () => {
      dictating = !dictating;
      syncUI();
      if (dictating) window.MAX_VOICE_IN?.start?.();
    });
    document.getElementById('max-doc-read-btn')?.addEventListener('click', readAloud);
    document.getElementById('max-doc-copy-btn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(docContent);
        window.MAX_UI?.addAuditLog('Document copied to clipboard.', 'safe');
      } catch (_) {}
    });
    document.getElementById('max-doc-txt-btn')?.addEventListener('click', () => exportDoc('txt'));
    document.getElementById('max-doc-md-btn')?.addEventListener('click', () => exportDoc('md'));
    document.getElementById('max-doc-html-btn')?.addEventListener('click', () => exportDoc('html'));
    document.getElementById('max-doc-pdf-btn')?.addEventListener('click', exportPdf);

    return el;
  }

  function updateMeta() {
    const wordsEl = document.getElementById('max-doc-words');
    if (!wordsEl) return;
    const count = docContent.trim() ? docContent.trim().split(/\s+/).length : 0;
    wordsEl.textContent = `${count} word${count === 1 ? '' : 's'}`;
  }

  function syncUI() {
    const drawer = ensureDrawer();
    drawer.classList.toggle('hidden', !drawerOpen);
    const titleInput = document.getElementById('max-doc-title-input');
    const area = document.getElementById('max-doc-textarea');
    const badge = document.getElementById('max-doc-status');
    const toggleBtn = document.getElementById('max-doc-dictate-btn');

    if (titleInput && titleInput.value !== docTitle) titleInput.value = docTitle;
    if (area && area.value !== docContent) area.value = docContent;
    if (badge) {
      badge.textContent = dictating || templateState ? 'DICTATING' : 'PAUSED';
      badge.classList.toggle('live', dictating || Boolean(templateState));
    }
    if (toggleBtn) toggleBtn.textContent = dictating ? 'Pause Dictation' : 'Start Dictation';
    updateMeta();
  }

  function open() {
    drawerOpen = true;
    syncUI();
  }

  function close() {
    drawerOpen = false;
    dictating = false;
    templateState = null;
    syncUI();
  }

  function stopDictationSilent() {
    dictating = false;
    templateState = null;
    if (document.getElementById('max-doc-drawer')) {
      drawerOpen = false;
      syncUI();
    }
  }

  function createDocument(title) {
    docTitle = title || `MAX_Note_${new Date().toLocaleDateString('en-IN').replace(/\//g, '-')}`;
    docContent = '';
    dictating = true;
    templateState = null;
    autosave();
    open();
    window.MAX_UI?.addAuditLog(`Created offline document: ${docTitle}`, 'safe');
    return 'New offline document ready. Direct ga maatladandi — say "new paragraph", "delete last word", "read it back to me", or "export pdf".';
  }

  function startTemplate(rawName) {
    const templates = getTemplates();
    const key = Object.keys(templates).find((k) => rawName.toLowerCase().includes(k));
    if (!key) return null;

    const tpl = templates[key];
    docTitle = tpl.label;
    templateState = { key, step: 0, answers: {} };
    dictating = false;
    open();
    return `${tpl.label} template started. Question 1: ${tpl.prompts[0].q}`;
  }

  function readAloud() {
    const text = docContent.trim() || 'Document currently empty ga undhi bro.';
    window.MAX_VOICE?.speak(text);
    return `Reading document: ${text.slice(0, 140)}${text.length > 140 ? '...' : ''}`;
  }

  function exportDoc(ext) {
    const filename = safeFilename(docTitle, ext);
    if (ext === 'html') {
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(docTitle)}</title></head><body style="font-family:sans-serif;max-width:720px;margin:24px auto;line-height:1.6"><h1>${escapeHtml(docTitle)}</h1><pre style="white-space:pre-wrap;font-family:inherit">${escapeHtml(docContent)}</pre></body></html>`;
      downloadBlob(filename, html, 'text/html;charset=utf-8');
    } else if (ext === 'md') {
      downloadBlob(filename, `# ${docTitle}\n\n${docContent}`, 'text/markdown;charset=utf-8');
    } else {
      downloadBlob(filename, `${docTitle}\n\n${docContent}`, 'text/plain;charset=utf-8');
    }
    window.MAX_UI?.addAuditLog(`Exported offline file: ${filename}`, 'safe');
    return `Saved ${filename} offline to your device.`;
  }

  function exportPdf() {
    const filename = safeFilename(docTitle, 'pdf');
    if (window.MaxDeviceBridge?.savePdf) {
      try {
        const res = window.MaxDeviceBridge.savePdf(filename, docContent || docTitle);
        window.MAX_UI?.addAuditLog(`Exported native PDF via Android bridge: ${filename}`, 'safe');
        return res || `Saved PDF ${filename} to Documents folder.`;
      } catch (_) {}
    }

    const printWin = window.open('', '_blank', 'width=760,height=640');
    if (!printWin) {
      return 'Popup blocked ayindhi bro. Allow popups or tap .TXT / .HTML export button.';
    }
    printWin.document.write(
      `<!DOCTYPE html><html><head><title>${escapeHtml(docTitle)}</title><style>body{font-family:Segoe UI,sans-serif;padding:28px;line-height:1.6;color:#111}pre{white-space:pre-wrap;font-family:inherit}</style></head><body><h1>${escapeHtml(docTitle)}</h1><pre>${escapeHtml(docContent)}</pre></body></html>`
    );
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 250);
    window.MAX_UI?.addAuditLog(`Opened print-to-PDF preview for ${filename}.`, 'safe');
    return 'PDF preview ready — Save as PDF select cheyandi.';
  }

  function handleDictationInput(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return '';
    const lower = text.toLowerCase();

    if (templateState) {
      if (lower.includes('cancel template') || lower === 'cancel') {
        templateState = null;
        syncUI();
        return 'Template cancelled.';
      }
      const tpl = getTemplates()[templateState.key];
      const field = tpl.prompts[templateState.step];
      templateState.answers[field.key] = text;
      templateState.step += 1;

      if (templateState.step < tpl.prompts.length) {
        return tpl.prompts[templateState.step].q;
      }

      docContent = tpl.build(templateState.answers);
      templateState = null;
      autosave();
      syncUI();
      window.MAX_UI?.addAuditLog(`Completed offline template: ${tpl.label}`, 'safe');
      return `${tpl.label} ready bro! Editor lo save ayindhi. "read it back to me" or "export pdf" ani cheppandi.`;
    }

    if (lower === 'stop dictation' || lower === 'pause dictation' || lower === 'exit dictation') {
      dictating = false;
      syncUI();
      return 'Dictation paused. Document saved locally.';
    }
    if (lower === 'new paragraph' || lower === 'next paragraph' || lower === 'next line') {
      docContent += '\n\n';
      autosave();
      syncUI();
      return 'New paragraph added.';
    }
    if (lower === 'delete last word') {
      docContent = docContent.replace(/\s*\S+\s*$/, '');
      autosave();
      syncUI();
      return 'Last word deleted.';
    }
    if (lower === 'delete last line') {
      const lines = docContent.split('\n');
      lines.pop();
      docContent = lines.join('\n');
      autosave();
      syncUI();
      return 'Last line deleted.';
    }
    if (lower === 'clear document') {
      docContent = '';
      autosave();
      syncUI();
      return 'Document cleared.';
    }
    if (lower.includes('read it back') || lower.includes('read document')) {
      return readAloud();
    }
    if (lower.includes('export pdf') || lower.includes('save pdf')) {
      return exportPdf();
    }
    if (lower.includes('export md') || lower.includes('export markdown')) {
      return exportDoc('md');
    }
    if (lower.includes('export html')) {
      return exportDoc('html');
    }
    if (lower.includes('save document') || lower.includes('export txt')) {
      return exportDoc('txt');
    }

    const needsSpace = docContent.length > 0 && !/\s$/.test(docContent);
    docContent += (needsSpace ? ' ' : '') + text;
    autosave();
    syncUI();
    return null; // Keep dictation quiet & fluid without interrupting speaker!
  }

  loadDraft();

  window.MAX_DOCS = {
    isDictating: () => Boolean(dictating || templateState),
    isOpen: () => drawerOpen,
    open,
    close,
    stopDictationSilent,
    createDocument,
    startTemplate,
    handleDictationInput,
    exportDoc,
    exportPdf,
    readAloud
  };
})();