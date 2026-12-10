// Dev only: a stand-in for the few chrome.* APIs the content scripts and the Past meetings page use,
// so they run on a normal localhost page. window.__tafsiriToolbar() plays the part of the toolbar
// button, and audio-start/stop run the real listener on a test clip (see meeting.html). Storage is
// kept in localStorage, so dev/history.html sees what dev/meeting.html saved.
(() => {
  const listeners = [];
  const changeListeners = [];
  const KEY = 'tafsiri-dev-storage';
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const save = (all, changes) => {
    localStorage.setItem(KEY, JSON.stringify(all));
    changeListeners.forEach((fn) => fn(changes, 'local'));
  };
  const dispatch = (msg) => new Promise((resolve) => listeners.forEach((fn) => fn(msg, {}, resolve)));
  window.chrome = {
    runtime: {
      onMessage: { addListener: (fn) => listeners.push(fn), removeListener() {} },
      sendMessage: async (msg) => {
        if (msg.type === 'audio-start') return window.__devAudioStart(msg, dispatch);
        if (msg.type === 'audio-stop') return window.__devAudioStop();
        if (msg.type === 'open-history') window.open('history.html', '_blank');
        return undefined;
      },
      getURL: (p) => `../extension/${p}`,
    },
    storage: {
      local: {
        get: async (keys) => {
          const all = load();
          if (keys == null) return all;
          const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
          return Object.fromEntries(list.filter((k) => k in all).map((k) => [k, all[k]]));
        },
        set: async (v) => {
          const all = load();
          const changes = {};
          for (const [k, val] of Object.entries(v)) changes[k] = { oldValue: all[k], newValue: val };
          save(Object.assign(all, JSON.parse(JSON.stringify(v))), changes);
        },
        remove: async (keys) => {
          const all = load();
          const changes = {};
          for (const k of [].concat(keys)) {
            changes[k] = { oldValue: all[k] };
            delete all[k];
          }
          save(all, changes);
        },
      },
      onChanged: { addListener: (fn) => changeListeners.push(fn), removeListener() {} },
    },
  };
  window.__tafsiriToolbar = () => dispatch({ type: 'icon' });
  window.__tafsiriDispatch = dispatch;

  // ?fakeai=1: a stand-in for Chrome's Summarizer (same calls and download events), for computers
  // or headless runs without the on-device model. It lists the first lines; it does not summarise.
  if (new URLSearchParams(location.search).has('fakeai')) {
    delete self.LanguageModel; // so the overlay takes the Summarizer path
    let ready = false;
    self.Summarizer = {
      availability: async () => (ready ? 'available' : 'downloadable'),
      create: async ({ monitor } = {}) => {
        const m = new EventTarget();
        if (monitor) monitor(m);
        for (const loaded of ready ? [] : [0, 0.4, 1]) {
          m.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded }));
          await new Promise((r) => setTimeout(r, 500));
        }
        ready = true;
        return {
          inputQuota: 4000,
          summarize: async (text) => text.split('\n').slice(0, 4).map((l) => `* ${l.replace(/^[^:]{1,40}: /, '')}`).join('\n'),
          destroy() {},
        };
      },
    };
  }
})();
