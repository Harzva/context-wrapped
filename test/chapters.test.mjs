import test from 'node:test';
import assert from 'node:assert/strict';
import '../docs/pricing.js';
import '../docs/themes.js';
import '../docs/chapters.js';
import '../docs/example.js';
import '../local/insights.js';
import '../local/stats.js';

const {plan,layoutCloud,create}=WrappedChapters;
const author=WrappedExample;
const full=['cover','phrase','cloud','intent','tools','model','tokens','months','calendar','depth','radar','advice','finale'];

test('the full and short cuts share an integral video and audio clock',()=>{
  const a=plan(author), b=plan({...author,short:true});
  assert.deepEqual(a.scenes,full);
  assert.deepEqual(b.scenes,['cover','phrase','cloud','calendar','depth','finale']);
  for (const c of [a,b]) {
    assert.equal(c.frames,c.scenes.length*128);
    assert.equal(c.duration,c.frames/30);
    assert.equal(Math.round(48000*c.duration),c.scenes.length*200*1024);
  }
  assert.equal(b.duration,25.6);
  const stats=WrappedStats.build([{ts:new Date(2026,0,1).getTime(),session:1,tool:'Other'}])[0];
  assert.deepEqual(plan(stats).scenes,['cover','phrase','calendar','depth','finale']);
  assert.deepEqual(plan({...stats,short:true}).scenes,plan(stats).scenes);
  const withUsage={...stats,insights:{...stats.insights,models:[{name:'GPT',count:1}],modelSessions:1}};
  assert.ok(plan(withUsage).scenes.includes('model'));
  assert.ok(!plan(withUsage).scenes.includes('tokens'));
  assert.ok(!plan({...author,archive:undefined}).scenes.includes('model'));
});

test('word and domain counts are per message, bounded and free of prompt excerpts',()=>{
  const privateMarker='unlisted-project-word';
  const terms=['优化优化 UI 页面 '+privateMarker+' /private/服务器','优化 UI 界面 页面 '+privateMarker+' /private/服务器',
    '测试'.repeat(90),'测试'.repeat(90),'look at the build','look at the build',
    'http://example.invalid/模型 '+privateMarker,'http://example.invalid/模型 '+privateMarker];
  const messages=terms.map((text,i)=>({signs:{...WrappedInsights.classify(text),template:i===2||i===3?1:0},
    session:1,tool:'Codex',ts:new Date(2026,5,1,11,0,i).getTime()}));
  const {wordCloud,radar}=WrappedStats.build(messages)[0].insights;
  assert.ok(!JSON.stringify(messages).includes(privateMarker));
  assert.deepEqual(new Map(wordCloud.map(w=>[w.name,w.count])),new Map([['优化',2],['UI',2],['页面',2],['Build',2],['Project',4]]));
  assert.equal(radar.length,8);
  assert.equal(radar.find(d=>d.name==='交互设计').count,2);
  assert.equal(radar.find(d=>d.name==='自动化').count,1);
  assert.equal(radar.find(d=>d.name==='模型评测').count,0);
  assert.equal(author.insights.wordCloud.length,60);
  assert.equal(author.insights.wordCloud.find(w=>w.name==='优化').count,933);
  assert.ok(author.insights.radar.every(d=>d.count<=author.insights.classified));
});

function recorder() {
  const calls=[],stack=[];
  const state={globalAlpha:1,transform:[]};
  const context={
    save(){stack.push({...state});}, restore(){Object.assign(state,stack.pop());},
    translate(...args){state.transform=[...state.transform,'translate',...args];},
    scale(...args){state.transform=[...state.transform,'scale',...args];},
    rotate(n){state.transform=[...state.transform,'rotate',n];},
    setTransform(...args){state.transform=args;},
    measureText(word){return {width:[...word].length*parseFloat(state.font.split(' ')[1])};},
    fillText(...args){calls.push([args,state.transform,state.font,state.textAlign,state.globalAlpha]);},
    createRadialGradient(){return {addColorStop(){}};},
    createLinearGradient(){return {addColorStop(){}};}
  };
  const ctx=new Proxy(context,{
    get(target,key){return target[key] ?? state[key] ?? (()=>{});},
    set(_,key,value){state[key]=value;return true;}
  });
  return {ctx,calls,stack,width:720,height:1280,getContext:()=>ctx};
}

test('cloud packing is deterministic, bounded, and collision-free',()=>{
  const {ctx}=recorder(), words=author.insights.wordCloud;
  const placed=layoutCloud(ctx,words);
  assert.deepEqual(placed,layoutCloud(ctx,words));
  assert.ok(placed.length>=15);
  for(const [i,b] of placed.entries()){
    assert.ok(b.x-b.w/2>=0 && b.x+b.w/2<=592 && b.y-b.h/2>=0 && b.y+b.h/2<=584);
    for(const a of placed.slice(0,i)) assert.ok(Math.abs(a.x-b.x)*2>=a.w+b.w || Math.abs(a.y-b.y)*2>=a.h+b.h);
  }
});

