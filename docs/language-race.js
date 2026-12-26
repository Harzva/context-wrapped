// A visual punchline, not a historical dataset. The two scales are independent.
// Only dictionary counts enter the reader. Never build rows from quotes or logs.
(() => {
  'use strict';
  const classic = ['Python','Java','JavaScript','C','C++','C#','PHP','Swift','Kotlin','TypeScript']
    .map((name,i) => ({
      name, count:[92.1,82.7,80.2,69.9,66.5,64.3,50.4,47.9,44.5,40.6][i],
      color:['#54e5c6','#ff955c','#ffd76a','#80b4ff','#8e9dff','#c399ff','#c5cfe6','#ff878d','#e9a3fa','#68c4ff'][i]
    }));
  const accent = '#e2fa62';
  const vocabulary = new Set(('直接实现 用中文回答 继续 不要解释 修复这个报错 按这个需求做 跑一下 优化一下 为什么不行 再改一版 帮我 改一下 试一下 看一下 再来 再改 看看 检查一下 能不能 确认一下 直接做 生成一个 发给我 不要 再就是 有没有 试试 先把 可不可以 怎么做 我觉得 我希望 我想 为什么 注意 直接 please continue').split(' '));
  function ranking(report) {
    const x=report?.insights || {};
    const source=x.commandRanking ?? x.phrases;
    const rows=[], seen=new Set();
    if (!Array.isArray(source) || report.metadataOnly) return rows;
    for (const item of source) {
      const name=item?.name, count=item?.count;
      if (!vocabulary.has(name) || seen.has(name) || !Number.isSafeInteger(count) || count<1 || count>report.total) continue;
      seen.add(name);
      rows.push({name,count,color:accent});
    }
    return rows.sort((a,b)=>b.count-a.count).slice(0,10);
  }
  function title(report) {
    const owner=report.byline || (report.archive?'Harzva':'你');
    return owner+(/[a-z0-9]$/i.test(owner)?' ':'')+'最常用的编程语言';
  }
  const number=n=>n.toLocaleString('zh-CN');
  let observer;
  function mount(report) {
    if(typeof document==='undefined')return;
    const anchor=document.getElementById('report');
    if (!anchor?.after || !document.createElement) return;
    const rows=ranking(report);
    observer?.disconnect();
    document.getElementById('languages')?.remove();
    document.getElementById('language-jump')?.remove();
    const node=(parent,tag,cls,text)=>{
      const elem=document.createElement(tag);
      if(cls)elem.className=cls;
      if(text!=null)elem.textContent=text;
      parent?.append(elem);
      return elem;
    };
    const box=node(null,'section','page-width lang-section');
    box.id='languages';
    box.setAttribute('aria-labelledby','language-title');
    anchor.after(box);
    const head=node(box,'div','lang-head');
    node(head,'h2','',title(report)).id='language-title';
    if (!rows.length) {
      node(box,'p','lang-note', report.metadataOnly
        ? '这份年报只有会话元数据，无法统计常用指令。'
        : '当年没有匹配到词表里的短指令，暂时无法排名。');
      return;
    }
    const links=document.querySelector('.hero-copy .reader-links, .hero-copy .hero-tools');
    if(links){
      const link=node(null,'a','lang-jump','编程语言榜 ↓');
      link.id='language-jump'; link.href='#languages'; links.prepend(link);
    }
    const actions=node(head,'div','lang-actions');
    const board=node(box,'div','lang-board');
    const boardSide=(right,list)=>{
      const side=node(board,'div',right?'lang-side lang-now':'lang-side');
      node(side,'div','lang-caption',right?'你的对话框 · 命中条数':'经典语言 · 示意热度');
      const chart=node(side,'ol','lang-list');
      chart.setAttribute('aria-label',right?report.year+' 年常用指令':'2018 年编程语言示意榜');
      for(const [i,item] of list.entries()){
        const row=node(chart,'li','lang-item');
        row.style.setProperty('--bar',item.color);
        row.style.setProperty('--delay',(i*36+(right?510:0))+'ms');
        node(row,'span','lang-rank',i+1).setAttribute('aria-hidden','true');
        const track=node(row,'span','lang-track');
        track.style.setProperty('--ratio',100*item.count/list[0].count+'%');
        node(track,'span','lang-fill');
        node(track,'span','lang-label',item.name);
        node(track,'span','lang-ink',item.name).setAttribute('aria-hidden','true');
        node(row,'span','lang-count',number(item.count));
      }
      if(right && list.length<8) {
        const aside=node(side,'div','lang-aside');
        node(aside,'span','','年度第一名');
        node(aside,'strong','','「'+list[0].name+'」');
        node(aside,'span','',number(list[0].count)+' 条输入');
      }
      node(side,'div','lang-source',right?'数据来源：你的对话框':'梗图示意 · 非历史统计');
      node(side,'div','lang-year',right?report.year:2018);
      const line=node(side,'div','lang-line');
      line.setAttribute('aria-hidden','true');
      for(let i=0;i<9;i++) node(line,'i',i===(right?8:0)?'is-year':'');
    };
    boardSide(false,classic); boardSide(true,rows);
    const photoFinish=rows.findIndex((item,i)=>i>0 && rows[i-1].count-item.count===1);
    if(photoFinish>0) {
      const lead=rows[photoFinish-1], next=rows[photoFinish];
      node(box,'p','lang-close','「'+lead.name+'」以 '+number(lead.count)+' 比 '+number(next.count)+' 险胜「'+next.name+'」。就差一条。');
    }
    const note='右侧按 '+report.year+' 年'+(report.insights?.commandRanking?'固定词表命中的短指令':'已收录的常用短语')+'排序。同一条输入中每个词只算一次，两榜刻度独立。';
    node(box,'p','lang-note',note);
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const replay=()=>{
      if (motion.matches) return;
      board.classList.remove('lang-playing');
      void board.offsetWidth;
      board.classList.add('lang-playing');
    };
    const play=node(actions,'button','lang-replay','重播对比 ↻');
    play.type='button';play.onclick=replay;
    if(!report.short && window.WrappedViewer?.open) {
      const open=node(actions,'button','','看这一幕 ↗');
      open.type='button';open.onclick=()=>window.WrappedViewer.open('languages');
    }
    if (typeof IntersectionObserver!=='undefined' && !motion.matches) {
      observer=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)){observer.disconnect();replay();}
      },{threshold:0.22});
      observer.observe(board);
    }
  }

  // Both columns stay visible at phone width. Type and numbers stay fixed.
  function draw(ctx,report,progress,reduced) {
    const rows=ranking(report);
    if(!rows.length)return;
    const ink='#f7f7ff',muted='#c0c6e0';
    const text=(s,x,y,size,color=ink,weight=600,align='left',maxWidth=650)=>{
      ctx.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",Arial,sans-serif';
      ctx.textAlign=align;ctx.fillStyle=color;
      ctx.fillText(String(s),x,y,maxWidth);
    };
    const rect=(x,y,w,h,r,color)=>{
      if(w<.3)return;
      ctx.fillStyle=color;
      ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(x,y,w,h,Math.min(w/2,r));
      else ctx.rect(x,y,w,h);
      ctx.fill();
    };
    ctx.save();
    ctx.fillStyle='#0c1025';ctx.fillRect(0,0,720,1280);
    ctx.fillStyle='#16182e';ctx.fillRect(360,0,360,1280);
    const ease=t=>1-(1-Math.max(0,Math.min(1,t)))**3;
    text('CONTEXT WRAPPED    /    '+report.year,30,61,21,muted);
    text('TOP '+rows.length,690,61,22,accent,700,'right');
    text(title(report),28,137,51,ink,760,'left',664);
    for(const [side,list] of [classic,rows].entries()) {
      const x=side*360;
      text(side?'你的对话框 · 命中条数':'经典语言 · 示意热度',x+22,205,24,side?accent:muted);
      for (const [i,item] of list.entries()){
        const y=237+67*i;
        const motion=reduced?1:ease((progress-.012*i-(side ? .19 : 0))/.23);
        const width=217*item.count/list[0].count*motion;
        text(i+1,x+41,y+35,22,i===0?'#ffde88':muted,620,'right');
        rect(x+52,y,217,50,9,'#2a304b');
        rect(x+52,y,width,50,9,item.color);
        // Split the label colour exactly at the data edge so short bars stay legible.
        for(const front of [false,true]){
          ctx.save();ctx.beginPath();ctx.rect(x+52+(front?0:width),y,front?width:217-width,50);ctx.clip();
          text(item.name,x+62,y+35,26,front?'#0b1024':ink,680,'left',198);ctx.restore();
        }
        text(number(item.count),x+346,y+35,24,side?accent:ink,620,'right',72);
      }
      if (side && list.length<8) {
        text('年度第一名',x+180,815,22,muted,550,'center');
        text('「'+list[0].name+'」',x+180,880,44,accent,700,'center',318);
      }
      text(side?'数据来源：你的对话框':'梗图示意 · 非历史统计',x+180,959,24,side?accent:muted,600,'center',322);
      text(side?report.year:2018,x+180,1095,115,side?accent:ink,820,'center',307);
      rect(x+35,1150,290,3,1,side?accent:muted);
      for(let n=0;n<9;n++){
        const r=n===(side?8:0)?10:5;
        rect(x+35+n*36.25-r,1152-r,r*2,r*2,r,side?accent:ink);
      }
    }
    text('左右独立刻度  ·  短指令按命中消息数统计',360,1232,22,muted,500,'center');
    ctx.restore();
  }
  globalThis.WrappedLanguages=Object.freeze({ranking,mount,draw,title});
})();
