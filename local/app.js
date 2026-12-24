(() => {
  'use strict';
  const instruction = '请按 https://github.com/Harzva/context-wrapped 的 SKILL.md，用零依赖命令 npx @zehuahao/context-wrapped 在本机生成我的 AI 协作年报：先跑 --list-sources 确认本机 15+ 智能体会话目录与年份，再用 --scan-local 离线统计，生成带个性化解读的 HTML 年报、只读分享页与配乐 MP4。不上传日志、年报或视频。';
  const command = document.getElementById?.('ai-command');
  if (command) command.textContent = instruction;
  const demo = WrappedStats.demo();
  let reports = window.CW_REPORTS || [];
  const personalFile = reports.length > 0;
  delete window.CW_REPORTS;
  let current = reports[0] || demo;
  let task = null;
  function draw() {
    window.renderReport(current, !reports.length, reports.length ? reports.map(r => r.year) : [demo.year]);
  }
  function select(year) {
    const found = reports.find(report => report.year === +year);
    if (found) { current = found; draw(); }
  }
  function cancel() {
    if (!task) return;
    task.abort();
    task = null;
    window.loadState({ busy: false, error: false, message: '已停止，原来的报告保持不变。' });
  }
  function reset() {
    cancel();
    reports = [];
    delete demo.sharePrefs;
    current = demo;
    draw();
    window.closeImport();
    window.scrollTo(0, 0);
    window.toast(personalFile ? '已恢复示例视图。原 HTML 文件仍含个人统计，请勿作为空白模板分享。' : '已清空本页导入的数据，恢复示例。');
  }
  function pick(directory) {
    if (task) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if (directory) {
      if (!('webkitdirectory' in input)) {
        window.loadState({busy:false, error:true, message:'此浏览器不支持文件夹，请多选会话文件。'});
        return;
      }
      input.webkitdirectory = true;
    } else input.accept = '.json,.jsonl,.ndjson,.js';
    input.onchange = () => {
      if (input.files?.length) begin([...input.files].map(file => ({ file, path: file.webkitRelativePath || file.name })));
      input.value = '';
    };
    input.click();
  }
  const supported = ({file, path}) => !/(?:^|\/)(?:node_modules|\.git|\.hg|\.svn|\.cache|\.venv|__pycache__|subagents?)\//i.test(path) &&
    (/\.(?:jsonl|ndjson)$/i.test(file.name) ||
    /^month-\d{4}-\d{2}\.js$/i.test(file.name) ||
    (/\.json$/i.test(file.name) && (!path.includes('/') || /^conversations(?:[-_.]?\d+)?\.json$/i.test(file.name))));
  // Stream line formats. Large single JSON exports need memory for the full object graph.
  const maxJSON = 128 * 1024 ** 2;
  const maxLine = 64 * 1024 ** 2;
  async function read(parser, item, signal, tick) {
    const {file, path} = item;
    parser.startFile(path);
    if (/\.json$/i.test(file.name)) {
      if (file.size > maxJSON) throw new RangeError();
      const raw = await file.text();
      signal.throwIfAborted();
      parser.json(JSON.parse(raw));
      return;
    }
    const reader = file.stream().getReader();
    const decoder = new TextDecoder();
    let tail = '';
    try {
      while (true) {
        const {done, value} = await reader.read();
        signal.throwIfAborted();
        const parts = decoder.decode(value, {stream:!done}).split('\n');
        if (parts.length === 1) tail += parts[0];
        else {
          parser.line(tail + parts[0]);
          for (let j = 1; j < parts.length - 1; j++) parser.line(parts[j]);
          tail = parts.at(-1);
        }
        if (tail.length > maxLine) throw new RangeError();
        if (done) { parser.line(tail); break; }
        if (performance.now() > tick.next) await tick();
      }
    } finally { await reader.cancel().catch(() => {}); }
  }
  async function begin(source) {
    if (task) return;
    const job = task = new AbortController();
    const {signal} = job;
    const progress = message => window.loadState({busy:true, error:false, message});
    window.showImport();
    progress('正在检查所选文件…');
    try {
      const entries = await (typeof source === 'function' ? source(signal) : source);
      signal.throwIfAborted();
      const items = entries.filter(supported);
      if (!items.length) {
        window.loadState({busy:false, error:true, message:'未找到会话文件。请先解压，再选择 JSONL、conversations.json 或月度分片。'});
        return;
      }
      const parser = WrappedParser.create({suggestQuotes:true});
      let failed = 0, large = 0, index = 0;
      async function tick() {
        progress('在本机读取 ' + (index + 1).toLocaleString() + ' / ' + items.length.toLocaleString() + ' 份文件…');
        await new Promise(resolve => setTimeout(resolve, 8));
        signal.throwIfAborted();
        tick.next = performance.now() + 90;
      }
      tick.next = 0;
      for (const item of items) {
        if (performance.now() >= tick.next) await tick();
        try { await read(parser, item, signal, tick); }
        catch (e) {
          signal.throwIfAborted();
          if (e instanceof RangeError) large++;
          else failed++;
        }
        index++;
      }
      signal.throwIfAborted();
      const {events, skipped, duplicates} = parser.finish();
      const pEl = document.getElementById?.('share-projects');
      const cEl = document.getElementById?.('share-pricing');
      const tEl = document.getElementById?.('share-traces');
      const hasPrefsUi = Boolean(pEl || cEl || tEl);
      const importPrefs = hasPrefsUi ? {
        projects: pEl ? Boolean(pEl.checked) : true,
        pricing: cEl ? Boolean(cEl.checked) : true,
        traces: tEl ? Boolean(tEl.checked) : true
      } : null;
      const result = WrappedStats.build(events, hasPrefsUi ? { includeProjects: true } : undefined);
      const notes = [];
      if (large) notes.push(large + ' 份文件超出浏览器限制，请改用 CLI');
      if (failed) notes.push(failed + ' 份文件无法读完或解析');
      if (skipped) notes.push('跳过 ' + skipped + ' 条格式或时间异常的记录');
      if (duplicates) notes.push('去重 ' + duplicates + ' 条');
      if (large || failed) {
        window.loadState({busy:false,error:true,message:notes.join('。') + '。未替换原报告，请重新选择完整文件。'});
        return;
      }
      if (!result.length) {
        window.loadState({busy:false,error:true,message:['没有找到带日期的用户文字输入。请检查文件格式或改选其他记录', ...notes].join('。') + '。'});
        return;
      }
      for (const report of result) {
        const suggestion = parser.suggestion(report.year);
        if (suggestion) window.suggestQuote?.(report,suggestion);
        if (importPrefs) report.sharePrefs = { ...importPrefs };
      }
      reports = result;
      current = reports[0];
      draw();
      window.loadState({busy:false,error:false,message:''});
      window.closeImport();
      window.scrollTo(0,0);
      window.toast(['已生成 ' + reports.length + ' 份年报', ...notes].join(' · '));
    } catch (error) {
      if (!signal.aborted) window.loadState({busy:false,error:true,message:'读取中断。请重新选择文件，或用 CLI 合并多个目录。'});
    } finally { if (task === job) task = null; }
  }
  async function walk(entry, list, signal) {
    signal.throwIfAborted();
    if (entry.isFile) {
      const file = await new Promise((resolve,reject) => entry.file(resolve,reject));
      list.push({file, path:entry.fullPath.replace(/^\//,'')});
    } else if (entry.isDirectory) {
      if (['node_modules', '.git'].includes(entry.name)) return;
      const reader = entry.createReader();
      while (true) {
        const chunk = await new Promise((resolve,reject) => reader.readEntries(resolve,reject));
        if (!chunk.length) break;
        for (const child of chunk) await walk(child,list,signal);
      }
    }
  }
  window.addEventListener('dragover', e => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  });
  window.addEventListener('drop', e => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (task || document.querySelector('#poster-preview[open], #film-dialog[open], #chapter-dialog[open]')) return;
    const items = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
    const plain = [...e.dataTransfer.files];
    begin(async signal => {
      if (!items.length) return plain.map(file => ({file,path:file.name}));
      const list = [];
      for (const entry of items) await walk(entry, list, signal);
      return list;
    });
  });
  function agentRequest() {
    const theme=WrappedThemes.get(current.theme);
    return instruction+' 选用「'+theme.name+'」皮肤（--theme '+theme.id+'）'+(current.short?'和精简版（--short）':'')+'。';
  }
  function updateRequest() {
    if (command) command.textContent = agentRequest();
  }
  if (command) document.addEventListener('wrapped-style',updateRequest);
  async function copy() {
    const request=agentRequest();
    try { await navigator.clipboard.writeText(request); }
    catch {
      const field = document.createElement('textarea');
      field.value = request;
      (document.querySelector('dialog[open]') || document.body).appendChild(field);
      field.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      field.remove();
      if (!ok) { window.prompt('复制这段话给你的 AI 助手', request); return; }
    }
    const copyButton = document.querySelector?.('[data-action="copy"]');
    if (copyButton) {
      copyButton.textContent = '已复制';
      clearTimeout(copy.timer);
      copy.timer = setTimeout(() => { copyButton.textContent = '复制口令'; }, 2400);
    }
    window.toast('已复制，粘贴给你的 AI 助手即可。');
  }
  window.CW = Object.freeze({
    files: () => pick(false), folder: () => pick(true), cancel, reset, year: select, copy,
    movieBlob: (sound,author=false) => { window.RingPlayer?.silence(); return window.WrappedEncoder.exportFilm(current,author,sound,new AbortController().signal,()=>{}); },
    video: () => window.exportYear(current, !reports.length),
    html: () => window.saveYear(current, 'html'),
    stats: () => window.saveYear(current, 'json'),
    poster: () => window.previewPoster(current, !reports.length)
  });
  const initialTheme = globalThis.WrappedViewer?.requestedTheme?.();
  if (initialTheme) current.theme = initialTheme.id;
  draw();
  if (window.location?.hash === '#import') window.showImport();
})();
