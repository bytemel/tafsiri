# Tafsiri

Free live translation for online meetings, as a Chrome extension. Tafsiri hears the meeting tab, writes down what
each person says in the language they speak, and shows it translated in a small floating window you can drag
anywhere, resize, shrink to a slim bar, turn into a subtitle strip, or pop out so it stays on top while you share
your screen. Save the conversation, get a short summary, and find your last 10 meetings again later. No captions
needed. Everything runs on your own computer with Chrome's built-in AI and translator: no server, no API key, no cost.

Works in Chrome on desktop, version 138 or newer, for meetings opened in the browser: Google Meet, Microsoft Teams
on the web, Zoom on the web. It does not work with the Zoom or Teams desktop apps.

## How it hears the meeting

- **Chrome's speech recogniser** (default): Tafsiri captures the meeting tab's sound and feeds it to Chrome's
  own speech recogniser, on the computer (`processLocally`). Words show up as they are spoken and the translation
  follows within about a second. You pick the spoken language; Chrome fetches its speech pack once, on the first
  Start.
- **Gemini Nano** (fallback): where Chrome has no speech pack, Gemini Nano listens instead. It is slower (5 to 8
  seconds behind) but detects the language by itself.
- **The meeting's captions** (last resort): only on a computer that can do neither. Tafsiri then reads the
  meeting's own captions, so turn on CC in the call. There is no switch for this; Tafsiri picks it by itself.

## Languages

Tafsiri hears Chinese, English, French, German, Hindi, Indonesian, Italian, Japanese, Korean, Polish,
Portuguese, Russian, Spanish, Thai, Turkish and Vietnamese speech: the on-device speech packs Chrome 155 has
(checked 2026-10-27). Gemini Nano, the fallback, hears English, Spanish, German, French and Japanese.

Translation goes into any language Chrome's translator has (fast, good quality). On 2026-10-12 that was: Arabic,
Bengali, Bulgarian, Chinese (Simplified and Traditional), Croatian, Czech, Danish, Dutch, English, Finnish, French,
German, Greek, Hebrew, Hindi, Hungarian, Indonesian, Italian, Japanese, Kannada, Korean, Lithuanian, Marathi,
Norwegian, Polish, Portuguese, Romanian, Russian, Slovak, Slovenian, Spanish, Swedish, Tamil, Telugu, Thai,
Turkish, Ukrainian, Vietnamese.

Swahili, Kinyarwanda, Amharic and other African languages: Chrome 154 let Gemini Nano translate them; Chrome 155
refuses, and Chrome's translator does not have them. Tafsiri offers them again by itself on any Chrome that
allows them.

## Install

From the Chrome Web Store:
https://chromewebstore.google.com/detail/tafsiri-live-meeting-tran/jabmecmcfkdnnkkiehnfokifbbfbbkbd

Or unpacked, for development:

1. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick the `extension` folder (or the unzipped release).
3. Pin the Tafsiri icon from the puzzle-piece menu.

## Use

1. Join the meeting in Chrome. A slim Tafsiri bar appears in the top right corner.
2. Click the Tafsiri icon in the toolbar (or press Alt+Shift+T). Chrome only lets an extension hear a tab after
   this click, once per tab.
3. Pick the spoken language and the language to translate into, and press **Start translating**.

The small light next to the status pulses each time Tafsiri hears speech, so you can tell it is working. Each
line shows a language tag, the time and the speaker (when the captions give one). The translation is the big
line; the speaker's own words sit under it, small and muted, while the translation is on its way. After that,
tap a line to see them again, or tick **Original** to keep them for every line.

## Features

- **Subtitle strip**: the button next to pop out turns the window into one wide caption line at the bottom of
  the meeting, two lines at most, light text on a dark glass. Drag it anywhere. The window button on its right
  brings back the full window. Tafsiri remembers the choice for each site. A warning that needs a click opens
  the full window for that moment.
