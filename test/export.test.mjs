import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {reader} from '../bin/reader.mjs';
import '../local/mp4.js';

test('the hosted site is reproducible and has no local generator or video assets', () => {
  const root = new URL('../docs/',import.meta.url);
  const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(d=>d.isFile());
  assert.deepEqual(files.map(d=>d.name).sort(),[
    '.nojekyll','example.js','exhibit.js','index.html','index.html','player.js',
    'preview.jpg','reader.js','score.js','story.js','style.css','themes.js','chapters.js','viewer.js'
  ].sort());
  for (const [path,landing] of [['index.html',true],['share/harzva/index.html',false]]) {
    const code=readFileSync(new URL(path,root),'utf8');
    assert.equal(code,reader(null,landing));
    assert.match(code,/connect-src 'none'/);
    assert.match(code,/SKILL\.md/);
    assert.doesNotMatch(code,/<input|<select|<video|<form|data-action=|\.mp4\b|(?:app|parser|film|encode|usage)\.js/i);
  }
  for (const name of files.filter(d=>d.name.endsWith('.js')).map(d=>d.name)) {
    assert.doesNotMatch(readFileSync(new URL(name,root),'utf8'),
      /\bfetch\s*\(|XMLHttpRequest|\.sendBeacon\b|new WebSocket|document\.cookie|localStorage\.|sessionStorage\./);
  }
});

test('MP4 rejects missing or reordered video and missing audio', () => {
  const make=(sound=false)=>WrappedMP4.create(720,1280,30,1,sound);
  const output=(mux,ts=0)=>mux.video({timestamp:ts,byteLength:1,copyTo:d=>{d[0]=1;},type:'key'},
    {decoderConfig:{description:new Uint8Array([1,2,3])}});
  assert.throws(()=>make().finish(),/video frames/);
  const reordered=make();
  output(reordered,1000);
  assert.throws(()=>reordered.finish(),/video frames/);
  const noAudio=make(true);
  output(noAudio);
  assert.throws(()=>noAudio.finish(),/AAC/);
  const silent=make();
  output(silent);
  assert.equal(silent.finish().type,'video/mp4');
});
