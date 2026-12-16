'use strict';
// Run with Node 22+ from any working directory. No network or Telegram account.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const E=global.Vocab=require('./engine.js'),{Store,Cloud,pack,unpack}=require('./storage.js');
const raw=require('./vocab.json'),base=E.course(raw),cards=base.flatMap(u=>u.cards),check=s=>E.validate(s,raw);
const start='2026-12-28',plus=n=>E.plus(start,n),copy=structuredClone;
function training(){
 const s=check(E.blank()),kinds=new Map();
 assert.equal(cards.length,949);
 const examples=cards.flatMap(c=>c.s.flatMap(([g,es])=>es));
 assert.equal(examples.length,3979);
 assert.equal(new Set(examples.map(e=>e[0])).size,examples.length);
 for(let [en,ru] of examples){assert.match(en,/[A-Za-z]/);assert.match(ru,/[А-Яа-яЁё]/)}
 for(let [i,u] of base.entries()){
  const U=s.units[i]=E.begin(u);
  for(const c of u.cards){
   const a=E.row(c,3),b=E.row(c,5);
   assert.notEqual(a.e[0],b.e[0],c.h);
   assert.equal(b.i,c.s.length>1?1:0);
   const q=E.question(c,0,0,true);
   kinds.set(q.kind,(kinds.get(q.kind)||0)+1);
   for(let [j,entry] of c.s.entries()){
    assert.ok(entry[1].length>=3);
    const questions=entry[1].map((_,n)=>E.question(c,j,n));
    for(const t of [q,...questions]){
     assert.ok(t.target&&t.target.length<=180,c.h);
     for(const [e,x] of t.lines){assert.ok(e[0].includes(x));assert.equal(E.spell(x,t.target),'yes')}
    }
   }
  }
  E.closeUnit(s,u,U,start);
 }
 assert.equal(kinds.size,3);assert.equal(E.due(s,cards,plus(2)).length,0);
 assert.equal(E.due(s,cards,plus(3)).length,1131);
 let id=cards[0].id,m=s.cards[id].m[0];
 assert.equal(E.grade(s,id,0,'yes',plus(2)),false);
 let d=0;
 for(let delay of [3,7,14,30,60,120,240,240]){
  d+=delay;assert.equal(m.due,plus(d));assert.equal(E.grade(s,id,0,'yes',plus(d)),true);
  assert.equal(E.grade(s,id,0,'yes',plus(d)),false)
 }
 assert.ok(m.solid);assert.equal(s.cards[id].m[1].due,plus(3));
 assert.ok(E.grade(s,id,0,'no',m.due));assert.equal(m.miss,1);assert.equal(m.due,E.plus(m.last,1));
 assert.ok(!m.solid);
 const other=cards[20].id;E.grade(s,other,0,'no',plus(3));
 assert.equal(E.due(s,cards,plus(4))[0].id,other);
 E.archive(s,other);assert.ok(!E.due(s,cards,plus(10)).some(t=>t.id===other));
 assert.equal(E.grade(s,other,0,'yes',plus(9)),false);
 assert.equal(E.spell('  It’s  NICE! ','it\'s nice'),'yes');assert.equal(E.spell('recievED','received'),'typo');
 assert.equal(E.spell('bid','bad'),'no');assert.equal(E.spell('','everything'),'no');
 assert.throws(()=>check({...s,days:{foo:'broken'}}));
 console.log(base.length+' packs, '+cards.length+' cards, 1131 meanings. Modes',Object.fromEntries(kinds));
 return check(s)
}
function navigation(){
 assert.deepEqual(base.map(u=>u.cards.length),[...Array(47).fill(20),9]);
 assert.deepEqual(cards.map(c=>c.id).sort(),raw.flatMap(u=>u.cards.map(c=>c.id)).sort());
 assert.equal(new Set(cards.map(c=>c.id)).size,949);
 assert.equal(raw.filter((u,i)=>u.cards.length===20&&u.cards.some((c,j)=>base[i].cards[j].id!==c.id)).length,0);
 const permutations=xs=>xs.length?xs.flatMap(k=>permutations(xs.filter(j=>j!==k)).map(rem=>[k,...rem])):[[]];
 for(let order of permutations(E.stages)){
  const s=E.blank(),u=s.units[0]=E.begin(base[0]);
  for(let [i,k] of order.entries()){
   E.jump(u,k);assert.equal(u.stage,k);
   assert.equal(u.passed.length,i);assert.ok(!u.done);
   assert.equal(E.due(s,cards,'2100-01-01').length,0);
   E.finish(s,base[0],u);
   if(i<4)assert.ok(!u.passed.includes(u.stage))
  }
  assert.ok(u.done);assert.ok(E.due(s,cards,'2100-01-01').length>=20);
  let snapshot=copy(s.cards),end=u.done;E.jump(u,4);E.finish(s,base[0],u);
  assert.equal(u.done,end);assert.deepEqual(s.cards,snapshot)
 }
 // Simulate old linear 2.0 state. First 2 finished, third partially done.
 const old=E.blank();delete old.layout;
 function legacy(i,stage){
   const u=old.units[i]=E.begin(raw[i]);u.stage=stage;
   if(stage===6)E.closeUnit(old,raw[i],u,start);
   delete u.pages;delete u.passed;return u
 }
 legacy(0,6);legacy(1,6);const p=legacy(2,4);p.pos=7;p.draft='unfin';p.hint=true;
 const overflow=legacy(24,4),relocated=raw[24].cards.at(-1);
 overflow.pos=overflow.orders[4].indexOf(relocated.id);overflow.draft='moved';old.last=24;
 const inBank=legacy(30,3);const key=inBank.orders[3][0];inBank.choices[key]='answer';
 const frozen=copy(old.cards),moved=check(JSON.parse(JSON.stringify(old)));
 assert.deepEqual(moved.cards,frozen);assert.equal(moved.units[0].done,start);assert.equal(moved.units[1].done,start);
 assert.equal(moved.units[2].pos,7);assert.deepEqual(moved.units[2].passed,[1,2,3]);assert.equal(moved.units[2].draft,'unfin');
 assert.equal(moved.last,47);assert.equal(moved.units[47].draft,'moved');
 assert.equal(moved.units[30].choices[key],'answer');
 check(copy(moved));
 const past=E.blank();delete past.layout;
 for(const [i,u] of raw.entries()){const t=past.units[i]=E.begin(u);E.closeUnit(past,u,t,start);delete t.pages;delete t.passed}
 past.cards['1'].a=true;const reviews=copy(past.cards);
 check(past);assert.deepEqual(past.cards,reviews);
 assert.ok(!past.units[0].orders[2].includes('1'));assert.equal(Object.values(past.units).filter(u=>u.done).length,48);
 const next=Array.from({length:11},(_,i)=>({...cards[i],id:'xnext'+i}));
 const tail=E.blank(),t=tail.units[47]=E.begin(base[47]);E.closeUnit(tail,base[47],t,start);
 tail.extra=[{name:'new',cards:next}];const combined=E.course(raw,tail.extra);E.regroup(tail,base,combined);
 check(tail);assert.equal(combined.length,48);assert.equal(combined[47].cards.length,20);
 assert.equal(tail.units[47].pos,9);assert.ok(!tail.units[47].done);
 assert.equal(tail.cards[base[47].cards[0].id].m[0].due,plus(3));
 console.log('All 120 orders, v2.0 transfer, schedule preservation and adding words to the final unit OK.')
}

