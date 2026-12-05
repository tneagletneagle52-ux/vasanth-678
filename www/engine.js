/* Audio engine. Runs in the page's own world so it can wrap getUserMedia. */
(() => {
  'use strict';
  if (window.__vsEngine || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  window.__vsEngine = true;

  let S = null;               /* settings, sent by the panel */
  let ctx = null;
  const chains = new Set();
  let test = null;
  let music = { buffer: null, node: null, bus: null };
  let sfx = null;
  const nativeGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const send = (type, data) => window.postMessage({ vs: 'engine', type, data }, '*');
  const db = (v) => Math.pow(10, v / 20);

  function context() {
    if (!ctx || ctx.state === 'closed') {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      music.bus = null;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!music.bus) {
      music.bus = ctx.createGain();
      sfx = { bus: ctx.createGain(), monitor: ctx.createGain() };
      sfx.bus.connect(sfx.monitor);
      sfx.monitor.connect(ctx.destination);
    }
    return ctx;
  }

  const node = (type, props) => {
    const n = type;
    for (const k in props) {
      if (n[k] instanceof AudioParam) n[k].value = props[k]; else n[k] = props[k];
    }
    return n;
  };
  const gain = (v) => node(ctx.createGain(), { gain: v });
  const filter = (type, frequency, g = 0, Q = 1) => node(ctx.createBiquadFilter(), { type, frequency, gain: g, Q });
  const wire = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); };

  function curve(amount) {
    const c = new Float32Array(1024);
    for (let i = 0; i < c.length; i++) {
      const x = (i / (c.length - 1)) * 2 - 1;
      c[i] = amount ? ((1 + amount) * x) / (1 + amount * Math.abs(x)) : x;
    }
    return c;
  }
  const shaper = (amount) => node(ctx.createWaveShaper(), { curve: curve(amount), oversample: '2x' });

  function impulse(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  }

  /* Two crossfaded read heads sweeping a short delay line. */
  function pitchShifter() {
    const p = ctx.createScriptProcessor(1024, 1, 1);
    const SIZE = 16384, WIN = 2048, buf = new Float32Array(SIZE);
    let w = 0, phase = 0;
    p.ratio = 1;
    const read = (delay) => {
      const pos = (w - delay + SIZE) % SIZE, i = Math.floor(pos), f = pos - i;
      return buf[i] * (1 - f) + buf[(i + 1) % SIZE] * f;
    };
    p.onaudioprocess = (e) => {
      const inp = e.inputBuffer.getChannelData(0), out = e.outputBuffer.getChannelData(0);
      for (let i = 0; i < inp.length; i++) {
        buf[w] = inp[i];
        if (p.ratio === 1) out[i] = inp[i];
        else {
          phase = (phase + (1 - p.ratio) / WIN + 1) % 1;
          const other = (phase + 0.5) % 1;
          out[i] = read(phase * WIN + 2) * Math.sin(Math.PI * phase) ** 2 +
                   read(other * WIN + 2) * Math.sin(Math.PI * other) ** 2;
        }
        w = (w + 1) % SIZE;
      }
    };
    return p;
  }

  function gateNode() {
    const p = ctx.createScriptProcessor(512, 1, 1);
    let env = 0, g = 1;
    p.threshold = 0;
    p.onaudioprocess = (e) => {
      const inp = e.inputBuffer.getChannelData(0), out = e.outputBuffer.getChannelData(0);
      for (let i = 0; i < inp.length; i++) {
        env = Math.max(Math.abs(inp[i]), env * 0.999);
        const target = !p.threshold || env > p.threshold ? 1 : 0.03;
        g += (target - g) * (target > g ? 0.02 : 0.002);
        out[i] = inp[i] * g;
      }
    };
    return p;
  }

  function buildEffect(id) {
    const input = gain(1), output = gain(1), sources = [];
    const lfo = (freq, depth, param) => {
      const o = node(ctx.createOscillator(), { frequency: freq }), d = gain(depth);
      wire(o, d); d.connect(param); o.start(); sources.push(o);
    };
    const series = (...n) => wire(input, ...n, output);
    const modDelay = (time, rate, depth, fb) => {
      const d = node(ctx.createDelay(0.1), { delayTime: time });
      lfo(rate, depth, d.delayTime);
      input.connect(output); wire(input, d, gain(0.6), output);
      if (fb) { const f = gain(fb); wire(d, f, d); }
    };
    switch (id) {
      case 'robot': { const r = gain(0); lfo(75, 1, r.gain); series(r); break; }
      case 'alien': { const r = gain(0.5); lfo(35, 0.5, r.gain); series(r); break; }
      case 'tremolo': { const t = gain(0.6); lfo(6, 0.4, t.gain); series(t); break; }
      case 'megaphone': series(filter('highpass', 700), filter('lowpass', 3500), shaper(12), gain(0.9)); break;
      case 'telephone': series(filter('highpass', 500), filter('lowpass', 3000), shaper(4)); break;
      case 'radio': series(filter('highpass', 800), filter('lowpass', 2800), shaper(8), gain(1.3)); break;
      case 'deep': series(filter('lowpass', 3000), filter('lowshelf', 200, 9), filter('highshelf', 4000, -8)); break;
      case 'distort': series(shaper(30), gain(0.5)); break;
      case 'growl': series(shaper(80), filter('highpass', 100), gain(0.55)); break;
      case 'whisper': series(filter('highpass', 900), filter('highshelf', 4000, 6), gain(0.7)); break;
      case 'underwater': series(filter('lowpass', 600), filter('lowpass', 600), gain(1.4)); break;
      case 'chorus': modDelay(0.025, 1.5, 0.008, 0); break;
      case 'flanger': modDelay(0.005, 0.5, 0.003, 0.5); break;
      case 'bitcrush': {
        const c = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) c[i] = Math.round(((i / 1023) * 2 - 1) * 8) / 8;
        series(node(ctx.createWaveShaper(), { curve: c })); break;
      }
      case 'cave': {
        input.connect(output);
        wire(input, node(ctx.createConvolver(), { buffer: impulse(2) }), gain(0.8), output); break;
      }
      case 'vocalizer': {
        for (const f of [700, 1220, 2600]) wire(input, filter('bandpass', f, 0, 4), output);
        input.connect(output); break;
      }
      default: input.connect(output);
    }
    return { input, output, dispose() { sources.forEach((o) => o.stop()); input.disconnect(); output.disconnect(); } };
  }

  function buildChain(raw) {
    context();
    const c = { raw, effectId: null, fx: null, revSec: 0, autoValue: 1 };
    c.src = ctx.createMediaStreamSource(new MediaStream(raw.getAudioTracks()));
    c.inMeter = node(ctx.createAnalyser(), { fftSize: 1024 });
    c.gate = gateNode();
    c.pre = gain(1);
    c.eq = [60, 90, 150, 350, 800, 2000, 4000, 7000, 10000, 16000].map((f, i) =>
      filter(i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking', f, 0, 1.1));
    c.clarity = filter('peaking', 3000, 0, 1);
    c.pitch = pitchShifter();
    c.fxIn = gain(1); c.fxOut = gain(1);
    c.drive = shaper(0);
    c.echoSum = gain(1);
    c.delay = ctx.createDelay(8); c.fb = gain(0); c.echoWet = gain(0);
    c.revSum = gain(1);
    c.conv = ctx.createConvolver(); c.revWet = gain(0);
    c.comp = ctx.createDynamicsCompressor();
    c.boost = gain(1);
    c.mix = gain(1);
    c.limiter = ctx.createDynamicsCompressor();
    node(c.limiter, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
    c.ceiling = node(ctx.createWaveShaper(), { curve: new Float32Array([-0.98, 0, 0.98]) });
    c.outMeter = node(ctx.createAnalyser(), { fftSize: 1024 });
    c.dest = ctx.createMediaStreamDestination();

    c.src.connect(c.inMeter);
    wire(c.src, c.gate, c.pre, ...c.eq, c.clarity, c.pitch, c.fxIn);
    wire(c.fxOut, c.drive, c.echoSum, c.revSum, c.comp, c.boost, c.mix, c.limiter, c.ceiling, c.outMeter, c.dest);
    wire(c.drive, c.delay, c.echoWet, c.revSum);
    wire(c.delay, c.fb, c.delay);
    wire(c.echoSum, c.conv, c.revWet, c.comp);
    music.bus.connect(c.mix);
    sfx.bus.connect(c.mix);
    apply(c);
    return c;
  }

  function apply(c) {
    if (!S) { c.fxIn.connect(c.fxOut); c.effectId = 'direct'; return; }
    const on = S.enabled, t = ctx.currentTime;
    const set = (p, v) => p.setTargetAtTime(v, t, 0.03);
    const thr = !on ? 0 : S.noiseCancel ? db(-38) : S.gate ? db(S.gateDb) : 0;
    c.gate.threshold = thr;
    set(c.pre.gain, on ? S.preAmp : 1);
    c.eq.forEach((f, i) => set(f.gain, on ? S.eq[i] : 0));
    set(c.clarity.gain, on && S.clarity ? 5 : 0);
    c.pitch.ratio = on ? Math.pow(2, S.pitch / 12) : 1;

    const id = on ? S.effect : 'none';
    if (id !== c.effectId) {
      c.fxIn.disconnect();
      if (c.fx) c.fx.dispose();
      c.fx = buildEffect(id);
      c.fxIn.connect(c.fx.input); c.fx.output.connect(c.fxOut);
      c.effectId = id;
    }
    c.drive.curve = curve(on ? S.drive : 0);

    set(c.delay.delayTime, Math.max(0.02, S.echoMs / 1000));
    set(c.fb.gain, on && S.echo ? S.echoFb / 100 : 0);
    set(c.echoWet.gain, on && S.echo ? S.echoMix / 100 : 0);
    if (S.revSec !== c.revSec) { c.conv.buffer = impulse(S.revSec); c.revSec = S.revSec; }
    set(c.revWet.gain, on && S.reverb ? S.revMix / 100 : 0);

    const comp = on && S.comp;
    set(c.comp.threshold, comp ? S.compDb : 0);
    set(c.comp.ratio, comp ? S.compRatio : 1);
    if (!(on && S.autoGain)) set(c.boost.gain, on ? S.boost : 1);
    set(music.bus.gain, S.musicVol / 100);
  }

  function applyAll() {
    chains.forEach(apply); if (test) apply(test); sfxLevels();
    if (S && !S.sfxLoop) playing.forEach((v) => { if (v.loop) { v.loop = false; v.n.loop = false; } });
  }

  function dispose(c) {
    if (c.disposed) return;
    c.disposed = true;
    c.raw.getTracks().filter((t) => t.kind === 'audio').forEach((t) => t.stop());
    c.gate.onaudioprocess = null; c.pitch.onaudioprocess = null;
    if (c.fx) c.fx.dispose();
    try { music.bus.disconnect(c.mix); sfx.bus.disconnect(c.mix); } catch (_) {}
    [c.src, c.gate, c.pitch, c.ceiling].forEach((n) => n.disconnect());
    chains.delete(c);
  }

  navigator.mediaDevices.getUserMedia = async function (constraints) {
    if (!constraints || !constraints.audio) return nativeGUM(constraints);
    const audio = Object.assign({}, typeof constraints.audio === 'object' ? constraints.audio : {},
      { autoGainControl: false });
    const raw = await nativeGUM(Object.assign({}, constraints, { audio }));
    try {
      const c = buildChain(raw);
      chains.add(c);
      const track = c.dest.stream.getAudioTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); dispose(c); };
      raw.getAudioTracks()[0].addEventListener('ended', () => dispose(c));
      return new MediaStream([track, ...raw.getVideoTracks()]);
    } catch (err) {
      console.warn('[VASANTH] could not process mic, using it unchanged', err);
      return raw;
    }
  };

  function stopTest() {
    if (!test) return;
    test.monitor.disconnect();
    dispose(test);
    test = null;
  }

  async function startTest() {
    stopTest();
    try {
      const c = buildChain(await nativeGUM({ audio: { autoGainControl: false } }));
      c.monitor = gain(0.5);
      wire(c.outMeter, c.monitor, ctx.destination);
      test = c;
    } catch (_) { send('error', 'Microphone permission denied'); }
  }

  /* Soundboard: built-in sounds are generated here, so no audio files are needed. */
  const TAU = Math.PI * 2;
  const noise = () => Math.random() * 2 - 1;
  const square = (p) => (Math.sin(p) > 0 ? 1 : -1);
  const saw = (cycles) => 2 * (cycles % 1) - 1;
  const SYNTH = {
    'Beep': [0.35, (t) => Math.sin(TAU * 1000 * t)],
    'Air Horn': [1.2, (t) => (saw(415 * t) + saw(523 * t) + saw(622 * t)) / 3],
    'Laser': [0.5, (t) => square(TAU * (1800 * t - 1600 * t * t)) * (1 - t / 0.5)],
    'Coin': [0.5, (t) => square(TAU * (t < 0.08 ? 988 : 1319) * t) * Math.exp(-4 * t) * 0.7],
    'Drum Roll': [1.6, (t) => noise() * Math.exp(-30 * (t % 0.05)) * (0.3 + t / 2.3)],
    'Applause': [2.2, (t) => noise() * (Math.random() < 0.15 ? 1 : 0.12) * Math.sin(Math.PI * t / 2.2)],
    'Boing': [0.8, (t) => Math.sin(TAU * 220 * t + 12 * Math.sin(TAU * 11 * t)) * Math.exp(-3 * t)],
    'Buzzer': [0.8, (t) => (square(TAU * 110 * t) + square(TAU * 117 * t)) * 0.4],
    'Siren': [2, (t) => Math.sin(TAU * 800 * t - 300 * Math.cos(TAU * t)) * 0.8],
    'Ding': [1.4, (t) => (Math.sin(TAU * 1047 * t) + 0.5 * Math.sin(TAU * 2093 * t)) * Math.exp(-3 * t) * 0.6],
    'Explosion': [1.8, (t, m) => { m.v += (noise() - m.v) * 0.04; return m.v * 5 * Math.exp(-2.5 * t); }],
    'Sad Horn': [1.8, (t) => saw([311, 294, 277, 262][Math.min(3, Math.floor(t / 0.35))] * t) * 0.6],
    /* Two-tone hi-lo horn. Each half-second holds a whole number of cycles, so it loops without a click. */
    'Police Horn': [1, (t) => {
      const f = t < 0.5 ? 580 : 440, tt = t % 0.5;
      return (saw(f * tt) * 0.5 + square(TAU * f * tt) * 0.3 + Math.sin(TAU * 2 * f * tt) * 0.2) * 0.9;
    }],
    /* Slow rising and falling wail. Three seconds is a whole number of sweeps, so it loops cleanly. */
    'Police Wail': [3, (t) => Math.sin(TAU * (1000 * t - (400 * 3 / TAU) * Math.cos(TAU * t / 3))) * 0.8]
  };
  const sounds = new Map();
  const playing = new Set();   /* voices: { n, g, name, loop } */
  const sendActive = () => send('active', [...new Set([...playing].map((v) => v.name))]);
  function stopVoice(v) {
    try { v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.015); v.n.stop(ctx.currentTime + 0.08); } catch (_) {}
  }

  function sfxLevels() {
    if (!sfx) return;
    const vol = S ? S.sfxVol / 100 : 0.6;
    sfx.bus.gain.value = vol;
    sfx.monitor.gain.value = !test && (!S || S.sfxHear) ? 0.35 : 0;
  }

  function synth(name, loop) {
    const [seconds, fn] = SYNTH[name], rate = ctx.sampleRate;
    const b = ctx.createBuffer(1, Math.floor(seconds * rate), rate), d = b.getChannelData(0), memory = { v: 0 };
    for (let i = 0; i < d.length; i++) {
      const edge = loop ? 1 : Math.min(1, i / (rate * 0.005), (d.length - i) / (rate * 0.03));
      d[i] = Math.max(-1, Math.min(1, fn(i / rate, memory))) * edge * 0.7;
    }
    return b;
  }

  async function soundCommand({ cmd, name, buffer }) {
    if (cmd === 'stop') { playing.forEach(stopVoice); return; }
    context();
    if (cmd === 'add') {
      try { sounds.set(name, await ctx.decodeAudioData(buffer)); send('added', name); }
      catch (_) { send('error', 'Could not read ' + name); }
      return;
    }
    const loop = !!(S && S.sfxLoop);
    /* In loop mode, pressing a pad that is already looping stops it. */
    if (loop) {
      const running = [...playing].filter((v) => v.name === name && v.loop);
      if (running.length) { running.forEach(stopVoice); return; }
    }
    const key = loop && SYNTH[name] ? name + ' (loop)' : name;
    if (!sounds.has(key) && SYNTH[name]) sounds.set(key, synth(name, loop));
    if (!sounds.has(key)) return send('error', 'Add that sound again');
    const n = node(ctx.createBufferSource(), { buffer: sounds.get(key), loop });
    const g = gain(1), v = { n, g, name, loop };
    sfxLevels();
    wire(n, g, sfx.bus);
    n.onended = () => { playing.delete(v); n.disconnect(); g.disconnect(); sendActive(); };
    playing.add(v);
    n.start();
    sendActive();
  }

  function stopMusic() {
    if (music.node) { try { music.node.stop(); } catch (_) {} music.node.disconnect(); music.node = null; }
  }

  async function musicCommand(cmd, data) {
    context();
    if (cmd === 'stop') return stopMusic();
    if (cmd === 'load') {
      stopMusic();
      try { music.buffer = await ctx.decodeAudioData(data); }
      catch (_) { return send('error', 'Could not read that audio file'); }
    }
    if (!music.buffer) return send('error', 'Choose an audio file first');
    stopMusic();
    music.node = node(ctx.createBufferSource(), { buffer: music.buffer, loop: true });
    music.node.connect(music.bus);
    music.node.start();
  }

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.vs !== 'panel') return;
    if (m.type === 'settings') { S = m.data; if (ctx) applyAll(); }
    else if (m.type === 'test') m.data ? startTest() : stopTest();
    else if (m.type === 'music') musicCommand(m.data.cmd, m.data.buffer);
    else if (m.type === 'sound') soundCommand(m.data);
  });

  const level = (a) => {
    const d = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(d);
    let sum = 0;
    for (const v of d) sum += v * v;
    return Math.sqrt(sum / d.length);
  };

  setInterval(() => {
    const c = test || [...chains].pop();
    if (!c) return send('status', { live: false, test: false, level: 0 });
    if (S && S.enabled && S.autoGain) {
      const input = level(c.inMeter);
      if (input > 0.01) {
        const want = Math.min(60, Math.max(1, 0.2 / input));
        c.autoValue += (want - c.autoValue) * 0.1;
        c.boost.gain.setTargetAtTime(c.autoValue, ctx.currentTime, 0.1);
      }
    }
    send('status', { live: chains.size > 0, test: !!test, level: level(c.outMeter) });
  }, 100);

  send('ready');
})();
