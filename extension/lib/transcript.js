// Pure helpers for saved transcripts: clock labels, the .txt text, file names and how much history
// to keep. Shared by the overlay, the Past meetings page and the Node tests.
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');

  // Local wall-clock time: "14:05", or "14:05:09" with seconds.
  function clock(ts, seconds = false) {
    const d = new Date(ts);
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return seconds ? `${hm}:${pad(d.getSeconds())}` : hm;
  }

  // "2026-12-10 14:05"
  function dateTime(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${clock(ts)}`;
  }

  // A short name for the meeting site, safe in a file name.
  function siteName(host) {
    const h = String(host || '').toLowerCase();
    if (h === 'meet.google.com') return 'google-meet';
    if (/(^|\.)teams\.(microsoft\.com|live\.com|cloud\.microsoft)$/.test(h)) return 'teams';
    if (/(^|\.)zoom\.(us|com)$/.test(h)) return 'zoom';
    return h.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'meeting';
  }

  // tafsiri-google-meet-2026-12-10-1405.txt
  function fileName(host, ts) {
    return `tafsiri-${siteName(host)}-${dateTime(ts).replace(' ', '-').replace(':', '')}.txt`;
  }

  let names = null;
  function langName(code) {
    if (!code) return '';
    try {
      names = names || new Intl.DisplayNames(['en'], { type: 'language' });
      return names.of(code) || code;
    } catch {
      return code;
    }
  }

  const tag = (code) => String(code || '').split('-')[0].toUpperCase();

  // meeting: { host, startedAt, from, to, lines: [{ t, lang, speaker, tr, orig }] }
  function transcriptText(meeting) {
    const m = meeting || {};
    const from = m.from && m.from !== 'auto' ? langName(m.from) : 'Auto detect';
    const out = [
      'Tafsiri transcript',
      `Site: ${m.host || ''}`,
      `Started: ${m.startedAt ? dateTime(m.startedAt) : ''}`,
      `Languages: ${from} to ${langName(m.to)}`,
      '',
    ];
    for (const l of m.lines || []) {
      const said = (l.tr || l.orig || '').trim();
      if (!said) continue;
      const head = [clock(l.t, true), tag(l.lang)].filter(Boolean).join(' ');
      out.push(`[${head}] ${l.speaker ? `${l.speaker}: ` : ''}${said}`);
      const orig = (l.orig || '').trim();
      if (l.tr && orig && orig !== said) out.push(`    Original: ${orig}`);
    }
    return `${out.join('\n')}\n`;
  }

  // The saved meetings to drop so at most maxCount remain and their sizes add up to maxBytes or less.
  // index: [{ id, updatedAt, size }]. The newest meeting is always kept.
  function trimHistory(index, maxCount = 10, maxBytes = 2000000) {
    const newestFirst = [...(index || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const drop = [];
    let total = 0;
    newestFirst.forEach((m, i) => {
      total += m.size || 0;
      if (i > 0 && (i >= maxCount || total > maxBytes)) drop.push(m.id);
    });
    return drop;
  }

  // One meeting alone over the limit loses its oldest lines, so saving never fails.
  function fitLines(lines, maxBytes = 2000000) {
    let out = lines || [];
    while (out.length > 1 && JSON.stringify(out).length > maxBytes) out = out.slice(Math.ceil(out.length / 10));
    return out;
  }

  const api = { clock, dateTime, siteName, fileName, langName, transcriptText, trimHistory, fitLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TafsiriTranscript = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
