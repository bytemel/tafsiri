// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { clock, fileName, siteName, transcriptText, trimHistory, fitLines } = require('../extension/lib/transcript.js');

const at = (h, m, s = 0) => new Date(2026, 11, 10, h, m, s).getTime();

test('clock shows hours and minutes, seconds on request', () => {
  assert.equal(clock(at(9, 5, 7)), '09:05');
  assert.equal(clock(at(14, 5, 7), true), '14:05:07');
});

test('file name has the site and the start time', () => {
  assert.equal(fileName('meet.google.com', at(14, 5)), 'tafsiri-google-meet-2026-12-10-1405.txt');
  assert.equal(fileName('teams.microsoft.com', at(9, 0)), 'tafsiri-teams-2026-12-10-0900.txt');
  assert.equal(fileName('us02web.zoom.us', at(9, 0)), 'tafsiri-zoom-2026-12-10-0900.txt');
  assert.equal(siteName('127.0.0.1'), '127-0-0-1');
  assert.equal(siteName(''), 'meeting');
});

test('transcript text puts the translation first and the original under it', () => {
  const txt = transcriptText({
    host: 'meet.google.com',
    startedAt: at(14, 5),
    from: 'sw',
    to: 'en',
    lines: [
      { t: at(14, 5, 12), lang: 'sw', speaker: 'Wanjiru', tr: 'Good morning.', orig: 'Habari za asubuhi.' },
      { t: at(14, 5, 20), lang: 'en', speaker: '', tr: 'Thanks.', orig: 'Thanks.' },
      { t: at(14, 5, 30), lang: 'sw', speaker: '', tr: '', orig: 'Bado inatafsiriwa' },
      { t: at(14, 6, 0), lang: 'sw', speaker: '', tr: '', orig: '' },
    ],
  });
  assert.equal(txt, [
    'Tafsiri transcript',
    'Site: meet.google.com',
    'Started: 2026-12-10 14:05',
    'Languages: Swahili to English',
    '',
    '[14:05:12 SW] Wanjiru: Good morning.',
    '    Original: Habari za asubuhi.',
    '[14:05:20 EN] Thanks.',
    '[14:05:30 SW] Bado inatafsiriwa',
    '',
  ].join('\n'));
});

test('auto detect is named in the header', () => {
  assert.match(transcriptText({ from: 'auto', to: 'fr', lines: [] }), /Languages: Auto detect to French/);
});

test('history keeps the newest 10 meetings', () => {
  const index = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, updatedAt: i, size: 10 }));
  assert.deepEqual(trimHistory(index).sort(), ['m0', 'm1']);
});

test('history drops the oldest meetings once the total size is too big', () => {
  const index = [
    { id: 'old', updatedAt: 1, size: 900 },
    { id: 'mid', updatedAt: 2, size: 900 },
    { id: 'new', updatedAt: 3, size: 900 },
  ];
  assert.deepEqual(trimHistory(index, 10, 2000), ['old']);
  // The newest meeting stays even when it alone is over the limit.
  assert.deepEqual(trimHistory([{ id: 'big', updatedAt: 5, size: 5000 }], 10, 2000), []);
});

test('a single huge meeting loses its oldest lines to fit', () => {
  const lines = Array.from({ length: 100 }, (_, i) => ({ t: i, orig: 'x'.repeat(100) }));
  const kept = fitLines(lines, 3000);
  assert.ok(JSON.stringify(kept).length <= 3000);
  assert.equal(kept.at(-1).t, 99);
  assert.equal(fitLines(lines).length, 100);
});
