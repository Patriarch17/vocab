'use strict';
// Run with Node 22+ from any working directory. No network or Telegram account.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const E=global.Vocab=require('./engine.js'),{Store,Cloud,pack,unpack}=require('./storage.js');
const raw=require('./vocab.json'),base=E.course(raw),cards=base.flatMap(u=>u.cards),check=s=>E.validate(s,raw);
const start='2026-12-28',plus=n=>E.plus(start,n),copy=structuredClone;
function training(){
 const s=check(E.blank()),kinds=new Map();
 assert.equal(cards.length,1273);
 const examples=cards.flatMap(c=>c.s.flatMap(([g,es])=>es));
 assert.equal(examples.length,5731);
 assert.equal(new Set(examples.map(e=>e[0])).size,examples.length);
 for(let [en,ru] of examples){assert.match(en,/[A-Za-z]/);assert.match(ru,/[А-Яа-яЁё]/)}
 for(let [i,u] of base.entries()){
  const U=s.units[i]=E.begin(u);
  for(const c of u.cards){
   const a=E.row(c,3),b=E.row(c,5);
   assert.notEqual(a.e[0],b.e[0],c.h);
   assert.equal(b.i,c.contexts?.[1]??(c.s.length>1?1:0));
   if(c.s.length>1)assert.notEqual(a.i,b.i,c.h);
   const q=E.question(c,0,0,true);
   kinds.set(q.kind,(kinds.get(q.kind)||0)+1);
   for(let [j,entry] of c.s.entries()){
    assert.ok(entry[1].length>=3);
    const questions=entry[1].map((_,n)=>E.question(c,j,n));
    for(const t of [q,...questions]){
     assert.ok(t.target&&t.target.length<=180,c.h);
     for(const [e,x] of t.lines){
       assert.ok(e[0].includes(x));assert.equal(E.spell(x,t.kind==='contrast'?e[2]:t.target),'yes')
     }
    }
   }
  }
  E.closeUnit(s,u,U,start);
 }
 assert.equal(kinds.size,4);assert.equal(E.due(s,cards,plus(2)).length,0);
 assert.equal(E.due(s,cards,plus(3)).length,1516);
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
 console.log(base.length+' packs, '+cards.length+' cards, 1516 meanings. Modes',Object.fromEntries(kinds));
 return check(s)
}
function navigation(){
 assert.deepEqual(base.map(u=>u.cards.length),[...Array(47).fill(20),9,...Array(12).fill(20),11,20,20,14,19]);
 assert.deepEqual(cards.map(c=>c.id).sort(),raw.flatMap(u=>u.cards.map(c=>c.id)).sort());
 assert.equal(new Set(cards.map(c=>c.id)).size,1273);
 assert.equal(raw.filter((u,i)=>!u.added&&u.cards.length===20&&u.cards.some((c,j)=>base[i].cards[j].id!==c.id)).length,0);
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
 for(const [i,u] of raw.filter(x=>!x.added).entries()){
   const prev={cards:u.cards.map(c=>c.replaces?{...c,id:c.replaces}:c)};
   const t=past.units[i]=E.begin(prev);E.closeUnit(past,prev,t,start);delete t.pages;delete t.passed
 }
 past.cards['1'].a=true;const reviews=copy(past.cards);
 check(past);
 for(const [id,r] of Object.entries(reviews))if(!['811','912','776','793','798','805'].includes(id))assert.deepEqual(past.cards[id],r);
 assert.ok(!past.units[0].orders[2].includes('1'));assert.equal(Object.values(past.units).filter(u=>u.done).length,48);
 const next=Array.from({length:11},(_,i)=>({...cards[i],id:'xnext'+i}));
 const tail=E.blank(),t=tail.units[47]=E.begin(base[47]);E.closeUnit(tail,base[47],t,start);
 tail.extra=[{name:'new',cards:next}];const combined=E.course(raw,tail.extra);E.regroup(tail,base,combined);
 check(tail);assert.equal(combined.length,65);assert.equal(combined[47].cards.length,20);
 assert.equal(tail.units[47].pos,9);assert.ok(!tail.units[47].done);
 assert.equal(tail.cards[base[47].cards[0].id].m[0].due,plus(3));
 console.log('All 120 orders, v2.0 transfer, schedule preservation and adding words to the final unit OK.')
}

