// Past meetings: the extension's options page. Lists the transcripts the overlay keeps in
// chrome.storage.local (one "meeting:<id>" key each, newest 10), with view, save, copy and delete.
(() => {
  const T = globalThis.TafsiriTranscript;
  const app = document.getElementById('app');
  let meetings = [];
  let selected = null;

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

  const SITES = { 'google-meet': 'Google Meet', teams: 'Microsoft Teams', zoom: 'Zoom' };
  const siteLabel = (host) => SITES[T.siteName(host)] || host || 'Meeting';
  const day = (ts) => new Date(ts).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const pairOf = (m) => `${m.from && m.from !== 'auto' ? T.langName(m.from) : 'Auto detect'} to ${T.langName(m.to)}`;
  const count = (n) => `${n} ${n === 1 ? 'line' : 'lines'}`;

  async function load() {
    const all = await chrome.storage.local.get(null);
    meetings = Object.entries(all)
      .filter(([k, v]) => k.startsWith('meeting:') && v && Array.isArray(v.lines))
      .map(([, v]) => v)
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    if (!meetings.some((m) => m.id === selected)) selected = meetings[0] ? meetings[0].id : null;
    render();
  }

  async function remove(ids) {
    const { meetings: index = [] } = await chrome.storage.local.get('meetings');
    await chrome.storage.local.remove(ids.map((id) => `meeting:${id}`));
    await chrome.storage.local.set({ meetings: index.filter((x) => !ids.includes(x.id)) });
    await load();
  }

  function flash(btn, text) {
    const back = btn.textContent;
    btn.textContent = text;
    setTimeout(() => (btn.textContent = back), 1500);
  }

  function save(m) {
    const url = URL.createObjectURL(new Blob([T.transcriptText(m)], { type: 'text/plain;charset=utf-8' }));
    h('a', { href: url, download: T.fileName(m.host, m.startedAt) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function lineEl(l) {
    const said = l.tr || l.orig;
    return h('li', { class: 'line' },
      h('div', { class: 'meta' },
        l.lang ? h('span', { class: 'lang', title: T.langName(l.lang), text: l.lang.split('-')[0].toUpperCase() }) : null,
        h('time', { text: T.clock(l.t) }),
        l.speaker ? h('span', { class: 'who', text: l.speaker }) : null),
      h('p', { class: 'tr', text: said }),
      l.tr && l.orig && l.orig !== l.tr ? h('p', { class: 'orig', text: l.orig }) : null);
  }

  function viewer(m) {
    if (!m) return h('section', { class: 'viewer empty' }, h('p', { text: 'No past meetings yet. A transcript shows up here once Tafsiri has translated a meeting.' }));
    const copyBtn = h('button', { type: 'button', class: 'ghost', text: 'Copy' });
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(T.transcriptText(m));
        flash(copyBtn, 'Copied');
      } catch {
        flash(copyBtn, 'Failed');
      }
    });
    const lines = m.lines.filter((l) => l.tr || l.orig);
    return h('section', { class: 'viewer', 'aria-labelledby': 'tf-meeting' },
      h('div', { class: 'viewer-head' },
        h('div', {},
          h('h2', { id: 'tf-meeting', text: `${siteLabel(m.host)}, ${day(m.startedAt)} at ${T.clock(m.startedAt)}` }),
          h('p', { class: 'muted', text: `${count(lines.length)}, ${pairOf(m)}` })),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'primary', text: 'Save .txt', onclick: () => save(m) }),
          copyBtn,
          h('button', { type: 'button', class: 'ghost danger', text: 'Delete', onclick: () => confirm('Delete this meeting\'s transcript? This cannot be undone.') && remove([m.id]) }))),
      h('ol', { class: 'lines' }, lines.map(lineEl)));
  }

  function render() {
    const m = meetings.find((x) => x.id === selected);
    const list = h('nav', { class: 'list', 'aria-label': 'Meetings' },
      h('ul', {}, meetings.map((x) => h('li', {},
        h('button', {
          type: 'button',
          class: 'item',
          'aria-current': x.id === selected ? 'true' : 'false',
          onclick: () => {
            selected = x.id;
            render();
          },
        },
        h('span', { class: 'item-title', text: siteLabel(x.host) }),
        h('span', { class: 'muted', text: `${day(x.startedAt)}, ${T.clock(x.startedAt)}` }),
        h('span', { class: 'muted', text: `${count(x.lines.length)}, ${pairOf(x)}` }))))));
    app.replaceChildren(
      h('header', { class: 'head' },
        h('img', { src: chrome.runtime.getURL('icons/48.png'), alt: '', width: 32, height: 32 }),
        h('h1', { text: 'Past meetings' }),
        meetings.length ? h('button', { type: 'button', class: 'ghost danger', text: 'Delete all', onclick: () => confirm(`Delete all ${meetings.length} saved transcripts? This cannot be undone.`) && remove(meetings.map((x) => x.id)) }) : null),
      h('p', { class: 'note', text: 'Tafsiri keeps the transcripts of your last 10 meetings on this computer only. Nothing is sent anywhere. Delete any of them here whenever you like.' }),
      h('div', { class: 'layout' }, meetings.length ? list : null, viewer(m)));
  }

  try {
    chrome.storage.onChanged.addListener((changes) => {
      // A running meeting saves every few seconds: redraw only when the list changes or it is the
      // one on screen, so reading an older meeting does not jump.
      const hit = Object.entries(changes).some(([k, c]) => k.startsWith('meeting:') && (!c.oldValue || !c.newValue || k === `meeting:${selected}`));
      if (hit) load();
    });
  } catch {}
  load();
})();
