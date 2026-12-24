// Shared reading controls. The site can play the artwork directly from the
// published figures, without a video file, an importer or an analysis service.
(() => {
  'use strict';
  const get = id=>document.getElementById(id);
  const fmt = n=>n.toLocaleString('zh-CN');
  const {list,get:skin,paint} = WrappedThemes;
  const {plan,layoutCloud,radarPoints,create} = WrappedChapters;
  const NS = 'http://www.w3.org/2000/svg';
  const TERM_GROUPS = [
    { id: 1, name: '智能体与模型' },
    { id: 2, name: '交互与设计' },
    { id: 3, name: '工程与验证' },
    { id: 4, name: '工具与技术' },
    { id: 0, name: '常规协作' }
  ];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let report,redraw,activeTheme;
  let activeTermGroup = 'all', selectedTermName = '';
  function svgNode(parent,tag,props,label) {
    const el=document.createElementNS(NS,tag);
    for (const [name,v] of Object.entries(props)) el.setAttribute(name,v);
    if (label!=null) el.textContent=label;
    parent.append(el);
    return el;
  }
  function chart(id,description) {
    const host=get(id), bg=document.createElement('canvas');
    bg.width=bg.height=1200;
    bg.setAttribute('aria-hidden','true');
    const ctx=bg.getContext('2d');
    paint(ctx,activeTheme,1200,1200);
    host.replaceChildren(bg);
    const svg=svgNode(host,'svg',{viewBox:'0 0 640 640','aria-label':description,role:'group'});
    return {ctx,svg};
  }
  function shareLabel(count, denom) {
    if (!(denom > 0) || !(count > 0)) return '0%';
    const pct = count * 100 / denom;
    if (pct < 0.1) return '<0.1%';
    return pct.toFixed(1) + '%';
  }
  function words(terms) {
    const clean = (Array.isArray(terms) ? terms : [])
      .map((w, idx) => ({
        rank: idx + 1,
        name: String(w?.name ?? '').trim(),
        count: Math.max(0, Math.trunc(Number(w?.count) || 0)),
        group: Number.isInteger(w?.group) && w.group >= 0 && w.group <= 4 ? w.group : 0
      }))
      .filter(w => w.name && w.count > 0);
    if (!clean.length) return;
    const {ctx,svg}=chart('word-cloud','高频词及提到它的消息数');
    const boxes=layoutCloud(ctx,clean,592,584);
    const c=activeTheme, colors=[c.ink,c.aqua,c.violet,c.orchid,c.muted];
    const maxCount = Math.max(1, ...clean.map(w => w.count));
    const denom = Math.max(maxCount, Number(report?.insights?.classified) || Number(report?.total) || maxCount);

    const traces = report?.insights?.wordTraces || report?.archive?.wordTraces || report?.wordTraces || null;
    const tracesActive = Boolean(traces && report?.sharePrefs?.traces !== false && Object.keys(traces).length > 0);
    const summaryLabel = get('term-summary-label');
    if (summaryLabel) summaryLabel.textContent = '查看全部 ' + clean.length + ' 个高频词排行';
    const summaryHint = get('term-summary-hint');
    if (summaryHint) {
      summaryHint.textContent = tracesActive
        ? '按命中消息数排序 · 点击联动词云与词条穿透'
        : '按命中消息数排序 · 点击可联动词云';
    }

    const cloudNodes = new Map();
    const listButtons = new Map();
    let selectedCloud = null;

    function selectTerm(term, notifyXRay = false) {
      if (!term) return;
      selectedTermName = term.name;
      selectedCloud?.setAttribute('aria-pressed','false');
      const targetCloud = cloudNodes.get(term.name) || null;
      selectedCloud = targetCloud;
      targetCloud?.setAttribute('aria-pressed','true');
      for (const [name, btn] of listButtons.entries()) {
        btn.setAttribute('aria-pressed', String(name === term.name));
      }
      const share = shareLabel(term.count, denom);
      const readout = get('word-count');
      if (readout) {
        readout.textContent = '「' + term.name + '」出现在 ' + fmt(term.count) + ' 条输入里（约占分析消息 ' + share + '）。';
      }
      if (notifyXRay) window.WrappedXRay?.selectWord?.(term.name);
    }

    for (const b of boxes) {
      const g=svgNode(svg,'g',{role:'button',tabindex:0,'aria-pressed':'false',
        'aria-label':b.name+'，'+fmt(b.count)+' 条',transform:'translate('+(24+b.x)+' '+(28+b.y)+')'});
      svgNode(g,'rect',{x:-b.w/2,y:-b.h/2,width:b.w,height:b.h,fill:'transparent'});
      svgNode(g,'text',{'text-anchor':'middle','font-size':b.size,'font-weight':b.weight,
        fill:colors[b.group]||c.ink,y:Math.round(b.size*.34)},b.name);
      cloudNodes.set(b.name, g);
      g.addEventListener('click',()=>selectTerm(b, true));
      g.addEventListener('keydown',event=>{
        if (event.key===' ' || event.key==='Enter') {event.preventDefault();selectTerm(b, true);}
      });
    }

    const filtersHost = get('term-filters');
    const listHost = get('term-list');
    const groupCounts = new Map();
    for (const w of clean) groupCounts.set(w.group, (groupCounts.get(w.group) || 0) + 1);
    const availableGroups = TERM_GROUPS.filter(g => (groupCounts.get(g.id) || 0) > 0);
    if (activeTermGroup !== 'all' && !availableGroups.some(g => String(g.id) === activeTermGroup)) {
      activeTermGroup = 'all';
    }

    function renderTermList() {
      if (!listHost) return;
      listHost.replaceChildren();
      listButtons.clear();
      const visible = activeTermGroup === 'all'
        ? clean
        : clean.filter(w => String(w.group) === activeTermGroup);
      for (const w of visible) {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        const share = shareLabel(w.count, denom);
        btn.type = 'button';
        btn.className = 'term-row';
        btn.dataset.term = w.name;
        btn.dataset.group = String(w.group);
        btn.setAttribute('aria-pressed', String(w.name === selectedTermName));
        btn.setAttribute('aria-label', '第 ' + w.rank + ' 位，' + w.name + '，' + fmt(w.count) + ' 条，占比 ' + share);

        const rank = document.createElement('span');
        rank.className = 'term-rank';
        rank.textContent = String(w.rank).padStart(2, '0');

        const dot = document.createElement('i');
        dot.className = 'term-dot';
        dot.setAttribute('aria-hidden', 'true');

        const name = document.createElement('span');
        name.className = 'term-name';
        name.textContent = w.name;

        const track = document.createElement('span');
        track.className = 'term-track';
        track.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('i');
        fill.className = 'term-fill';
        fill.style.setProperty('--bar-width', (w.count / maxCount * 100).toFixed(2) + '%');
        track.append(fill);

        const count = document.createElement('span');
        count.className = 'term-count';
        count.textContent = fmt(w.count);

        const shareNode = document.createElement('span');
        shareNode.className = 'term-share';
        shareNode.textContent = share;

        btn.append(rank, dot, name, track, count, shareNode);
        btn.addEventListener('click', () => selectTerm(w, true));
        listButtons.set(w.name, btn);
        li.append(btn);
        listHost.append(li);
      }
    }

    if (filtersHost) {
      filtersHost.replaceChildren();
      const defs = [{ id: 'all', name: '全部', count: clean.length, isAll: true },
        ...availableGroups.map(g => ({ id: String(g.id), name: g.name, count: groupCounts.get(g.id), isAll: false }))];
      const buttons = [];
      for (const def of defs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'term-filter';
        btn.dataset.group = def.id;
        btn.setAttribute('aria-pressed', String(activeTermGroup === def.id));
        if (!def.isAll) {
          const dot = document.createElement('i');
          dot.className = 'term-dot';
          dot.setAttribute('aria-hidden', 'true');
          btn.append(dot);
        }
        btn.append(document.createTextNode(def.name));
        const badge = document.createElement('span');
        badge.className = 'term-filter-count';
        badge.textContent = String(def.count);
        btn.append(badge);
        btn.addEventListener('click', () => {
          if (activeTermGroup === def.id) return;
          activeTermGroup = def.id;
          for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.group === activeTermGroup));
          renderTermList();
        });
        buttons.push(btn);
        filtersHost.append(btn);
      }
    }

    const initial = clean.find(w => w.name === selectedTermName) || boxes[0] || clean[0];
    renderTermList();
    selectTerm(initial, false);
  }
  function radar(rows) {
    const {svg}=chart('radar-plot','八个协作方向的输入条数');
    const c=activeTheme, points=radarPoints(rows,201);
    const plot=svgNode(svg,'g',{transform:'translate(320 320)'});
    const line=scale=>points.map(({x,y})=>x*scale+','+y*scale).join(' ');
    for (const scale of [.25,.5,.75,1]) {
      svgNode(plot,'polygon',{points:line(scale),stroke:c.line,'stroke-width':1.4,fill:'none'});
    }
    for (const {name,count,x,y} of points) {
      svgNode(plot,'line',{x2:x,y2:y,stroke:c.line,'stroke-width':1.5});
      svgNode(plot,'text',{x:x*1.25,y:y*1.29-4,'text-anchor':'middle','font-size':25,fill:c.ink,'font-weight':600},name);
      svgNode(plot,'text',{x:x*1.25,y:y*1.29+31,'text-anchor':'middle','font-size':24,fill:c.muted},fmt(count));
    }
    svgNode(plot,'polygon',{points:points.map(({x,y,r})=>x*r+','+y*r).join(' '),
      stroke:c.aqua,'stroke-width':4,fill:c.aqua,'fill-opacity':.16});
    for (const {x,y,r} of points) svgNode(plot,'circle',{cx:x*r,cy:y*r,r:6,fill:c.orchid});
    const top=rows.reduce((a,b)=>a.count>=b.count?a:b);
    get('radar-note').textContent='最常聊到的方向是'+top.name+'，共 '+fmt(top.count)+' 条输入。';
  }
  function atlas(reset = false) {
    const x=report.insights || {}, showWords=x.wordCloud?.length>=3;
    const showRadar=x.radar?.length===8 && x.radar.filter(a=>a.count>0).length>=2;
    get('atlas').hidden=!showWords && !showRadar;
    get('word-block').hidden=!showWords;
    get('radar-block').hidden=!showRadar;
    const termDetails = get('term-details');
    if (termDetails) {
      termDetails.hidden = !showWords;
      if (!showWords || reset) termDetails.open = false;
    }
    if (reset) { activeTermGroup = 'all'; selectedTermName = ''; }
    for (const id of ['word-cloud','word-count','term-filters','term-list','radar-plot','radar-note']) get(id)?.replaceChildren();
    if (showWords) words(x.wordCloud);
    if (showRadar) radar(x.radar);
  }

  function palette(host) {
    for (const t of list) {
      const button=document.createElement('button');
      button.type='button';
      button.dataset.skin=t.id;
      button.title=t.name;
      const swatch=svgNode(button,'svg',{viewBox:'0 0 30 18',width:30,height:18,'aria-hidden':true});
      t.swatch.forEach((fill,i)=>svgNode(swatch,'circle',{fill,cx:7+8*i,cy:9,r:6.5}));
      const label=document.createElement('span');
      label.textContent=t.name;
      button.append(label);
      button.addEventListener('click',()=>{
        if (activeTheme===t) return;
        report.theme=t.id;
        apply(t);
        if (dialog.open) { draw=create(stage,report); render(); }
      });
      host.append(button);
    }
  }
  function hashParams() {
    const raw=(typeof location!=='undefined' && location.hash ? location.hash.slice(1) : '').trim();
    if (!raw) return {raw:'',params:null};
    return {raw,params:raw.includes('=')?new URLSearchParams(raw):null};
  }
  function requestedTheme() {
    if (typeof location==='undefined') return null;
    const search=location.search?new URLSearchParams(location.search).get('theme'):null;
    if (search) {
      const hit=WrappedThemes.find(search);
      if (hit) return hit;
    }
    const {raw,params}=hashParams();
    const fromParam=params?.get('theme');
    if (fromParam) return WrappedThemes.find(fromParam) || null;
    if (raw && !get(raw)) return WrappedThemes.find(raw) || null;
    return null;
  }
  function apply(theme, resetAtlas = false) {
    activeTheme=theme;
    document.body.dataset.skin=theme.id;
    document.body.dataset.theme=theme.id;
    ['--ink-spot','--blue-spot','--rose-spot'].forEach((key,i)=>{
      document.body.style.setProperty(key,theme.page[i]);
    });
    for (const button of document.querySelectorAll('button[data-skin]')) {
      button.setAttribute('aria-pressed',String(button.dataset.skin===theme.id));
    }
    const request=get('agent-request');
    if (request) {
      request.dataset.original ||= request.textContent;
      request.textContent=request.dataset.original+' 年报和视频使用「'+theme.name+'」皮肤（--theme '+theme.id+'）。';
    }
    const personal=document.querySelector('.reader-links a[href*="share/harzva/"]');
    if (personal) personal.href='./share/harzva/'+(theme.id==='aurora'?'':'?theme='+theme.id);
    document.dispatchEvent(new Event('wrapped-style'));
    redraw(theme);
    atlas(resetAtlas);
    window.WrappedXRay?.refreshTheme?.();
  }
  function lengthChanged(r) {
    const {scenes,duration}=plan(r);
    get('watch-year').querySelector('span').textContent='播放年报 · '+scenes.length+' 幕';
    const note=document.querySelector('.export-row .file-note');
    if (note) note.textContent='竖屏 9∶16 · '+scenes.length+' 幕 · 约 '+Math.round(duration)+' 秒 · 本机生成';
  }

  const dialog=document.createElement('dialog');
  dialog.id='chapter-dialog';
  dialog.setAttribute('aria-label','动态年报');
  dialog.innerHTML='<div class="chapter-head"><button type="button" id="chapters-toggle" aria-controls="chapter-list" aria-expanded="false">目录</button>'+
    '<span id="chapter-title" aria-live="polite"></span><button type="button" id="chapter-close" autofocus>关闭</button></div>'+
    '<div class="chapter-frame"><canvas id="chapter-picture" width="720" height="1280" role="img"></canvas>'+
    '<div id="chapter-list" role="group" aria-label="跳到一幕" hidden></div></div>'+
    '<div class="chapter-track"><button type="button" id="chapter-prev">上一幕</button>'+
    '<button type="button" id="chapter-play">暂停</button><button type="button" id="chapter-next">下一幕</button>'+
    '<button type="button" id="chapter-music" aria-pressed="false">开音乐</button></div>'+
    '<div id="chapter-skins" class="skin-choices" role="group" aria-label="切换皮肤"></div>';
  document.body.append(dialog);
  const stage=get('chapter-picture'), music=get('music-toggle'), menu=get('chapter-list');
  const play=get('chapter-play'), audio=get('chapter-music');
  let draw,timeline,at=0,playing=false,last,request,selected=-1;
  // Only a hosted, already public report can have a public chapter link.
  if (document.querySelector('[data-copy="link"]')) {
    const shareRoot=()=>{
      if (location.protocol==='http:' || location.protocol==='https:') {
        const u=new URL(document.body.classList.contains('landing')?'./share/harzva/':'./',location.href);
        u.search=''; u.hash='';
        return u.href;
      }
      return 'https://harzva.online/context-wrapped/share/harzva/';
    };
    const link=document.createElement('button');
    link.type='button';
    link.id='chapter-link';
    link.textContent='复制链接';
    link.setAttribute('aria-label','复制当前这幕的分享链接');
    get('chapter-close').before(link);
    link.onclick=async()=>{
      const target=shareRoot()+'?theme='+activeTheme.id+'&scene='+timeline.scenes[selected];
      try {
        await navigator.clipboard.writeText(target);
        link.textContent='已复制';
        clearTimeout(link.timer);
        link.timer=setTimeout(()=>{link.textContent='复制链接';},1800);
      } catch { window.prompt('复制这一幕的链接',target); }
    };
  }
  function reportDays(r) {
    if (Array.isArray(r?.daily) && (r.daily.length === 365 || r.daily.length === 366)) return r.daily.length;
    const y = Math.trunc(Number(r?.year)) || 2026;
    return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
  }
  function syncArtNote() {
    const note = get('art-note');
    if (!note) return;
    const days = reportDays(report);
    const motionBtn = get('motion-toggle');
    const movingOn = motionBtn ? motionBtn.getAttribute('aria-pressed') !== 'false' : !motion.matches;
    const on = movingOn && (document.body.classList.contains('music-on') || music?.getAttribute('aria-pressed') === 'true');
    note.textContent = on
      ? '外圈 ' + days + ' 天随音乐频谱律动，刻度越长表示输入越多'
      : '外圈 ' + days + ' 天，刻度越长表示输入越多';
  }
  function syncAudio() {
    const on=music.getAttribute('aria-pressed')==='true';
    audio.setAttribute('aria-pressed',String(on));
    audio.textContent=on?'关音乐':'开音乐';
    syncArtNote();
  }
  function render() {
    const {scene}=draw(at);
    if (selected!==scene) {
      selected=scene;
      const title=(scene+1)+' / '+timeline.scenes.length+'　'+timeline.labels[scene];
      stage.setAttribute('aria-label',title);
      get('chapter-title').textContent=title;
      get('chapter-prev').disabled=scene===0;
      get('chapter-next').disabled=scene===timeline.scenes.length-1;
      for (const [i,b] of [...menu.children].entries()) b.setAttribute('aria-current',String(scene===i));
    }
    play.textContent=playing?'暂停':at>=timeline.duration?'重播':'播放';
  }
  function tick(now) {
    if (!dialog.open || !playing) return;
    if (last==null) last=now;
    if (now-last>=1000/32) {
      at=Math.min(timeline.duration,at+(now-last)/1000);
      last=now;
      if (at>=timeline.duration) playing=false;
      render();
    }
    if (playing) request=requestAnimationFrame(tick);
  }
  function run(on) {
    cancelAnimationFrame(request);
    playing=on;
    if (playing && at>=timeline.duration) at=0;
    last=null;
    render();
    if (playing) request=requestAnimationFrame(tick);
  }
  function showMenu(on) {
    menu.hidden=!on;
    get('chapters-toggle').setAttribute('aria-expanded',String(on));
    if (on) { run(false); menu.children[selected]?.focus(); }
  }
  function seek(i) {
    if (i<0 || i>=timeline.labels.length) return;
    if (!menu.hidden) { showMenu(false); play.focus(); }
    at=(i+(playing?0:.55))*timeline.step;
    last=null;
    render();
  }
  function open(startKey) {
    if (dialog.open) return;
    timeline=plan(report);
    draw=create(stage,report);
    selected=-1;
    const initial=Math.max(0,timeline.scenes.indexOf(startKey));
    const still=motion.matches || !!startKey || get('motion-toggle').getAttribute('aria-pressed')!=='true';
    at=(initial+(still ? .55 : 0))*timeline.step;
    menu.replaceChildren();
    for (const [i,name] of timeline.labels.entries()) {
      const b=document.createElement('button');
      b.type='button';
      b.textContent=String(i+1).padStart(2,'0')+'　'+name;
      b.onclick=()=>seek(i);
      menu.append(b);
    }
    showMenu(false);
    syncAudio();
    dialog.showModal();
    RingPlayer.refresh();
    run(!still);
  }
  new MutationObserver(syncAudio).observe(music,{attributes:true,attributeFilter:['aria-pressed']});
  new MutationObserver(syncArtNote).observe(document.body,{attributes:true,attributeFilter:['class']});
  const motionBtn=get('motion-toggle');
  if (motionBtn) new MutationObserver(syncArtNote).observe(motionBtn,{attributes:true,attributeFilter:['aria-pressed']});
  audio.onclick=()=>music.click();
  get('chapter-prev').onclick=()=>seek(selected-1);
  get('chapter-next').onclick=()=>seek(selected+1);
  get('chapter-close').onclick=()=>dialog.close();
  get('chapters-toggle').onclick=()=>showMenu(menu.hidden);
  play.onclick=()=>{showMenu(false);run(!playing);};
  dialog.addEventListener('keydown',e=>{
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault(); seek(selected+(e.key==='ArrowLeft'?-1:1));
    }
  });
  dialog.addEventListener('cancel',e=>{
    if (!menu.hidden) {e.preventDefault();showMenu(false);get('chapters-toggle').focus();}
  });
  dialog.addEventListener('close',()=>{
    cancelAnimationFrame(request);
    playing=false;
    draw=null;
    stage.getContext('2d').clearRect(0,0,stage.width,stage.height);
    get('chapter-title').textContent='';
    menu.replaceChildren();
    RingPlayer.refresh();
  });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden && dialog.open) run(false); });
  motion.addEventListener('change',()=>{if (motion.matches && dialog.open) run(false);});
  let touch;
  stage.addEventListener('touchstart',e=>{touch=e.touches[0].clientX;},{passive:true});
  stage.addEventListener('touchend',e=>{
    const dx=e.changedTouches[0].clientX-touch;
    if (Math.abs(dx)>45) seek(selected+(dx<0?1:-1));
  },{passive:true});
  window.addEventListener('hashchange',()=>{
    if (!report) return;
    const hit=requestedTheme();
    if (hit && activeTheme!==hit) {
      report.theme=hit.id;
      apply(hit);
      if (dialog.open) { draw=create(stage,report); render(); }
    }
  });
  palette(get('skin-choices'));
  palette(get('chapter-skins'));
  get('watch-year').onclick=()=>open();
  window.WrappedViewer = Object.freeze({
    mount(r,paintArt) {
      const changed = report !== r;
      report=r;
      redraw=paintArt || (theme=>{
        const art=get('artwork');
        if (!art) return;
        art.style.backgroundColor=theme.bg;
        if (typeof window.artSVG==='function') art.innerHTML=window.artSVG(report,true);
        const daily=window.WrappedExhibit?.normalizeDaily?.(report) || report.daily || [];
        const peak=Math.max(1,...daily);
        const trace=window.ringTraces?.(daily.map(n=>Math.sqrt(n/peak)),theme.ring);
        const bars=window.WrappedExhibit?.outerBars?.(report,theme);
        if (trace) window.RingPlayer?.mount(art,trace,theme,bars);
      });
      if (!r.theme && activeTheme) r.theme=activeTheme.id;
      apply(skin(r.theme), changed);
      syncArtNote();
      lengthChanged(r);
    },lengthChanged,open,syncArtNote,requestedTheme
  });
})();
