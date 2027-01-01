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
 const layout=26;
 const blank=()=>({v:2,layout,extra:[],units:{},cards:{},days:{},prefs:{},review:null,updated:0});
 function state(S,id){return S.cards[id]??={a:false,seen:false,m:[]}}
 function meaning(S,id,i){return state(S,id).m[i]??={level:0,miss:0,count:0,log:[]}}
 function enroll(S,c,d=today()){
   if(S.cards[c.id]?.a)return;
   state(S,c.id).seen=true;
   c.s.forEach((_,i)=>{let m=meaning(S,c.id,i);if(!m.due){m.level=0;m.due=plus(d,3);m.start=d}})
 }
 function extendReviews(S,cards,d=today()){
   let changed=false;
   for(const c of cards){
     const r=S.cards[c.id];
     if(!r||r.a||r.m.length>=c.s.length||!r.m.some(m=>m?.due))continue;
     const start=r.m.length;
     for(let i=start;i<c.s.length;i++)Object.assign(meaning(S,c.id,i),{start:d,due:plus(d,3)});
     changed=true
   }
   return changed
 }
 function closeUnit(S,u,U,d=today()){
   U.done=d;U.stage=6;U.passed=stages.slice();U.pages={};Object.assign(U,fresh());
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
 const stages=[1,2,3,4,5];
 const fresh=()=>({pos:0,choices:{},feedback:null,hint:false,draft:'',draft2:'',pairs:null,options:null,bank:null,scrollId:null,scrollY:null,anchor:null});
 function snapshot(p){
   let out=fresh();for(let k of Object.keys(out))out[k]=p[k]??out[k];return out
 }
 function initStages(u){
   u.passed??=stages.filter(k=>u.done||k<u.stage);
   u.pages??={};return u
 }
 function jump(u,k,keep=true){
   initStages(u);
   if(!stages.includes(k)||u.stage===k)return;
   if(keep&&u.stage<=5)u.pages[u.stage]=snapshot(u);
   const page=u.pages[k];delete u.pages[k];
   Object.assign(u,page?snapshot(page):fresh());u.stage=k
 }
 function nextOpen(u){
   return stages.map(n=>(u.stage+n-1)%5+1).find(k=>k!==u.stage&&!u.passed.includes(k))
 }
 function finish(s,unit,u){
   if(u.stage===6)return;
   initStages(u);
   if(!u.passed.includes(u.stage))u.passed.push(u.stage);
   const k=nextOpen(u);
   if(k)jump(u,k,false);
   else if(!u.done)closeUnit(s,unit,u);
   else{u.stage=6;u.pages={};Object.assign(u,fresh())}
 }
 function amendPages(u,id,adding=false,head=''){
   initStages(u);
   if(!adding&&u.resumeRecall===id)delete u.resumeRecall;
   const belongs=u.orders[1].includes(id);
   if(adding&&!belongs)for(const k of stages)u.orders[k].push(id);
   for(let k of stages){
     const p=u.stage===k?u:u.pages[k];if(!p)continue;
     if(p.options?.includes(id))p.options=null;
     if(!adding&&!belongs){
       if(head&&p.bank?.includes(head)){
         p.bank=p.bank.filter(x=>x!==head);
         for(let k of Object.keys(p.choices))if(p.choices[k]===head){delete p.choices[k];p.feedback=null}
       }
       continue
     }
     p.bank=null;
     if([3,5].includes(k)){p.feedback=null;delete p.choices[id]}
     if(adding)continue;
     const j=u.orders[k].indexOf(id);
     if(j===p.pos&&![3,5].includes(k)){p.feedback=null;p.hint=false;p.draft='';p.draft2='';p.options=null}
     if(j<p.pos&&j>=0)p.pos--;
     if(p.pairs){
       for(let name of ['left','right','solved'])p.pairs[name]=p.pairs[name].filter(x=>x!==id);
       if(p.pairs.sel===id)p.pairs.sel=null;
       if(p.pairs.left.length<2)p.pairs=null
     }
   }
   if(!adding&&belongs){
     for(let a of u.orders){const j=a.indexOf(id);if(j>=0)a.splice(j,1)}
     delete u.stats[id];
     for(let k of stages){
       let p=u.pages[k];
       if(p&&!p.pairs&&p.pos>=u.orders[k].length){
         delete u.pages[k];if(!u.passed.includes(k))u.passed.push(k)
       }
     }
   }
 }
 function begin(u){
   const ids=u.cards.map(c=>c.id),orders=[[],ids,mix(ids),mix(ids),mix(ids),mix(ids)];
   return {...fresh(),stage:1,orders,stats:{},done:null,passed:[],pages:{}}
 }
 function archive(S,id,head=''){
   state(S,id).a=true;
   for(let U of Object.values(S.units))amendPages(U,id,false,head);
   if(S.review){
     let R=S.review,cur=R.q[0];R.q=R.q.filter(t=>t.id!==id);
     R.total=R.done+R.q.filter(t=>!t.extra).length;R.again=R.again.filter(k=>k!==id);
     if(cur?.id===id){R.feedback=null;R.hint=false;R.draft=''}
     if(!R.q.length)S.review=null
   }
 }
 // Keep each existing group of 20 intact. Move only the overflow into short groups.
 const unitName=i=>'Unit '+String(i+1).padStart(2,'0');
 function course(base,extra=[]){
   // Keep expansion units together ahead of any new user-created groups.
   // Keep the old nine-card unit intact so it stays completed after an update.
   const additions=base.filter(u=>u.added);
   base=base.filter(u=>!u.added);
   const spill=base.flatMap(u=>u.cards.slice(20));
   const groups=base.map(u=>[...u.cards.slice(0,20),...spill.splice(0,Math.max(0,20-u.cards.length))]);
   const boundary=groups.length+Math.ceil(spill.length/20);
   const pool=spill.concat(extra.flatMap(u=>u.cards));
   if(groups.length&&groups.at(-1).length<20)groups.at(-1).push(...pool.splice(0,20-groups.at(-1).length));
   for(let i=0;i<pool.length;i+=20)groups.push(pool.slice(i,i+20));
   groups.splice(boundary,0,...additions.map(u=>u.cards.slice()));
   return groups.map((cards,i)=>({name:unitName(i),cards}))
 }
 // Map previous tasks by stable card id, preserving grades, drafts, archive and review deadlines.
 function regroup(s,before,after){
   const history=new Map(),units={};
   for(const [key,u] of Object.entries(s.units)){
     if(!before[key]||!Array.isArray(u.orders))throw Error('Неизвестный урок');
     initStages(u);
     for(const c of before[key].cards)history.set(c.id,u)
   }
   let last=s.last,lastU=s.units[last],lastId=lastU?.orders[lastU.stage]?.[lastU.pos];
   for(const [idx,unit] of after.entries()){
     const source=before[idx],prior=s.units[idx];
     const cards=unit.cards.filter(c=>!s.cards[c.id]?.a),ids=cards.map(c=>c.id);
     if(source&&source.cards.length===unit.cards.length&&source.cards.every((c,i)=>c.id===unit.cards[i].id)){
       if(prior){
         units[idx]=prior;
         if(prior.done&&prior.stage===6)prior.orders=begin({cards}).orders
       }
       continue
     }
     if(!ids.some(id=>history.has(id)))continue;
     if(ids.includes(lastId))last=idx;
     const u=units[idx]=begin({cards}),from=[...new Set(ids.map(id=>history.get(id)).filter(Boolean))];
     const allDone=ids.every(id=>history.get(id)?.done);
     for(let id of ids)if(history.get(id)?.stats[id])u.stats[id]=history.get(id).stats[id];
     if(allDone){
       u.done=from.map(p=>p.done).sort().at(-1);u.passed=stages.slice();u.stage=6;u.manual=from.every(p=>p.manual);continue
     }
     for(let k of stages){
       const bank=k===3||k===5;
       const ordered=from.flatMap(p=>p.orders[k].filter(id=>ids.includes(id)));
       const order=ordered.concat(ids.filter(id=>!ordered.includes(id)));
       const p=fresh(),complete=[],remaining=[];
       for(let id of order){
         const old=history.get(id),page=old?.stage===k?old:old?.pages[k],at=old?.orders[k].indexOf(id);
         if(old?.passed.includes(k)||(!bank&&page&&at>=0&&at<page.pos)){
           complete.push(id);
           if(bank)p.choices[id]=row(cards.find(c=>c.id===id),k).e.at(-1)
         }else{
           remaining.push(id);
           if(bank&&page?.choices[id])p.choices[id]=page.choices[id]
         }
       }
       u.orders[k]=complete.concat(remaining);
       if(!remaining.length){u.passed.push(k);continue}
       if(!bank){
         const chosen=from.find(v=>{
           const a=v.stage===k?v:v.pages[k];return a&&remaining.includes(v.orders[k][a.pos])
         });
         if(chosen){
           const page=chosen.stage===k?chosen:chosen.pages[k],id=chosen.orders[k][page.pos];
           u.orders[k]=complete.concat(id,remaining.filter(x=>x!==id));
           Object.assign(p,snapshot(page));p.options=null;
           if(p.pairs){
             for(const key of ['left','right','solved'])p.pairs[key]=p.pairs[key].filter(x=>ids.includes(x));
             if(p.pairs.left.length<2)p.pairs=null;
             else if(!ids.includes(p.pairs.sel))p.pairs.sel=null
           }
         }
         p.pos=complete.length
       }
       u.pages[k]=p
     }
     if(u.passed.length===5){closeUnit(s,unit,u);continue}
     const target=[history.get(lastId),prior,...from].find(v=>v&&from.includes(v)&&u.pages[v.stage]);
     u.stage=6;jump(u,target?.stage||stages.find(k=>u.pages[k]),false)
   }
   s.units=units;if(last!==undefined)s.last=last;s.layout=layout;
   return s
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
 function row(c,stage,bank){
   // A saved bank must keep the prompt matching its original options.
   const previous=c.previousContext?.[stage===3?0:1];
   if(previous&&bank?.includes(previous.at(-1)))return {i:0,e:previous};
   let i=c.contexts?.[stage===3?0:1]??(stage===5&&c.s.length>1?1:0);
   let a=c.s[i][1],j=c.s.length>1?1:a.length>=4?(stage===3?2:3):stage===3?1:2;
   return {i,e:a[j%a.length]}
 }
 function question(c,i=0,n=0,initial=false,previous=false){
   let arr=c.s[i][1],multi=c.s.length>1;
   // Resume a prompt that was already open when the vocabulary changed.
   if(previous&&c.previousExamples){
     return question({h:c.key,s:[[c.s[i][0],c.previousExamples]]},0,n,initial)
   }
   // The three original examples of the two revised cards follow the new ones.
   // Finish a review that was already on screen with its original prompt.
   if(previous&&!initial&&['518','795'].includes(c.id)){
     return question({h:c.key,s:[[c.s[0][0],arr.slice(-3)]]},0,n)
   }
   if(initial&&multi&&c.contrast){
     // Two different verbs on one card. Keep both responses independent.
     const lines=c.s.slice(0,2).map(([,es])=>[es[2],es[2][2]]);
     return {kind:'contrast',lines,target:lines[0][1]}
   }
   if(initial&&multi){
     for(let a of [...arr.slice(2),...arr.slice(0,2)])for(let b of [...c.s[1][1].slice(2),...c.s[1][1].slice(0,2)]){
       let x=a.at(-1),y=b.at(-1);
       if(norm(x)===norm(y)&&x.length>=3&&x.length<50&&norm(x)!==norm(a[0])&&norm(y)!==norm(b[0]))
         return {kind:'double',lines:[[a,x],[b,y]],target:x}
     }
   }
   let e=arr[(initial?(arr.length>4?4:multi&&Number(c.id)>=950?2:0):n+2)%arr.length],target=e.at(-1);
   if(c.h.includes(' ')&&(initial||n%2===0||target.length>34||norm(target)===norm(e[0])))return {kind:'piece',lines:[[e,e[2]]],target:e[2]};
   return {kind:'write',lines:[[e,target]],target}
 }
 function pickOptions(S,all,deck,id,n){
   let keep=[],seen=new Set([norm(all.get(id).h)]);
   for(let c of [...mix(deck.cards),...mix(all.values())]){
     if(S.cards[c.id]?.a||seen.has(norm(c.h))||norm(c.s[0][0])===norm(all.get(id).s[0][0]))continue;
     keep.push(c.id);seen.add(norm(c.h));if(keep.length>=n)break
   }
   return keep
 }
 // The first two editions share the same review keys. Resolve saved answers
 // before rebuilding a changed bank, including pages left open in another tab.
 const oldGaps={
 "18": ["warehouse", "warehouse"],
 "42": ["assembly of components", "assembly of components"],
 "43": ["bargain", "bargain"],
 "78": ["sacks", "sack"],
 "98": ["scope of work", "scope of work"],
 "104": ["assumption", "assumption"],
 "150": ["intensified efforts", "intensified their efforts"],
 "198": ["took the extra precaution", "took the extra precaution"],
 "220": ["upbringing", "upbringing"],
 "251": ["investigation", "investigation"],
 "255": ["made peace", "make peace"],
 "275": ["retrieve", "retrieve"],
 "297": ["shake", "shake"],
 "366": ["change of scenery", "change of scenery"],
 "411": ["depleted", "depleted"],
 "485": ["takes into account", "take mitigating circumstances into account"],
 "522": ["retrieve", "Retrieve"],
 "558": ["household chores", "household chores"],
 "581": ["legislation", "legislation"],
 "659": ["offered real reassurance", "offered reassurance"],
 "688": ["easier", "That's easier said than done"],
 "696": ["felt a sense of relief", "felt a sense of relief"],
 "708": ["assumed responsibility", "assumed responsibility"],
 "748": ["breakdown", "breakdown"],
 "761": ["reassured", "reassured"],
 "770": ["gear", "gear"],
 "776": ["intake", "intake"],
 "786": ["listing", "listing"],
 "791": ["placement", "placement"],
 "793": ["set-up", "set-up"],
 "798": ["strain", "strain"],
 "803": ["turnover", "turnover"],
 "805": ["bounce", "bounced"],
 "810": ["dull", "dull"],
 "813": ["enquired", "enquire"],
 "860": ["rectified", "rectify"],
 "862": ["invoice", "invoice"],
 "910": ["dispenses with physical", "dispensed with menus"]
};
 const oldSense={'776':[null,0],'793':[0,null],'798':[0,null],'805':[0,null]};
 // Imported units are always after the built-in units. The original short
 // lesson and the personal cards already in it keep the same positions.
 function shiftImports(s,base,version){
   if(s.extra.length){
     const previous=base.filter(u=>!u.added||u.added<=version);
     const boundary=course(previous).length,shift=base.length-previous.length;
     const to=n=>+n>=boundary?+n+shift:n;
     s.units=Object.fromEntries(Object.entries(s.units).map(([n,u])=>[to(n),u]));
     if(s.last!=null)s.last=to(s.last)
   }
 }
 function update23(s,base,ids,catalog){
   const original=base.filter(u=>!u.added);
   if(s.layout===21)shiftImports(s,base,21);
   const source=s.layout==null?original.concat(s.extra):catalog;
   const replacements=[...ids.values()].filter(c=>c.replaces&&/^\d+$/.test(c.id));
   const removed=new Set(replacements.map(c=>c.replaces));
   const sense=(id,i)=>oldSense[id]?oldSense[id][i]:i;
   for(const id of removed)delete s.cards[id];
   for(const [id,indices] of Object.entries(oldSense)){
     const r=s.cards[id];if(!r)continue;
     const old=r.m;
     r.m=old.filter((m,i)=>indices[i]!=null);
     if(old.some(m=>m?.due)&&!r.m.some(m=>m?.due)&&!r.a)enroll(s,ids.get(id))
   }
   const R=s.review;
   if(R){
     const first=R.q[0];
     R.q=R.q.filter(t=>!removed.has(t.id)&&sense(t.id,t.i)!=null);
     for(const t of R.q)t.i=sense(t.id,t.i);
     R.again=R.again.filter(id=>!removed.has(id));
     R.total=R.done+R.q.filter(t=>!t.extra).length;
     if(!R.q.length)s.review=null;
     else if(first!==R.q[0])Object.assign(R,{feedback:null,hint:false,draft:''});
     else if(R.feedback)R.feedback.i=first.i
   }
   for(const [index,u] of Object.entries(s.units)){
     initStages(u);
     for(const [id,stats] of Object.entries(u.stats)){
       if(removed.has(id))delete u.stats[id];
       else if(oldSense[id])u.stats[id]=Object.fromEntries(Object.entries(stats).filter(([i])=>sense(id,i)!=null).map(([i,n])=>[sense(id,i),n]))
     }
     for(const k of stages){
       const p=u.stage===k?u:u.pages[k];if(!p)continue;
       if(p.options?.some(id=>removed.has(id)))p.options=null;
       if(k!==3&&k!==5)continue;
       const words=new Map();
       for(const id of u.orders[k]){
         const old=oldGaps[id]?.[k===3?0:1];
         if(!old)continue;
         const value=row(ids.get(id),k).e.at(-1);
         if(old!==value)words.set(old,value)
       }
       if(words.size){
         for(const [id,v] of Object.entries(p.choices))if(words.has(v))p.choices[id]=words.get(v);
         if(p.bank)p.bank=[...new Set(p.bank.map(v=>words.get(v)??v))]
       }
       if(p.bank?.some(v=>/^embark/i.test(v)))p.bank=null;
     }
     for(const c of replacements){
       if(!source[index]?.cards.some(x=>x.id===c.id))continue;
       // Retire both old prompts, even if the user had archived them.
       // No grade or archival state is transferred to an unrelated word.
       amendPages(u,c.replaces);
       amendPages(u,c.id,true);
       if(u.done)enroll(s,c)
     }
   }
   if(s.layout==null)regroup(s,source,catalog);
   s.layout=layout;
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
    if(typeof u.name!=='string'||!Array.isArray(u.cards)||!u.cards.length)throw Error('Неверный урок');
    for(let c of u.cards){
     if(!validId(c.id)||ids.has(c.id)||!c.h||typeof c.h!=='string'||!Array.isArray(c.s)||!c.s.length)throw Error('Проверь карточки');
     ids.set(c.id,c);
     c.s.forEach(([r,es])=>{if(typeof r!=='string'||!r||!Array.isArray(es)||!es.length||es.some(e=>!Array.isArray(e)||e.length<3||e.length>4||!e.every(v=>typeof v==='string')||!e[2]||!e[0].includes(e[2])||!e[0].includes(e.at(-1))))throw Error('Проверь примеры')})
    }
   }
   const catalog=course(base,S.extra);
   const first=S.review?.q?.[0];
   if((S.layout==null||S.layout<24)&&['518','795'].includes(first?.id))first.prompt23=true;
   if(S.layout==null||S.layout<26){
     if(ids.get(first?.id)?.previousExamples)first.prompt25=true;
     for(const u of Object.values(S.units)){
       const page=u.stage===4?u:u.pages?.[4];
       const id=page&&u.orders?.[4]?.[page.pos];
       if(id==='745')u.resumeRecall=id
     }
   }
   if(S.layout==null||S.layout===21)update23(S,base,ids,catalog);
   else if([23,24,25].includes(S.layout)){shiftImports(S,base,S.layout);S.layout=layout}
   if(S.layout!==layout)throw Error('Обнови тренажёр, чтобы открыть эту копию.');
   for(let [k,r] of Object.entries(S.cards)){
    if(!ids.has(k)||!Array.isArray(r.m))throw Error('Нет исходного слова');
    r.m.forEach((m,i)=>{if(m&&(!ids.get(k).s[i]||!mOK(m)))throw Error('Повреждена история')})
   }
   for(let [k,u] of Object.entries(S.units)){
    const unit=catalog[k];
    if(!/^\d+$/.test(k)||!unit||!Number.isInteger(u.stage)||u.stage<1||u.stage>6||!count(u.pos)||!Array.isArray(u.orders)||u.orders.length!==6||!u.orders.every(a=>Array.isArray(a)&&a.every(id=>unit.cards.some(c=>c.id===id)))||!rec(u.choices)||!rec(u.stats)||!Object.keys(u.stats).every(id=>ids.has(id)))throw Error('Повреждён этап');
    initStages(u);
    if(!rec(u.pages)||!Array.isArray(u.passed)||!u.passed.every(k=>stages.includes(k))||new Set(u.passed).size!==u.passed.length||(!u.done&&u.stage===6))throw Error('Проверь этапы');
    if(Object.hasOwn(u.pages,u.stage))throw Error('Повтор этапа');
    for(let [k,p] of [...Object.entries(u.pages),[u.stage,u]]){
     if(k===6)continue;k=Number(k);
     if(!stages.includes(k)||!count(p.pos)||p.pos>u.orders[k].length||(!p.pairs&&p.pos===u.orders[k].length)||!rec(p.choices))throw Error('Проверь позицию в уроке');
     if(p.options&&!p.options.every(id=>ids.has(id))||p.pairs&&![p.pairs.left,p.pairs.right,p.pairs.solved].every(a=>a.every(id=>ids.has(id)))||p.feedback&&[3,5].includes(k)&&!count(p.feedback.n))throw Error('Повреждены ответы');
    }
   }
   const r=S.review;
   if(r&&(![r.total,r.done,r.ok].every(count)||!r.q?.length||!r.q.every(t=>count(t.i)&&ids.get(t.id)?.s[t.i]&&S.cards[t.id]?.m[t.i]?.due&&!S.cards[t.id].a)||!r.again.every(id=>ids.has(id))))throw Error('Повреждена очередь');
   const undo=r?.feedback?.undo;
   if(undo&&(!date(undo.day)||!mOK(undo.m)||undo.stats&&!dayOK(undo.stats)))throw Error('Повреждён последний ответ');
   return S
 }
 return {extendReviews,stages,course,regroup,unitName,initStages,jump,nextOpen,finish,amendPages,today,plus,diff,steps,norm,mix,blank,state,meaning,enroll,closeUnit,due,grade,begin,archive,spell,row,question,pickOptions,validate};
})();
if(typeof module!=='undefined')module.exports=Vocab;