test('six skins keep the same words at the same baselines through beats and cuts',()=>{
  assert.deepEqual(WrappedThemes.list.map(t=>t.id),['aurora','dusk','swiss','celadon','paper','toybox']);
  assert.equal(WrappedThemes.find('m').name,'东方青绿');
  assert.equal(WrappedThemes.find('invalid'),undefined);
  globalThis.ringTraces=()=>()=>{};
  try {
    for (const theme of WrappedThemes.list) {
      const canvas=recorder(),draw=create(canvas,{...author,theme:theme.id},true);
      for (let i=0;i<full.length;i++) {
        let first;
        for (const frame of [0,1,8,15,16,64,99,124,127]) {
          canvas.calls.length=0;
          assert.equal(draw((i*128+frame)/30).scene,i);
          assert.equal(canvas.stack.length,0);
          assert.ok(canvas.calls.length>4);
          if (!frame) first=canvas.calls.slice();
          else assert.deepEqual(canvas.calls,first,theme.id+' '+full[i]+' frame '+frame);
        }
      }
      assert.equal(draw(1000).scene,full.length-1);
    }
  } finally { delete globalThis.ringTraces; }
});

test('upgraded chapters showcase multi-model diversity, LiteLLM valuation, scale volume, and sanitize hostile strings', () => {
  globalThis.ringTraces = () => () => {};
  try {
    const canvas = recorder();
    const draw = create(canvas, author, true);
    const textsFor = sceneName => {
      const idx = full.indexOf(sceneName);
      assert.ok(idx >= 0, `missing scene ${sceneName}`);
      canvas.calls.length = 0;
      draw((idx * 128 + 16) / 30);
      return canvas.calls.map(c => String(c[0][0])).join(' | ');
    };

    const coverText = textsFor('cover');
    assert.match(coverText, /3,818/);
    assert.match(coverText, /906\.7 万字/);

    const modelText = textsFor('model');
    assert.match(modelText, /gpt-6\.2-sol/);
    assert.match(modelText, /gpt-6-astra/);
    assert.match(modelText, /gpt-6\.1-sol/);
    assert.match(modelText, /\$21,574|LiteLLM/);
    assert.match(modelText, /样本缓存命中率 98\.1%/);
    assert.match(modelText, /预计省下 \$/);

    const tokenText = textsFor('tokens');
    assert.match(tokenText, /654\.78 亿/);
    assert.match(tokenText, /\$21,574/);
    assert.match(tokenText, /¥15\.64 万/);
    assert.match(tokenText, /样本缓存命中率 98\.1%/);

    const finaleText = textsFor('finale');
    assert.match(finaleText, /3,818/);
    assert.match(finaleText, /\$21,574/);

    // Local report with >5 distinct models must report true unique modelTotalCount (not capped at 5)
    const eightModels = [
      'gpt-5.4', 'gpt-5.3-codex', 'claude-opus-4-6', 'claude-sonnet-4-5',
      'gemini-2.5-pro', 'kimi-k2.5', 'deepseek-chat', 'qwen3-coder-plus'
    ].map((name, i) => ({ name, count: 10 - i, tokens: (10 - i) * 100_000 }));
    const localMulti = {
      ...author,
      archive: undefined,
      insights: {
        ...author.insights,
        models: eightModels,
        modelSessions: 30,
        tokenSessions: 30,
        tokens: eightModels.reduce((s, m) => s + m.tokens, 0),
        peakTokens: 1_000_000
      }
    };
    const multiCanvas = recorder();
    const drawMulti = create(multiCanvas, localMulti, false);
    const multiPlan = plan(localMulti);
    const modelIdx = multiPlan.scenes.indexOf('model');
    assert.ok(modelIdx >= 0);
    multiCanvas.calls.length = 0;
    drawMulti((modelIdx * 128 + 16) / 30);
    const multiModelText = multiCanvas.calls.map(c => String(c[0][0])).join(' | ');
    assert.match(multiModelText, /8/);
    assert.match(multiModelText, /除前 5 外，还有其余 3 款模型参与协作。/);

    // Hostile/private model names & signature paths must NEVER reach fillText
    const hostile = {
      ...author,
      byline: '/Users/alice/evil',
      signature: { phrase: '/Users/alice/secret-phrase', count: 99, sessions: 5 },
      archive: {
        ...author.archive,
        model: '/Users/alice/private-model',
        models: [
          { name: '/Users/alice/private-model', sessions: 100, tokens: 1_000_000 },
          { name: 'sk-1234567890abcdef12345', sessions: 50, tokens: 500_000 },
          { name: 'https://evil.example/model', sessions: 20, tokens: 200_000 },
          { name: 'unknown-private-corp-model', sessions: 10, tokens: 100_000 },
          { name: 'gpt-5.4', sessions: 5, tokens: 50_000 }
        ]
      }
    };
    const safeCanvas = recorder();
    const drawHostile = create(safeCanvas, hostile, false);
    const planHostile = plan(hostile);
    let renderedAll = '';
    for (let i = 0; i < planHostile.scenes.length; i++) {
      safeCanvas.calls.length = 0;
      drawHostile((i * 128 + 16) / 30);
      renderedAll += ' ' + safeCanvas.calls.map(c => String(c[0][0])).join(' ');
    }
    assert.match(renderedAll, /gpt-5\.4/);
    assert.doesNotMatch(renderedAll, /\/Users\/alice|private-model|sk-1234567890|evil\.example|unknown-private-corp|secret-phrase/);
  } finally {
    delete globalThis.ringTraces;
  }
});

