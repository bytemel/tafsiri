// Styles for the Tafsiri overlay. They live inside its shadow root, so the meeting page's CSS
// cannot reach them and they cannot leak into the page. Sizes are in px on purpose: rem would
// follow the meeting page's root font size.
globalThis.TafsiriCSS = `
:host { all: initial; }

.win {
  --bg: #ffffff;
  --surface: #f5f7f7;
  --text: #14181a;
  --muted: #5b6467;
  --line: #e1e5e5;
  --hover: rgb(20 24 26 / 0.06);
  --accent: #0f766e;
  --accent-text: #ffffff;
  --accent-soft: #e6f3f1;
  --warn: #9a3412;
  --warn-soft: #fff4ed;
  --radius: 8px;
  --tr-size: 17px;
  color-scheme: light;

  position: fixed;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 16px 40px rgb(9 9 11 / 0.22), 0 2px 8px rgb(9 9 11 / 0.12);
  font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  text-align: left;
  -webkit-font-smoothing: antialiased;
}

@media (prefers-color-scheme: dark) {
  .win {
    --bg: #121416;
    --surface: #191c1e;
    --text: #eceeef;
    --muted: #a3abae;
    --line: #2b3033;
    --hover: rgb(255 255 255 / 0.07);
    --accent: #2dd4bf;
    --accent-text: #04201d;
    --accent-soft: #12302c;
    --warn: #fdba74;
    --warn-soft: #2a1d14;
    color-scheme: dark;
  }
}

.win * { box-sizing: border-box; }
.win[hidden], .win [hidden] { display: none !important; }

/* Title bar: drag handle */

.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 4px 0 16px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.bar:active { cursor: grabbing; }
.logo { width: 20px; height: 20px; flex-shrink: 0; }
.title { font-weight: 700; font-size: 14px; letter-spacing: -0.01em; flex-shrink: 0; }
.status {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--muted);
  font-size: 12px;
}
.status.live { color: var(--accent); font-weight: 600; }
.status.warn { color: var(--warn); }

/* Hearing light: grey when idle, teal while listening, a short pulse each time speech arrives. */
.hear {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  margin-left: 4px;
  border-radius: 50%;
  background: var(--muted);
  opacity: 0.4;
  transition: opacity 0.2s;
}
.hear.on { background: var(--accent); opacity: 0.55; }
.hear.on.heard { opacity: 1; animation: tafsiri-ping 0.8s ease-out; }
@keyframes tafsiri-ping {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 55%, transparent); }
  to { box-shadow: 0 0 0 7px transparent; }
}

/* Buttons */

.win button {
  min-height: 36px;
  padding: 0 12px;
  border-radius: var(--radius);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.win button:active:not(:disabled) { transform: translateY(1px); }
.win button:disabled { opacity: 0.45; cursor: default; }
.win :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.icon {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0 !important;
  border: 0;
  background: transparent;
  color: var(--muted);
  flex-shrink: 0;
}
.icon:hover:not(:disabled) { background: var(--hover); color: var(--text); }
.icon svg { width: 18px; height: 18px; }

.ghost {
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--text);
  font-weight: 500 !important;
}
.ghost:hover:not(:disabled) { background: var(--hover); }
.ghost.accent { border-color: var(--accent); color: var(--accent); }

.primary {
  grid-column: 1 / -1;
  min-height: 44px !important;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-text);
  font-size: 15px !important;
}
.secondary {
  border: 1px solid var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}
.link {
  min-height: 0 !important;
  padding: 0 !important;
  border: 0;
  background: none;
  color: var(--accent);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Language controls */

.body { display: flex; flex-direction: column; flex: 1; min-height: 0; position: relative; }

.controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: end;
  gap: 16px 8px;
  padding: 16px;
  border-bottom: 1px solid var(--line);
}
.modes { display: none; }
.field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.field label { font-size: 12px; font-weight: 600; color: var(--muted); }

.win select {
  width: 100%;
  min-height: 36px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--text);
  font: inherit;
  text-overflow: ellipsis;
}

.swap {
  width: 36px;
  padding: 0 !important;
  display: inline-grid;
  place-items: center;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--text);
}
.swap svg { width: 18px; height: 18px; }

.summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 16px;
  border-bottom: 1px solid var(--line);
}
.pair { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 600; }

.alerts { display: grid; gap: 8px; padding: 8px 16px 0; }
.alerts:not(:has(> :not([hidden]))) { display: none; }

.notice {
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--radius);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 13px;
}
.notice.info { background: var(--accent-soft); color: var(--text); }

/* Feed */

.feed { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 16px 16px; }

.empty { color: var(--muted); padding-top: 8px; }
.empty h2 { margin: 0 0 8px; font-size: 16px; line-height: 1.35; color: var(--text); }
.empty ol { margin: 0 0 16px; padding-left: 20px; display: grid; gap: 8px; }
.empty ol.single { list-style: none; padding-left: 0; }
.empty p { margin: 0 0 8px; font-size: 13px; }
.empty p.fine { font-size: 12px; }

.turns { list-style: none; margin: 0; padding: 0; }

/* Subtitle view: one short chunk per line. Each turn opens with a small row: language tag, time,
   speaker. The translation is the line people read: large and in full colour. The speaker's own
   words sit under it, small and muted. The newest two lines are full size; older ones step back. */
.chunk { padding: 4px 0; cursor: default; }
.chunk .meta:not([hidden]) { margin-top: 16px; }
.chunk:first-child .meta { margin-top: 0; }
.meta { display: flex; align-items: center; gap: 8px; min-width: 0; margin-bottom: 4px; font-size: 12px; color: var(--muted); }
.meta .lang {
  padding: 0 5px;
  border: 1px solid var(--line);
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 17px;
}
.meta .when { font-variant-numeric: tabular-nums; }
.meta .who { font-weight: 600; color: var(--text); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tr {
  margin: 0;
  font-size: calc(var(--tr-size) * 0.88);
  line-height: 1.45;
  color: var(--text);
  opacity: 0.7;
  overflow-wrap: anywhere;
}
.chunk.recent .tr { font-size: var(--tr-size); opacity: 1; font-weight: 600; line-height: 1.4; }
/* Still translating: three soft dots instead of the untranslated words. */
.tr.pending { min-height: 1.4em; opacity: 1; }
.tr.pending::before { content: "\\2022\\2022\\2022"; letter-spacing: 3px; color: var(--muted); animation: tafsiri-wait 1.2s ease-in-out infinite; }
@keyframes tafsiri-wait { 50% { opacity: 0.3; } }
/* The line still being spoken gets a small live dot. */
.chunk.live .tr::after {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-left: 8px;
  border-radius: 50%;
  background: var(--accent);
  vertical-align: middle;
  animation: tafsiri-wait 1.2s ease-in-out infinite;
}
.orig {
  margin: 2px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--muted);
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.chunk.expanded .orig { display: block; -webkit-line-clamp: unset; }
.note { margin: 4px 0 0; font-size: 12px; color: var(--warn); }
.win:not(.show-original) .chunk:not(.expanded):not(.waiting) .orig { display: none; }
/* Both languages: for people who follow both, the words as said sit in full under the
   translation, nearly as large, never cut to two lines. */
.win.show-original .orig { display: block; -webkit-line-clamp: unset; font-size: calc(var(--tr-size) * 0.82); color: var(--text); opacity: 0.78; }
.win.show-original .chunk:not(.recent) .orig { font-size: calc(var(--tr-size) * 0.76); opacity: 0.6; }

/* Before anything is heard there is nothing to copy, save or summarise. */
.win:not(.has-lines) .foot .check, .win:not(.has-lines) .tools > .ghost { display: none; }

.jump {
  position: absolute;
  left: 50%;
  bottom: 64px;
  transform: translateX(-50%);
  padding: 0 16px !important;
  border: 1px solid var(--accent);
  border-radius: 999px !important;
  background: var(--accent);
  color: var(--accent-text);
  font-size: 13px !important;
  box-shadow: 0 2px 6px rgb(9 9 11 / 0.18);
}
.jump:active { transform: translateX(-50%) translateY(1px) !important; }

/* Summary panel: takes the conversation's place until closed. */

.body:has(> .sum:not([hidden])) > .feed, .body:has(> .sum:not([hidden])) > .jump { display: none !important; }
.sum { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 16px 16px; }
.sum-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.sum-head h2 { flex: 1; margin: 0; font-size: 16px; }
.sum-text h3 { margin: 16px 0 8px; font-size: 13px; color: var(--muted); }
.sum-text h3:first-child { margin-top: 0; }
.sum-text ul { margin: 0; padding-left: 20px; display: grid; gap: 8px; font-size: 15px; }
.sum-note { margin: 8px 0 0; color: var(--muted); font-size: 13px; }

/* Footer */

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 8px 8px 16px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}
.check { display: flex; align-items: center; gap: 8px; min-height: 36px; font-size: 13px; color: var(--text); cursor: pointer; }
.check input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
.tools { display: flex; align-items: center; gap: 4px; margin-left: auto; }

.menu {
  position: absolute;
  right: 8px;
  bottom: 60px;
  z-index: 2;
  display: grid;
  min-width: 192px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  box-shadow: 0 8px 24px rgb(9 9 11 / 0.18);
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: var(--text);
  font-weight: 500 !important;
  text-align: left;
}
.menu-item:hover:not(:disabled) { background: var(--hover); }
.menu-item:not(:has(.a-sm, .a-lg))::before { content: ""; width: 16px; }
.a-sm, .a-lg { width: 16px; text-align: center; font-weight: 700; }
.a-sm { font-size: 11px; }
.a-lg { font-size: 16px; }

/* Resize corner: a small corner mark */

.grip { position: absolute; right: 0; bottom: 0; width: 20px; height: 20px; cursor: nwse-resize; touch-action: none; }
.grip::after {
  content: "";
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 8px;
  height: 8px;
  border-right: 2px solid var(--muted);
  border-bottom: 2px solid var(--muted);
  border-bottom-right-radius: 2px;
  opacity: 0.6;
}

/* Minimised: title bar only */

.win.min .body, .win.min .grip { display: none; }
.win.min { height: auto !important; }
.win.min .bar { border-bottom: 0; }

/* Subtitle strip: a wide caption line over the meeting, always light text on a dark glass. */

.strip { display: none; }
.win.strip-mode {
  height: auto !important;
  background: rgb(10 12 14 / 0.82);
  color: #ffffff;
  border-color: rgb(255 255 255 / 0.1);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.3);
  --accent: #2dd4bf;
}
.win.strip-mode > .bar, .win.strip-mode > .body, .win.strip-mode > .grip { display: none; }
.win.strip-mode > .strip {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 8px 12px 16px;
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.strip-mark { display: grid; justify-items: center; gap: 8px; flex-shrink: 0; }
.strip-mark .hear { margin: 0; background: #ffffff; }
.strip-mark .hear.on { background: var(--accent); }
.strip-text {
  flex: 1;
  min-width: 0;
  height: 2.6em;
  margin: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  overflow: hidden;
  font-size: max(22px, calc(var(--tr-size) * 1.35));
  font-weight: 600;
  line-height: 1.3;
  text-align: center;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
.strip-text.quiet { color: rgb(255 255 255 / 0.72); font-weight: 400; }
.strip-exit { color: rgb(255 255 255 / 0.8) !important; }
.strip-exit:hover { background: rgb(255 255 255 / 0.12) !important; color: #ffffff !important; }
.win.strip-mode :focus-visible { outline-color: #ffffff; }

/* Popped out into picture in picture: fill the window, no drag, resize or strip */

.win.pip {
  position: static;
  width: 100vw !important;
  height: 100vh !important;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
.win.pip .bar { cursor: default; }
.win.pip .grip, .win.pip .min-btn, .win.pip .close-btn { display: none; }
/* Popped out as a caption bar: the strip fills the small window. */
.win.pip.strip-mode > .strip { flex: 1; cursor: default; }
/* A short popped-out window gives its room to the words. */
@media (max-height: 300px) {
  .win.pip:not(.strip-mode) .foot, .win.pip:not(.strip-mode) .summary { display: none !important; }
}

@media (prefers-reduced-motion: reduce) {
  .win button:active:not(:disabled) { transform: none; }
  .tr.pending::before, .chunk.live .tr::after, .hear.on.heard { animation: none; }
  .hear { transition: none; }
}
`;