function update(){
 const all=new Map(cards.map(c=>[c.h,c]));
 const has=h=>assert.ok(all.has(h),h);
 for(const h of ['reassure someone','make an apology','feel relieved','show willingness','take a cautious approach',
   'dispose of something','fix a problem','pay an invoice','inquire','refrain from doing something','do without',
   'alternative accommodation','retrieve','take ownership','jeer','gear','intensify','take precautions','make peace with someone',
   'cover for someone','laundry','shotgun','ingredients','composition','change the scenery','Don’t count me out.'])has(h);
 assert.equal(all.size,cards.length);
 for(const c of cards)assert.ok(!/^(embark|rectify a fault|settle an invoice|dispense with|exciting$|petrol car|electric car)/i.test(c.h));
 assert.equal(all.get('intake').s.length,1);
 assert.equal(all.get('strain').s.length,2);
 assert.equal(all.get('breakdown').s.length,4);
 assert.match(E.row(all.get('breakdown'),3).e[0],/sales by category/);
 assert.match(E.row(all.get('turnover'),5).e[0],/stock turnover/);
 assert.match(E.row(all.get('listing'),5).e[0],/charger/);
 for(const u of base.slice(48))for(const k of [3,5]){
   const bank=u.cards.map(c=>E.norm(E.row(c,k).e.at(-1)));
   assert.equal(new Set(bank).size,u.cards.length,u.name);
   for(const c of u.cards){
     const {e}=E.row(c,k),t=e.at(-1);
     assert.ok(e[0].replace(t,'').match(/[A-Za-z]/),c.h);
     assert.ok(!e[0].includes('[')&&!e[1].includes('['))
   }
 }
 // Simulate a 2.2.1 profile with an active review, archived item, a finished
 // unit with a retired card, and a saved correct answer on an inactive page.
 const s=E.blank();s.layout=21;
 const former=i=>({cards:base[i].cards.map(c=>c.replaces?{...c,id:c.replaces,s:c.s.slice(0,1)}:c)});
 let old=former(44),u=s.units[44]=E.begin(old);
 E.closeUnit(s,old,u,start);E.archive(s,'912');
 const other=former(39);s.units[39]=E.begin(other);E.archive(s,'811');
 const a=s.units[41]=E.begin(base[41]);E.jump(a,3);
 a.choices={'860':'rectified','862':'invoice'};
 a.bank=a.orders[3].map(k=>a.choices[k]||E.row(cards.find(c=>c.id===k),3).e.at(-1));
 E.jump(a,4);a.draft='draft';s.last=41;
 const d=s.units[47]=E.begin(base[47]);E.closeUnit(s,base[47],d,start);
 const firstDue=s.cards[base[47].cards[0].id].m[0].due;
 for(const id of ['776','793','798','805']){
   for(let i=0;i<2;i++)Object.assign(E.meaning(s,id,i),{start,due:plus(3),count:5+i});
 }
 s.review={q:[{id:'776',i:1},{id:'793',i:1},{id:'805',i:0}],done:0,total:3,ok:0,again:[],draft:'int'};
 const migrated=check(copy(s));
 assert.equal(migrated.layout,26);assert.equal(migrated.review.q[0].i,0);
 assert.equal(migrated.review.total,2);assert.equal(migrated.review.draft,'int');
 assert.equal(migrated.cards['776'].m[0].count,6);
 for(const id of ['793','798','805'])assert.equal(migrated.cards[id].m.length,1);
 assert.equal(migrated.units[44].done,start);
 assert.equal(migrated.cards['951'].m[0].count,0);assert.ok(!migrated.cards['951'].a);
 assert.ok(!migrated.cards['912']&&!migrated.cards['811']);
 assert.equal(migrated.units[39].orders[1].length,20);
 assert.equal(migrated.units[41].draft,'draft');
 const page=migrated.units[41].pages[3];
 for(const id of ['860','862']){
   const t=E.row(cards.find(c=>c.id===id),3,page.bank).e.at(-1);
   assert.ok(page.bank.includes(t));assert.equal(page.choices[id],t)
 }
 assert.equal(migrated.cards[base[47].cards[0].id].m[0].due,firstDue);
 assert.deepEqual(migrated.units[47],d);
 assert.deepEqual(check(copy(migrated)),migrated);
 const imported=E.blank();imported.layout=21;
 imported.extra=[{name:'extra',cards:cards.slice(0,25).map((c,i)=>({...c,id:'xcustom'+i}))}];
 const original=E.course(raw.filter(u=>!u.added),imported.extra);
 imported.last=48;const inProgress=imported.units[48]=E.begin(original[48]);
 E.jump(inProgress,4);inProgress.draft='custom draft';
 check(imported);assert.equal(imported.last,65);assert.equal(imported.units[65].draft,'custom draft');
 assert.ok(!imported.units[48]);assert.equal(E.course(raw,imported.extra)[48].cards[0].h,'abundant');
 console.log('2.3 update, old choices, partial units, retired meanings, word coverage and no repeated expansion options OK.')
}

