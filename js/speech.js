// Voice engine: speaking (speechSynthesis), listening (SpeechRecognition) and sound cues.
//
// Known browser problems handled here:
// - iOS 27 Safari can open the microphone and never return a result (WebKit bug 321436).
//   What helps is a short spoken phrase right before start(), and letting a session end by
//   itself. `needsPrimer` tells the app to speak first; a watchdog reports a silent engine.
// - Safari may never mark a result final, so a stable interim result is accepted.
// - Chrome cuts long utterances, so text is spoken in short pieces.
// - `onend` of an utterance can go missing, so every piece has a time limit.
// - Network voices ("Google русский" in Chrome) start about a second later than built-in ones and
//   can hang without a sound, so built-in voices go first and take over from a silent network voice.

const UA = navigator.userAgent;
const BUILT_IN = 6;
export const isIOS = /iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);

// iPhone browsers other than Safari and in-app browsers often have no working speech recognition.
export const needsSafari = isIOS && (!/Version\/[\d.]+.*Safari\//.test(UA) || /(GSA|CriOS|FxiOS|EdgiOS|YaBrowser|YaApp|FBAN|FBAV|Instagram|VK)/.test(UA));

export function splitText(text, limit = 170) {
  const out = [];
  for (const sentence of text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)/g) || []) {
    let s = sentence.trim();
    while (s.length > limit) {
      let cut = s.lastIndexOf(', ', limit);
      if (cut < 40) cut = s.lastIndexOf(' ', limit);
      if (cut < 1) cut = limit;
      out.push(s.slice(0, cut + 1).trim());
      s = s.slice(cut + 1).trim();
    }
    if (s) out.push(s);
  }
  return out;
}

export class Speaker {
  constructor() {
    this.synth = window.speechSynthesis || null;
    this.rate = 1;
    this.job = 0;
    this.speaking = false;
    this.loadVoices();
    this.synth?.addEventListener?.('voiceschanged', () => this.loadVoices());
  }

  loadVoices() {
    const ru = (this.synth?.getVoices() || []).filter((v) => /^ru([-_]|$)/i.test(v.lang));
    // Built-in voices first, the best-sounding of them on top; the novelty voices of macOS last.
    const score = (v) => (/(premium|enhanced|natural|neural|улучш|siri)/i.test(v.name) ? 8 : 0) + (v.localService !== false ? BUILT_IN : 0)
      + (/(milena|yuri|katya|irina|pavel|милена|юрий|катя|ирина|павел)/i.test(v.name) ? 3 : 0) - (/(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|espeak|эдди|фло|бабушка|дедушка|рид|рокко|сэнди|шелли)/i.test(v.name) ? 4 : 0);
    this.voices = ru.sort((a, b) => score(b) - score(a));
    this.voice = this.voices.find((v) => v.voiceURI === this.wanted) || this.voices[0] || null;
    this.onVoices?.(this.voices);
  }

  choose(uri) { this.wanted = uri; this.loadVoices(); }

  // Resolves 'done', 'interrupted' or 'failed' (no speech on this device).
  async say(text, { onStart } = {}) {
    this.cancel();
    if (!this.synth) return 'failed';
    const job = ++this.job;
    this.speaking = true;
    let started = false;
    for (const part of splitText(text)) {
      const begin = () => { if (!started) { started = true; onStart?.(); } };
      let ok = await this.piece(part, begin);
      if (job !== this.job) return 'interrupted';
      if (ok === 'silent') { // a network voice that hangs: continue with a built-in one
        this.voice = this.voices.find((v) => v.localService !== false) || null;
        this.synth.cancel();
        ok = await this.piece(part, begin);
      }
      if (job !== this.job) return 'interrupted';
      if (!ok && !started) break;
    }
    this.speaking = false;
    return started ? 'done' : 'failed';
  }

