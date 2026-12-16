// Render only the locally bundled report in a new, disposable Chrome profile.
// Pipe transport has no listening port and never attaches to a user's browser.
import { spawn } from 'node:child_process';
import { access, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';

async function browser() {
  const paths = process.env.CHROME_PATH ? [process.env.CHROME_PATH] :
    process.platform === 'darwin' ? ['Google Chrome','Chromium','Microsoft Edge'].map(
      name=>'/Applications/'+name+'.app/Contents/MacOS/'+name) :
    process.platform === 'win32' ?
      [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).flatMap(
        base=>['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>join(base,p))) :
      ['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser','/snap/bin/chromium'];
  for (const path of paths) {
    try { await access(path,constants.X_OK); return path; } catch { /* try next known install */ }
  }
  throw new Error('browser');
}

function connection(child) {
  const pending = new Map();
  let id = 0, buffer = '', closed = false;
  function fail() {
    closed = true;
    for (const handler of pending.values()) handler.reject(new Error('closed'));
    pending.clear();
  }
  child.once('error',fail);
  child.once('exit',fail);
  child.stdio[3].on('error',fail);
  child.stdio[4].on('error',fail);
  child.stdio[4].setEncoding('utf8');
  child.stdio[4].on('data',chunk=>{
    buffer += chunk;
    let end;
    while ((end=buffer.indexOf('\0'))>=0) {
      const line = buffer.slice(0,end);
      buffer = buffer.slice(end+1);
      if (!line) continue;
      let result;
      try { result = JSON.parse(line); } catch { fail(); return; }
      const handler = pending.get(result.id);
      if (!handler) continue;
      pending.delete(result.id);
      if (result.error) handler.reject(new Error('protocol'));
      else handler.resolve(result.result);
    }
  });
  return (method,params={},sessionId)=>new Promise((resolve,reject)=>{
    if (closed) { reject(new Error('closed')); return; }
    pending.set(++id,{resolve,reject});
    child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}

async function render(send,url,sound,author) {
  const {targetId} = await send('Target.createTarget',{url:'about:blank'});
  const {sessionId} = await send('Target.attachToTarget',{targetId,flatten:true});
  const call = (method,params)=>send(method,params,sessionId);
  await call('Network.enable');
  await call('Network.setBlockedURLs',{urls:['http://*','https://*','ws://*','wss://*']});
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  const evaluate = async expression=>{
    const r = await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
    if (r.exceptionDetails) throw new Error('encode');
    return r.result.value;
  };
  await call('Page.navigate',{url});
  let ready = false;
  for (let i=0;i<200 && !ready;i++) {
    await new Promise(resolve=>setTimeout(resolve,50));
    ready = await evaluate('document.readyState === "complete" && !!window.CW && !!window.WrappedEncoder').catch(()=>false);
  }
  if (!ready) throw new Error('page');
  // Only constant code and boolean flags enter the evaluation context.
  const length = await evaluate(`(async()=>{
    const data=await window.CW.movieBlob(${Boolean(sound)},${Boolean(author)});
    if(data.type!=='video/mp4')return -1;
    window.__movie=data;
    return data.size;
  })()`);
  if (!(length > 0 && length < 256*1024*1024)) throw new Error('format');
  const parts = [];
  for (let at=0;at<length;at+=524288) {
    const data = await evaluate(`new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=reject;
      reader.readAsDataURL(window.__movie.slice(${at},${at+524288}));
    })`);
    parts.push(Buffer.from(data,'base64'));
  }
  const result = Buffer.concat(parts);
  if (result.length!==length || result.toString('ascii',4,8)!=='ftyp') throw new Error('format');
  return result;
}

export async function movie(html,sound=true,author=false) {
  const chrome = await browser();
  const dir = await mkdtemp(join(tmpdir(),'context-wrapped-'));
  let child, timeout;
  try {
    const input = join(dir,'local.html');
    await writeFile(input,html,{mode:0o600,flag:'wx'});
    child = spawn(chrome,[
      '--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions',
      '--disable-background-networking','--disable-component-update','--disable-sync',
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--remote-debugging-pipe','--user-data-dir='+join(dir,'profile'),'about:blank'
    ],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
    const send = connection(child);
    const limit = new Promise((_,reject)=>{ timeout=setTimeout(()=>reject(new Error('timeout')),300000); });
    const result = await Promise.race([render(send,pathToFileURL(input).href,sound,author),limit]);
    await Promise.race([send('Browser.close').catch(()=>{}), limit]);
    return result;
  } finally {
    clearTimeout(timeout);
    if (child?.pid && child.exitCode===null && child.signalCode===null) {
      const exit = once(child,'exit').catch(()=>{});
      const stop = setTimeout(()=>child.kill(),1200);
      await exit;
      clearTimeout(stop);
    }
    // Only this invocation's private, freshly created scratch directory.
    await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});
  }
}
