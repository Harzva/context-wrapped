// "Afterglow" — an original 16-bar instrumental for Context Wrapped.
// All voices and effects are synthesized locally, only on request.
(() => {
  'use strict';
  const rate = 24000, quarter = 12800, bar = 4 * quarter, length = 16 * bar;
  const beatTime = quarter / rate, tau = 2 * Math.PI;
  const hz = note => 440 * 2 ** ((note - 69) / 12);

  function* compose(ctx) {
    const buffer = ctx.createBuffer(2, length, rate);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    const wetL = new Float32Array(length), wetR = new Float32Array(length);
    let seed = 769;
    const noise = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2147483648) - 1;
    const voices = new Map();
    function sound(name, seconds, waveform) {
      if (!voices.has(name)) {
        const samples = new Float32Array(Math.round(seconds * rate));
        for (let i = 0; i < samples.length; i++) {
          samples[i] = waveform(i / rate, i / samples.length) * Math.min(1, (samples.length - i) / 240);
        }
        voices.set(name, samples);
      }
      return voices.get(name);
    }

    // Damped FM chimes, a short round bass and detuned stereo chord voices.
    const glass = note => {
      const omega = tau * hz(note);
      return sound('g' + note, 1.48, t => {
        const a = omega * t;
        return Math.min(1, 350 * t) * Math.exp(-4.9 * t) *
          (Math.sin(a + 1.32 * Math.exp(-23 * t) * Math.sin(2.005 * a)) +
            .27 * Math.sin(2.001 * a) + .16 * Math.exp(-9 * t) * Math.sin(3.985 * a));
      });
    };
    const bass = note => {
      const omega = tau * hz(note);
      return sound('b' + note, .4, t => {
        const a = omega * t;
        return Math.min(1, 130 * t) * Math.exp(-6.4 * t) *
          (Math.sin(a) + .42 * Math.sin(2*a) + .24 * Math.sin(3*a) + .1 * Math.sin(4*a));
      });
    };
    const pad = (note, side) => {
      const omega = tau * hz(note) * (1 + .002 * side);
      return sound('p' + note + '/' + side, 3.1, t => {
        const a = omega * t + .21 * Math.sin(4*t + side);
        const env = (1 - Math.exp(-6*t)) * Math.exp(-.47*t - Math.max(0,t-1.85)*3.6);
        return env * (Math.sin(a) + .38 * Math.sin(2*a + .4) + .15 * Math.sin(3*a));
      });
    };
    const kick = sound('kick', .47, t => {
      const phase = tau * (48*t + 3.9*(1 - Math.exp(-37*t)));
      return Math.min(1,t*1100) * Math.exp(-9.6*t) *
        (Math.sin(phase) + .21 * Math.sin(phase*2) + .19*noise()*Math.exp(-210*t));
    });
    let last = 0;
    const snare = sound('snare', .31, t => {
      const n = noise();
      const bright = n - .8 * last;
      last = n;
      const taps = Math.exp(-32*t) + (t > .012 ? .75*Math.exp(-24*(t-.012)) : 0);
      return Math.min(1,t*700) * (.6 * bright * taps + .62 * Math.sin(tau*191*t)*Math.exp(-26*t));
    });
    const hat = sound('hat', .19, t => {
      const n = noise(), delta = n - last;
      last = n;
      return delta * Math.exp(-38*t);
    });

    function place(stamp, samples, level, pan = 0, send = 0) {
      const start = Math.round(stamp);
      const l = level * Math.sqrt(1 - pan), r = level * Math.sqrt(1 + pan);
      for (let i = 0; i < samples.length; i++) {
        const p = (start + i) % length; // carry sustained notes through the loop boundary
        left[p] += l * samples[i];
        right[p] += r * samples[i];
        wetL[p] += send * l * samples[i];
        wetR[p] += send * r * samples[i];
      }
    }

    // C#m9, Amaj9, Emaj9, B6/9, with a second eight-bar answer.
    const chords = [
      [37,52,56,59,63], [33,52,56,59,61], [40,51,54,56,59],
      [35,51,54,56,61], [30,52,56,57,61], [32,51,56,59,64]
    ];
    const progression = [0,1,2,3,0,1,5,3,4,1,0,3,4,1,2,3];
    const phrases = [
      [2,4,3,2,1,3,4,2], [1,3,4,2,3,1,2,4],
      [2,1,3,4,3,2,1,2], [4,3,2,1,0,2,3,1]
    ];
    const lead = [
      [76,0,75,0,71,0,0,73], [0,71,0,68,0,0,0,0],
      [71,0,0,78,0,76,0,75], [0,0,71,0,68,0,0,0]
    ];
    for (const [m,idx] of progression.entries()) {
      const chord = chords[idx], start = m * bar;
      const at = step => start + step * quarter / 4 + (step % 2 ? 156 : 0);
      const quiet = m === 8 || m === 9;
      for (let v = 1; v <= 4; v++) {
        for (const side of [-1,1]) place(start, pad(chord[v],side), .029, side * .85, .16);
        yield;
      }
      const phrase = phrases[m % 4];
      for (let i = 0; i < 8; i++) {
        const key = phrase[i];
        if (key && !(quiet && i % 2)) {
          const step = 2 * i + (i === 3 || (m % 2 && i === 6) ? 1 : 0);
          place(at(step), glass(chord[key] + 12), [.088,.05,.064,.046][i%4], i%2 ? .33 : -.33, .56);
        }
        const pitch = lead[m % 4][i];
        if (pitch && m >= 4 && m < 12) place(at(i*2), glass(pitch+7), .047, .07, .75);
      }
      if (!quiet) {
        for (const step of (m === 15 ? [0,6,10] : [0,4,8,12])) place(at(step),kick,.34);
        for (const step of [4,12]) place(at(step),snare,.127,0,.12);
        for (const step of [2,6,10,14]) place(at(step),hat,.054,step%8===2 ? -.42 : .42,.15);
        if (m%4 === 3) for (const step of [11,13,15]) place(at(step),hat,.026,-.25,.22);
      }
      for (const step of (quiet ? [0,8] : [1,6,9,12,14])) {
        const pitch = chord[0] + (step === 12 ? 12 : step === 14 && m%2 ? 7 : 0);
        place(at(step), bass(pitch), step === 12 ? .075 : .19);
      }
      yield;
    }

    // Cross-channel dotted eighth echoes, then a gentle beat-synced duck and soft clip.
    for (const [delay, level] of [[.75,.55],[1.5,.31],[2.25,.17],[3,.09]]) {
      const offset = delay * quarter;
      for (let i = 0; i < length; i++) {
        const j = (i + offset) % length;
        left[j] += wetR[i] * level;
        right[j] += wetL[i] * level * .9;
      }
      yield;
    }
    for (let i = 0; i < length; i++) {
      const gain = 1.32 - .29 * Math.exp(-8 * (i % quarter) / quarter);
      left[i] = .85 * Math.tanh(left[i] * gain);
      right[i] = .85 * Math.tanh(right[i] * gain);
      if (!(i % 65536)) yield;
    }
    return buffer;
  }

  function render(ctx) {
    const score = compose(ctx);
    let part;
    do { part = score.next(); } while (!part.done);
    return startTrack(ctx, part.value, false);
  }

  async function renderAsync(ctx,signal) {
    const score = compose(ctx);
    let start = performance.now();
    while (true) {
      signal.throwIfAborted();
      const part = score.next();
      if (part.done) return startTrack(ctx, part.value, false);
      if (performance.now()-start >= 12) {
        await new Promise(resolve=>setTimeout(resolve,0));
        start = performance.now();
      }
    }
  }

  function startTrack(ctx, buffer, live) {
    const source = ctx.createBufferSource(), level = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(level);
    let analyser = null;
    if (live && typeof ctx.createAnalyser === 'function') {
      try {
        const node = ctx.createAnalyser();
        node.fftSize = 256;
        node.smoothingTimeConstant = 0.78;
        node.minDecibels = -88;
        node.maxDecibels = -18;
        if (typeof node.connect === 'function') {
          level.connect(node);
          node.connect(ctx.destination);
        } else {
          level.connect(ctx.destination);
          level.connect(node);
        }
        analyser = node;
      } catch {
        analyser = null;
        try { level.disconnect(); } catch {}
        level.connect(ctx.destination);
      }
    } else {
      level.connect(ctx.destination);
    }
    const start = ctx.currentTime;
    if (live) {
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(1, start + .07);
    }
    source.start(start);
    return { source, level, analyser, start };
  }

  function create() {
    let audio, track, playing = false, cleanup, pending, generation = 0;
    let rawBins = new Uint8Array(128);
    const defaultBins = new Float32Array(64);
    const energyBins = new Float32Array(64);
    function release() {
      generation++;
      clearTimeout(cleanup);
      if (audio) {
        track?.source.stop();
        track?.source.disconnect();
        track?.level.disconnect();
        track?.analyser?.disconnect?.();
        audio.close().catch(() => {});
      }
      rawBins.fill(0);
      defaultBins.fill(0);
      energyBins.fill(0);
      audio = track = pending = null;
      playing = false;
    }
    function play(options = {}) {
      if (!playing || (!options.auto && audio?.state !== 'running')) pending = start(++generation, options);
      return pending;
    }
    async function start(id, options = {}) {
      clearTimeout(cleanup);
      const { auto = false, onReady } = options;
      const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Ctor) {
        if (auto) return false;
        throw new Error('unsupported');
      }
      const ctx = audio ||= new Ctor();
      playing = true;
      // Unlock synchronously from the click or gesture. Resume preserves the previous beat.
      try {
        if (ctx.state !== 'running') {
          const resumed = ctx.resume();
          if (auto) {
            await Promise.race([
              resumed.catch(() => {}),
              new Promise(resolve => setTimeout(resolve, 160))
            ]);
            if (!playing || id !== generation) return false;
            if (ctx.state !== 'running') {
              release();
              return false;
            }
          } else {
            await resumed;
          }
        }
        if (!playing || id !== generation) return false;
        onReady?.();
        if (!track) {
          // Keep the page responsive while building the first loop on slower devices.
          const score = compose(ctx);
          let slice = performance.now();
          while (playing && id === generation) {
            const part = score.next();
            if (part.done) {
              track = startTrack(ctx, part.value, true);
              break;
            }
            if (performance.now() - slice > 9) {
              await new Promise(resolve => setTimeout(resolve, 0));
              slice = performance.now();
            }
          }
        } else {
          track.level.gain.cancelScheduledValues(ctx.currentTime);
          track.level.gain.setTargetAtTime(1, ctx.currentTime, .025);
        }
        return playing && id === generation && ctx.state === 'running';
      } catch (error) {
        if (id !== generation) return false;
        release();
        if (auto) return false;
        throw error;
      }
    }
    function stop() {
      playing = false;
      if (!track || audio?.state !== 'running') return release();
      const { gain } = track.level;
      const now = audio.currentTime;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, .018);
      clearTimeout(cleanup);
      cleanup = setTimeout(release, 140);
    }
    function pause() {
      if (!playing) return;
      playing = false;
      return audio?.suspend().catch(() => {});
    }
    function beat() {
      if (!playing || !track || audio.state !== 'running') return 0;
      const elapsed = Math.max(0, audio.currentTime - track.start);
      return Math.exp(-6 * ((elapsed / beatTime) % 1));
    }
    function spectrum(out) {
      const target = out && typeof out.length === 'number' ? out : defaultBins;
      if (!playing || !track?.analyser || audio?.state !== 'running' || typeof track.analyser.getByteFrequencyData !== 'function') {
        for (let i = 0; i < target.length; i++) target[i] = 0;
        return target;
      }
      const binCount = Math.max(1, Number(track.analyser.frequencyBinCount) || 128);
      if (rawBins.length !== binCount) rawBins = new Uint8Array(binCount);
      try {
        track.analyser.getByteFrequencyData(rawBins);
      } catch {
        for (let i = 0; i < target.length; i++) target[i] = 0;
        return target;
      }
      for (let i = 0; i < target.length; i++) {
        const src = i + 1;
        const v = src < rawBins.length ? rawBins[src] / 255 : 0;
        target[i] = v > 1 ? 1 : v < 0 ? 0 : v;
      }
      return target;
    }
    function energy() {
      if (!playing || !track?.analyser || audio?.state !== 'running') return 0;
      const bins = spectrum(energyBins);
      let bassSum = 0, midSum = 0, highSum = 0;
      for (let i = 0; i < 8; i++) bassSum += bins[i];
      for (let i = 8; i < 28; i++) midSum += bins[i];
      for (let i = 28; i < 64; i++) highSum += bins[i];
      const weighted = (bassSum / 8) * .55 + (midSum / 20) * .35 + (highSum / 36) * .10;
      return weighted > 1 ? 1 : weighted < 0 ? 0 : weighted;
    }
    return { play, stop, pause, beat, spectrum, energy, dispose: release };
  }
  globalThis.WrappedScore = Object.freeze({ create, render, renderAsync });
})();
