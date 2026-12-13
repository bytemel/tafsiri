// The live listener: feeds the meeting tab's sound to Chrome's own speech recogniser, on this
// computer (processLocally), and reports words as they are spoken. Each line grows while the
// person talks and is marked final when the recogniser settles it. Much faster than asking Gemini
// Nano about each pause; used whenever Chrome has the speech pack for the spoken language.
// Runs in the offscreen document; the dev preview runs it on a normal page.
(function (root) {
  const SR = root.SpeechRecognition || root.webkitSpeechRecognition;

  // "available", "downloadable", "downloading" or "unavailable" for this spoken language.
  async function speechAvailability(lang) {
    if (!SR || typeof SR.available !== 'function' || !lang) return 'unavailable';
    try {
      return await SR.available({ langs: [lang], processLocally: true });
    } catch {
      return 'unavailable';
    }
  }

  // Errors that will not go away by starting again.
  const FATAL = { 'language-not-supported': 'speech-missing', 'not-allowed': 'error', 'service-not-allowed': 'error', 'audio-capture': 'error' };

  async function startStreaming(stream, { lang, onLine, onState, onStats, playback = true }) {
    if ((await speechAvailability(lang)) !== 'available') {
      throw Object.assign(new Error(`Chrome has no speech pack for ${lang} yet.`), { code: 'speech-missing' });
    }
    const track = stream.getAudioTracks()[0];
    if (!track) throw new Error('The meeting tab sent no sound.');

    // Capturing a tab silences it, so play the meeting back to the speakers.
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    if (playback) source.connect(ctx.destination);

    let stopped = false;
    let rec = null;
    let session = 0;
    let current = lang;
    let quickEnds = 0;
    const stats = { heard: 0, written: 0, dropped: 0 };

    // The recogniser stops by itself after silence or a long run, so start it again each time.
    function begin() {
      if (stopped) return;
      const r = new SR();
      const s = ++session;
      const startedAt = Date.now();
      r.lang = current;
      r.continuous = true;
      r.interimResults = true;
      r.maxAlternatives = 1;
      r.processLocally = true;
      let shown = -1; // index of the newest result already sent as a line
      r.onresult = (e) => {
        // Settled results each become a line; everything still changing reads as one live line.
        let live = e.results.length;
        for (let i = 0; i < e.results.length; i++) {
          if (!e.results[i].isFinal) {
            live = i;
            break;
          }
        }
        for (let i = Math.max(e.resultIndex, 0); i < live; i++) {
          const text = e.results[i][0].transcript.replace(/\s+/g, ' ').trim();
          if (!text) continue;
          stats.written++;
          onLine({ key: `${s}.${i}`, text, final: true, lang: current.split('-')[0] });
        }
        if (live < e.results.length) {
          const text = Array.from(e.results).slice(live).map((x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
          if (text) {
            if (live > shown) stats.heard++;
            shown = live;
            onLine({ key: `${s}.${live}`, text, final: false, lang: current.split('-')[0] });
          }
        }
        if (onStats) onStats({ ...stats });
      };
      r.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        if (FATAL[e.error]) {
          onState({ state: 'error', code: FATAL[e.error], message: `Speech recognition failed: ${e.error}` });
          stop();
          return;
        }
        onState({ state: 'warn', message: `Speech recognition hiccup (${e.error}). Still listening.` });
      };
      r.onend = () => {
        if (rec === r) rec = null;
        if (stopped) return;
        // Ending again and again at once means it cannot run here: stop instead of spinning.
        quickEnds = Date.now() - startedAt < 1000 ? quickEnds + 1 : 0;
        if (quickEnds >= 5) {
          onState({ state: 'error', code: 'error', message: 'Chrome speech recognition keeps stopping.' });
          stop();
          return;
        }
        setTimeout(begin, quickEnds ? 300 : 0);
      };
      rec = r;
      try {
        r.start(track);
      } catch (e) {
        onState({ state: 'error', code: 'error', message: String((e && e.message) || e) });
        stop();
      }
    }

    track.addEventListener('ended', () => stop('The meeting tab stopped sending sound.'));

    function stop(reason) {
      if (stopped) return;
      stopped = true;
      if (rec) {
        try { rec.abort(); } catch {}
      }
      try { source.disconnect(); } catch {}
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      onState({ state: 'stopped', message: reason || '' });
    }

    begin();
    onState({ state: 'listening', engine: 'live' });
    return {
      stop,
      setOptions(next) {
        // A new spoken language needs a new recogniser.
        if (next.lang && next.lang !== current) {
          current = next.lang;
          if (rec) rec.stop();
        }
      },
    };
  }

  root.TafsiriSpeech = { startStreaming, speechAvailability };
})(globalThis);