class API{
 constructor(){this.k=new Map()}
 getItems(keys,cb){if(this.off)return cb('offline');cb(null,Object.fromEntries(keys.filter(k=>this.k.has(k)).map(k=>[k,this.k.get(k)])))}
 setItem(k,v,cb){
  assert.ok(/^[a-z0-9_]+$/.test(k));assert.ok(v.length<=4096);
  if(this.off||k===this.fail)return cb('offline');
  this.k.set(k,v);assert.ok(this.k.size<=1024);cb(null,true)
 }
}
function phone(){
 let data=new Map();
 global.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 return data
}
async function storage(s){
 const api=new API(),cloud=new Cloud(api);
 assert.deepEqual(await unpack(await pack(s)),s);
 const a=await cloud.put(s,'');assert.ok(a.n>1);
 let bstate=copy(s);bstate.updated=77;
 const b=await cloud.put(bstate,a.rev);
 assert.deepEqual(await cloud.read(b.prev),s);
 api.fail='vt2_2_1';await assert.rejects(cloud.put(s,b.rev));
 assert.equal((await cloud.head()).rev,b.rev);assert.deepEqual(await cloud.read(b),bstate);
 api.fail='v2_head';await assert.rejects(cloud.put(s,b.rev));
 assert.deepEqual(await cloud.read(await cloud.head()),bstate);
 api.fail=null;await assert.rejects(cloud.put(s,a.rev),/conflict/);
 const tg={initDataUnsafe:{user:{id:22}},initData:'demo',isVersionAtLeast:()=>true,CloudStorage:api};
 const store=()=>new Store(tg,check,()=>{});
 phone();let db=store();assert.deepEqual(await db.load(),bstate);
 db.save(s);await db.flush();clearTimeout(db.timer);
 assert.ok(!db.dirty&&db.at);assert.match(db.status(),/^В Telegram/);
 phone();db=store();assert.deepEqual(await db.load(),s);
 const latest=await cloud.head();api.k.set(cloud.key(latest,0),'corrupt');
 phone();db=store();assert.deepEqual(await db.load(),bstate);assert.ok(db.recovered);
 api.off=true;phone();db=store();await db.load();assert.ok(db.frozen);
 db.save(E.blank());assert.equal(await localStorage.getItem(db.key),null);
 api.off=false;api.k.clear();phone();db=store();const v=await db.load();
 v.units[0]=E.begin(base[0]);v.units[0].pos=8;db.save(v);
 api.off=true;await db.flush();clearTimeout(db.timer);assert.ok(db.dirty);
 api.off=false;let reopened=store();assert.deepEqual(await reopened.load(),v);
 await reopened.flush();clearTimeout(reopened.timer);assert.equal(reopened.dirty,false);
 let cold=phone();db=store();assert.equal((await db.load()).units[0].pos,8);
 let pending=copy(db.state);pending.units[0].pos=10;
 db.save(pending);clearTimeout(db.timer);
 const previous=copy(pending);previous.units[0].pos=9;
 await cloud.put(previous,db.base);db=store();await db.load();assert.ok(db.remoteConflict);
 await db.resolve(true);assert.equal(db.state.units[0].pos,9);
 assert.equal(JSON.parse(cold.get(db.key+'.conflict')).state.units[0].pos,10);
 const web=new Store(null,check,()=>{});assert.deepEqual(await web.load(),E.blank());
 let one=E.blank();one.units[0]=E.begin(base[0]);one.units[0].pos=7;web.save(one);
 const reloaded=new Store(null,check,()=>{});assert.deepEqual(await reloaded.load(),one);
 console.log('Local resume, offline retry, cold restore, partial write, corruption, stale client and conflict OK. Full course starts at '+a.n+' compressed blocks.')
}