function update24(){
 const added=base.slice(54).flatMap(u=>u.cards), byHead=h=>added.find(c=>c.h===h);
 assert.equal(added.length,204);
 for(const c of added){
   const examples=c.s.flatMap(([,es])=>es);
   assert.ok(c.s.length<=2);
   const q=E.question(c,0,0,true);
   const prompts=[...c.s.flatMap(([,es])=>es.slice(0,c.s.length===1?2:1)),E.row(c,3).e,E.row(c,5).e,...q.lines.map(([e])=>e)];
   assert.equal(new Set(prompts.map(e=>e[0])).size,examples.length,c.h);
   for(const e of examples){
     const text=e[0],key=e[2],gap=e.at(-1);
     assert.ok(gap.includes(key)&&text.indexOf(key)>=text.indexOf(gap),c.h);
     assert.doesNotMatch((text[text.indexOf(key)-1]||'')+(text[text.indexOf(key)+key.length]||''),/[A-Za-z]/,text)
   }
 }
 for(const [h,answers] of [['apply cream / spread the cream',['apply','spread']],['move it up / push it back',['move','push']]]){
   let q=E.question(byHead(h),0,0,true);assert.equal(q.kind,'contrast');
   assert.deepEqual(q.lines.map(([,x])=>x.toLowerCase()),answers)
 }
 for(const c of added)assert.doesNotMatch(c.h,/^(restrain|violate|violation|rub in the cream|that was unnecessary)/i);
 assert.ok(byHead('What’s the extra charge?'));assert.ok(byHead('skid'));
 for(const h of ['dismiss','dismiss a proposal / dismiss a case']){
   assert.equal(byHead(h).s.length,2);
   assert.doesNotMatch(JSON.stringify(byHead(h).s),/notification|уведомлен|отмахн|всерьёз/i)
 }
 const s=E.blank();s.layout=23;
 s.extra=[{name:'Imported',cards:cards.slice(0,32).map((c,i)=>({...c,id:'xmine'+i}))}];
 const prior=E.course(raw.filter(u=>!u.added||u.added<24),s.extra);
 const done=s.units[3]=E.begin(prior[3]);E.closeUnit(s,prior[3],done,start);E.archive(s,'62');
 for(const i of [54,55]){
   const u=s.units[i]=E.begin(prior[i]);E.jump(u,4);u.draft='saved '+i;s.last=i
 }
 for(const id of ['518','795']){
   const c=cards.find(c=>c.id===id);
   for(const k of [3,5]){
     const old=c.previousContext[k===3?0:1];
     assert.deepEqual(E.row(c,k,[old.at(-1)]).e,old);
     assert.notEqual(E.row(c,k).e[0],old[0])
   }
 }
 const rate=cards.find(c=>c.id==='518');
 E.enroll(s,rate,start);
 s.review={q:[{id:rate.id,i:0,seed:1}],total:1,done:0,ok:0,again:[],draft:'refund'};
 const after=check(copy(s));
 const t=after.review.q[0];
 assert.equal(after.review.draft,'refund');
 assert.equal(E.question(rate,t.i,t.seed,false,t.prompt23).target,'refundable rate');
 assert.equal(after.last,66);assert.equal(after.layout,26);
 assert.deepEqual(after.cards,s.cards);assert.deepEqual(after.units[3],done);
 for(const i of [54,55]){
   assert.equal(after.units[i],undefined);assert.deepEqual(after.units[i+11],s.units[i]);
 }
 assert.deepEqual(check(copy(after)),after);
 console.log('2.4 expansion, independent senses, saved banks and personal units OK.')
}

