import test from 'node:test';
import assert from 'node:assert/strict';
import '../docs/themes.js';
import '../docs/toybox-mascot.js';
import '../docs/toybox-scenes.js';
import '../docs/toybox-extra-scenes.js';
import '../docs/language-race.js';
import '../docs/chapters.js';
import '../docs/example.js';

const {ranking,title,draw}=globalThis.WrappedLanguages;
const {plan}=globalThis.WrappedChapters;
const sample=globalThis.WrappedExample;
const report={...sample,archive:undefined,year:2025,byline:'小林',
  insights:{...sample.insights,commandRanking:[{name:'继续',count:8},{name:'跑一下',count:9}]}};

test('language comparison is per report, never personal sample data for missing counts',()=>{
  assert.equal(title(report),'小林最常用的编程语言');
  assert.equal(title({...report,byline:''}),'你最常用的编程语言');
  assert.deepEqual(ranking(report).map(r=>r.name),['跑一下','继续']);
  assert.equal(ranking(sample).length,6);
  assert.equal(ranking({...report,metadataOnly:true}).length,0);
  assert.equal(ranking({...report,insights:{...report.insights,commandRanking:[]}}).length,0);
  assert.equal(ranking({total:10,insights:{commandRanking:[
    {name:'<svg onload=alert()>',count:1},{name:'继续',count:-1},
    {name:'看看',count:20},{name:'任意私人原文',count:4}
  ]}}).length,0);
});

test('all six themes include exactly one full-length comparison while short cuts retain their timing',()=>{
  for (const {id:theme} of WrappedThemes.list){
    const full=plan({...report,theme}), short=plan({...report,theme,short:true});
    const i=full.scenes.indexOf('languages');
    assert.ok(i>0 && i===full.scenes.lastIndexOf('languages'));
    assert.equal(full.labels[i],'编程语言榜');
    assert.ok(!short.scenes.includes('languages'));
    assert.equal(short.frames,6*128);
    assert.ok(!plan({...report,theme,insights:{}}).scenes.includes('languages'));
  }
  assert.equal(plan({...sample,theme:'toybox'}).scenes.length,16);
});

test('portrait chart labels, final year and counts stay fixed throughout the reveal',()=>{
  const capture=(t,reduce)=>{
    const labels=[],bars=[];
    let depth=0;
    const ctx={save(){depth++},restore(){depth--},beginPath(){},fillRect(){},rect(){},clip(){},fill(){},
      roundRect(x,y,w){bars.push(w)},fillText(...args){labels.push(args)}};
    draw(ctx,report,t,reduce);
    assert.equal(depth,0);
    return {labels,bars};
  };
  const start=capture(0,false),end=capture(1,false),still=capture(0,true);
  assert.deepEqual(start.labels,end.labels);
  assert.notDeepEqual(start.bars,end.bars);
  assert.deepEqual(still,end);
  const text=end.labels.map(line=>line[0]);
  for(const value of ['2018','2025','Python','跑一下','继续','数据来源：你的对话框'])assert.ok(text.includes(value));
  assert.ok(!text.includes('2026'));
});
