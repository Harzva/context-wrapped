// All values come from this report. No raw log fields are inserted into HTML.
(() => {
  'use strict';
  const get = id=>document.getElementById(id);
  const put = (id,v)=>{ get(id).textContent = v; };
  const fmt = n=>n.toLocaleString('zh-CN');
  const pct = (a,b)=>a>0 && a/b<.005 ? '不到 1%' : Math.round(a*100/b)+'%';
  const tokens = n=>n>=1e8 ? (n/1e8).toFixed(2)+' 亿' : n>=1e4 ? (n/1e4).toFixed(1)+' 万' : fmt(n);
  const el = (tag,cls,text) => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text ?? '';
    return n;
  };
  function date(report,day) {
    const d = new Date(Date.UTC(report.year,0,day+1));
    return (d.getUTCMonth()+1)+' 月 '+d.getUTCDate()+' 日';
  }

  let active;
  function quote(r) {
    const x = r.insights, phrase = x.phrases[0], line = r.signature;
    put('words-title', line ? '这一年，反复说的那句话。' : phrase ? '常挂在嘴边的词。' : '每次开聊，都有自己的节奏。');
    if (line) {
      const phraseText = line.phrase.replace(/^(.{3,8}，)(.{2,8})$/, '$1\n$2');
      put('signature','「'+phraseText+'」');
      put('voice-count','在 '+fmt(line.sessions)+' 场对话中，完整说了 '+fmt(line.count)+' 次。');
    } else if (phrase) {
      put('signature','「'+phrase.name+'」');
      put('voice-count',fmt(x.short)+' 条短消息里，有 '+fmt(phrase.count)+' 条用到了这个词。');
    } else {
      put('signature',fmt(r.total - r.sessions)+' 次追问');
      put('voice-count','每场会话的首条输入之外，其余消息都算一次追问。');
    }
    put('voice-nudge',x.nudges ? '有 '+fmt(x.nudges)+' 次，整句话只有「继续」、continue 或意思相近的短句。' :
      x.repeat ? '同一句短消息，最多重复了 '+fmt(x.repeat)+' 次。' : '一场会话的输入中位数是 '+fmt(x.median)+' 条。');
    globalThis.updateQuoteOption?.(r);
  }
  function chart(key) {
    const x = active.insights, rows = x[key];
    const host = get('voice-chart');
    for (const b of document.querySelectorAll('[data-voice]')) b.setAttribute('aria-pressed',String(b.dataset.voice === key));
    host.replaceChildren();
    const peak = rows[0]?.count;
    for (const item of rows) {
      const row = el('div','rank-row');
      const track = el('span','rank-track'), fill = el('i','rank-fill');
      fill.style.setProperty('--bar-width', item.count/peak*100+'%');
      track.append(fill);
      row.append(el('span','rank-name',item.name),track,el('span','rank-count',fmt(item.count)+' 条'));
      host.append(row);
    }
    if (!rows.length) host.append(el('p','empty-chart',key === 'phrases' ? '暂时没有出现两次以上的常用词。' : '这些消息没有匹配到词库里的分类。'));
    put('voice-caption',key === 'phrases' ? '只统计不超过 120 个字符的输入，每条消息中的同一个词只计一次。' :
      '共分析 '+fmt(x.classified)+' 条输入'+(key === 'intents' ? '，其中 '+fmt(x.tagged)+' 条能识别出动作' : '')+'。一条可以归入多类。');
  }
  function behavior(r) {
    const x = r.insights, m = x.shift;
    let text = '';
    if (m) {
      text = '到了追问时，「'+m.name+'」更常出现。从开场的 '+pct(m.first,x.first)+' 到追问的 '+pct(m.follow,x.follow)+'。';
    } else if (x.first>=5 && x.follow>=5 && x.opening && x.next) {
      text = '纳入分类的 '+fmt(x.first)+' 条开场白里，「'+x.opening.name+'」最常见（'+fmt(x.opening.count)+' 条）。在 '+fmt(x.follow)+' 条追问里，排第一的是「'+x.next.name+'」（'+fmt(x.next.count)+' 条）。';
    } else if (x.multiDay) text = fmt(x.multiDay)+' 场对话跨了不止一天。';
    put('follow-insight',text);
    get('follow-insight').hidden = !text;
    const d = r.depth[3];
    const summary = d ? '超过 20 轮的会话只有 '+pct(d,r.sessions)+'，却占了 '+pct(x.deepInputs,r.total)+' 的输入。' :
      '一场对话的输入中位数是 '+fmt(x.median)+' 条。';
    put('depth-insight',(d && d/r.sessions<.25 && x.deepInputs/r.total>d/r.sessions*1.5 ? summary :
      '会话输入中位数为 '+fmt(x.median)+' 条，最长一次有 '+fmt(r.longest)+' 条。')+
      (x.multiDay ? '有 '+fmt(x.multiDay)+' 场跨日对话。' : ''));
  }
  function model(r) {
    const x = r.insights, archive = r.archive;
    get('model-story').hidden = !(archive || x.modelSessions || x.tokenSessions);
    if (archive) {
      put('model-label','原档案 · 常用模型');
      put('model-hero',archive.model);
      put('model-copy','在 '+fmt(archive.withModel)+' 场记录了模型的会话中，'+fmt(archive.modelCount)+' 场使用它。'+fmt(archive.withTokens)+' 场记录了用量，合计 '+tokens(archive.tokens)+' Token，单场最高 '+tokens(archive.peak)+'。');
      put('model-basis','来自原档案的 '+fmt(archive.sessions)+' 个会话样本，含没有可用文字的记录。模型和用量覆盖范围有重叠，和本页的 '+fmt(r.sessions)+' 场文字会话分开统计。');
    } else if (x.modelSessions || x.tokenSessions) {
      const best = x.models[0];
      put('model-label',best ? '常用模型家族' : '已记录用量');
      put('model-hero',best ? best.name : tokens(x.tokens)+' Token');
      put('model-copy',(best ? '识别出模型的 '+fmt(x.modelSessions)+' 场会话里，'+fmt(best.count)+' 场用过 '+best.name+'。' : '') +
        (x.tokens ? fmt(x.tokenSessions)+' 场有用量记录，合计 '+tokens(x.tokens)+' Token，单场最多 '+tokens(x.peakTokens)+'。' : '这批记录没有可核对的用量。'));
      put('model-basis','一场可以出现多个模型家族。只汇总能核对的用量，各工具缓存统计不同，不能直接换算费用。');
    } else {
      for (const k of ['model-label','model-hero','model-copy','model-basis']) put(k,'');
    }
    put('archive-note',archive ?
      archive.note :
      '仅统计有有效输入的会话。若包含可匹配的 Codex 或 Claude 用量，会累加可核对的计数增量或去重后的消息用量。缺少记录时不推算。');
  }
  function advice(r) {
    const x = r.insights;
    const host = get('advice-list');
    const list = [];
    if (x.nudges >= 3) list.push(['给「继续」加一个终点',fmt(x.nudges)+' 次简短续聊',
      '下次补上停止条件。例如「继续改到手机上不换行，发我前后对比图」。']);
    if (r.longest > 20) list.push(['在长对话里留个书签','最长 '+fmt(r.longest)+' 轮',
      '做完一个阶段，让 AI 写下已定的决定、没解决的问题和下一步。隔天从这里接着做。']);
    if (x.night>=10 && x.night/r.total>=.18) list.push(['把夜里的收尾交给清单',pct(x.night,r.total)+' 的输入在深夜',
      '23 点到次日 5 点前有 '+fmt(x.night)+' 条输入。收工前让 AI 列出明早最需要确认的三件事。']);
    if (x.multiDay>=2) list.push(['把跨日进度写在一起',fmt(x.multiDay)+' 场跨日会话',
      '每次结束时更新一份进度摘要，写清上次做到了哪、这次还有哪些变化。']);
    if (x.repeat>=3) list.push(['把常用指令存成模板','同一句话出现 '+fmt(x.repeat)+' 次',
      '把相同的要求留下来，给目标、输入和交付形式各留一个空位。']);
    if (r.sessions>=5 && r.depth[0]/r.sessions>.55) list.push(['把验收要求放进第一句',fmt(r.depth[0])+' 场只发了一条消息',
      '对于希望一次完成的请求，先说用途和读者，再给一个合格结果的例子。']);
    if (r.longest>=6 && !list.length) list.push(['试试先定一份提纲','单场最多 '+fmt(r.longest)+' 轮',
      '先把结果拆成几步，逐步核对。下次可以比较，哪些步骤还需要反复说明。']);
    host.replaceChildren();
    put('advice-note',list.length ? '根据这批记录挑出的建议。输入次数只能说明使用方式，无法衡量工作质量。' : '');
    if (!list.length) host.append(el('p','chart-insight','这批记录暂时不足以判断重复习惯。保留几次完整的多轮讨论，再来看看。'));
    for (const [title,evidence,copy] of list.slice(0,3)) {
      const row = el('div','advice-line');
      row.append(el('span','advice-evidence',evidence),el('h3','',title),el('p','',copy));
      host.append(row);
    }
  }
  function draw(r) {
    active = r;
    put('notes-title',r.archive ? '这半年的三个发现。' : '我的智能体读到了什么');
    get('reading-notes').hidden = !r.notes?.length;
    get('observations').replaceChildren(...(r.notes || []).map(text=>el('p','',text)));
    const x = r.insights;
    const first = date(r,r.daily.findIndex(Boolean)), last = date(r,r.daily.findLastIndex(Boolean));
    const scope = first === last ? first : first+' 至 '+last;
    put('report-owner',r.byline ? r.byline+' ' : r.archive ? 'Harzva ' : document.body.classList.contains('personal-view') ? '我' : '你');
    put('overview-lede',scope+'，活跃日平均输入 '+(r.total/r.days).toFixed(1)+' 次。');
    put('report-mode-note',(r.byline ? r.byline+' 的记录' : r.archive ? 'Harzva 的真实记录 · 上海时间' : '仅统计所选记录')+
      (x.projects ? ' · '+fmt(x.projects)+' 个项目' : '') + (x.agents ? ' · '+fmt(x.agents)+' 个助手标识' : '')+' · 缺少记录的月份显示为零');
    const peak = x.peakDay, month = r.months.indexOf(Math.max(...r.months));
    put('month-title',r.days>1 ? (month+1)+' 月最忙，'+fmt(r.months[month])+' 次输入。' : '每个月的记录。');
    const ordered = r.months.map((n,i)=>({n,i})).sort((a,b)=>b.n-a.n);
    const pair = ordered.slice(0,2).sort((a,b)=>a.i-b.i);
    const share = (pair[0].n+pair[1].n)/r.total;
    put('month-narrative',share >= .45 && r.months.filter(Boolean).length >= 4
      ? (pair[0].i+1)+' 月和 '+(pair[1].i+1)+' 月占了全部输入的 '+Math.round(share*100)+'%。点选月份查看细节。' : '点选月份，查看活跃天数、最忙的一天和常用工具。');
    put('rhythm-title',date(r,peak)+'，一天聊了 '+fmt(r.daily[peak])+' 次。');
    put('collab-title',r.depth[3] && x.deepInputs/r.total>.5 && r.depth[3]/r.sessions<.2 ?
      fmt(r.depth[3])+' 场长对话，占了过半输入。' : '一问一答，还是深入讨论？');
    quote(r);
    chart('intents');
    behavior(r);
    model(r);
    advice(r);
  }
  for (const tab of document.querySelectorAll('[data-voice]')) tab.addEventListener('click',()=>chart(tab.dataset.voice));
  globalThis.WrappedStory = {draw,quote};
})();
