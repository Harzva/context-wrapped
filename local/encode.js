// Both encoding routes use the same chapter plan and audio clock.
(() => {
  'use strict';
  const fps = 30, rate = 48000;
  const aac = {codec:'mp4a.40.2', numberOfChannels:2, sampleRate:rate, bitrate:192000, aac:{format:'aac'}};
  const avc = width => ({
    codec:width === 1080 ? 'avc1.4d0028' : 'avc1.42001f', width, height:width*16/9,
    bitrate:width === 1080 ? 6400000 : 3400000, framerate:fps,
    avc:{format:'avc'}, latencyMode:'realtime'
  });
  const yieldUI = () => new Promise(resolve=>setTimeout(resolve,0));
  async function supported(Encoder,config) {
    try { return !!(await Encoder?.isConfigSupported(config))?.supported; }
    catch { return false; }
  }
  async function score(signal,duration) {
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    const context = new Offline(2,Math.round(rate * duration),rate);
    const {level} = await WrappedScore.renderAsync(context,signal);
    level.gain.setValueAtTime(0,0);
    level.gain.linearRampToValueAtTime(1.62,.04);
    level.gain.setValueAtTime(1.62,duration-1.1);
    level.gain.linearRampToValueAtTime(0,duration-.07);
    const buffer = await context.startRendering();
    signal.throwIfAborted();
    return buffer;
  }
  async function encodeAudio(buffer,mux,signal) {
    const samples = new Float32Array(2048);
    const channels = [buffer.getChannelData(0),buffer.getChannelData(1)];
    let failure;
    const encoder = new AudioEncoder({output:mux.audio,error:e=>{failure=e;}});
    try {
      encoder.configure(aac);
      for (let i=0; i<buffer.length; i+=1024) {
        signal.throwIfAborted();
        if (failure) throw failure;
        for (let j=0;j<2;j++) samples.set(channels[j].subarray(i,i+1024),j*1024);
        const data = new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:1024,
          numberOfChannels:2,timestamp:Math.round(i*1e6/rate),data:samples});
        try { encoder.encode(data); } finally { data.close(); }
        while (encoder.encodeQueueSize > 48) { signal.throwIfAborted(); await yieldUI(); }
      }
      await encoder.flush();
      if (failure) throw failure;
    } finally { if (encoder.state !== 'closed') encoder.close(); }
  }
  function canvasFor(width) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = width * 16/9;
    canvas.getContext('2d',{alpha:false});
    return canvas;
  }
  async function offline(report,author,buffer,config,signal,progress) {
    const {frames} = WrappedChapters.plan(report);
    const mux = WrappedMP4.create(config.width, config.height, fps, frames, !!buffer);
    if (buffer) await encodeAudio(buffer,mux,signal);
    const canvas = canvasFor(config.width);
    const draw = WrappedChapters.create(canvas,report,author);
    let failure;
    const encoder = new VideoEncoder({output:mux.video,error:e=>{failure=e;}});
    try {
      encoder.configure(config);
      let slice = performance.now();
      for (let i=0;i<frames;i++) {
        signal.throwIfAborted();
        if (failure) throw failure;
        draw(i/fps);
        const timestamp = Math.round(i*1e6/fps);
        const frame = new VideoFrame(canvas,{timestamp,duration:Math.round((i+1)*1e6/fps)-timestamp});
        try { encoder.encode(frame,{keyFrame:i%64===0}); } finally { frame.close(); }
        while (encoder.encodeQueueSize > 5) { signal.throwIfAborted(); await yieldUI(); }
        if (performance.now()-slice > 30) {
          progress(.08 + .9*(i+1)/frames,config.width);
          await yieldUI();
          slice = performance.now();
        }
      }
      await encoder.flush();
      if (failure) throw failure;
      signal.throwIfAborted();
      return mux.finish();
    } finally {
      if (encoder.state !== 'closed') encoder.close();
      canvas.width = canvas.height = 1;
    }
  }
  // WebKit and some mobile browsers offer hardware MP4 only via MediaRecorder.
  // Use a private canvas and audio destination. The microphone is never opened.
  function recorderType(sound) {
    const choices = sound ? ['video/mp4;codecs="avc1.42001f,mp4a.40.2"','video/mp4;codecs="avc1,mp4a.40.2"',
      'video/mp4','video/webm;codecs=vp8,opus'] : ['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp8'];
    try { return choices.find(type=>globalThis.MediaRecorder?.isTypeSupported(type)); }
    catch { return null; }
  }
  async function realtime(report,author,buffer,context,type,signal,progress) {
    if (!type || !HTMLCanvasElement.prototype.captureStream) throw new Error('unsupported');
    const {duration} = WrappedChapters.plan(report);
    const canvas = canvasFor(720);
    const draw = WrappedChapters.create(canvas,report,author);
    draw(0);
    const stream = canvas.captureStream(fps);
    let track, recorder, raf, timer, abort, hidden;
    try {
      if (buffer) {
        if (!context || context.state !== 'running') throw new Error('audio');
        const out = context.createMediaStreamDestination();
        track = context.createBufferSource();
        track.buffer = buffer;
        track.connect(out);
        stream.addTrack(out.stream.getAudioTracks()[0]);
      }
      const chunks = [];
      recorder = new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3800000,audioBitsPerSecond:192000});
      recorder.ondataavailable = e=>{ if (e.data?.size) chunks.push(e.data); };
      await new Promise((resolve,reject)=>{
        abort = ()=>reject(signal.reason);
        hidden = ()=>{ if (document.hidden) reject(new Error('hidden')); };
        signal.addEventListener('abort',abort,{once:true});
        document.addEventListener('visibilitychange',hidden);
        recorder.onerror = ()=>reject(new Error('recorder'));
        recorder.onstop = resolve;
        signal.throwIfAborted();
        if (document.hidden) return hidden();
        recorder.start();
        track?.start();
        const start = performance.now();
        let previous = -1;
        function paint() {
          try {
            const t = (performance.now()-start)/1000;
            if (t >= duration) { recorder.stop(); return; }
            if (Math.floor(t*fps)!==previous) {
              previous = Math.floor(t*fps);
              draw(t);
              progress(.08+.9*t/duration,720,type);
            }
            raf = requestAnimationFrame(paint);
          } catch (e) { reject(e); }
        }
        raf = requestAnimationFrame(paint);
        timer = setTimeout(()=>reject(new Error('recorder')),(duration+10)*1000);
      });
      if (!chunks.length) throw new Error('recorder');
      return new Blob(chunks,{type:type.split(';')[0]});
    } finally {
      signal.removeEventListener('abort',abort);
      document.removeEventListener('visibilitychange',hidden);
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      if (recorder?.state === 'recording') recorder.stop();
      track?.disconnect();
      stream.getTracks().forEach(t=>t.stop());
      canvas.width = canvas.height = 1;
    }
  }
  async function exportFilm(report,author,sound,signal,progress) {
    const {duration} = WrappedChapters.plan(report);
    const type = recorderType(sound);
    let context;
    // Preserve the activation from the user's click for the real-time route.
    if (sound && type) {
      try {
        context = new (globalThis.AudioContext || globalThis.webkitAudioContext)({sampleRate:rate});
        context.resume().catch(()=>{});
      } catch { /* Offline WebCodecs can still work. */ }
    }
    try {
      progress(.01);
      await yieldUI();
      signal.throwIfAborted();
      const buffer = sound ? await score(signal,duration) : null;
      progress(.05);
      if (!sound || (globalThis.AudioData && await supported(globalThis.AudioEncoder,aac))) {
        const sizes = navigator.deviceMemory && navigator.deviceMemory <= 4 ? [720] : [1080,720];
        for (const width of sizes) {
          const config = avc(width);
          if (!globalThis.VideoFrame || !await supported(globalThis.VideoEncoder,config)) continue;
          try {
            progress(.06,width);
            return await offline(report,author,buffer,config,signal,progress);
          } catch (e) {
            signal.throwIfAborted();
            if (!type && width === 720) throw e;
          }
        }
      }
      signal.throwIfAborted();
      progress(.07,720,type);
      return await realtime(report,author,buffer,context,type,signal,progress);
    } finally { context?.close().catch(()=>{}); }
  }
  globalThis.WrappedEncoder = Object.freeze({exportFilm});
})();