function actions(){
 const root={value:'',querySelectorAll:()=>[],dataset:{},close(){this.open=false},showModal(){this.open=true}};
 const ctx={Vocab:E,baseData:raw,assert,structuredClone,crypto,console,setTimeout:()=>1,clearTimeout(){},
  document:{querySelector:((els={})=>key=>els[key]??={...root})(),addEventListener(){}},window:{addEventListener(){},scrollTo(){}}};
 const code=fs.readFileSync(__dirname+'/app.js','utf8').split('\ninit().catch')[0];
 const exercises=async()=>{
  base=baseData;S=E.blank();index();ready=true;db={save(){},flush(){}};
  // Restore a v2.1 Unit 04 session with a missing fifth answer. No native
  // picker state is consulted, including on undo and on cross-stage resume.
  const unit=units[3],source=E.begin(unit);
  S.units[3]=source;idx=3;
  for(let id of ['77','79','80'])E.archive(S,id,card(id).h);
  E.finish(S,unit,source);E.finish(S,unit,source);
  let first=['61','64','62','73','69','74','78'];
  source.orders[3]=first.concat(source.orders[3].filter(k=>!first.includes(k)));
  for(let k of source.orders[3])if(k!=='69')source.choices[k]=E.row(card(k),3).e.at(-1);
  source.bank=source.orders[3].map(k=>E.row(card(k),3).e.at(-1));
  S=E.validate(JSON.parse(JSON.stringify(S)),base);index();startUnit(3);
  assert.equal(current().passed.join(','),'1,2');
  assert.equal(current().orders[3].length,17);
  assert.equal(Object.keys(current().choices).length,16);
  assert.ok(app.innerHTML.includes('16 / 17'));
  const elements={};
  const element=id=>elements[id]??={classList:{toggle(){},remove(){}},scrollIntoView(){this.scrolled=true},querySelector:element,setAttribute(){}};
  document.getElementById=element;
  checkBank();
  assert.equal(current().feedback,null);
  assert.ok(elements.r69.scrolled);
  assert.ok($('#toast').textContent.includes('№ 5'));
  async function chooseAnswer(id,value){
    await action('options:'+id);
    assert.ok(modal.open);
    const index=current().bank.indexOf(value);
    assert.ok(index>=0);
    assert.ok(modal.innerHTML.includes('data-index="'+index+'"'));
    await action('choose:'+id,{dataset:{index}});
    assert.equal(current().choices[id],value);
    assert.ok(!modal.open)
  }
  await chooseAnswer('69','Managerial');
  assert.equal($('#checkCount').textContent,'17 / 17');
  await action('stage:5');assert.equal(Object.keys(current().choices).length,0);
  await action('stage:3');
  checkBank();assert.equal(current().feedback.n,17);
  assert.equal((app.innerHTML.match(/class="translation"/g)||[]).length,17);
  assert.ok(app.innerHTML.includes('распределение ролей'));
  undo();await chooseAnswer('69','assignment');
  assert.equal(current().choices['62'],'assignment');
  checkBank();assert.equal(current().feedback.n,16);
  assert.ok(app.innerHTML.includes('Твой ответ · assignment'));
  assert.ok(app.innerHTML.includes('data-text="Managerial mistakes cost the project three months."'));
  assert.ok(app.innerHTML.includes('Из-за управленческих ошибок'));
  undo();await chooseAnswer('69','Managerial');checkBank();doNext();
  await action('stage:5');await chooseAnswer('62','assignment');
  checkBank(true);assert.equal(current().feedback.n,1);
  assert.ok(app.innerHTML.includes('data-text="Seat assignment is automatic."'));
  assert.ok(app.innerHTML.includes('Места распределяются автоматически.'));
  undo();
  for(let k of current().orders[5])await chooseAnswer(k,E.row(card(k),5).e.at(-1));
  checkBank();assert.equal(current().feedback.n,17);doNext();
  assert.equal(current().stage,4);
  const enrolled=E.blank(),assignment=card('62');
  E.enroll(enrolled,assignment,'2026-09-01');
  enrolled.cards['62'].m.length=2;
  let saved=JSON.stringify(enrolled.cards['62'].m);
  assert.ok(E.extendReviews(enrolled,[assignment],'2026-12-16'));
  assert.equal(JSON.stringify(enrolled.cards['62'].m.slice(0,2)),saved);
  assert.equal(enrolled.cards['62'].m[2].due,'2026-12-19');
  assert.ok(!E.extendReviews(enrolled,[assignment]));
  console.log('Unit 04: 17 active, old draft, missing #5, editing, duplicate choices, translations, speech payload, skip, and review history OK.');
  S=E.blank();index();
  prior=[0,1];await action('applyPrior');
  assert.equal(nextIndex(),2);assert.ok(due().length>=40);
  assert.equal(Object.keys(S.days).length,0);E.validate(S,base);
  S=E.blank();index();
  // Jump between all five tasks, restore snapshots and complete the fifth first.
  startUnit(0);doNext();let U=current();
  await action('stage:2');const options=U.options.slice();await action('pick:'+U.orders[2][0]);
  await action('stage:4');U.draft='half';U.hint=true;
  await action('stage:3');const key=U.orders[3][0];U.choices[key]=E.row(card(key),3).e.at(-1);U.scrollId=key;
  await action('stage:5');assert.equal(Object.keys(U.choices).length,0);
  S=E.validate(JSON.parse(JSON.stringify(S)),base);index();U=current();
  for(let k of U.orders[5])U.choices[k]=E.row(card(k),5).e.at(-1);
  checkBank();doNext();
  assert.equal(U.stage,1);assert.equal(U.pos,1);assert.equal(U.passed.join(','),'5');assert.equal(U.done,null);
  await action('stage:3');assert.equal(U.scrollId,key);assert.equal(U.choices[key],E.row(card(key),3).e.at(-1));
  await action('stage:4');assert.equal(U.draft,'half');assert.ok(U.hint);
  await action('stage:2');assert.equal(U.options.join(','),options.join(','));assert.equal(U.feedback.result,'yes');
  await action('stage:1');const archived=U.orders[4][0];removeCard(archived);
  await action('stage:4');assert.equal(U.draft,'');assert.equal(U.hint,false);assert.ok(!U.orders[4].includes(archived));
  await action('back');assert.equal(view,'today');E.validate(S,base);
  S=E.blank();index();
  startUnit(0);for(let j=0;j<5;j++)doNext();
  let pair=current().pairs,solved=pair.left[0];pair.solved.push(solved);removeCard(solved);
  assert.equal(pair.left.length,4);assert.equal(pair.solved.length,0);assert.equal(current().pos,4);
  assert.ok(current().orders.every(a=>!a.includes(solved)));E.validate(S,base);
  S=E.blank();index();
  for(let i=0;i<units.length;i++){
   startUnit(i);let U=current(),steps=0;
   while(!U.done){
    if(++steps>600)throw Error('Unfinished pack '+i);
    let id=U.orders[U.stage][U.pos];
    if(U.pairs){
     for(let k of U.pairs.left){await action('left:'+k);await action('right:'+k)}
     assert.equal(U.pairs.solved.length,U.pairs.left.length);await action('paired');continue
    }
    if(U.stage===2)await action('pick:'+id);
    if([3,5].includes(U.stage)){
     for(let k of U.orders[U.stage]){
      let val=E.row(card(k),U.stage).e.at(-1);assert.ok(U.bank.includes(val));U.choices[k]=val
     }
     checkBank();assert.equal(U.feedback.n,U.orders[U.stage].length);
     for(let k of U.orders[U.stage]){
      const {e}=E.row(card(k),U.stage);
      assert.ok(app.innerHTML.includes('data-text="'+H(e[0])+'"'),k);
      assert.ok(app.innerHTML.includes('class="translation">'+H(e[1])+'</p>'),k);
      assert.ok(app.innerHTML.includes('<mark>'+H(e.at(-1))+'</mark>'),k)
     }
    }
    if(U.stage===4){
     const {q,c}=quizInfo();
     const tracks=()=>Array.from(app.innerHTML.matchAll(/data-a="say" [^>]*data-text="([^"]*)"/g),m=>m[1]);
     const expected=[...q.lines.map(([e])=>H(e[0])),H(c.h)];
     assert.equal(tracks().length,0,c.h);
     if(c.h==='workflow'){
       assert.deepEqual(expected,['We automated the workflow.','workflow']);
       $('#answer').value='wrong';answer();
       assert.deepEqual(tracks(),expected);undo();
       assert.equal(tracks().length,0);
       answer(true);assert.deepEqual(tracks(),expected);undo()
     }
     $('#answer').value=q.target;answer();assert.equal(U.feedback.result,'yes');
     assert.deepEqual(tracks(),expected,c.h);
     assert.equal((app.innerHTML.match(/aria-label="Прослушать предложение/g)||[]).length,q.lines.length)
    }
    doNext()
   }
   assert.equal(Object.keys(U.stats).length,0);E.validate(S,base)
  }
  for(let r of Object.values(S.cards))for(let m of r.m)m.due=day();
  startReview();assert.equal(S.review.total,10);let t=S.review.q[0],m=S.cards[t.id].m[t.i];
  answer(true);assert.equal(m.miss,1);assert.ok(S.review.feedback.undo);
  undo();assert.equal(S.cards[t.id].m[t.i].miss,0);
  answer(true);reviewNext();assert.equal(S.review.q.length,10);
  while(S.review){$('#answer').value=quizInfo().q.target;answer();reviewNext()}
  assert.equal(S.days[day()].n,10);assert.equal(S.days[day()].ok,9);
  assert.equal(report.ok,9);assert.equal(report.done,10);
  E.validate(S,base);go('prog');go('dict');go('today');
  E.archive(S,t.id);startDrill([card(t.id)],'archive');answer(true);reviewNext();
  assert.ok(ar(t.id));assert.equal(S.days[day()].n,10);
  await action('restore:'+t.id);assert.ok(!ar(t.id));
  const lines=Array.from({length:21},(_,i)=>'zexample'+i+' | пример | A [zexample'+i+']. | Пример.').join('\n');
  const extra=buildExtra(prepare(lines),list);assert.equal(extra.length,2);
  S.extra=extra;index();assert.equal(list.length,970);
  E.validate(S,base);
  console.log('Played through all stages of 48 units, pairs, undo, review, archive and import in the controller test.')
 };
 return vm.runInNewContext(code+'\n('+exercises.toString()+')()',ctx)
}
(async()=>{navigation();const s=training();await storage(s);await actions()})().catch(e=>{console.error(e.stack);process.exitCode=1});
