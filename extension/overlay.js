// Content script: the floating Tafsiri window on top of the meeting. Drag it by the title bar,
// resize it from the corner, minimise it, or pop it out into an always-on-top picture-in-picture
// window. Speech comes from the tab's audio (heard live by Chrome's on-device speech recogniser, or
// by Gemini Nano where Chrome lacks that language's speech pack) or from the meeting's captions
// (captions.js). Translation uses Chrome's on-device Translator API, and
// Gemini Nano for languages the translator lacks where Chrome lets Nano write them.
(() => {
  if (typeof window.__tafsiriOverlayStop === 'function') window.__tafsiriOverlayStop();

  const { splitSentences } = globalThis.TafsiriText;
  const { splitIntoChunks } = globalThis.TafsiriChunks;
  const T = globalThis.TafsiriTranscript;
  const captions = globalThis.TafsiriCaptions;
  const HOST_ID = 'tafsiri-overlay';

  // Chrome's on-device translator supported these when checked on 2026-10-12 (Chrome 154).
  const LANGS = ['ar', 'bg', 'bn', 'cs', 'da', 'de', 'el', 'en', 'es', 'fi', 'fr', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'kn', 'ko', 'lt', 'mr', 'nl', 'no', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi', 'zh', 'zh-Hant'];
  // It lacked these. Gemini Nano translated them in Chrome 154; Chrome 155 (2026-10-26) refuses to
  // write them, so each is offered only where LanguageModel.availability says it can.
  const NANO_LANGS = ['sw', 'am', 'ha', 'yo', 'ig', 'zu', 'xh', 'so', 'rw', 'lg', 'af', 'fa', 'ur', 'ms', 'fil'];
  // Spoken languages Gemini Nano hears as audio (same list as lib/listener.js).
  const HEARD = ['en', 'es', 'de', 'fr', 'ja'];
  // Chrome's live speech recogniser, on this computer. Chrome 155 (2026-10-27) has packs for 16 of
  // the languages above; which ones is checked at runtime.
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  const speechLangs = new Map(); // language -> 'available' | 'downloadable' | 'downloading'
  const SIZES = [14, 15, 17, 19, 22, 26];
  const CHUNK_CHARS = 170;
  const MIN_W = 280;
  const MIN_H = 220;
  const names = new Intl.DisplayNames(['en'], { type: 'language' });
  const nameOf = (code) => {
    try { return names.of(code) || code; } catch { return code; }
  };

  // Swahili counts clock hours from sunrise; Nano gets this wrong without a hint.
  const SWAHILI_TIME = 'Swahili clock time starts at 6: "saa moja asubuhi" is 7 a.m., "saa nne asubuhi" is 10 a.m., "saa sita mchana" is noon, "saa moja jioni" is 7 p.m. Convert such times.';

  // ---------- storage ----------

  const store = {
    async get(keys) {
      try { return await chrome.storage.local.get(keys); } catch { return {}; }
    },
    set(v) {
      try { chrome.storage.local.set(v); } catch {}
    },
    remove(keys) {
      try { chrome.storage.local.remove(keys); } catch {}
    },
  };

  // ---------- DOM ----------

  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid);
    return el;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function icon(d, width = 1.8) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const path of d) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', path);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', String(width));
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      svg.append(p);
    }
    return svg;
  }
  // The Tafsiri mark, drawn inline so no page policy can block it.
  function logo() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('class', 'logo');
    svg.setAttribute('aria-hidden', 'true');
    const shapes = [
      ['rect', { width: 32, height: 32, rx: 7, fill: '#0f766e' }],
      ['rect', { x: 4.5, y: 6, width: 16, height: 11, rx: 3.5, fill: '#99f6e4' }],
      ['path', { d: 'M7.5 16.5l-.5 4.2 4.2-3.9z', fill: '#99f6e4' }],
      ['rect', { x: 11.5, y: 13.5, width: 16, height: 11, rx: 3.5, fill: '#ffffff' }],
      ['path', { d: 'M24.5 24l.5 4.2-4.2-3.9z', fill: '#ffffff' }],
      ['rect', { x: 14, y: 16.8, width: 11, height: 1.3, rx: 0.65, fill: '#0f766e' }],
      ['rect', { x: 14, y: 19.8, width: 7.5, height: 1.3, rx: 0.65, fill: '#0f766e' }],
    ];
    for (const [tag, attrs] of shapes) {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.append(el);
    }
    return svg;
  }

  const ICONS = {
    popOut: ['M14 4h6v6', 'M20 4l-8 8', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
    popIn: ['M10 14H4v6', 'M4 20l8-8', 'M14 4h5a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-5'],
    min: ['M5 12h14'],
    max: ['M5 5h14v14H5z'],
    close: ['M6 6l12 12', 'M18 6L6 18'],
    swap: ['M7 7h11l-3-3', 'M17 17H6l3 3'],
    strip: ['M3 6h18v12H3z', 'M7 14h6', 'M15 14h2', 'M7 11h2', 'M11 11h6'],
    window: ['M4 4h16v16H4z', 'M4 9h16'],
    more: ['M6 12h.01', 'M12 12h.01', 'M18 12h.01'], // drawn with a thick stroke: three dots
  };

  // Loaded from a folder, not the Store: Chrome adds update_url only to Store installs.
  function isDevCopy() {
    try { return !chrome.runtime.getManifest().update_url; } catch { return false; }
  }

  const host = h('div', { id: HOST_ID });
  host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', { text: globalThis.TafsiriCSS }));

  const ui = {};
  ui.status = h('span', { class: 'status', role: 'status', 'aria-live': 'polite' });
  // Lights up while Tafsiri hears speech, so people can tell it is working.
  ui.hear = h('span', { class: 'hear', 'aria-hidden': 'true' });
  ui.stripBtn = h('button', { class: 'icon strip-btn', type: 'button', 'aria-label': 'Subtitle strip', title: 'Subtitle strip: one wide caption line over the meeting' }, icon(ICONS.strip));
  ui.pip = h('button', { class: 'icon pip-btn', type: 'button', 'aria-label': 'Pop out', title: 'Pop out: keep it on top of every window' }, icon(ICONS.popOut));
  ui.min = h('button', { class: 'icon min-btn', type: 'button', 'aria-label': 'Minimise', title: 'Minimise' }, icon(ICONS.min));
  ui.close = h('button', { class: 'icon close-btn', type: 'button', 'aria-label': 'Close', title: 'Close (click the Tafsiri icon to bring it back)' }, icon(ICONS.close));
  ui.bar = h('div', { class: 'bar' },
    logo(),
    h('span', { class: 'title', text: isDevCopy() ? 'Tafsiri dev' : 'Tafsiri' }),
    ui.hear, ui.status, ui.stripBtn, ui.pip, ui.min, ui.close);

  ui.modeAudio = h('button', { class: 'seg', type: 'button', 'aria-pressed': 'false', text: 'Hear audio' });
  ui.modeCaptions = h('button', { class: 'seg', type: 'button', 'aria-pressed': 'false', text: 'Read captions' });
  ui.mode = h('div', { class: 'modes', role: 'group', 'aria-label': 'Where Tafsiri gets the speech' }, ui.modeAudio, ui.modeCaptions);
  ui.from = h('select', { id: 'tf-from' });
  ui.to = h('select', { id: 'tf-to' });
  ui.swap = h('button', { class: 'swap', type: 'button', 'aria-label': 'Swap languages', title: 'Swap languages' }, icon(ICONS.swap));
  ui.start = h('button', { class: 'primary', type: 'button', text: 'Start translating' });
  ui.notice = h('p', { class: 'notice', role: 'alert', hidden: true });
  ui.download = h('button', { class: 'secondary', type: 'button', hidden: true });
  ui.controls = h('div', { class: 'controls' },
    ui.mode,
    h('div', { class: 'field' }, h('label', { for: 'tf-from', text: 'Spoken language' }), ui.from),
    ui.swap,
    h('div', { class: 'field' }, h('label', { for: 'tf-to', text: 'Translate into' }), ui.to),
    ui.start);
  ui.alerts = h('div', { class: 'alerts' }, ui.notice, ui.download);

  ui.pair = h('span', { class: 'pair' });
  ui.change = h('button', { class: 'ghost', type: 'button', text: 'Change' });
  ui.pause = h('button', { class: 'ghost accent', type: 'button', text: 'Pause' });
  ui.summary = h('div', { class: 'summary', hidden: true }, ui.pair, ui.change, ui.pause);

  ui.emptyTitle = h('h2');
  ui.emptySteps = h('ol');
  ui.pastLink = h('button', { class: 'link', type: 'button', text: 'Past meetings' });
  ui.empty = h('div', { class: 'empty' }, ui.emptyTitle, ui.emptySteps,
    h('p', { class: 'fine' }, 'Runs on this computer: nothing is sent anywhere. Your last 10 meetings stay here, in ', ui.pastLink, '.'));
  ui.turns = h('ol', { class: 'turns', 'aria-live': 'polite' });
  ui.feed = h('div', { class: 'feed', 'aria-label': 'Translated speech' }, ui.empty, ui.turns);
  ui.jump = h('button', { class: 'jump', type: 'button', text: 'Latest', hidden: true });

  ui.showOriginal = h('input', { type: 'checkbox' });
  ui.smaller = h('button', { class: 'menu-item', type: 'button', 'aria-label': 'Smaller text' }, h('span', { class: 'a-sm', 'aria-hidden': 'true', text: 'A' }), 'Smaller text');
  ui.larger = h('button', { class: 'menu-item', type: 'button', 'aria-label': 'Larger text' }, h('span', { class: 'a-lg', 'aria-hidden': 'true', text: 'A' }), 'Larger text');
  ui.clear = h('button', { class: 'menu-item', type: 'button', text: 'Clear the window' });
  ui.past = h('button', { class: 'menu-item', type: 'button', text: 'Past meetings' });
  ui.menu = h('div', { class: 'menu', id: 'tf-menu', role: 'group', 'aria-label': 'More', hidden: true }, ui.smaller, ui.larger, ui.clear, ui.past);
  ui.more = h('button', { class: 'icon', type: 'button', 'aria-label': 'More', title: 'More', 'aria-expanded': 'false', 'aria-controls': 'tf-menu' }, icon(ICONS.more, 3.2));
  ui.sumBtn = h('button', { class: 'ghost', type: 'button', text: 'Summary', title: 'Key points and action items, written on this computer', hidden: true });
  ui.copy = h('button', { class: 'ghost', type: 'button', text: 'Copy', title: 'Copy the conversation' });
  ui.save = h('button', { class: 'ghost', type: 'button', text: 'Save', title: 'Save the conversation as a .txt file' });
  ui.foot = h('div', { class: 'foot' },
    h('label', { class: 'check', title: 'Show what was said and the translation, the same size' }, ui.showOriginal, 'Both languages'),
    h('div', { class: 'tools' }, ui.sumBtn, ui.copy, ui.save, ui.more));

  // Summary panel: covers the conversation until closed (Escape or the close button).
  ui.sumText = h('div', { class: 'sum-text', 'aria-live': 'polite' });
  ui.sumCopy = h('button', { class: 'ghost', type: 'button', text: 'Copy', hidden: true });
  ui.sumClose = h('button', { class: 'icon', type: 'button', 'aria-label': 'Close the summary', title: 'Close (Esc)' }, icon(ICONS.close));
  ui.sumPanel = h('section', { class: 'sum', 'aria-label': 'Meeting summary', hidden: true },
    h('div', { class: 'sum-head' }, h('h2', { text: 'Summary' }), ui.sumCopy, ui.sumClose), ui.sumText);

  ui.body = h('div', { class: 'body' }, ui.summary, ui.controls, ui.alerts, ui.feed, ui.jump, ui.sumPanel, ui.foot, ui.menu);
  ui.grip = h('div', { class: 'grip', title: 'Drag to resize', 'aria-hidden': 'true' });

  // Subtitle strip: one wide caption line over the meeting.
  ui.stripText = h('p', { class: 'strip-text', 'aria-live': 'off' }, h('span'));
  ui.stripExit = h('button', { class: 'icon strip-exit', type: 'button', 'aria-label': 'Full window', title: 'Back to the full window' }, icon(ICONS.window));
  ui.strip = h('div', { class: 'strip', title: 'Drag to move' }, h('span', { class: 'strip-mark' }, logo(), h('span', { class: 'hear' })), ui.stripText, ui.stripExit);
  ui.win = h('div', { class: 'win', role: 'dialog', 'aria-label': 'Tafsiri live translation', hidden: true }, ui.bar, ui.body, ui.grip, ui.strip);
  root.append(ui.win);
  document.documentElement.append(host);

  // ---------- state ----------

  const settings = { from: 'auto', to: defaultTarget(), showOriginal: false, size: 17, mode: null };
  const box = { x: null, y: 16, w: 400, h: 520, min: false };
  let open = false;
  let running = false;
  let showControls = true;
  let unsubscribe = null;
  let pipWindow = null;
  let readerStatus = { state: 'no-captions', platform: captions.platform };
  // One storage key per site, so tabs on different sites never overwrite each other.
  const HIDDEN_KEY = `hidden:${location.hostname}`;
  // Full window or subtitle strip, remembered per site.
  const VIEW_KEY = `view:${location.hostname}`;
  let strip = false;
  const stripBox = { x: null, y: null };
  let stopped = false; // set when a newer copy of this script takes over the page
  let picked = false; // languages were chosen before, so one icon click can start at once

  // Gemini Nano, Chrome's on-device model: hears audio and translates languages the translator lacks.
  const nano = { audio: 'unavailable', text: 'unavailable' };
  const nanoOut = new Set(); // NANO_LANGS that Gemini Nano can write on this computer
  const nanoPairs = new Map(); // "src>tgt" -> Promise<LanguageModel session>
  let audioStats = null; // { heard, written, dropped } from the listener
  let nanoBase = null;
  let nanoLoading = null;

  // Audio mode: 'off' | 'starting' | 'listening' | 'waiting-click' | 'error'
  let audioState = 'off';
  let audioTurn = null;
  let audioSeq = 0;
  let audioGen = 0; // bumped on every start, so news from an older start is ignored
  let engine = null; // 'live' (Chrome's recogniser, under a second) or 'nano' (Gemini Nano, seconds late)
  let engineWhy = ''; // why the live recogniser did not start, when Nano took over
  // Who the meeting's own captions say is talking, to name lines heard from the audio.
  let capSpeaker = { name: '', at: 0 };
  const speakerNow = () => (Date.now() - capSpeaker.at < 6000 ? capSpeaker.name : '');

  const turns = new Map(); // id -> turn { id, speaker, text, lang, final, chunks: [] }
  const translators = new Map(); // "src>tgt" -> Promise<Translator>
  const engines = new Map(); // "src>tgt" -> Promise<{ kind, tr }>
  const cache = new Map(); // "src>tgt|text" -> translation
  let detector = null;
  let detectorLoading = null;
  let lastLang = 'en';
  let pendingPair = null;
  let recentEls = [];

  function defaultTarget() {
    const base = (navigator.language || 'en').split('-')[0];
    return LANGS.includes(base) ? base : 'en';
  }

  const mode = () => settings.mode || 'captions';
  const nanoTextOk = () => nano.text !== 'unavailable';
  const nanoAudioOk = () => nano.audio !== 'unavailable';
  const audioOk = () => speechLangs.size > 0 || nanoAudioOk();
  // The spoken language when Chrome can hear it live, else '' (Gemini Nano listens instead).
  const speechLang = () => {
    const l = (settings.from || '').split('-')[0];
    return speechLangs.has(l) ? l : '';
  };

  // ---------- geometry ----------

  function clampBox() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    box.w = Math.max(MIN_W, Math.min(box.w, vw - 16));
    box.h = Math.max(MIN_H, Math.min(box.h, vh - 16));
    if (box.x == null) box.x = vw - box.w - 16;
    box.x = Math.max(8, Math.min(box.x, vw - box.w - 8));
    box.y = Math.max(8, Math.min(box.y, vh - 48));
  }

  function applyBox() {
    ui.win.classList.toggle('strip-mode', strip);
    if (pipWindow) return;
    if (strip) return applyStrip();
    clampBox();
    Object.assign(ui.win.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    ui.win.classList.toggle('min', box.min);
    ui.min.replaceChildren(icon(box.min ? ICONS.max : ICONS.min));
    ui.min.setAttribute('aria-label', box.min ? 'Expand' : 'Minimise');
    ui.min.title = box.min ? 'Expand' : 'Minimise';
  }

  // The strip sits bottom centre by default, above the meeting's own buttons.
  function applyStrip() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(vw - 16, Math.max(MIN_W, Math.round(vw * 0.7)), 960);
    Object.assign(ui.win.style, { width: `${w}px`, height: '' });
    const hgt = ui.win.offsetHeight || 96;
    if (stripBox.x == null) stripBox.x = (vw - w) / 2;
    if (stripBox.y == null) stripBox.y = vh - hgt - 96;
    stripBox.x = Math.max(8, Math.min(stripBox.x, vw - w - 8));
    stripBox.y = Math.max(8, Math.min(stripBox.y, vh - hgt - 8));
    Object.assign(ui.win.style, { left: `${stripBox.x}px`, top: `${stripBox.y}px` });
  }

  function setStrip(on) {
    strip = on;
    if (!on) box.min = false; // leaving the strip opens the full window, never the slim bar
    closePanels();
    store.set({ [VIEW_KEY]: on ? 'strip' : 'window' });
    applyBox();
    if (pipWindow) fitPip();
    paintStrip();
    (on ? ui.stripExit : ui.stripBtn).focus();
  }

  const geo = () => (strip ? stripBox : box);
  const saveBox = () => store.set({ box: { ...box }, stripBox: { ...stripBox } });

  // Drag by the title bar, resize by the corner. Pointer capture keeps the gesture smooth even when
  // the pointer crosses the meeting's video.
  function dragger(handle, onMove, onTap) {
    handle.addEventListener('pointerdown', (e) => {
      if (pipWindow || e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const start = { px: e.clientX, py: e.clientY, x: geo().x, y: geo().y, w: box.w, h: box.h };
      let moved = false;
      const move = (ev) => {
        const dx = ev.clientX - start.px;
        const dy = ev.clientY - start.py;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        moved = true;
        onMove(dx, dy, start);
        applyBox();
      };
      const up = (ev) => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        if (moved) saveBox();
        else if (ev.type === 'pointerup' && onTap) onTap();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
  }
  // A tap (no drag) on the slim bar opens it again.
  dragger(ui.bar, (dx, dy, s) => {
    box.x = s.x + dx;
    box.y = s.y + dy;
  }, () => box.min && toggleMin());
  dragger(ui.strip, (dx, dy, s) => {
    stripBox.x = s.x + dx;
    stripBox.y = s.y + dy;
  });
  dragger(ui.grip, (dx, dy, s) => {
    box.w = s.w + dx;
    box.h = s.h + dy;
  });

  function onResize() {
    applyBox();
  }
  window.addEventListener('resize', onResize);

  // ---------- show / hide ----------

  function show({ minimised } = {}) {
    if (stopped) return;
    if (typeof minimised === 'boolean') box.min = minimised;
    open = true;
    ui.win.hidden = false;
    applyBox();
    if (!unsubscribe) unsubscribe = captions.subscribe(onCaption);
    store.set({ [HIDDEN_KEY]: false });
  }

  function hide() {
    open = false;
    ui.win.hidden = true;
    pause();
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    store.set({ [HIDDEN_KEY]: true });
  }

  function toggleMin() {
    box.min = !box.min;
    applyBox();
    saveBox();
  }

  // ---------- picture in picture ----------

  async function popOut() {
    if (pipWindow) {
      pipWindow.close();
      return;
    }
    if (!('documentPictureInPicture' in window)) {
      setNotice('Pop out needs a newer version of Chrome.');
      return;
    }
    try {
      pipWindow = await documentPictureInPicture.requestWindow(strip
        ? { width: ui.win.offsetWidth || 640, height: 140 }
        : { width: Math.max(MIN_W, box.pw || box.w), height: Math.max(MIN_H, box.ph || (box.min ? 480 : box.h)) });
    } catch (e) {
      pipWindow = null;
      setNotice(`Could not pop out: ${e.message || e}`);
      return;
    }
    const doc = pipWindow.document;
    doc.title = 'Tafsiri';
    doc.documentElement.style.cssText = 'height: 100%; margin: 0;';
    doc.body.style.cssText = 'height: 100%; margin: 0; overflow: hidden;';
    ui.win.classList.add('pip');
    ui.win.classList.remove('min');
    ui.pip.replaceChildren(icon(ICONS.popIn));
    ui.pip.setAttribute('aria-label', 'Back to the meeting page');
    ui.pip.title = 'Back to the meeting page';
    doc.body.append(host);
    const pw = pipWindow;
    // Remember the size people drag the window to, for the next pop out.
    let sizeTimer = null;
    pw.addEventListener('resize', () => {
      clearTimeout(sizeTimer);
      sizeTimer = setTimeout(() => {
        // Opening and closing pass through tiny sizes: only keep a size someone could use.
        if (strip || pipWindow !== pw || pw.innerWidth < MIN_W || pw.innerHeight < MIN_H) return;
        box.pw = pw.innerWidth;
        box.ph = pw.innerHeight;
        saveBox();
      }, 400);
    });
    pipWindow.addEventListener('pagehide', () => {
      pipWindow = null;
      // Closing is async: a copy stopped meanwhile must not come back to the page.
      if (stopped) return;
      ui.win.classList.remove('pip');
      ui.pip.replaceChildren(icon(ICONS.popOut));
      ui.pip.setAttribute('aria-label', 'Pop out');
      ui.pip.title = 'Pop out: keep it on top of every window';
      document.documentElement.append(host);
      applyBox();
      if (stuckToBottom) toBottom();
    });
    if (stuckToBottom) toBottom();
  }

  // Popped out, the strip button shrinks the window to a caption bar and back. Chrome allows
  // resizing only right after a click in that window, which is when this runs.
  function fitPip() {
    const w = pipWindow;
    const chromeH = w.outerHeight - w.innerHeight;
    try {
      if (strip) w.resizeTo(Math.max(w.outerWidth, 560), chromeH + 112);
      else w.resizeTo(Math.max(MIN_W, box.pw || box.w), chromeH + Math.max(MIN_H, box.ph || box.h));
    } catch {}
  }

  // ---------- settings ----------

  function fillSelects() {
    const codes = [...LANGS, ...NANO_LANGS.filter((l) => nanoOut.has(l))].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    ui.from.replaceChildren(new Option('Auto detect', 'auto'));
    ui.to.replaceChildren();
    for (const code of codes) {
      ui.from.append(new Option(nameOf(code), code));
      ui.to.append(new Option(nameOf(code), code));
    }
    limitSpoken();
  }

  // Hearing audio, only some spoken languages are understood; grey out the rest. The live
  // recogniser needs to be told the language, so Auto detect is only left for Gemini Nano.
  function limitSpoken() {
    const audio = mode() === 'audio';
    const live = speechLangs.size > 0;
    const ok = (v) => (v === 'auto' ? !live : live ? speechLangs.has(v.split('-')[0]) : HEARD.includes(v.split('-')[0]));
    for (const o of ui.from.options) o.disabled = audio && !ok(o.value);
    if (audio && !ok(settings.from)) {
      const base = (navigator.language || 'en').split('-')[0];
      ui.from.value = settings.from = live ? (speechLangs.has(base) ? base : speechLangs.has('en') ? 'en' : [...speechLangs.keys()][0]) : 'auto';
      saveSettings();
    }
  }

  function applyView() {
    if (!SIZES.includes(settings.size)) settings.size = 17;
    ui.win.style.setProperty('--tr-size', `${settings.size}px`);
    ui.win.classList.toggle('show-original', settings.showOriginal);
    ui.showOriginal.checked = settings.showOriginal;
    ui.smaller.disabled = settings.size === SIZES[0];
    ui.larger.disabled = settings.size === SIZES[SIZES.length - 1];
    ui.swap.disabled = settings.from === 'auto';
    ui.pair.textContent = `${settings.from === 'auto' ? 'Auto detect' : nameOf(settings.from)} to ${nameOf(settings.to)}`;
    ui.pair.title = mode() === 'audio' ? 'Hearing audio' : 'Reading captions';
    ui.controls.hidden = running && !showControls;
    ui.summary.hidden = !running || showControls;
    // Hearing the meeting is the product (Tim, 2026-10-27): no Read captions tab. Captions are
    // used by themselves only on a computer that cannot hear audio at all.
    ui.mode.hidden = true;
    ui.modeAudio.setAttribute('aria-pressed', String(mode() === 'audio'));
    ui.modeCaptions.setAttribute('aria-pressed', String(mode() === 'captions'));
    ui.modeAudio.disabled = !audioOk();
    ui.modeAudio.title = audioOk()
      ? 'Listen to the meeting sound. No captions needed.'
      : "Needs Chrome's on-device speech recognition or Gemini Nano, which this computer does not have.";
    ui.modeCaptions.title = "Read the meeting's own captions. Turn them on in the meeting.";
  }

  const saveSettings = () => {
    picked = true;
    store.set({ settings: { ...settings } });
  };

  // ---------- translation ----------

  const pairKey = (src, tgt) => `${src}>${tgt}`;
  const sameLang = (a, b) => a === b || (a.split('-')[0] === b.split('-')[0] && !a.includes('Hant') && !b.includes('Hant'));

  function ensureTranslator(src, tgt) {
    const key = pairKey(src, tgt);
    if (translators.has(key)) return translators.get(key);
    const p = (async () => {
      if (!('Translator' in self)) throw Object.assign(new Error('No translator'), { code: 'unsupported' });
      const availability = await Translator.availability({ sourceLanguage: src, targetLanguage: tgt });
      if (availability === 'unavailable') throw Object.assign(new Error('unsupported pair'), { code: 'unsupported' });
      try {
        return await Translator.create({
          sourceLanguage: src,
          targetLanguage: tgt,
          monitor(m) {
            m.addEventListener('downloadprogress', (e) => {
              const pct = Math.round((e.loaded || 0) * 100);
              setNotice(pct < 100 ? `Downloading ${nameOf(src)} to ${nameOf(tgt)}: ${pct}%` : '', 'info');
            });
          },
        });
      } catch (e) {
        // Chrome only downloads a language pack right after a click.
        if (e && e.name === 'NotAllowedError') {
          throw Object.assign(new Error(`Chrome needs one click to download ${nameOf(src)} to ${nameOf(tgt)}.`), { code: 'needs-click', pair: [src, tgt] });
        }
        throw e;
      }
    })();
    translators.set(key, p);
    p.catch((e) => {
      // Only forget this attempt if a newer one has not replaced it.
      if (e.code !== 'unsupported' && translators.get(key) === p) translators.delete(key);
    });
    return p;
  }

  // Load Gemini Nano for text. Call inside a click: Chrome may need to download it first.
  function loadNano() {
    if (nanoBase) return Promise.resolve(nanoBase);
    if (nanoLoading) return nanoLoading;
    if (!nanoTextOk()) return Promise.reject(Object.assign(new Error('no nano'), { code: 'no-nano' }));
    // Ask for audio input too where the computer supports it: this is also what downloads the
    // audio part of the model, and it must happen inside the Start click.
    nanoLoading = LanguageModel.create({
      ...(nanoAudioOk() ? { expectedInputs: [{ type: 'audio', languages: HEARD }, { type: 'text', languages: ['en'] }] } : {}),
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
      temperature: 0.2,
      topK: 3,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          const pct = Math.round((e.loaded || 0) * 100);
          setNotice(pct < 100 ? `Getting Gemini Nano ready (one time): ${pct}%` : '', 'info');
        });
      },
    }).then((s) => {
      nanoBase = s;
      nano.text = 'available';
      if (nanoAudioOk()) nano.audio = 'available';
      return s;
    }).finally(() => {
      nanoLoading = null;
    });
    return nanoLoading;
  }

  // Chrome now wants every Gemini Nano session to say which languages it reads and writes.
  async function nanoPairOk(src, tgt) {
    if (!nanoTextOk()) return false;
    try {
      const a = await LanguageModel.availability({ expectedInputs: [{ type: 'text', languages: [src] }], expectedOutputs: [{ type: 'text', languages: [tgt] }] });
      return a !== 'unavailable';
    } catch {
      return false;
    }
  }

  function nanoPair(src, tgt) {
    const key = pairKey(src, tgt);
    if (!nanoPairs.has(key)) {
      const p = LanguageModel.create({ expectedInputs: [{ type: 'text', languages: [src] }], expectedOutputs: [{ type: 'text', languages: [tgt] }], temperature: 0.2, topK: 3 });
      p.catch(() => nanoPairs.delete(key));
      nanoPairs.set(key, p);
    }
    return nanoPairs.get(key);
  }

  async function nanoTranslate(text, src, tgt) {
    const session = await (await nanoPair(src, tgt)).clone();
    try {
      const hint = src === 'sw' || tgt === 'sw' ? ` ${SWAHILI_TIME}` : '';
      const raw = await session.prompt(
        `Translate the ${nameOf(src)} meeting speech between the markers into ${nameOf(tgt)}. Keep names and numbers. Make it natural.${hint}\n<<<\n${text}\n>>>`,
        { omitResponseConstraintInput: true, responseConstraint: { type: 'object', properties: { translation: { type: 'string' } }, required: ['translation'] } },
      );
      return (JSON.parse(raw).translation || '').trim();
    } finally {
      session.destroy();
    }
  }

  // The fastest engine that can do this pair: Chrome's translator, else Gemini Nano.
  function engineFor(src, tgt) {
    const key = pairKey(src, tgt);
    if (engines.has(key)) return engines.get(key);
    const p = (async () => {
      try {
        return { kind: 'translator', tr: await ensureTranslator(src, tgt) };
      } catch (e) {
        // A language heard mid-meeting may need a pack download, which needs a click. Keep
        // translating with Gemini Nano meanwhile and offer the faster download.
        if (e.code === 'needs-click' && (await nanoPairOk(src, tgt))) {
          showDownload(e.pair, `Translating ${nameOf(src)} with Gemini Nano for now. Download the ${nameOf(src)} pack for faster translation.`, 'info');
          return { kind: 'nano' };
        }
        if (e.code !== 'unsupported') throw e;
      }
      if (await nanoPairOk(src, tgt)) return { kind: 'nano' };
      throw Object.assign(new Error(`Chrome can't translate ${nameOf(src)} into ${nameOf(tgt)} on this computer.`), { code: 'unsupported' });
    })();
    engines.set(key, p);
    p.catch((e) => {
      if (e.code !== 'unsupported' && engines.get(key) === p) engines.delete(key);
    });
    return p;
  }

  async function translateText(engine, text, src, tgt) {
    const key = `${pairKey(src, tgt)}|${text}`;
    if (cache.has(key)) return cache.get(key);
    let out;
    if (engine.kind === 'translator') {
      const parts = [];
      for (const s of splitSentences(text)) {
        const k = `${pairKey(src, tgt)}|${s}`;
        if (!cache.has(k)) cache.set(k, await engine.tr.translate(s));
        parts.push(cache.get(k));
      }
      out = parts.join(' ');
    } else {
      out = await nanoTranslate(text, src, tgt);
    }
    if (cache.size > 3000) cache.delete(cache.keys().next().value);
    cache.set(key, out);
    return out;
  }

  async function detect(text, turn) {
    if (!detector) return lastLang;
    const words = text.split(/\s+/).length;
    if (turn.lang && (words < 12 || turn.langWords >= 12)) return turn.lang;
    if (words < 4 && !turn.final) return turn.lang || lastLang;
    try {
      const [best] = await detector.detect(text);
      if (best && best.confidence >= 0.5 && best.detectedLanguage !== 'und') {
        turn.lang = best.detectedLanguage;
        turn.langWords = words;
        lastLang = turn.lang;
      }
    } catch {}
    return turn.lang || lastLang;
  }

  async function sourceOf(turn) {
    if (settings.from !== 'auto') return settings.from;
    if (turn.heardLang) return turn.heardLang; // Gemini Nano already said which language it heard
    return detect(turn.text, turn);
  }

  // Split the turn into subtitle chunks and translate any chunk whose text changed.
  async function translateTurn(turn) {
    syncChunks(turn);
    paint(turn);
    const tgt = settings.to;
    const src = await sourceOf(turn);
    turn.srcLabel = settings.from === 'auto' ? nameOf(src) : '';
    if (sameLang(src, tgt)) {
      for (const c of turn.chunks) {
        c.translation = c.text;
        c.done = c.text;
        c.note = '';
      }
      paint(turn);
      return;
    }
    let engine;
    try {
      engine = await engineFor(src, tgt);
    } catch (e) {
      if (e.code === 'needs-click') showDownload(e.pair, e.message);
      if (turn.chunks.length) turn.chunks.at(-1).note = e.message || 'Translation failed.';
      paint(turn);
      return;
    }
    turn.engine = engine.kind;
    for (const c of [...turn.chunks]) {
      if (c.done === c.text) continue;
      const text = c.text;
      try {
        const out = await translateText(engine, text, src, tgt);
        if (c.text === text) {
          c.translation = out;
          c.done = text;
          c.note = '';
        }
      } catch (e) {
        c.note = e.message || 'Translation failed.';
      }
      paint(turn);
    }
  }

  function schedule(turn, delay) {
    // While words keep coming, translate every so often instead of waiting for a pause, so the
    // translation keeps up with the speaker. Nano is slower, so give it longer.
    if (delay == null && turn.timer) return;
    const wait = delay ?? (turn.engine === 'nano' ? 900 : 150);
    clearTimeout(turn.timer);
    turn.timer = setTimeout(() => {
      turn.timer = null;
      translateTurn(turn);
    }, wait);
  }

  function retranslateAll() {
    engines.clear();
    for (const t of turns.values()) {
      t.lang = null;
      for (const c of t.chunks) c.done = null;
      schedule(t, 0);
    }
  }

  // ---------- feed ----------

  // Pulse the hearing light each time speech arrives.
  let heardTimer = null;
  function heard() {
    for (const el of root.querySelectorAll('.hear')) {
      el.classList.remove('heard');
      void el.offsetWidth; // restart the pulse
      el.classList.add('heard');
    }
    clearTimeout(heardTimer);
    heardTimer = setTimeout(() => root.querySelectorAll('.hear').forEach((el) => el.classList.remove('heard')), 900);
  }

  let stuckToBottom = true;
  const nearBottom = () => ui.feed.scrollHeight - ui.feed.scrollTop - ui.feed.clientHeight < 60;

  function toBottom() {
    ui.feed.scrollTop = ui.feed.scrollHeight;
    ui.jump.hidden = true;
    stuckToBottom = true;
  }

  function newTurn(id, props) {
    const turn = { id, at: Date.now(), speaker: '', text: '', lang: null, heardLang: null, final: false, chunks: [], ver: 0, ...props };
    turns.set(id, turn);
    return turn;
  }

  function syncChunks(turn) {
    const texts = splitIntoChunks(turn.text, CHUNK_CHARS);
    texts.forEach((t, i) => {
      const c = turn.chunks[i];
      if (!c) turn.chunks.push({ text: t, translation: null, done: null, note: '', el: null });
      else if (c.text !== t) c.text = t;
    });
    for (const c of turn.chunks.splice(texts.length)) if (c.el) c.el.remove();
  }

  function chunkEl() {
    const el = h('li', { class: 'chunk' },
      h('div', { class: 'meta' }, h('span', { class: 'lang' }), h('time', { class: 'when' }), h('span', { class: 'who' })),
      h('p', { class: 'tr' }), h('p', { class: 'orig' }), h('p', { class: 'note', hidden: true }));
    // Tap a line to see the speaker's own words for it.
    el.addEventListener('click', () => el.classList.toggle('expanded'));
    return el;
  }

  function paint(turn) {
    const stick = nearBottom();
    if (!turn.chunks.length) syncChunks(turn);
    turn.chunks.forEach((c, i) => {
      if (!c.el) {
        c.el = chunkEl();
        // Keep a turn's chunks together, in order.
        const prev = i > 0 ? turn.chunks[i - 1].el : null;
        if (prev && prev.isConnected) prev.after(c.el);
        else ui.turns.append(c.el);
        ui.empty.hidden = true;
        ui.win.classList.add('has-lines');
      }
      const [meta, tr, orig, note] = c.el.children;
      const [lang, when, who] = meta.children;
      const first = i === 0;
      const code = turnLang(turn);
      who.textContent = first ? turn.speaker || '' : '';
      lang.textContent = code.split('-')[0].toUpperCase();
      lang.title = turn.srcLabel || nameOf(code);
      lang.hidden = !code;
      when.textContent = T.clock(turn.at);
      when.dateTime = new Date(turn.at).toISOString();
      meta.hidden = !first;
      // The translation is the line people read. The speaker's own words stay a small grey line
      // under it, shown while the translation is on its way, or with Original ticked.
      const waiting = c.translation == null;
      tr.textContent = waiting ? '' : c.translation;
      tr.classList.toggle('pending', waiting);
      tr.hidden = waiting && !!c.note;
      orig.textContent = c.text;
      orig.hidden = !waiting && c.translation === c.text;
      c.el.classList.toggle('waiting', waiting);
      note.textContent = c.note || '';
      note.hidden = !c.note;
      c.el.classList.toggle('live', !turn.final && i === turn.chunks.length - 1);
    });
    trimFeed();
    markRecent();
    if (stick) toBottom();
    else ui.jump.hidden = false;
    record(turn);
    if (turn === lastTurn() || !lastTurn()) paintStrip();
  }

  const turnLang = (turn) => turn.heardLang || turn.lang || (settings.from !== 'auto' ? settings.from : '');
  const lastTurn = () => [...turns.values()].pop();

  // The strip shows the newest one or two lines; older words slide off the top.
  function paintStrip() {
    if (!strip) return;
    const span = ui.stripText.firstChild;
    const t = lastTurn();
    const c = t && t.chunks.at(-1);
    if (!c || !running) {
      span.textContent = running ? ui.emptyTitle.textContent : c ? 'Paused. Open the full window to start again.' : 'Open the full window to pick languages and start.';
      ui.stripText.classList.add('quiet');
      return;
    }
    const prev = t.chunks.at(-2);
    const text = (ch) => (ch.translation == null ? ch.text : ch.translation);
    span.textContent = [prev && text(prev), text(c)].filter(Boolean).join(' ');
    ui.stripText.classList.toggle('quiet', c.translation == null);
  }

  // ---------- this meeting's transcript, kept on this computer ----------

  // Lines live here, apart from the feed, so trimming or clearing the window never loses them.
  let meeting = null; // { id, host, startedAt, updatedAt, from, to }
  const meetingLines = new Map(); // turn id -> { t, lang, speaker, tr, orig }
  let saveTimer = null;

  function record(turn) {
    if (!turn.text) return;
    if (!meeting) {
      const now = Date.now();
      meeting = { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, host: location.hostname, startedAt: now };
    }
    const tr = turn.chunks.map((c) => c.translation).filter((x) => x != null).join(' ');
    meetingLines.set(turn.id, { t: turn.at, lang: turnLang(turn), speaker: turn.speaker || '', tr, orig: turn.text });
    // At most every 5 s, even while people keep talking, so a crash loses little.
    if (!saveTimer) saveTimer = setTimeout(saveMeeting, 5000);
  }

  function meetingNow() {
    return meeting && { ...meeting, from: settings.from, to: settings.to, updatedAt: Date.now(), lines: [...meetingLines.values()] };
  }

  // Save this meeting and keep only the newest 10 (about 2 MB in all).
  async function saveMeeting() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const m = meetingNow();
    if (!m || !m.lines.length) return;
    m.lines = T.fitLines(m.lines);
    const size = JSON.stringify(m).length;
    // The meeting itself first: if the tab is closing, this is the part that must land.
    store.set({ [`meeting:${m.id}`]: m });
    const { meetings = [] } = await store.get('meetings');
    const index = meetings.filter((x) => x.id !== m.id);
    index.push({ id: m.id, host: m.host, startedAt: m.startedAt, updatedAt: m.updatedAt, from: m.from, to: m.to, lines: m.lines.length, size });
    const drop = T.trimHistory(index);
    store.set({ meetings: index.filter((x) => !drop.includes(x.id)) });
    if (drop.length) store.remove(drop.map((id) => `meeting:${id}`));
  }
  const flushMeeting = () => saveTimer && saveMeeting();

  // Only the newest lines are big; older ones step back so the current speech stands out.
  function markRecent() {
    const latest = [...ui.turns.children].slice(-2);
    for (const el of recentEls) if (!latest.includes(el)) el.classList.remove('recent');
    for (const el of latest) el.classList.add('recent');
    recentEls = latest;
  }

  function trimFeed() {
    while (ui.turns.children.length > 400) {
      const old = ui.turns.firstElementChild;
      for (const [k, t] of turns) {
        t.chunks = t.chunks.filter((c) => c.el !== old);
        if (!t.chunks.length) turns.delete(k);
      }
      old.remove();
    }
  }

  function setNotice(text, kind = 'warn') {
    // Warnings may need a click, so leave the strip for the full window (not saved as the choice).
    if (text && kind === 'warn' && strip) {
      strip = false;
      applyBox();
    }
    ui.notice.textContent = text;
    ui.notice.hidden = !text;
    ui.notice.classList.toggle('info', kind === 'info');
  }

  function showDownload(pair, message, kind = 'warn') {
    pendingPair = pair;
    setNotice(message, kind);
    ui.download.textContent = `Download ${nameOf(pair[0])} to ${nameOf(pair[1])}`;
    ui.download.hidden = false;
  }

  function renderStatus() {
    let text;
    let tone;
    let title;
    let steps;
    if (mode() === 'audio') {
      const map = {
        listening: [engine === 'nano' ? 'Listening, slower' : 'Listening', 'live'],
        starting: ['Starting', ''],
        'waiting-click': ['Needs one click', 'warn'],
        error: ['Not listening', 'warn'],
        off: [running ? 'Not listening' : 'Ready', running ? 'warn' : ''],
      };
      [text, tone] = map[audioState] || map.off;
      ui.status.title = audioState === 'listening' && audioStats ? `Heard ${audioStats.heard}, written ${audioStats.written}, left out ${audioStats.dropped}` : '';
      if (audioState === 'waiting-click') {
        title = 'One click on the Tafsiri icon starts it';
        steps = ["Chrome lets an extension hear a tab only after you click its icon in the toolbar, even when it is pinned and this window is open. It is a Chrome privacy rule.", 'Click the Tafsiri icon once, or press Alt+Shift+T. After that, Start works by itself in this tab until you reload it.'];
      } else if (audioState === 'listening') {
        title = 'Listening';
        steps = [engine === 'nano'
          ? `Gemini Nano is hearing this meeting, so lines come a few seconds after people speak.${engineWhy ? ` Chrome's faster recogniser did not start (${engineWhy}).` : ''}`
          : 'Translations appear as people speak.'];
        if (captions.known && !capSpeaker.name) steps.push("To see who is speaking, also turn on the meeting's captions.");
        // Proof of life, so "nothing happens" can be told apart from "nobody spoke".
        const st = audioStats;
        if (st && st.heard) {
          let line = `Heard ${st.heard} ${st.heard === 1 ? 'bit' : 'bits'} of speech, ${st.written} written down so far.`;
          if (st.dropped) line += ` ${st.dropped} left out because the words did not fit the sound.`;
          steps.push(line);
        } else steps.push('No speech heard yet.');
      } else {
        title = 'Hear the meeting, translated';
        steps = ['Pick your languages and press Start translating.', 'Tafsiri listens to this tab, so captions are not needed.'];
      }
    } else {
      const { state, platform } = readerStatus;
      const live = state === 'listening';
      text = live ? (running ? 'Live' : 'Captions found') : 'Captions are off';
      tone = live ? (running ? 'live' : '') : 'warn';
      title = live && running ? 'Waiting for someone to speak' : 'Live captions, translated';
      steps = live
        ? (running ? [] : ['Pick your languages and press Start translating.'])
        : captions.known
          ? [`Turn on captions in ${platform}: the CC button at the bottom of the call.`, 'Pick your languages and press Start translating.']
          : ['Join the meeting in Chrome: Google Meet, or Teams and Zoom on the web.', "Turn on the meeting's captions (the CC button).", 'Pick your languages and press Start translating.'];
    }
    ui.status.textContent = text;
    for (const el of root.querySelectorAll('.hear')) el.classList.toggle('on', tone === 'live');
    paintStrip();
    ui.status.classList.toggle('live', tone === 'live');
    ui.status.classList.toggle('warn', tone === 'warn');
    ui.emptyTitle.textContent = title;
    // One step reads better as a sentence than as a numbered list.
    ui.emptySteps.replaceChildren(...steps.map((s) => h('li', { text: s })));
    ui.emptySteps.classList.toggle('single', steps.length === 1);
    ui.emptySteps.hidden = steps.length === 0;
  }

  // Warn about a pair nothing on this computer can translate, before the user presses Start.
  let pairCheck = 0;
  async function checkPair() {
    const gen = ++pairCheck;
    ui.download.hidden = true;
    if (!('Translator' in self) && !nanoTextOk()) {
      setNotice('Tafsiri needs Chrome 138 or newer on a desktop computer.');
      ui.start.disabled = true;
      return;
    }
    if (settings.from === 'auto' || sameLang(settings.from, settings.to)) {
      setNotice(settings.from === 'auto' ? '' : `Both are ${nameOf(settings.to)}, so Tafsiri will only write down what is said. Pick another language under Translate into to translate it.`, 'info');
      ui.start.disabled = false;
      return;
    }
    let a = 'unavailable';
    try {
      if ('Translator' in self) a = await Translator.availability({ sourceLanguage: settings.from, targetLanguage: settings.to });
    } catch {}
    if (gen !== pairCheck) return; // the user picked another pair meanwhile
    const ok = a !== 'unavailable' || (await nanoPairOk(settings.from, settings.to));
    if (gen !== pairCheck) return;
    ui.start.disabled = !ok;
    if (!ok) setNotice(`Chrome can't translate ${nameOf(settings.from)} into ${nameOf(settings.to)} on this computer. Pick another pair.`);
    else if (a === 'unavailable') setNotice(`Gemini Nano translates ${nameOf(settings.from)} to ${nameOf(settings.to)}. It is a little slower and quality varies.`, 'info');
    else setNotice('');
  }

  // ---------- speech in: captions ----------

  function onCaption(msg) {
    if (msg.type === 'status') {
      readerStatus = msg;
      renderStatus();
      return;
    }
    if (msg.type === 'caption' && msg.speaker) capSpeaker = { name: msg.speaker, at: Date.now() };
    if (!running || mode() !== 'captions') return;
    const id = `c${msg.id}`;
    if (msg.type === 'caption') {
      const turn = turns.get(id) || newTurn(id);
      turn.speaker = msg.speaker;
      turn.text = msg.text;
      heard();
      turn.final = false;
      paint(turn);
      schedule(turn);
      quietLater(turn);
    } else if (msg.type === 'final') {
      const turn = turns.get(id);
      if (turn) {
        turn.final = true;
        schedule(turn, 0);
      }
    }
  }

  // Meetings leave the last lines on screen; drop the live marker once the speaker pauses.
  function quietLater(turn) {
    clearTimeout(turn.quiet);
    turn.quiet = setTimeout(() => {
      turn.final = true;
      paint(turn);
    }, 2500);
  }

  // ---------- speech in: audio ----------

  // Lines heard close together, in the same language, read as one turn.
  const stale = (msg) => msg.gen != null && msg.gen !== audioGen;

  function onAudioLine(line) {
    if (!running || mode() !== 'audio' || stale(line)) return;
    heard();
    // The live recogniser sends the same line again and again as it grows, then once as final.
    if (line.key) {
      // The recogniser counts from 1 again on every start, so keep each start's lines apart.
      const id = `s${audioGen}.${line.key}`;
      const turn = turns.get(id) || newTurn(id, { heardLang: line.lang || null });
      if (!turn.speaker) turn.speaker = speakerNow();
      turn.text = line.text;
      turn.final = !!line.final;
      paint(turn);
      schedule(turn, line.final ? 0 : undefined);
      if (!line.final) quietLater(turn);
      return;
    }
    const lang = line.lang || null;
    const who = speakerNow();
    const joins = audioTurn && turns.has(audioTurn.id) && line.startMs - audioTurn.endMs < 1500 && audioTurn.heardLang === lang && audioTurn.speaker === who && audioTurn.text.length < 700;
    if (joins) {
      // A sentence cut in two by a pause: "the launch" + "Plan for..." reads "the launch plan for...".
      const midSentence = !/[.!?\u3002\uff01\uff1f]$/.test(audioTurn.text);
      const next = midSentence && /^[A-Z][a-z]/.test(line.text) ? line.text[0].toLowerCase() + line.text.slice(1) : line.text;
      audioTurn.text = `${audioTurn.text} ${next}`;
    } else {
      audioTurn = newTurn(`a${++audioSeq}`, { heardLang: lang, speaker: who });
      audioTurn.text = line.text;
    }
    audioTurn.endMs = line.endMs;
    audioTurn.final = false;
    paint(audioTurn);
    schedule(audioTurn, 0);
    quietLater(audioTurn);
  }

  function onAudioState(msg) {
    if (stale(msg)) return;
    if (msg.state === 'listening') {
      if (!running || mode() !== 'audio') return;
      audioState = 'listening';
      if (msg.engine) engine = msg.engine;
      setNotice('');
    } else if (msg.state === 'fallback') {
      engine = 'nano';
      engineWhy = msg.message || '';
    } else if (msg.state === 'warn') {
      setNotice(msg.message, 'info');
      return;
    } else if (msg.state === 'stopped') {
      const was = running && mode() === 'audio';
      audioState = 'off';
      if (was) {
        setNotice(msg.message || 'Tafsiri stopped listening.', 'info');
        pause({ keepAudio: true });
      }
    } else if (msg.state === 'error') {
      audioState = msg.code === 'needs-click' ? 'waiting-click' : 'error';
      if (msg.code === 'needs-click') setNotice('Click the Tafsiri icon in the toolbar once (or press Alt+Shift+T) and it starts hearing this tab.', 'info');
      else if (msg.code === 'no-nano') {
        nano.audio = 'unavailable';
        setNotice("Gemini Nano is not available on this computer, so Tafsiri can't hear audio here. Switched to reading captions.");
        setMode('captions');
      } else if (msg.code === 'speech-missing') {
        const l = speechLang();
        if (l) speechLangs.set(l, 'downloadable');
        setNotice(`Chrome's ${nameOf(l || settings.from)} speech pack is not on this computer yet. Press Start translating to get it.`);
      } else if (msg.code === 'nano-stuck') setNotice('Gemini Nano stopped answering. Close other tabs that use Chrome AI (or restart Chrome), then press Start translating again.');
      else if (msg.code === 'nano-not-ready') setNotice('Gemini Nano is still getting ready on this computer. Try again in a few minutes, or read captions for now.');
      else setNotice(`Could not hear this tab: ${msg.message || 'unknown error'}`);
    }
    renderStatus();
  }

  const audioOptions = () => ({ spokenHint: settings.from === 'auto' ? '' : nameOf(settings.from), lang: speechLang() });

  // Fetch Chrome's speech pack for this language. Call inside a click: Chrome insists on one.
  function installSpeech(lang) {
    speechLangs.set(lang, 'downloading');
    setNotice(`Getting ${nameOf(lang)} speech recognition ready on this computer. This happens once.`, 'info');
    let p;
    try {
      p = SR.install({ langs: [lang], processLocally: true });
    } catch (e) {
      p = Promise.reject(e);
    }
    return Promise.resolve(p).then((ok) => {
      if (ok === false) throw new Error('Chrome could not get the speech pack.');
      speechLangs.set(lang, 'available');
      setNotice('');
    }, (e) => {
      speechLangs.set(lang, 'downloadable');
      throw e;
    });
  }

  async function requestAudio() {
    audioState = 'starting';
    renderStatus();
    const gen = ++audioGen;
    audioStats = null;
    engine = null;
    engineWhy = '';
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'audio-start', gen, ...audioOptions() });
    } catch (e) {
      res = { ok: false, code: 'error', message: e.message };
    }
    if (!running || mode() !== 'audio' || gen !== audioGen) return;
    if (!res || !res.ok) onAudioState({ state: 'error', gen, code: res && res.code, message: res && res.message });
  }

  function stopAudio() {
    if (audioState === 'off') return;
    audioState = 'off';
    audioGen++; // anything still on its way from this listener is now stale
    try {
      chrome.runtime.sendMessage({ type: 'audio-stop' }).catch(() => {});
    } catch {}
  }

  // ---------- summary, written on this computer ----------

  async function summaryOk() {
    if ('LanguageModel' in self && nanoTextOk()) return true;
    try {
      return 'Summarizer' in self && (await Summarizer.availability()) !== 'unavailable';
    } catch {
      return false;
    }
  }

  const progress = (m) => m.addEventListener('downloadprogress', (e) => {
    const pct = Math.round((e.loaded || 0) * 100);
    setSum(pct < 100 ? `Preparing the summary model... ${pct}%` : 'Writing the summary...');
  });

  function setSum(text) {
    ui.sumText.replaceChildren(h('p', { class: 'sum-note', text }));
    ui.sumCopy.hidden = true;
  }

  // shortcut: about 2 characters per token of input quota, minus room for the instructions.
  const fitInput = (text, quota) => text.slice(-Math.max(2000, Math.floor((quota || 6000) * 2) - 600));

  // Gemini Nano: key points and action items as JSON. Returns null when it cannot write `out`.
  async function lmSummary(text, src, out) {
    if (!('LanguageModel' in self) || !(await nanoPairOk(src, out))) return null;
    const session = await LanguageModel.create({ expectedInputs: [{ type: 'text', languages: [src] }], expectedOutputs: [{ type: 'text', languages: [out] }], temperature: 0.2, topK: 3, monitor: progress });
    try {
      setSum('Writing the summary...');
      const input = fitInput(text, session.inputQuota);
      const raw = await session.prompt(
        `Below is a meeting transcript. In ${nameOf(out)}, list the key points, then the action items (who does what, and by when if said). Short plain sentences. Use only what the transcript says.\n<<<\n${input}\n>>>`,
        { omitResponseConstraintInput: true, responseConstraint: { type: 'object', properties: { keyPoints: { type: 'array', items: { type: 'string' } }, actionItems: { type: 'array', items: { type: 'string' } } }, required: ['keyPoints', 'actionItems'] } },
      );
      const r = JSON.parse(raw);
      return { points: r.keyPoints || [], actions: r.actionItems || [], partial: input.length < text.length };
    } finally {
      session.destroy();
    }
  }

  // Chrome's Summarizer: key points only, with action items asked for in the context.
  async function summarizerSummary(text, src, out) {
    if (!('Summarizer' in self)) return null;
    const opts = { type: 'key-points', format: 'plain-text', length: 'long', expectedInputLanguages: [src], outputLanguage: out };
    try {
      if ((await Summarizer.availability(opts)) === 'unavailable') return null;
    } catch {
      return null;
    }
    const sum = await Summarizer.create({ ...opts, sharedContext: 'A transcript of an online meeting.', monitor: progress });
    try {
      setSum('Writing the summary...');
      const input = fitInput(text, sum.inputQuota);
      const raw = await sum.summarize(input, { context: 'Include any action items: who does what, and by when if said.' });
      const points = raw.split('\n').map((l) => l.replace(/^\s*([-*\u2022]|\d+[.)])\s*/, '').trim()).filter(Boolean);
      return { points, actions: null, partial: input.length < text.length };
    } finally {
      sum.destroy();
    }
  }

  async function summarise() {
    closePanels();
    ui.sumPanel.hidden = false;
    ui.sumClose.focus();
    const lines = [...meetingLines.values()].filter((l) => l.tr || l.orig);
    if (!lines.length) return setSum('Nothing to summarise yet. The summary uses this meeting\'s translated lines.');
    // Where Chrome has no speech pack, Gemini Nano is hearing the meeting and does one job at a time.
    if (running && mode() === 'audio' && !speechLang()) return setSum('Gemini Nano is busy hearing this meeting. Press Pause, then Summary.');
    const tgt = settings.to;
    const text = lines.map((l) => `${l.speaker ? `${l.speaker}: ` : ''}${l.tr || l.orig}`).join('\n');
    setSum('Preparing the summary model...');
    let r = null;
    let out = tgt;
    try {
      // In the target language where Chrome can write it, else in English and then translated.
      for (out of sameLang(tgt, 'en') ? [tgt] : [tgt, 'en']) {
        r = (await lmSummary(text, tgt, out)) || (await summarizerSummary(text, tgt, out));
        if (r) break;
      }
    } catch (e) {
      return setSum(`Could not write the summary: ${e.message || e}`);
    }
    if (!r) return setSum(`Chrome can't write a summary of ${nameOf(tgt)} speech on this computer yet.`);
    let note = r.partial ? 'The meeting was long, so this covers the latest part.' : '';
    if (out !== tgt) {
      try {
        const engine = await engineFor(out, tgt);
        const tr = (list) => Promise.all((list || []).map((x) => translateText(engine, x, out, tgt)));
        [r.points, r.actions] = [await tr(r.points), r.actions && (await tr(r.actions))];
      } catch {
        note = `Chrome can't write summaries in ${nameOf(tgt)} yet, so this one is in English. ${note}`;
      }
    }
    const list = (title, items, none) => [h('h3', { text: title }), items.length ? h('ul', {}, items.map((x) => h('li', { text: x }))) : h('p', { class: 'sum-note', text: none })];
    ui.sumText.replaceChildren(
      ...list('Key points', r.points, 'No key points found.'),
      ...(r.actions ? list('Action items', r.actions, 'No action items found.') : []),
      ...(note ? [h('p', { class: 'sum-note', text: note.trim() })] : []),
    );
    ui.sumCopy.hidden = false;
  }

  // ---------- start / pause ----------

  // Start right away; models and language packs download in the background with progress shown.
  function start() {
    if (!('Translator' in self) && !nanoTextOk()) return;
    setNotice('');
    ui.download.hidden = true;
    running = true;
    showControls = false;
    applyView();
    prepareEngines();

    if (mode() === 'audio') {
      const go = () => running && mode() === 'audio' && requestAudio();
      const live = speechLang();
      if (live && speechLangs.get(live) === 'available') go();
      else if (live) {
        installSpeech(live).then(go, (e) => {
          setNotice(`Could not get ${nameOf(live)} speech recognition: ${e.message || e}. Try again, or read captions for now.`);
          pause();
        });
      }
      // Gemini Nano must be ready before the listener can use it.
      else if (nano.audio === 'available') go();
      else loadNano().then(go, () => onAudioState({ state: 'error', gen: audioGen, code: 'nano-not-ready' }));
    } else if (unsubscribe) {
      // Pick up whatever is already on screen.
      unsubscribe();
      unsubscribe = captions.subscribe(onCaption);
    }
    renderStatus();
  }

  // Load what this language choice needs. Call inside a click: Chrome may need to download it.
  function prepareEngines() {
    const needNano = mode() === 'audio' && !speechLang();
    if (nanoTextOk() && (nano.text === 'available' || needNano)) loadNano().catch(() => {});

    if (mode() === 'captions' && settings.from === 'auto' && !detector && !detectorLoading) {
      detectorLoading = ('LanguageDetector' in self
        ? LanguageDetector.create({
            monitor(m) {
              m.addEventListener('downloadprogress', (e) => {
                const pct = Math.round((e.loaded || 0) * 100);
                setNotice(pct < 100 ? `Getting auto detect ready: ${pct}%. Treating speech as English until then.` : '', 'info');
              });
            },
          })
        : Promise.reject(new Error('no detector')))
        .then((d) => {
          detector = d;
          retranslateAll();
        })
        .catch(() => setNotice('Auto detect is not available right now, so speech is treated as English. Pick the spoken language to be sure.'))
        .finally(() => (detectorLoading = null));
    }
    const src = settings.from === 'auto' ? 'en' : settings.from;
    if (!sameLang(src, settings.to)) warm(src, settings.to);
  }

  function warm(src, tgt) {
    engineFor(src, tgt).catch((e) => {
      if (e.code === 'needs-click') showDownload(e.pair, e.message);
      else setNotice(e.message || 'Could not start translating.');
      if (e.code === 'unsupported' && settings.from !== 'auto') pause();
    });
  }

  function pause({ keepAudio } = {}) {
    flushMeeting();
    running = false;
    showControls = true;
    if (!keepAudio) stopAudio();
    applyView();
    renderStatus();
  }

  function setMode(m) {
    if (m === 'audio' && !audioOk()) return;
    const wasRunning = running;
    if (wasRunning) pause();
    settings.mode = m;
    audioTurn = null;
    limitSpoken();
    saveSettings();
    applyView();
    renderStatus();
    if (wasRunning) start();
  }

  async function languagesChanged() {
    applyView();
    saveSettings();
    await checkPair();
    if (!running) return;
    if (mode() === 'audio' && audioState !== 'off' && audioState !== 'error') {
      // Keep hearing the tab; just tell the listener about the new languages.
      prepareEngines();
      try {
        chrome.runtime.sendMessage({ type: 'audio-update', ...audioOptions() }).catch(() => {});
      } catch {}
    } else {
      start();
    }
    retranslateAll();
  }

  // ---------- wiring ----------

  ui.start.addEventListener('click', start);
  ui.pause.addEventListener('click', () => pause());
  ui.change.addEventListener('click', () => {
    showControls = true;
    applyView();
    ui.from.focus();
  });
  ui.modeAudio.addEventListener('click', () => setMode('audio'));
  ui.modeCaptions.addEventListener('click', () => setMode('captions'));
  ui.pip.addEventListener('click', popOut);
  ui.min.addEventListener('click', toggleMin);
  ui.close.addEventListener('click', () => {
    if (pipWindow) pipWindow.close();
    hide();
  });

  ui.download.addEventListener('click', async () => {
    if (!pendingPair) return;
    const [src, tgt] = pendingPair;
    ui.download.hidden = true;
    translators.delete(pairKey(src, tgt));
    engines.delete(pairKey(src, tgt));
    try {
      await ensureTranslator(src, tgt);
      setNotice('');
      retranslateAll();
    } catch (e) {
      setNotice(e.message || 'Download failed.');
    }
  });

  ui.from.addEventListener('change', () => {
    settings.from = ui.from.value;
    languagesChanged();
  });
  ui.to.addEventListener('change', () => {
    settings.to = ui.to.value;
    languagesChanged();
  });
  ui.swap.addEventListener('click', () => {
    if (settings.from === 'auto') return;
    [settings.from, settings.to] = [settings.to, settings.from];
    ui.from.value = settings.from;
    ui.to.value = settings.to;
    languagesChanged();
  });

  ui.showOriginal.addEventListener('change', () => {
    settings.showOriginal = ui.showOriginal.checked;
    applyView();
    saveSettings();
  });

  function resizeText(step) {
    const i = SIZES.indexOf(settings.size);
    settings.size = SIZES[Math.min(SIZES.length - 1, Math.max(0, i + step))];
    applyView();
    saveSettings();
  }
  ui.smaller.addEventListener('click', () => resizeText(-1));
  ui.larger.addEventListener('click', () => resizeText(1));

  ui.copy.addEventListener('click', async () => {
    const lines = [...turns.values()]
      .filter((t) => t.chunks.some((c) => c.el && c.el.isConnected))
      .map((t) => {
        const said = t.chunks.map((c) => c.translation ?? c.text).join(' ');
        const line = t.speaker ? `${t.speaker}: ${said}` : said;
        return settings.showOriginal && said !== t.text ? `${line}\n  (${t.text})` : line;
      });
    try {
      // While popped out, the picture-in-picture window has focus, not the meeting page.
      await (pipWindow || window).navigator.clipboard.writeText(lines.join('\n'));
      ui.copy.textContent = lines.length ? 'Copied' : 'Nothing yet';
    } catch {
      ui.copy.textContent = 'Failed';
    }
    setTimeout(() => (ui.copy.textContent = 'Copy'), 1500);
  });

  ui.clear.addEventListener('click', () => {
    // The saved transcript stays in Past meetings; new lines start a new meeting.
    flushMeeting();
    meeting = null;
    meetingLines.clear();
    closePanels();
    for (const t of turns.values()) {
      clearTimeout(t.timer);
      clearTimeout(t.quiet);
    }
    turns.clear();
    audioTurn = null;
    recentEls = [];
    ui.turns.textContent = '';
    ui.empty.hidden = false;
    ui.win.classList.remove('has-lines');
    ui.jump.hidden = true;
  });

  ui.save.addEventListener('click', () => {
    flushMeeting();
    const m = meetingNow();
    if (!m || !m.lines.length) return flash(ui.save, 'Nothing yet', 'Save');
    // A plain download link: no downloads permission needed.
    const url = URL.createObjectURL(new Blob([T.transcriptText(m)], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = T.fileName(m.host, m.startedAt);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    flash(ui.save, 'Saved', 'Save');
  });

  function flash(btn, text, back) {
    btn.textContent = text;
    setTimeout(() => (btn.textContent = back), 1500);
  }

  const openHistory = () => {
    try {
      chrome.runtime.sendMessage({ type: 'open-history' }).catch(() => {});
    } catch {}
  };
  ui.past.addEventListener('click', () => {
    closePanels();
    openHistory();
  });
  ui.pastLink.addEventListener('click', openHistory);

  ui.more.addEventListener('click', () => {
    const opening = ui.menu.hidden;
    closePanels();
    ui.menu.hidden = !opening;
    ui.more.setAttribute('aria-expanded', String(opening));
    if (opening) ui.menu.querySelector('button:not(:disabled)').focus();
  });
  root.addEventListener('pointerdown', (e) => {
    if (!ui.menu.hidden && !e.composedPath().some((el) => el === ui.menu || el === ui.more)) closePanels();
  });

  ui.stripBtn.addEventListener('click', () => setStrip(true));
  ui.stripExit.addEventListener('click', () => setStrip(false));
  ui.sumBtn.addEventListener('click', summarise);
  ui.sumClose.addEventListener('click', () => {
    closePanels();
    ui.sumBtn.focus();
  });
  ui.sumCopy.addEventListener('click', async () => {
    try {
      await (pipWindow || window).navigator.clipboard.writeText(ui.sumText.innerText);
      flash(ui.sumCopy, 'Copied', 'Copy');
    } catch {
      flash(ui.sumCopy, 'Failed', 'Copy');
    }
  });

  // Escape closes the menu or the summary, never Tafsiri or the meeting.
  ui.win.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const back = !ui.menu.hidden ? ui.more : !ui.sumPanel.hidden ? ui.sumBtn : null;
    if (!back) return;
    e.preventDefault();
    closePanels();
    back.focus();
  });

  function closePanels() {
    ui.menu.hidden = true;
    ui.more.setAttribute('aria-expanded', 'false');
    ui.sumPanel.hidden = true;
  }

  ui.jump.addEventListener('click', toBottom);
  ui.feed.addEventListener('scroll', () => {
    stuckToBottom = nearBottom();
    if (stuckToBottom) ui.jump.hidden = true;
  });

  // Keys pressed inside the overlay must not reach the meeting's own shortcuts.
  for (const type of ['keydown', 'keyup', 'keypress']) {
    ui.win.addEventListener(type, (e) => e.stopPropagation());
  }

  function onMessage(msg, _sender, sendResponse) {
    if (!msg) return;
    if (msg.type === 'audio-line') return onAudioLine(msg);
    if (msg.type === 'audio-state') return onAudioState(msg);
    if (msg.type === 'audio-stats') {
      if (!stale(msg)) {
        if (!audioStats || msg.heard > audioStats.heard || msg.written > audioStats.written) heard();
        audioStats = msg;
        renderStatus();
      }
      return;
    }
    if (msg.type === 'open') return show({ minimised: false });
    // Toolbar icon. If Tafsiri was waiting for this click to hear the tab, open and listen.
    // Otherwise: expand a minimised bar, hide an open window, show a hidden one.
    if (msg.type === 'icon' || msg.type === 'toggle') {
      const wantAudio = running && mode() === 'audio' && audioState !== 'listening' && audioState !== 'starting';
      if (wantAudio) {
        show({ minimised: false });
        audioState = 'starting';
        renderStatus();
        sendResponse({ wantAudio: true, gen: ++audioGen, ...audioOptions() });
        return;
      }
      // Not listening yet: the click itself is Chrome's permission, so open and start right away
      // when the languages were picked before and nothing needs a download (that needs a click inside).
      const ready = mode() === 'audio' && picked && !ui.start.disabled
        && (speechLang() ? speechLangs.get(speechLang()) === 'available' : nano.audio === 'available');
      if (!running && ready) {
        show({ minimised: false });
        start();
      } else if (pipWindow) {
        hide();
        pipWindow.close();
      } else if (open && (strip || !box.min)) hide();
      else show({ minimised: false });
      sendResponse({ wantAudio: false });
    }
  }
  chrome.runtime.onMessage.addListener(onMessage);

  window.addEventListener('pagehide', flushMeeting);
  // Deleted in Past meetings while this meeting runs: start a fresh record instead of bringing it back.
  const onStore = (changes) => {
    if (meeting && changes[`meeting:${meeting.id}`] && !changes[`meeting:${meeting.id}`].newValue) {
      clearTimeout(saveTimer);
      saveTimer = null;
      meeting = null;
      meetingLines.clear();
    }
  };
  try { chrome.storage.onChanged.addListener(onStore); } catch {}

  window.__tafsiriOverlayStop = () => {
    flushMeeting();
    window.removeEventListener('pagehide', flushMeeting);
    try { chrome.storage.onChanged.removeListener(onStore); } catch {}
    stopped = true;
    if (running) stopAudio();
    running = false;
    try { chrome.runtime.onMessage.removeListener(onMessage); } catch {}
    window.removeEventListener('resize', onResize);
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    if (pipWindow) pipWindow.close();
    host.remove();
  };

  // ---------- boot ----------

  async function probeNano() {
    if (!('LanguageModel' in self)) return;
    try {
      nano.text = await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
      nano.audio = await LanguageModel.availability({ expectedInputs: [{ type: 'audio', languages: HEARD }], expectedOutputs: [{ type: 'text', languages: HEARD }] });
      const outs = await Promise.all(NANO_LANGS.map((l) =>
        LanguageModel.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: [l] }] }).catch(() => 'unavailable')));
      NANO_LANGS.forEach((l, i) => outs[i] !== 'unavailable' && nanoOut.add(l));
    } catch {}
  }

  async function probeSpeech() {
    if (!SR || typeof SR.available !== 'function') return;
    const codes = [...new Set(LANGS.map((l) => l.split('-')[0]))];
    const found = await Promise.all(codes.map((l) => SR.available({ langs: [l], processLocally: true }).catch(() => 'unavailable')));
    codes.forEach((l, i) => found[i] !== 'unavailable' && speechLangs.set(l, found[i]));
  }

  Promise.all([store.get(['settings', 'box', 'stripBox', HIDDEN_KEY, VIEW_KEY]), probeNano(), probeSpeech()]).then(async ([saved]) => {
    if (stopped) return;
    picked = !!saved.settings;
    Object.assign(settings, saved.settings || {});
    Object.assign(box, saved.box || {});
    Object.assign(stripBox, saved.stripBox || {});
    strip = saved[VIEW_KEY] === 'strip';
    ui.sumBtn.hidden = !(await summaryOk());
    if (stopped) return;
    // Every meeting starts by hearing audio wherever Chrome can, even if captions were picked last
    // time: Read captions is only the fallback (Tim, 2026-10-26: "no captions").
    settings.mode = audioOk() ? 'audio' : 'captions';
    fillSelects();
    ui.from.value = settings.from;
    ui.to.value = settings.to;
    if (!ui.to.value) ui.to.value = settings.to = 'en';
    if (!ui.from.value) ui.from.value = settings.from = 'auto';
    applyView();
    renderStatus();
    checkPair();
    // On meeting sites, start as a small bar in the corner so people find it without the toolbar.
    if (captions.known && !saved[HIDDEN_KEY]) show({ minimised: true });
  });
})();
