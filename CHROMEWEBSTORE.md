# Chrome Web Store Listing: Tafsiri

> Last Updated: 2026-12-10

Copy each field below into the Chrome Web Store Developer Dashboard. Store text is plain (the store strips
Markdown), so paste the description as is.

## Store Listing

**Extension Name**

Tafsiri: live meeting translation

**Short Description** (same as the manifest description, 128 characters; the store limit is 132)

Free live translation for Google Meet, Teams and Zoom on the web. Hears the meeting and shows translated subtitles you can move.

**Detailed Description**

Tafsiri shows live translated subtitles for the online meeting you are in, in a small window you can place anywhere on your screen.

What it does
Hears the meeting tab and shows what each person says translated into your language as they speak, all on your computer.
Understands Chinese, English, French, German, Hindi, Indonesian, Italian, Japanese, Korean, Polish, Portuguese, Russian, Spanish, Thai, Turkish and Vietnamese speech.
Translates into about 40 languages with Chrome's built-in translator.
The translation is the big line; the speaker's own words sit under it, small and grey, with a language tag and the time.
A small light pulses each time Tafsiri hears speech, so you know it is working.
Subtitle strip: turn the window into one wide caption line at the bottom of the meeting, like film subtitles.
The window can be dragged, resized, shrunk to a slim bar, or popped out so it stays on top while you share your screen. It follows your computer's light or dark setting.
Copy the conversation, or save it as a text file with the time of each line and the original words.
Summary: key points and action items, written on your computer by Chrome's built-in AI, where your computer has it.
Past meetings: your last 10 meetings stay on your computer so you can read, save or delete them later.
Can read the meeting's own captions instead, on computers without Chrome's built-in AI.

How to use it
1. Join your meeting in Chrome: Google Meet, or Microsoft Teams and Zoom in the browser.
2. Click the Tafsiri icon in the toolbar (or press Alt+Shift+T). A window opens on the meeting.
3. Pick the language to translate into and press Start translating.
4. The first time, Chrome may download its language tools. The window shows the progress.

Privacy
Everything happens on your own computer. Tafsiri does not send the meeting's sound, words or translations anywhere, has no account, no server and no analytics. It stores your settings and the transcripts of your last 10 meetings in Chrome on your computer only, and you can delete them at any time under Past meetings.

Good to know
Works in Chrome on desktop, version 138 or newer. Hearing the meeting needs a computer that runs Chrome's built-in AI model; on other computers, turn on the meeting's captions and Tafsiri reads those. It does not work with the Zoom or Teams desktop apps; join through the browser.

Questions or problems: timmwangim@gmail.com

**What's new in 0.4.0** (for the description's top line or a store update note, if wanted)

A clearer window that follows light and dark mode. Subtitle strip view. Save the conversation as a text file. A short summary with action items, written on your computer. Your last 10 meetings, kept on your computer, under Past meetings.

**Category**

Communication (in the dashboard: Productivity > Communication)

**Single Purpose**

Shows live translated subtitles of the online meeting open in the current tab.

**Primary Language**

English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128x128 PNG | Ready | `extension/icons/128.png` |
| Screenshot 1 | 1280x800 | Ready | `store/screenshot-1-subtitles.png` |
| Screenshot 2 | 1280x800 | Ready | `store/screenshot-2-setup.png` |
| Small Promo Tile | 440x280 | Ready | `store/promo-small.png` |

### Screenshot Notes

