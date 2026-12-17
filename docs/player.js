// Artwork and sound have independent controls. Music starts automatically when
// permitted, or unlocks on the first interaction until explicitly muted.
(() => {
  'use strict';
  const motion = document.querySelector('#motion-toggle');
  const music = document.querySelector('#music-toggle');
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const unlockEvents = ['pointerup', 'click', 'touchend', 'keydown'];
  let moving = !mq.matches, audible = false, inView = true;
  let wantMusic = new URLSearchParams(location.search).get('music') !== '0';
  let armed = false, autoBusy = false;
  let score, audioSequence = 0, frame = 0, previous = null, time = 0, beat = 0;
  let drawFrame, resize, visibility, activeBars = null, currentLayer = null;
  const specBuf = new Float32Array(64);
  const zeroBuf = new Float32Array(64);
  const bandBuf = { bass: 0, mid: 0, high: 0, punch: 0, energy: 0 };
  let audioEnergy = 0, audioBass = 0, audioPunch = 0, activeBins = 0;
  function sampleAudio() {
    if (audible && score) {
      if (typeof score.spectrum === 'function') score.spectrum(specBuf);
      else specBuf.fill(0);
      if (typeof score.bands === 'function') {
        score.bands(bandBuf);
        audioEnergy = bandBuf.energy || 0;
        audioBass = bandBuf.bass || 0;
        audioPunch = bandBuf.punch || 0;
      } else {
        audioEnergy = typeof score.energy === 'function' ? (score.energy() || 0) : 0;
        audioBass = audioEnergy;
        audioPunch = audioEnergy;
      }
      let count = 0;
      for (let i = 0; i < specBuf.length; i++) {
        if (specBuf[i] > 0.02) count++;
      }
      activeBins = count;
    } else {
      specBuf.fill(0);
      bandBuf.bass = bandBuf.mid = bandBuf.high = bandBuf.punch = bandBuf.energy = 0;
      audioEnergy = 0;
      audioBass = 0;
      audioPunch = 0;
      activeBins = 0;
    }
  }
  function audioState() {
    if (audible && score) sampleAudio();
    else {
      specBuf.fill(0);
      bandBuf.bass = bandBuf.mid = bandBuf.high = bandBuf.punch = bandBuf.energy = 0;
      audioEnergy = 0;
      audioBass = 0;
      audioPunch = 0;
      activeBins = 0;
    }
    return Object.freeze({
      audible,
      moving,
      energy: Number(audioEnergy.toFixed(4)),
      bass: Number(audioBass.toFixed(4)),
      beat: Number(beat.toFixed(4)),
      activeBins
    });
  }
  function buttons() {
    motion.setAttribute('aria-pressed', String(moving));
    motion.querySelector('span').textContent = moving ? '暂停动画' : '播放动画';
    music.setAttribute('aria-pressed', String(audible));
    music.querySelector('span').textContent = audible ? '关闭音乐' : '开启音乐';
    document.body.classList.toggle('music-on', audible);
  }
  function update(now) {
    frame = 0;
    if (document.getElementById('chapter-dialog')?.open || !moving || !inView || document.hidden || !drawFrame) return;
    const interval = audible && moving ? 14 : 1000 / 32;
    if (previous === null || now - previous >= interval) {
      const dt = previous === null ? 0 : Math.min((now - previous) / 1000, .09);
      previous = now;
      sampleAudio();
      const rawBeat = audible ? score?.beat() || 0 : 0;
      const pulse = audible ? Math.min(1, Math.max(rawBeat, audioPunch * .85)) : 0;
      const rate = pulse > beat ? 26 : 9;
      beat += (pulse - beat) * (1 - Math.exp(-dt * rate));
      time += dt * (1 + .65 * beat);
      drawFrame(dt);
    }
    frame = requestAnimationFrame(update);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    if (moving && inView && !document.hidden && drawFrame) frame = requestAnimationFrame(update);
  }
  function mount(host, trace, theme, bars) {
    resize?.disconnect();
    visibility?.disconnect();
    currentLayer?.remove();
    const layer = document.createElement('canvas');
    layer.setAttribute('aria-hidden', 'true');
    const ctx = layer.getContext('2d');
    if (!ctx) return;
    currentLayer = layer;
    activeBars = typeof bars === 'function' ? bars : null;
    const point = (x,y,start) => {
      if (start) { ctx.beginPath(); ctx.moveTo(x,y); }
      else ctx.lineTo(x,y);
    };
    const end = color => {
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    host.append(layer);
    drawFrame = (dt = 0) => {
      const live = audible && moving;
      WrappedThemes.paint(ctx, theme, 900, 680, time, 0, live ? Math.max(beat, audioEnergy * .65) : 0);
      trace(time, live ? beat : 0, point, end);
      if (activeBars) {
        activeBars(ctx, dt, live, live ? specBuf : zeroBuf, live ? audioEnergy : 0, live ? beat : 0);
      }
    };
    function fit() {
      const scale = Math.min(devicePixelRatio || 1, 2);
      const box = host.getBoundingClientRect();
      layer.width = Math.max(1, Math.round(box.width*scale));
      layer.height = Math.max(1, Math.round(box.height*scale));
      ctx.setTransform(layer.width/900,0,0,layer.height/680,0,0);
      ctx.lineWidth = 1.45;
      ctx.lineJoin = 'round';
      drawFrame(0);
    }
    fit();
    const still = host.querySelector('.still-rings');
    if (still) still.style.display = 'none';
    if (activeBars) {
      const outer = host.querySelector('.outer-bars');
      if (outer) outer.style.display = 'none';
    }
    resize = new ResizeObserver(fit);
    resize.observe(host);
    visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; refresh(); });
    visibility.observe(host);
    refresh();
  }
  function disarm() {
    if (!armed) return;
    armed = false;
    for (const type of unlockEvents) window.removeEventListener(type, onUnlock, true);
  }
  function arm() {
    if (armed || !wantMusic || audible) return;
    armed = true;
    for (const type of unlockEvents) window.addEventListener(type, onUnlock, { capture: true, passive: true });
  }
  function onUnlock(event) {
    if (!wantMusic || audible || autoBusy || document.hidden) return;
    if (event.type === 'keydown' && (event.metaKey || event.ctrlKey || event.altKey)) return;
    if (event.target?.closest?.('#music-toggle, #chapter-music')) return;
    autoStart();
  }
  async function autoStart() {
    if (!wantMusic || audible || autoBusy || document.hidden) return;
    autoBusy = true;
    const revision = ++audioSequence;
    try {
      score ||= window.WrappedScore.create();
      const ok = await score.play({
        auto: true,
        onReady: () => {
          if (revision !== audioSequence || !wantMusic) return;
          audible = true;
          disarm();
          buttons();
        }
      });
      if (revision !== audioSequence) return;
      if (ok && wantMusic) {
        if (!audible) { audible = true; disarm(); buttons(); }
        if (document.hidden) score.pause();
      } else {
        audible = false;
        buttons();
        if (wantMusic) arm();
      }
    } catch {
      if (revision !== audioSequence) return;
      audible = false;
      buttons();
      if (wantMusic) arm();
    } finally {
      autoBusy = false;
    }
  }
  async function startAudio() {
    const revision = ++audioSequence;
    try {
      score ||= window.WrappedScore.create();
      await score.play();
      if (revision !== audioSequence) return;
      if (document.hidden) score.pause();
    } catch {
      if (revision !== audioSequence) return;
      score?.dispose();
      score = undefined;
      audible = false;
      wantMusic = false;
      buttons();
      window.toast('音乐未能播放，请检查浏览器的声音设置后重试。');
    }
  }
  function silence() {
    wantMusic = false;
    disarm();
    audioSequence++;
    audible = false;
    specBuf.fill(0);
    bandBuf.bass = bandBuf.mid = bandBuf.high = bandBuf.punch = bandBuf.energy = 0;
    audioEnergy = 0;
    audioBass = 0;
    audioPunch = 0;
    activeBins = 0;
    score?.stop();
    buttons();
    if (!moving) {
      activeBars?.reset?.();
      drawFrame?.(0);
    }
  }
  music.addEventListener('click', () => {
    disarm();
    audible = !audible;
    wantMusic = audible;
    buttons();
    if (audible) startAudio();
    else {
      audioSequence++;
      specBuf.fill(0);
      bandBuf.bass = bandBuf.mid = bandBuf.high = bandBuf.punch = bandBuf.energy = 0;
      audioEnergy = 0;
      audioBass = 0;
      audioPunch = 0;
      activeBins = 0;
      score?.stop();
      if (!moving) {
        activeBars?.reset?.();
        drawFrame?.(0);
      }
    }
  });
  motion.addEventListener('click', () => {
    moving = !moving;
    buttons();
    if (!moving) {
      beat = 0;
      activeBars?.reset?.();
      drawFrame?.(0);
    }
    refresh();
  });
  mq.addEventListener('change', () => {
    moving = !mq.matches;
    buttons();
    if (!moving) {
      beat = 0;
      activeBars?.reset?.();
      drawFrame?.(0);
    }
    refresh();
  });
  document.addEventListener('visibilitychange', () => {
    refresh();
    if (document.hidden) {
      if (audible) score?.pause();
      return;
    }
    if (audible) startAudio();
    else if (wantMusic) autoStart();
  });
  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(frame);
    disarm();
    audioSequence++;
    score?.dispose();
    score = undefined;
    audible = false;
    specBuf.fill(0);
    bandBuf.bass = bandBuf.mid = bandBuf.high = bandBuf.punch = bandBuf.energy = 0;
    audioEnergy = 0;
    audioBass = 0;
    audioPunch = 0;
    activeBins = 0;
    buttons();
  });
  window.addEventListener('pageshow', event => {
    refresh();
    if (!event.persisted) return;
    if (wantMusic && !document.hidden) autoStart();
    else if (wantMusic) arm();
  });
  window.RingPlayer = {mount, refresh, silence, audioState};
  buttons();
  if (wantMusic && !document.hidden) autoStart();
  else if (wantMusic) arm();
})();