function update25(){
 const prior=raw.filter(u=>!u.added||u.added<25);
 const fresh=raw.filter(u=>u.added===25).flatMap(u=>u.cards);
 const byHead=h=>fresh.find(c=>c.h===h);
 assert.equal(fresh.length,54);
 assert.deepEqual(fresh.filter(c=>c.s.length===2).map(c=>c.h).sort(),
  ['rash','airtight','a splash','relentless','nag','passable','void'].sort());
 for(const c of fresh){
   for(const [,examples] of c.s)assert.equal(examples.length,c.s.length===2?3:5);
   if(c.s.length===2)assert.equal(E.question(c,0,0,true).kind,'double');
 }
 for(const name of ['a trunk','a rep','stray','jam','reconcile','a pinch','yield','stone-cold','make a splash','You’re missing…'])
   assert.equal(byHead(name).s.length,1);
 assert.equal(E.row(byHead('You’re missing…'),3).e.at(-1),'You’re missing');
 const s=E.blank();s.layout=24;
 s.extra=[{name:'Personal',cards:cards.slice(0,33).map((c,i)=>({...c,id:'xown'+i}))}];
 const old=E.course(prior,s.extra);
 for(const i of [3,47,60,61,62]){
  const u=s.units[i]=E.begin(old[i]);E.jump(u,3);
  u.bank=old[i].cards.map(c=>E.row(c,3).e.at(-1));
  u.choices[u.orders[3][0]]=u.bank[0];E.jump(u,4);u.draft='answer '+i
 }
 E.closeUnit(s,old[3],s.units[3],start);
 E.archive(s,'62');s.last=62;
 s.review={q:[{id:old[3].cards[0].id,i:0,seed:1}],total:1,done:0,ok:0,again:[],draft:'ref'};
 const converted=check(copy(s));
 assert.equal(converted.last,66);assert.equal(converted.layout,26);
 for(const i of [3,47,60,61,62])assert.deepEqual(converted.units[i<61?i:i+4],s.units[i]);
 for(const i of [61,62,63])assert.equal(converted.units[i],undefined);
 assert.deepEqual(converted.review,s.review);assert.deepEqual(converted.cards,s.cards);
 assert.deepEqual(check(copy(converted)),converted);
 console.log('2.5 update, archived cards, drafts, active review, personal lessons and new contexts OK.');
}
function update26(){
 const added=raw.filter(u=>u.added===26).flatMap(u=>u.cards);
 assert.equal(added.length,19);
 const lookup=h=>cards.find(c=>c.h===h);
 const price=lookup('a price tag'),round=lookup('round up / round down');
 assert.equal(E.question(price,0,0,true).kind,'double');
 assert.deepEqual(E.question(round,0,0,true).lines.map(l=>l[1]),['up','down']);
 assert.equal(E.row(round,3).e.at(-1),'round up');
 assert.equal(E.row(round,5).e.at(-1),'round down');
 const rules=lookup('tighten'),low=lookup('run low on');
 assert.equal(rules.id,'745');assert.equal(rules.s.length,1);assert.equal(low.id,'1117');
 assert.equal(E.question(rules,0,0,true).target,'tighten');
 assert.equal(E.question(low,0,0,true).target,'low');
 const s=E.blank();s.layout=25;
 s.extra=[{name:'Personal',cards:cards.slice(0,18).map((c,i)=>({...c,id:'xp'+i}))}];
 const prev=E.course(raw.filter(u=>u.added!==26),s.extra);
 const u=s.units[35]=E.begin(prev[35]);
 for(const k of [3,5]){
   E.jump(u,k);
   const gap=rules.previousContext[k===3?0:1].at(-1);
   u.bank=prev[35].cards.map(c=>c===rules?gap:E.row(c,k).e.at(-1));
   u.choices[rules.id]=gap
 }
 E.jump(u,4);u.pos=u.orders[4].indexOf(rules.id);u.draft='contr';E.jump(u,1);
 s.last=64;const p=s.units[64]=E.begin(prev[64]);E.jump(p,4);p.draft='import';
 E.enroll(s,low,start);E.archive(s,'1256');
 s.review={q:[{id:low.id,i:0,seed:4}],total:1,done:0,ok:0,again:[],draft:'lo'};
 const m=check(copy(s));
 assert.equal(m.last,65);assert.deepEqual(m.units[65],p);assert.ok(!m.units[64]);
 assert.deepEqual(m.cards,s.cards);assert.equal(m.review.draft,'lo');
 assert.equal(E.question(low,0,4,false,m.review.q[0].prompt25).lines[0][0][0],low.previousExamples[1][0]);
 assert.deepEqual(check(copy(m)),m);
 const lesson=m.units[35];
 for(const k of [3,5]){
   E.jump(lesson,k);
   assert.equal(E.row(rules,k,lesson.bank).e.at(-1),lesson.choices[rules.id])
 }
 E.jump(lesson,4);
 assert.equal(lesson.draft,'contr');
 assert.equal(E.question(rules,0,0,true,lesson.resumeRecall===rules.id).target,'controls');
 console.log('2.6 expansion, rounding, prior answers, saved recall, active review and personal lesson OK.')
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
 // If the app closed before receiving a successful Telegram write, comparing
 // a 2.3 snapshot and its migrated copy must not raise a false conflict.
 phone();api.k.clear();
 const former=E.blank();former.layout=23;former.units[3]=E.begin(base[3]);
 const oldWrite=store();oldWrite.save(former);clearTimeout(oldWrite.timer);
 await cloud.put(former,'');
 const migrated=store();await migrated.load();
 assert.equal(migrated.state.layout,26);assert.ok(!migrated.frozen&&!migrated.dirty);
 phone();
 const web=new Store(null,check,()=>{});assert.deepEqual(await web.load(),E.blank());
 let one=E.blank();one.units[0]=E.begin(base[0]);one.units[0].pos=7;web.save(one);
 const reloaded=new Store(null,check,()=>{});assert.deepEqual(await reloaded.load(),one);
 console.log('Local resume, offline retry, cold restore, partial write, corruption, stale client and conflict OK. Full course starts at '+a.n+' compressed blocks.')
}