Screenshots show the Tafsiri window over a plain mock meeting page, not a real Google, Microsoft or Zoom
interface, so no third-party logos or trademarks appear.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `tabCapture` | permissions | When the user clicks the Tafsiri icon on a meeting tab, Tafsiri hears that tab's sound so it can write down what people say and translate it. Only the tab the user chose is heard, only while translation is on. The sound is processed on the computer and never sent anywhere. |
| `offscreen` | permissions | Holds the meeting tab's sound while Tafsiri listens, plays it back so the user still hears the meeting, and turns speech into text on the computer. Closed as soon as listening stops. |
| `activeTab` | permissions | The click on the Tafsiri icon is what allows it to hear the current tab, and lets the user open Tafsiri on a meeting site that is not in the list below. |
| `scripting` | permissions | Adds the Tafsiri window to meeting tabs that were already open when the extension was installed or updated, and to the current tab when the user clicks the icon, so nobody has to reload and drop out of a call. |
| `storage` | permissions | Remembers the user's chosen languages, text size, window position and view on this computer, and keeps the transcripts of the user's last 10 meetings there (about 2 MB at most) so they can read, save or delete them under Past meetings. Nothing is synced or sent. |
| `https://meet.google.com/*` | host_permissions | Shows the Tafsiri window on Google Meet calls and, when the user chooses, reads the call's on-screen captions. |
| `https://teams.microsoft.com/*`, `https://teams.live.com/*`, `https://teams.cloud.microsoft/*` | host_permissions | Same, for Microsoft Teams calls in the browser (work, personal and new Teams addresses). |
| `https://*.zoom.us/*`, `https://*.zoom.com/*` | host_permissions | Same, for Zoom calls in the browser. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No.

The meeting's sound and captions are handled on the computer only, to show subtitles, and are never
transmitted. The text of the user's last 10 meetings (transcript and translation) and the settings stay in
`chrome.storage.local` (not sync), on the computer, and the user can delete them under Past meetings. The
answers below assume the store counts only data that leaves the device as collected. Tim to confirm against the
dashboard's own wording before submitting 0.4.0. There are no network requests from the
extension's code. Recommended dashboard answers: tick no data types, and tick all three certifications.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personal communications | No (handled and kept on device only) | No | Live subtitles, past meeting transcripts | No |
| Website content | No (handled on device only) | No | Reading on-screen captions | No |
| All other types | No | No | - | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**: https://gist.github.com/bytemel/658f63d81a7a6c8838bfbf12b58352ad (stopgap; switch to https://www.timmwangi.com/tafsiri/privacy once Vercel deploys tim.p 49710ba)

Source text: `store/privacy-policy.md`.

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name**: Timothy Mwangi
**Contact Email**: timmwangim@gmail.com (shown publicly; change it in the dashboard if you prefer another)
**Support URL**: https://www.timmwangi.com/tafsiri/privacy
**Homepage URL**: https://www.timmwangi.com

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.4.0 | 2026-12-10 | A calmer, clearer window that follows light and dark mode, with a language tag and the time on every line and a light that pulses when Tafsiri hears speech. New: subtitle strip view, Save as .txt, on-device meeting summary (key points and action items), and Past meetings (last 10, kept on this computer, deletable). Escape closes panels. No new permissions. | Ready to upload |
| 0.3.1 | 2026-10-27 | Real-time: hears the meeting with Chrome's on-device speech recogniser, so words and their translation appear as people speak instead of 5 to 8 seconds later. 16 spoken languages (was 5). Gemini Nano stays as the fallback. The Read captions tab is gone: captions are used only on computers that cannot hear audio. | Live |
| 0.3.0 | 2026-10-26 | Fixes the live audio mode on real calls: soft voices were never heard, Gemini Nano could hang silently, and it could invent lines. Declares the languages Chrome 155 now requires; drops Swahili and other languages Chrome no longer writes. Translation is now the main line, the original a small grey line under it. Shows how much speech it heard. | Live 2026-10-26 |
| 0.2.0 | 2026-10-12 | Hears the meeting audio (no captions needed) with automatic language detection; Swahili and other languages through Chrome's built-in AI; subtitle view with the newest lines large. | Live 2026-10-13 |
| 0.1.0 | 2026-10-12 | First build: reads meeting captions, floating window, picture in picture. Not submitted. | Not submitted |

## Review Notes

### Known Issues / Limitations
- Hearing audio needs Chrome's on-device speech recogniser (a speech pack per language, fetched on first use)
  or Gemini Nano. Elsewhere the extension falls back to reading the meeting's captions.
- The speech recogniser writes no punctuation, so long speeches are split by length, not by sentence.
- Chrome asks for one click on the toolbar icon per tab before it allows hearing that tab.

### Rejection History
None yet.
