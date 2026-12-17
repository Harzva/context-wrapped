// Shared reading controls. The site can play the artwork directly from the
// published figures, without a video file, an importer or an analysis service.
(() => {
  'use strict';
  const get = id=>document.getElementById(id);
  const fmt = n=>n.toLocaleString('zh-CN');
  const {list,get:skin,paint} = WrappedThemes;
  const {plan,layoutCloud,radarPoints,create} = WrappedChapters;
  const NS = 'http://www.w3.org/2000/svg';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let report,redraw,activeTheme;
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
  function words(terms) {
    const {ctx,svg}=chart('word-cloud','高频词及提到它的消息数');
    const boxes=layoutCloud(ctx,terms,592,584);
    const c=activeTheme, colors=[c.ink,c.aqua,c.violet,c.orchid,c.muted];
    const details=get('term-list');
    details.replaceChildren();
    for (const w of terms) {
      const item=document.createElement('li');
      item.textContent=w.name+' · '+fmt(w.count);
      details.append(item);
    }
    let selected;
    for (const b of boxes) {
      const g=svgNode(svg,'g',{role:'button',tabindex:0,'aria-pressed':'false',
        'aria-label':b.name+'，'+fmt(b.count)+' 条',transform:'translate('+(24+b.x)+' '+(28+b.y)+')'});
      svgNode(g,'rect',{x:-b.w/2,y:-b.h/2,width:b.w,height:b.h,fill:'transparent'});
      svgNode(g,'text',{'text-anchor':'middle','font-size':b.size,'font-weight':b.weight,
        fill:colors[b.group]||c.ink,y:Math.round(b.size*.34)},b.name);
      const choose=()=>{
        selected?.setAttribute('aria-pressed','false');
        selected=g;
        g.setAttribute('aria-pressed','true');
        get('word-count').textContent='「'+b.name+'」出现在 '+fmt(b.count)+' 条输入里。';
      };
      g.addEventListener('click',choose);
      g.addEventListener('keydown',event=>{
        if (event.key===' ' || event.key==='Enter') {event.preventDefault();choose();}
      });
      if (!selected) choose();
    }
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
  function atlas() {
    const x=report.insights || {}, showWords=x.wordCloud?.length>=3;
    const showRadar=x.radar?.length===8 && x.radar.filter(a=>a.count>0).length>=2;
    get('atlas').hidden=!showWords && !showRadar;
    get('word-block').hidden=!showWords;
    get('radar-block').hidden=!showRadar;
    get('term-details').open=false;
    for (const id of ['word-cloud','word-count','term-list','radar-plot','radar-note']) get(id).replaceChildren();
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
  function apply(theme) {
    activeTheme=theme;
    document.body.dataset.skin=theme.id;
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
    atlas();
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
  function syncAudio() {
    const on=music.getAttribute('aria-pressed')==='true';
    audio.setAttribute('aria-pressed',String(on));
    audio.textContent=on?'关音乐':'开音乐';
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
  palette(get('skin-choices'));
  palette(get('chapter-skins'));
  get('watch-year').onclick=()=>open();
  window.WrappedViewer = Object.freeze({
    mount(r,paintArt) {
      report=r;
      redraw=paintArt;
      if (!r.theme && activeTheme) r.theme=activeTheme.id;
      apply(skin(r.theme));
      lengthChanged(r);
    },lengthChanged,open
  });
})();
