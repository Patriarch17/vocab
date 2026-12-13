'use strict';
// Local dates, one independent schedule per meaning. No timer-based grading.
const Vocab = (() => {
 const steps=[3,7,14,30,60,120,240];
 const local=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const today=()=>local(new Date());
 const plus=(d,n)=>{let t=new Date(d+'T12:00:00');t.setDate(t.getDate()+n);return local(t)};
 const diff=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
 const norm=s=>String(s).toLowerCase().trim().replace(/[’‘]/g,"'").replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').replace(/[\s.,!?…;:]+$/,'');
 const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const blank=()=>({v:2,extra:[],units:{},cards:{},days:{},prefs:{},review:null,updated:0});
 function state(S,id){return S.cards[id]??={a:false,seen:false,m:[]}}
 function meaning(S,id,i){return state(S,id).m[i]??={level:0,miss:0,count:0,log:[]}}
 function enroll(S,c,d=today()){
   if(S.cards[c.id]?.a)return;
   state(S,c.id).seen=true;
   c.s.forEach((_,i)=>{let m=meaning(S,c.id,i);if(!m.due){m.level=0;m.due=plus(d,3);m.start=d}})
 }
 function closeUnit(S,u,U,d=today()){
   U.done=d;U.stage=6;U.pos=0;U.draft='';U.choices={};U.feedback=null;U.hint=false;U.pairs=null;
   u.cards.forEach(c=>enroll(S,c,d))
 }
 function due(S,list,d=today()){
   let out=[];
   for(const c of list){
    let r=S.cards[c.id];if(!r||r.a)continue;
    r.m.forEach((m,i)=>{if(m?.due&&m.due<=d&&c.s[i])out.push({id:c.id,i,rank:Math.min(10,m.miss*2+(m.weak||0))+diff(m.due,d)*2,day:m.due})})
   }
   return out.sort((a,b)=>b.rank-a.rank||a.day.localeCompare(b.day)||a.id.localeCompare(b.id))
 }
 function grade(S,id,i,result,d=today()){
   let m=meaning(S,id,i); if(S.cards[id].a||!m.due||m.due>d)return false;
   let old=m.level,delay;
   m.log.push([d,old,result,diff(m.last||m.start||d,d)]);m.log=m.log.slice(-20);
   m.count++;m.last=d;
   let day=S.days[d]??={n:0,ok:0,levels:{}};
   let agg=day.levels[old]??=[0,0];day.n++;agg[0]++;
   if(result==='yes'){
     day.ok++;agg[1]++;
     if(!m.retry)m.level=Math.min(old+1,steps.length-1);
     m.weak=Math.max(0,(m.weak||0)-1);m.retry=false;
     if(old>=4&&m.log.at(-1)[3]>=60)m.solid=true;
     delay=steps[m.level];
   }else{
     if(result==='no'){m.miss++;m.solid=false;m.level=Math.max(0,old-2)}
     m.retry=true;m.weak=3;delay=result==='typo'?3:result==='no'?1:2;
   }
   m.due=plus(d,delay);return true;
 }
 function begin(u){
   let ids=u.cards.map(c=>c.id),orders=[[],ids,mix(ids),mix(ids),mix(ids),mix(ids)];
   return {stage:1,pos:0,orders,choices:{},feedback:null,hint:false,draft:'',stats:{},pairs:null,done:null}
 }
 function archive(S,id){
   let r=state(S,id);r.a=true;
   for(let U of Object.values(S.units)){
     if(!U.orders||U.done||!U.orders[1].includes(id))continue;
     let idx=U.orders[U.stage].indexOf(id);
     for(let a of U.orders){let j=a.indexOf(id);if(j>=0)a.splice(j,1)}
     if(idx===U.pos&&![3,5].includes(U.stage)){U.feedback=null;U.hint=false;U.draft='';U.options=null}
     if(idx<U.pos&&idx>=0)U.pos--;
     if(U.pairs){for(let k of ['left','right','solved'])U.pairs[k]=U.pairs[k].filter(v=>v!==id);if(U.pairs.sel===id)U.pairs.sel=null}
     if([3,5].includes(U.stage))U.feedback=null;
     U.options=null;delete U.choices[id];delete U.stats[id];
     if(U.bank)U.bank=null
   }
   if(S.review){
     let R=S.review,cur=R.q[0];R.q=R.q.filter(t=>t.id!==id);
     R.total=R.done+R.q.filter(t=>!t.extra).length;R.again=R.again.filter(k=>k!==id);
     if(cur?.id===id){R.feedback=null;R.hint=false;R.draft=''}
   }
 }
 function spell(answer,expected){
   let a=norm(answer),b=norm(expected);if(a===b)return 'yes';
   if(!a||b.length<4||Math.abs(a.length-b.length)>1||a.length>200)return 'no';
   // Do not silently grant full credit for a different word or wrong tense.
   let i=0;while(a[i]===b[i])i++;
   let x=a.slice(i),y=b.slice(i);
   return x.slice(1)===y||x===y.slice(1)||x.slice(1)===y.slice(1)||
     (x[0]===y[1]&&x[1]===y[0]&&x.slice(2)===y.slice(2))?'typo':'no'
 }
 function row(c,stage){
   let i=stage===5&&c.s.length>1?1:0;
   let a=c.s[i][1],j=c.s.length>1?1:a.length>=4?(stage===3?2:3):stage===3?1:2;
   return {i,e:a[j%a.length]}
 }
 function question(c,i=0,n=0,initial=false){
   let arr=c.s[i][1],multi=c.s.length>1;
   if(initial&&multi){
     for(let a of [...arr.slice(2),...arr.slice(0,2)])for(let b of [...c.s[1][1].slice(2),...c.s[1][1].slice(0,2)]){
       let x=a.at(-1),y=b.at(-1);
       if(norm(x)===norm(y)&&x.length>=3&&x.length<50&&norm(x)!==norm(a[0])&&norm(y)!==norm(b[0]))
         return {kind:'double',lines:[[a,x],[b,y]],target:x}
     }
   }
   let e=arr[(initial?(arr.length>4?4:0):n+2)%arr.length],target=e.at(-1);
   if(c.h.includes(' ')&&(initial||n%2===0||target.length>34||norm(target)===norm(e[0])))return {kind:'piece',lines:[[e,e[2]]],target:e[2]};
   return {kind:'write',lines:[[e,target]],target}
 }
 function pickOptions(S,all,deck,id,n){
   let keep=[],seen=new Set([norm(all.get(id).h)]);
   for(let c of [...mix(deck.cards),...mix(all.values())]){
     if(S.cards[c.id]?.a||seen.has(norm(c.h)))continue;
     keep.push(c.id);seen.add(norm(c.h));if(keep.length>=n)break
   }
   return keep
 }
 const validId=x=>typeof x==='string'&&/^(?:\d+|x[a-z0-9_]+)$/.test(x);
 function validate(S,base){
   if(!S||S.v!==2||!Array.isArray(S.extra)||!S.cards||!S.units||!S.days||!S.prefs)throw Error('Неизвестный формат прогресса');
   const count=x=>Number.isSafeInteger(x)&&x>=0;
   const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x));
   const rec=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
   const dayOK=x=>rec(x)&&count(x.n)&&count(x.ok)&&rec(x.levels)&&Object.entries(x.levels).every(([k,v])=>/^[0-6]$/.test(k)&&Array.isArray(v)&&v.length===2&&v.every(count));
   const mOK=m=>rec(m)&&count(m.count)&&count(m.miss)&&Array.isArray(m.log)&&count(m.level)&&!!steps[m.level]&&(!m.due||date(m.due));
   if(![S.cards,S.units,S.days,S.prefs].every(rec)||!Object.entries(S.days).every(([d,x])=>date(d)&&dayOK(x)))throw Error('Повреждена статистика');
   let ids=new Map();
   for(let u of base.concat(S.extra)){
    if(typeof u.name!=='string'||!Array.isArray(u.cards)||!u.cards.length)throw Error('Неверная пачка');
    for(let c of u.cards){
     if(!validId(c.id)||ids.has(c.id)||!c.h||typeof c.h!=='string'||!Array.isArray(c.s)||!c.s.length)throw Error('Проверь карточки');
     ids.set(c.id,c);
     c.s.forEach(([r,es])=>{if(typeof r!=='string'||!r||!Array.isArray(es)||!es.length||es.some(e=>!Array.isArray(e)||e.length<3||e.length>4||!e.every(v=>typeof v==='string')||!e[2]||!e[0].includes(e[2])||!e[0].includes(e.at(-1))))throw Error('Проверь примеры')})
    }
   }
   for(let [k,r] of Object.entries(S.cards)){
    if(!ids.has(k)||!Array.isArray(r.m))throw Error('Нет исходного слова');
    r.m.forEach((m,i)=>{if(m&&(!ids.get(k).s[i]||!mOK(m)))throw Error('Повреждена история')})
   }
   for(let [k,u] of Object.entries(S.units)){
    const unit=base.concat(S.extra)[k];
    if(!/^\d+$/.test(k)||!unit||!Number.isInteger(u.stage)||u.stage<1||u.stage>6||!count(u.pos)||!Array.isArray(u.orders)||u.orders.length!==6||!u.orders.every(a=>Array.isArray(a)&&a.every(id=>unit.cards.some(c=>c.id===id)))||!rec(u.choices)||!rec(u.stats)||!Object.keys(u.stats).every(id=>ids.has(id)))throw Error('Повреждён этап');
    if(!u.done&&(u.stage>5||(!u.pairs&&u.pos>=u.orders[u.stage].length)))throw Error('Проверь позицию в пачке');
    if(u.options&&!u.options.every(k=>ids.has(k))||u.pairs&&![u.pairs.left,u.pairs.right,u.pairs.solved].every(a=>a.every(k=>ids.has(k)))||u.feedback&&[3,5].includes(u.stage)&&!count(u.feedback.n))throw Error('Повреждены ответы');
   }
   const r=S.review;
   if(r&&(![r.total,r.done,r.ok].every(count)||!r.q?.length||!r.q.every(t=>count(t.i)&&ids.get(t.id)?.s[t.i]&&S.cards[t.id]?.m[t.i]?.due&&!S.cards[t.id].a)||!r.again.every(id=>ids.has(id))))throw Error('Повреждена очередь');
   const undo=r?.feedback?.undo;
   if(undo&&(!date(undo.day)||!mOK(undo.m)||undo.stats&&!dayOK(undo.stats)))throw Error('Повреждён последний ответ');
   return S
 }
 return {today,plus,diff,steps,norm,mix,blank,state,meaning,enroll,closeUnit,due,grade,begin,archive,spell,row,question,pickOptions,validate};
})();
if(typeof module!=='undefined')module.exports=Vocab;