  piece(text, onStart) {
    return new Promise((resolve) => {
      const remote = this.voice?.localService === false;
      let begun = false;
      const u = new SpeechSynthesisUtterance(text);
      this.utterance = u; // keep a reference: Safari drops events of collected utterances
      u.lang = 'ru-RU';
      if (this.voice) u.voice = this.voice;
      u.rate = this.rate;
      let settled = false;
      const finish = (ok) => { if (settled) return; settled = true; clearTimeout(noStart); clearTimeout(limit); this.settle = null; resolve(ok); };
      const noStart = setTimeout(() => { if (!this.synth.speaking) finish(false); else if (remote && !begun) finish('silent'); }, 3000);
      const limit = setTimeout(() => finish(true), 4000 + (text.length * 130) / this.rate);
      this.settle = () => finish(false);
      u.onstart = () => { begun = true; onStart(); };
      u.onend = () => finish(true);
      u.onerror = () => finish(remote && !begun ? 'silent' : false);
      this.synth.speak(u);
      if (this.synth.paused) this.synth.resume();
    });
  }

  cancel() {
    this.job++;
    this.speaking = false;
    if (this.synth && (this.synth.speaking || this.synth.pending)) this.synth.cancel();
    this.settle?.();
  }
}

export class Cues {
  constructor() { this.enabled = true; }
  // Must be called from a tap once, or the browser keeps audio blocked.
  unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx ||= new Ctx();
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {});
  }
  play(notes) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    let at = this.ctx.currentTime;
    for (const freq of notes) {
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(at); osc.stop(at + 0.12);
      at += 0.11;
    }
  }
  start() { this.play([620, 930]); }
  stop() { this.play([930, 620]); }
  error() { this.play([300, 220]); }
}

// Listener contract: `listen(handlers)` resolves with
//   { ok: true, alternatives: [...] } or { ok: false, error: '<code>' }
// so another engine (on-device or server) can be plugged in without touching the app.
export class BrowserListener {
  static get supported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  get needsPrimer() { return isIOS; }

  listen({ onStart, onPartial, onSpeech, onEnd } = {}) {
    this.cancel();
    return new Promise((resolve) => {
      const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Rec) { resolve({ ok: false, error: 'unsupported' }); return; }
      let rec;
      let started = false, heardSpeech = false, partial = '', settled = false, stable = 0;
      const timers = [];
      const settle = (result) => {
        if (settled) return;
        settled = true;
        timers.forEach(clearTimeout); clearTimeout(stable);
        this.finish = this.abort = null;
        if (started) onEnd?.();
        resolve({ ...result, endedAt: performance.now() });
      };
      const close = (how) => { try { rec[how](); } catch { /* already closed */ } };
      const fromPartial = (error) => (partial ? { ok: true, alternatives: [partial] } : { ok: false, error });

      try { rec = new Rec(); } catch { resolve({ ok: false, error: 'unsupported' }); return; }
      rec.lang = 'ru-RU';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 4;

      const begin = () => { if (!started && !settled) { started = true; onStart?.(); } };
      rec.onstart = begin;
      rec.onaudiostart = begin;
      rec.onspeechstart = () => { heardSpeech = true; if (!settled) onSpeech?.(); };
      rec.onresult = (e) => {
        if (settled) return;
        begin();
        heardSpeech = true;
        const results = [...e.results];
        const text = results.map((r) => r[0].transcript).join(' ').trim();
        if (text) { partial = text; onPartial?.(text); }
        const final = results.length && results.every((r) => r.isFinal) && text;
        if (final) {
          const alternatives = results.length === 1 ? [...results[0]].map((a) => a.transcript.trim()).filter(Boolean) : [text];
          settle({ ok: true, alternatives });
          close('stop');
          return;
        }
        clearTimeout(stable);
        stable = setTimeout(() => { settle(fromPartial('no-speech')); close('stop'); }, 1800);
      };
      rec.onerror = (e) => settle(e.error === 'aborted' || e.error === 'no-speech' ? fromPartial(e.error) : { ok: false, error: e.error || 'unknown' });
      rec.onend = () => settle(fromPartial('no-speech'));

      this.finish = () => { settle(fromPartial('aborted')); close('stop'); };
      this.abort = () => { settle({ ok: false, error: 'aborted' }); close('abort'); };
      timers.push(setTimeout(() => { if (!started) { settle({ ok: false, error: 'no-start' }); close('abort'); } }, 9000));
      timers.push(setTimeout(() => { if (!heardSpeech) { settle({ ok: false, error: 'silent-engine' }); close('stop'); } }, 12000));
      timers.push(setTimeout(() => { settle(fromPartial('no-speech')); close('stop'); }, 30000));
      try { rec.start(); } catch { settle({ ok: false, error: 'no-start' }); }
    });
  }

  cancel() { this.abort?.(); }
}