function actions(){
 const root={value:'',querySelectorAll:()=>[],dataset:{},close(){this.open=false},showModal(){this.open=true}};
 const ctx={Vocab:E,baseData:raw,assert,structuredClone,crypto,console,setTimeout:()=>1,clearTimeout(){},
  document:{querySelector:((els={})=>key=>els[key]??={...root})(),addEventListener(name,fn){this[name]=fn}},window:{addEventListener(){},scrollTo(){}}};
 const code=fs.readFileSync(__dirname+'/app.js','utf8').split('\ninit().catch')[0];
 const exercises=async()=>{
  base=baseData;S=E.blank();index();ready=true;db={save(){},flush(){}};
  for(const [query,head] of [['stand behind someone','have someone’s back'],['stock turnover','turnover'],['product listing','listing'],['electrical appliances','household appliances']]){
   search=query;drawDict();assert.ok($('#words').innerHTML.includes(head))
  }
  search='';
  // Use the actual input and submit handlers. Keep both drafts across a stage
  // change and a JSON round trip, then attribute only the second mistake.
  startUnit(54);changeStage(4);current().pos=current().orders[4].indexOf('1072');go('lesson');
  for(const [id,value] of [['answer','apply'],['answer2','wrong']]){
    $('#'+id).value=value;document.input({target:{id,value}})
  }
  changeStage(5);S=E.validate(JSON.parse(JSON.stringify(S)),base);index();startUnit(54);changeStage(4);
  assert.equal(current().draft,'apply');assert.equal(current().draft2,'wrong');
  assert.ok(app.innerHTML.includes('value="apply"')&&app.innerHTML.includes('value="wrong"'));
  document.submit({target:{id:'write'},preventDefault(){}});
  assert.equal(current().feedback.parts.join(','),'yes,no');
  S=E.validate(JSON.parse(JSON.stringify(S)),base);index();startUnit(54);doNext();
  assert.equal(current().stats['1072'][1],1);assert.equal(current().stats['1072'][0],undefined);
  assert.equal(current().draft2,'');
  S=E.blank();index();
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
     if(q.kind==='contrast'){
       assert.ok(app.innerHTML.includes('id="answer2"'));
       $('#answer').value=q.target;$('#answer2').value='';answer();assert.equal(U.feedback,null);
       $('#answer2').value='wrong';answer();assert.equal(U.feedback.parts.join(','),'yes,no');
       assert.deepEqual(tracks(),expected);undo();
       answer(true);assert.equal(U.feedback.parts.join(','),'no,no');undo();
       $('#answer2').value=q.lines[1][1]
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
  const beforeImport=units;S.extra=extra;index();E.regroup(S,beforeImport,units);assert.equal(list.length,1294);
  assert.equal(units[48].cards[0].h,'abundant');assert.ok(S.units[64].done);assert.equal(units[65].cards.length,10);
  E.validate(S,base);
  console.log('Played through all stages of 65 units, pairs, undo, review, archive and import in the controller test.')
 };
 return vm.runInNewContext(code+'\n('+exercises.toString()+')()',ctx)
}
(async()=>{navigation();update();update24();update25();update26();const s=training();await storage(s);await actions()})().catch(e=>{console.error(e.stack);process.exitCode=1});