- **Pop out**: keeps Tafsiri on top of every window (picture in picture) while you share your screen.
- **Minimise, drag, resize**: drag the title bar, resize from the corner, shrink it to a slim bar.
- **Copy**: copies the conversation to the clipboard.
- **Save**: downloads the whole meeting as a .txt file named like `tafsiri-google-meet-2026-12-10-1405.txt`, with
  the time and language of each line, the translation, and the original under it.
- **Summary**: key points and action items from the translated conversation, written by Chrome's built-in AI
  (Gemini Nano, or Chrome's Summarizer) on this computer, in the language you translate into (or in English,
  then translated, where Chrome cannot write that language). The button only shows on computers that have one of
  these. While Gemini Nano is the one hearing the meeting, press Pause first: it does one job at a time.
- **Past meetings**: the transcripts of your last 10 meetings stay in Chrome on this computer (about 2 MB in all;
  the oldest go first). Open them from the **...** menu in the window, or from Tafsiri's Options. Read, save,
  copy or delete each one, or delete all.
- **More menu (...)**: smaller or larger text, clear the window (the saved transcript stays in Past meetings),
  Past meetings.
- **Keyboard**: Alt+Shift+T shows or hides Tafsiri. Escape closes the menu or the summary, never Tafsiri or the
  meeting. Keys pressed inside Tafsiri never reach the meeting's own shortcuts.
- **Light and dark**: the window and Past meetings follow the computer's light or dark setting.

## How it works

- `background.js`: the toolbar icon, tab audio capture (`tabCapture`), the offscreen listener's lifecycle, and
  relaying lines to the right tab.
- `offscreen.html` / `offscreen.js`: holds the tab's sound and plays it back so you still hear the meeting.
  `lib/speech.js` streams it into Chrome's speech recogniser (live). `lib/listener.js` is the Gemini Nano
  fallback: it cuts the sound at pauses (`lib/segmenter.js`, `audio-worklet.js`) and asks Nano what was said.
- `captions.js` + `lib/tracker.js`: the caption reader, the last-resort fallback.
- `overlay.js` + `overlay-css.js`: the floating window in a shadow root, the subtitle view (`lib/chunks.js`), the
  strip, the summary, and translation (Chrome's translator first, Gemini Nano for the rest).
- `lib/transcript.js`: the .txt layout, file names and how many past meetings to keep. Each meeting is saved
  every few seconds as `meeting:<id>` in `chrome.storage.local`, with an index under `meetings`.
- `history.html` / `history.js` / `history.css`: the Past meetings page (the extension's options page).

## Develop

- Tests: `node --test tests/*.test.mjs`
- Local preview: `python3 -m http.server 8787` in this folder, then open `http://127.0.0.1:8787/dev/meeting.html`.
  Click **Toolbar button** to open Tafsiri. Press Start with a real click: the test clip `dev/local/meeting.wav`
  then plays into the real listener, silently (Chrome blocks the sound without a click). **Start the caption
  speakers** drives the caption fallback. `dev/local/` is not committed: put any short test recording there.
- `dev/fake-chrome.js` stands in for `chrome.*` and keeps storage in localStorage, so `dev/history.html` shows
  the meetings saved on `dev/meeting.html`. Add `?fakeai=1` to fake Chrome's Summarizer (with its download
  progress) on a computer without it.
- `dev/store.html?shot=1` stages the store screenshots. Store copy, permission reasons and privacy answers live in
  `CHROMEWEBSTORE.md`; images in `store/`.
- After editing extension files, press reload on the Tafsiri card in `chrome://extensions` and reload the meeting tab.

## Release an update

1. Bump `version` in `extension/manifest.json`.
2. Zip the `extension` folder only: `cd extension && zip -qr ../tafsiri-<version>.zip . -x '.*'`.
3. Upload it at https://chrome.google.com/webstore/devconsole (Tafsiri, Package, Upload new package) and submit.
   Store copy, permission reasons and privacy answers live in `CHROMEWEBSTORE.md`.
4. Attach the same zip to a GitHub release tagged `v<version>`.

## Sound

While Tafsiri hears a tab, Chrome routes that tab's sound through Tafsiri, which plays it on your default output. If you picked a
headset inside the meeting app but your computer's default output is the speakers, set the default output to the headset to avoid echo.
