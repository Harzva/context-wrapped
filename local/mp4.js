// Small fast-start ISO BMFF writer for one fixed-rate, low-delay AVC track
// and optional 48 kHz stereo AAC-LC. No webpage capture, network or external codec.
(() => {
  'use strict';
  const bytes = (...nums) => Uint8Array.of(...nums);
  const zeros = n => new Uint8Array(n);
  const u16 = n => bytes(n >>> 8, n);
  const u32 = n => bytes(n >>> 24, n >>> 16, n >>> 8, n);
  const text = s => new TextEncoder().encode(s);
  const join = (...arrays) => {
    const output = zeros(arrays.reduce((n,v)=>n + v.byteLength,0));
    let at = 0;
    for (const a of arrays) { output.set(a,at); at += a.byteLength; }
    return output;
  };
  const box = (name,...parts) => join(u32(8 + parts.reduce((n,a)=>n+a.length,0)), text(name), ...parts);
  const full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
  const matrix = join(u32(65536),zeros(12),u32(65536),zeros(12),u32(0x40000000));
  const format = box('ftyp',text('isom'),u32(512),text('isomiso2avc1mp41'));
  const refs = box('dinf',full('dref',0,u32(1),full('url ',1)));
  const one = u32(1);
  function description(tag,...parts) {
    const body = join(...parts);
    if (body.length >= 128) throw new Error('Unexpected AAC configuration');
    return join(bytes(tag,body.length),body);
  }
  function sampleEntry(t) {
    const ref = join(zeros(6),u16(1));
    if (t.isVideo) {
      return box('avc1', ref, zeros(16), u16(t.width), u16(t.height), u32(72<<16), u32(72<<16),
        zeros(4), u16(1), zeros(32), u16(24), u16(65535), box('avcC',t.config));
    }
    const decoder = description(4,bytes(0x40,0x15,0,0x18,0),u32(256000),u32(192000),description(5,t.config));
    const es = description(3,u16(2),bytes(0),decoder,description(6,bytes(2)));
    return box('mp4a',ref,zeros(8),u16(2),u16(16),zeros(4),u32(48000*65536),full('esds',0,es));
  }
  function track(t, offset, millis) {
    const {isVideo,parts,keys,timescale,step,skip} = t;
    const n = u32(parts.length);
    const header = full('tkhd',7,zeros(8),u32(isVideo ? 1 : 2),zeros(4),u32(millis),zeros(12),
      u16(isVideo ? 0 : 256),zeros(2),matrix,u32(t.width*65536),u32(t.height*65536));
    const edit = skip ? box('edts',full('elst',0,one,u32(millis),u32(skip),u32(65536))) : zeros(0);
    const mdhd = full('mdhd',0,zeros(8),u32(timescale),u32(parts.length*step),u16(0x55c4),zeros(2));
    const handler = full('hdlr',0,zeros(4),text(isVideo ? 'vide':'soun'),zeros(12),text(isVideo?'Video\0':'Sound\0'));
    const mediaHeader = isVideo ? full('vmhd',1,zeros(8)) : full('smhd',0,zeros(4));
    const samples = box('stbl',
      full('stsd',0,one,sampleEntry(t)), full('stts',0,one,n,u32(step)),
      isVideo ? full('stss',0,u32(keys.length),...keys.map(u32)) : zeros(0),
      full('stsc',0,one,one,n,one), full('stsz',0,zeros(4),n,...parts.map(a=>u32(a.length))),
      full('stco',0,one,u32(offset)));
    return box('trak',header,edit,box('mdia',mdhd,handler,box('minf',mediaHeader,refs,samples)));
  }
  function create(width,height,fps,frames,sound) {
    const make = (isVideo, timescale, step) => ({
      isVideo,width:isVideo?width:0,height:isVideo?height:0,timescale,step,skip:0,parts:[],keys:[],size:0,config:null
    });
    const video = make(true,90000,90000/fps), audio = make(false,48000,1024);
    const millis = Math.round(frames*1000/fps);
    let failed = false;
    function append(t,chunk,metadata) {
      const description = metadata?.decoderConfig?.description;
      if (description) {
        const config = new Uint8Array(description);
        if (t.config && (config.length !== t.config.length || config.some((v,i)=>t.config[i]!==v))) failed = true;
        t.config = config.slice();
      }
      if (t.isVideo && Math.abs(chunk.timestamp - t.parts.length*1e6/fps) > 2) failed = true;
      const data = zeros(chunk.byteLength);
      chunk.copyTo(data);
      t.parts.push(data);
      t.size += data.length;
      if (t.isVideo && chunk.type === 'key') t.keys.push(t.parts.length);
    }
    function finish() {
      if (failed || !video.config?.length || video.parts.length !== frames || video.keys[0] !== 1) {
        throw new Error('Missing or reordered video frames');
      }
      if (sound) {
        // CoreAudio pads AAC-LC by 2112 priming samples and partial trailing
        // silence. A movie edit keeps the audible loop the exact length of the film.
        const extra = audio.parts.length * 1024 - Math.round(frames * 48000 / fps);
        if (extra < 0 || extra > 4096) throw new Error('Incomplete AAC track');
        audio.skip = Math.min(extra,2112);
        audio.config ||= bytes(0x11,0x90);
      }
      const mvhd = full('mvhd',0,zeros(8),u32(1000),u32(millis),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(3));
      const movie = at => box('moov',mvhd,track(video,at,millis),sound ? track(audio,at+video.size,millis) : zeros(0));
      const moov = movie(format.length+movie(0).length+8);
      const header = join(format,moov,u32(video.size+audio.size+8),text('mdat'));
      return new Blob([header,...video.parts,...audio.parts],{type:'video/mp4'});
    }
    return {video:(c,m)=>append(video,c,m), audio:(c,m)=>append(audio,c,m), finish};
  }
  globalThis.WrappedMP4 = Object.freeze({create});
})();