test('models chapter renders exact cache hit rate, hides savings under pricingHidden, and omits fake numbers when unsplit', () => {
  globalThis.ringTraces = () => () => {};
  try {
    const exactReport = {
      ...author,
      archive: undefined,
      insights: {
        ...author.insights,
        models: [
          { name: 'gpt-5.4', count: 12, tokens: 1_020_000, inputTokens: 20_000, cacheReadTokens: 980_000, cacheWriteTokens: 0, outputTokens: 20_000 },
          { name: 'claude-sonnet-4-5', count: 8, tokens: 530_000, inputTokens: 80_000, cacheReadTokens: 400_000, cacheWriteTokens: 20_000, outputTokens: 30_000 }
        ],
        tokenBreakdown: { input: 100_000, cacheRead: 1_380_000, cacheWrite: 20_000, output: 50_000 },
        modelSessions: 20,
        tokenSessions: 20,
        tokens: 1_550_000,
        peakTokens: 400_000
      }
    };

    const renderScene = (rep, sceneName) => {
      const p = plan(rep);
      const idx = p.scenes.indexOf(sceneName);
      assert.ok(idx >= 0, `missing scene ${sceneName}`);
      const c = recorder();
      const d = create(c, rep, false);
      d((idx * 128 + 16) / 30);
      return c.calls.map(call => String(call[0][0])).join(' | ');
    };

    // Overall exact hit rate: 1,380,000 / (1,380,000 + 100,000 + 20,000) = 92.0%
    const modelText = renderScene(exactReport, 'model');
    assert.match(modelText, /缓存命中率 92\.0%/);
    assert.match(modelText, /预计省下 \$/);
    assert.match(modelText, /缓存 98\.0%/);
    assert.match(modelText, /缓存 80\.0%/);
    const tokenText = renderScene(exactReport, 'tokens');
    assert.match(tokenText, /实测缓存命中率 92\.0%/);

    // pricingHidden hides dollar savings while keeping cache hit rate visible
    const hiddenText = renderScene({ ...exactReport, pricingHidden: true }, 'model');
    assert.match(hiddenText, /缓存命中率 92\.0%/);
    assert.doesNotMatch(hiddenText, /预计省下|\$/);

    // No split and no empiricalMix: zero fake cache hit rate text
    const unsplitReport = {
      ...author,
      archive: undefined,
      insights: {
        ...author.insights,
        models: [
          { name: 'gpt-5.4', count: 5, tokens: 500_000 },
          { name: 'claude-sonnet-4-5', count: 3, tokens: 300_000 }
        ],
        tokenBreakdown: null,
        modelSessions: 8,
        tokenSessions: 8,
        tokens: 800_000,
        peakTokens: 200_000
      }
    };
    const unsplitText = renderScene(unsplitReport, 'model');
    assert.doesNotMatch(unsplitText, /缓存命中率|样本缓存命中率/);

    // Solo model with exact split renders cache hit rate cleanly
    const soloExact = {
      ...exactReport,
      insights: {
        ...exactReport.insights,
        models: [exactReport.insights.models[0]],
        tokenBreakdown: { input: 20_000, cacheRead: 980_000, cacheWrite: 0, output: 20_000 }
      }
    };
    const soloText = renderScene(soloExact, 'model');
    assert.match(soloText, /缓存命中率 98\.0%/);
    assert.match(soloText, /预计省下 \$/);
  } finally {
    delete globalThis.ringTraces;
  }
});
