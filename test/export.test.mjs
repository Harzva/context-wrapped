import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildSite,reader} from '../bin/reader.mjs';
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

test('reader site builder supports custom host and subpath deployments', t => {
  const dir = mkdtempSync(join(tmpdir(),'wrapped-site-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const base = 'https://watchpaw.store/context-wrapped';
  buildSite({ baseUrl: base, outDir: dir });
  const files = readdirSync(dir,{recursive:true,withFileTypes:true}).filter(d=>d.isFile());
  assert.equal(files.length, 14);
  const landing = readFileSync(join(dir,'index.html'),'utf8');
  const share = readFileSync(join(dir,'share/harzva/index.html'),'utf8');
  assert.match(landing,/<link rel="canonical" href="https:\/\/watchpaw\.store\/context-wrapped\/">/);
  assert.match(landing,/<meta property="og:url" content="https:\/\/watchpaw\.store\/context-wrapped\/">/);
  assert.match(landing,/<meta property="og:image" content="https:\/\/watchpaw\.store\/context-wrapped\/share\/harzva\/preview\.jpg">/);
  assert.match(share,/<link rel="canonical" href="https:\/\/watchpaw\.store\/context-wrapped\/share\/harzva\/">/);
  assert.match(share,/<meta property="og:image" content="https:\/\/watchpaw\.store\/context-wrapped\/share\/harzva\/preview\.jpg">/);
  assert.doesNotMatch(landing,/harzva\.online/);
  assert.doesNotMatch(share,/harzva\.online/);
  assert.throws(() => buildSite({ baseUrl: 'javascript:alert(1)', outDir: dir }), /Invalid --base-url/);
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
