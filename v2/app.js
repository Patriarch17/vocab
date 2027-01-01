'use strict';
const E=Vocab,$=s=>document.querySelector(s),app=$('#app'),modal=$('#modal'),tg=window.Telegram?.WebApp;
const H=x=>String(x??'').replace(/[<>&"']/g,t=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[t]));
const paths={back:'M14.5 5 7.5 12 14.5 19',next:'M9 5 16 12 9 19',today:'M3 10 12 3 21 10V21H15V14H9V21H3Z',dict:'M12 6C9 3 6 3 2 4V20Q7 18 12 21Q17 18 22 20V4Q16 2 12 6V21',prog:'M4 20V12M11 20V4M18 20V8',data:'M12 2C17 2 21 4 21 6S17 10 12 10 3 8 3 6 7 2 12 2ZM3 6V18C3 23 21 23 21 18V6M3 12C3 17 21 17 21 12',sound:'M11 4 6 9H2V15H6L11 20ZM15 8Q19 12 15 16M18 4Q25 12 18 20',archive:'M3 4H21V9H3ZM5 9V21H19V9M10 13H14',clock:'M12 3A9 9 0 1 0 12.01 3M12 7V12L15 14',close:'M6 6 18 18M18 6 6 18',ok:'M4 13 9 18 20 6'};
const icon=(k,n=21)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="'+paths[k]+'"/></svg>';
const btn=(a,s,cl='primary',attrs='')=>'<button type="button" class="'+cl+'" data-a="'+H(a)+'" '+attrs+'>'+s+'</button>';
const bar=(x,total)=>'<div class="progress"><i style="width:'+Math.min(100,100*x/Math.max(1,total))+'%"></i></div>';
const day=E.today,fmt=d=>d===day()?'сегодня':d===E.plus(day(),1)?'завтра':d?new Date(d+'T12:00').toLocaleDateString('ru',{day:'numeric',month:'short',...(d.slice(0,4)!==day().slice(0,4)?{year:'numeric'}:{})}):'—';
const line=(l,r)=>'<div class="statline"><span>'+l+'</span><b>'+r+'</b></div>';
const cap=t=>'<div class="caps">'+t+'</div>';
const speech=(t,label='Прослушать')=>btn('say',icon('sound',19),'circle','aria-label="'+H(label)+'" data-text="'+H(t)+'"');
const art='<svg class="art" viewBox="0 0 120 114" fill="none" aria-hidden="true"><g transform="rotate(-17 52 56)"><rect x="14" y="16" width="65" height="82" rx="11" fill="#497fa9" stroke="#90e1fb" stroke-width="2"/></g><g transform="rotate(-4 58 58)"><rect x="27" y="14" width="66" height="84" rx="11" fill="#5367dc" stroke="#a0baff" stroke-width="2"/></g><g transform="rotate(12 68 55)"><rect x="40" y="12" width="66" height="85" rx="11" fill="#e5e6ff"/><path d="M57 78H88M57 69H80" stroke="#8686d7" stroke-width="4" stroke-linecap="round"/><text x="52" y="56" font-size="30" font-weight="700" fill="#42418d">Aa</text></g><path d="M104 4 107 11 115 14 107 17 104 25 101 17 94 14 101 11Z" fill="#89fae3"/></svg>';
let base,units,list,map,owner,S,db,view='today',idx=0,filter='all',search='',catalog='all',drill,report,old,ready=false,toastId,sessionView,dictPage=100;
const ar=id=>!!S.cards[id]?.a,card=id=>map.get(id),active=u=>u.cards.filter(c=>!ar(c.id)),due=()=>E.due(S,list),current=()=>S.units[idx];
const labels=['','Cards','Quiz','Context 1','Recall','Context 2'];
const titles=['','Слова и значения','Выбор перевода','Вставь по смыслу','Вспомни самостоятельно','Новый контекст'];
function toast(s){let t=$('#toast');t.textContent=s;t.hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>t.hidden=true,3500)}
function index(){
 units=E.course(base,S.extra);list=units.flatMap(u=>u.cards);map=new Map(list.map(c=>[c.id,c]));owner=new Map();
 units.forEach((u,i)=>u.cards.forEach(c=>owner.set(c.id,i)))
}
function syncUI(){
 let b=$('#sync');b.textContent=db.status();b.dataset.ok=(db.frozen||db.reason||!db.local)?'0':db.cloud&&!db.dirty?'1':'';
 if($('#dataStatus'))$('#dataStatus').textContent=b.textContent;
 if(ready&&db.frozen)go('data')
}
function save(slow=false){db.save(S,slow)}
function say(text){
 try{if(!window.speechSynthesis)throw Error();speechSynthesis.cancel();
 let t=new SpeechSynthesisUtterance(text);t.lang='en-GB';t.rate=.94;t.voice=speechSynthesis.getVoices().find(v=>v.lang==='en-GB')||null;t.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))toast('Нет звука. Проверь системный голос и громкость.')};speechSynthesis.speak(t)
 }catch{toast('Озвучка недоступна в этом браузере.')}
}
function setModal(html){modal.innerHTML=html;if(!modal.open)modal.showModal();modal.scrollTop=0;backButton()}
function ask(title,desc,action,label){setModal('<h2>'+H(title)+'</h2><p class="space">'+H(desc)+'</p>'+btn(action,label)+btn('dismiss','Отмена','secondary'))}
// A screen gets one history entry. Changing exercises and answering never adds an entry.
const browser=window.history;
let navigating=false,homeScroll=0;
function route(to){
 if(!browser||navigating)return;
 try{
  if(view===to&&browser.state?.vocabScreen===to&&browser.state.unit===idx)return;
  const info={...browser.state,vocabScreen:to,unit:idx};
  if(view==='today'&&to!=='today'){
    homeScroll=window.scrollY||0;
    browser.pushState(info,'')
  }else if(view!=='today'&&to==='today'&&browser.state?.child){
    browser.back();return
  }
  browser.replaceState({...info,child:to!=='today'},'')
 }catch{}
}
function capturePosition(){
 if(view!=='lesson'||!current()||![3,5].includes(current().stage))return;
 const p=current(),y=Math.max(0,Math.round(window.scrollY||0));
 const line=app.querySelector?.('.sticky')?.getBoundingClientRect().bottom||0;
 const row=y>0?[...app.querySelectorAll('.bank')].find(el=>el.getBoundingClientRect().bottom>line+8):null;
 const anchor=row?{id:row.id,offset:Math.round(row.getBoundingClientRect().top-line)}:null;
 if(p.scrollY!==y||p.anchor?.id!==anchor?.id){p.scrollY=y;p.anchor=anchor;save(true)}
}
function exitLesson(){
 if(modal.open){modal.close();return}
 capturePosition();db.flush();go('today')
}
function backButton(){
 try{if(tg?.initData)(view!=='today'||modal.open?tg.BackButton.show():tg.BackButton.hide())}catch{}
}
window.addEventListener('popstate',event=>{
 if(!ready)return;
 const point=event.state;
 if(modal.open){
   modal.close();
   if(view!=='today'&&browser)try{browser.pushState({...browser.state,vocabScreen:view,child:true,unit:idx},'')}catch{}
   return
 }
 navigating=true;
 try{
  capturePosition();db.flush();
  if(point?.vocabScreen==='lesson'&&S.units[point.unit]){
   idx=point.unit;go('lesson')
  }else if(['data','prog','dict'].includes(point?.vocabScreen))go(point.vocabScreen);
  else if(point?.vocabScreen==='review'&&S.review?.q?.length)go('review');
  else{go('today');window.scrollTo(0,homeScroll)}
 }finally{navigating=false}
});
modal.addEventListener?.('close',backButton);
function stageProgress(u){
 const size=u.orders[1].length||1;
 return E.stages.reduce((n,k)=>{
   if(u.passed.includes(k))return n+1;
   const p=k===u.stage?u:u.pages[k];if(!p)return n;
   const at=[3,5].includes(k)?Object.values(p.choices).filter(Boolean).length:p.pos;
   return n+Math.min(.98,at/size)
 },0)
}
function topBar(title,right=''){
 return '<div class="lessonhead">'+btn('back',icon('back',20)+'Назад','back','aria-label="Назад в меню"')+'<b>'+title+'</b><span class="small">'+right+'</span></div>'
}
function lessonNav(U){
 const steps=E.stages.map(k=>{
   const done=U.passed.includes(k),here=k===U.stage;
   return btn('stage:'+k,'<span class="digit">'+(done?icon('ok',15):k)+'</span><span>'+labels[k]+'</span>',
    'step'+(done?' done':'')+(here?' on':''),'aria-pressed="'+here+'" aria-label="'+k+'. '+titles[k]+(done?' · пройдено':'')+'"')
 }).join('');
 return '<div class="sticky">'+topBar(E.unitName(idx),U.done?'Пройдено':U.passed.length+' из 5')+
 '<div class="steps" role="group" aria-label="Этапы урока">'+steps+'</div></div>'
}
function changeStage(k){
 if(view!=='lesson'||!E.stages.includes(k))return;
 const U=current();if(!U||U.stage===k||!U.orders[1].length)return;
 capturePosition();E.jump(U,k);save();go('lesson')
}
function go(to,scroll=true){
 if(modal.open)modal.close();if(!ready)return;
 if(db.frozen&&to!=='data')to='data';
 route(to);view=to;const oldY=window.scrollY;
 let html=({today:home,dict:dictionary,prog:progress,data:settings,lesson,review:reviewView,drill:reviewView,result:summary})[to]();
 app.innerHTML=html;
 let nav=$('nav');nav.hidden=!['today','dict','prog','data'].includes(view);
 nav.innerHTML=Object.entries({today:'Сегодня',dict:'Словарь',prog:'Прогресс',data:'Данные'}).map(([a,t])=>btn(a,icon(a)+t,view===a?'active':'')).join('');
 if(view==='dict')drawDict();
 if(scroll)window.scrollTo(0,0);else window.scrollTo(0,oldY);
 if(view==='lesson'&&[3,5].includes(current()?.stage)){
   const page=current();
   const anchor=page.anchor&&document.getElementById(page.anchor.id);
   if(scroll&&anchor&&anchor.classList.contains('bank')){
    const line=app.querySelector('.sticky').getBoundingClientRect().height;
    window.scrollTo(0,window.scrollY+anchor.getBoundingClientRect().top-line-page.anchor.offset)
   }else if(scroll&&Number.isFinite(page.scrollY))window.scrollTo(0,page.scrollY);
   else if(page.scrollId&&scroll&&!page.feedback)document.getElementById(page.scrollId?'r'+page.scrollId:'')?.scrollIntoView({block:'center'})
 }
 backButton()
}
function packStatus(i){
 const u=units[i],n=active(u).length,U=S.units[i];
 if(!n)return 'В архиве';
 if(U?.done)return U.manual?'Отмечен вручную':'Пройден';
 if(U)return labels[U.stage]+' · '+U.passed.length+'/5';
 return u.cards.length<20?'Пополняется':''
}
function plural(n){return n%10===1&&n%100!==11?'слово':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'слова':'слов'}
function nextIndex(){
 let i=S.last;
 if(units[i]&&S.units[i]&&!S.units[i].done&&active(units[i]).length)return Number(i);
 let a=units.findIndex((u,i)=>S.units[i]&&!S.units[i].done&&active(u).length);
 return a>=0?a:units.findIndex((u,i)=>!S.units[i]?.done&&active(u).length)
}
function home(){
 let i=nextIndex(),u=units[i],v=S.units[i],d=due(),n=d.length,rev=S.review?.q.length||0;
 let next=list.flatMap(c=>ar(c.id)?[]:(S.cards[c.id]?.m||[]).map(m=>m?.due).filter(Boolean)).sort()[0];
 let subtitle=n?'Сначала трудные и просроченные':next?'Ближайшее повторение · '+fmt(next):'Через 3 дня после первого урока';
 let activeN=u?active(u).length:0;
 let progress=v?([3,5].includes(v.stage)?Object.values(v.choices).filter(Boolean).length:v.pos):0;
 let html='<div class="spread"><h1>Сегодня</h1><span class="small">'+new Date().toLocaleDateString('ru',{weekday:'short',day:'numeric',month:'long'})+'</span></div>';
 if(old)html+='<section class="panel"><h3>Нашёл данные прежней версии</h3><p class="sub">Перенеси их, пока не начал новый курс.</p>'+btn('old','Проверить перенос','secondary')+'</section>';
 if(u)html+='<section class="hero"><div class="spread"><div>'+cap(v?'Текущий урок':'Новый урок')+'<h2>'+E.unitName(i)+'</h2><p class="sub">'+(v?labels[v.stage]+' · '+progress+' / '+activeN:activeN+' '+plural(activeN)+' · 5 этапов')+'</p></div>'+art+'</div>'+(v?bar(stageProgress(v),5):'')+btn('unit:'+i,v?'Продолжить занятие':'Начать урок')+'</section>';
 else html+='<section class="panel"><h2>Все уроки пройдены</h2>'+btn('add','Добавить слова')+'</section>';
 html+=btn('review','<span class="count">'+(rev||n)+'</span><span><strong>'+(rev?'Продолжить повторение':'Быстрое повторение')+'</strong><small>'+subtitle+'</small></span><span class="right accent">'+icon('clock')+'</span>','queue');
 let spent=S.days[day()]?.n||0;
 if(spent)html+='<p class="small">Сегодня проверено значений · '+spent+'</p>';
 html+='<div class="spread section"><h2>Уроки</h2><span class="small">'+list.length+' '+plural(list.length)+' всего</span></div><div class="filters">'+Object.entries({all:'Все',now:'В процессе',done:'Пройдены',new:'Новые'}).map(([k,x])=>btn('cat:'+k,x,'chip '+(k===catalog?'on':''))).join('')+'</div><div class="shelf">';
 let rows=units.map((u,j)=>{
  let U=S.units[j],status=U?.done||!active(u).length?'done':U?'now':'new';if(catalog!=='all'&&catalog!==status)return '';
  const n=active(u).length,flag=packStatus(j);
  const size=n<u.cards.length?n+' из '+u.cards.length:n+' '+plural(n);
  return btn('unit:'+j,'<span class="unitTitle">'+E.unitName(j)+'</span><span class="unitHint">'+flag+'</span><span class="size">'+size+'</span>'+(status==='done'?icon('ok',18):icon('next',17)),'unit '+status)
 }).join('');
 return html+(rows||'<p class="small">Пока здесь пусто</p>')+'</div>'+btn('add','Добавить слова','secondary')
}
const primary=c=>c.s[0][0];
const gloss=c=>c.s.map(([g])=>g).join(' · ');
function fragment(e,word,hide=false,choice=''){
 let idx=e[0].indexOf(word);return H(e[0].slice(0,idx))+(hide?'<span class="gap'+(choice?' chosen':'')+'">'+H(choice||'…')+'</span>':'<mark>'+H(word)+'</mark>')+H(e[0].slice(idx+word.length))
}
function showCard(c,full=false){
 return '<div class="spread"><h1 class="word" lang="en">'+H(c.h)+'</h1>'+speech(c.h)+'</div>'+c.s.map(([g,ex],i)=>{
   let m=S.cards[c.id]?.m[i];
   return '<div class="sense"><h3>'+(c.s.length>1?(i+1)+'. ':'')+H(g)+'</h3>'+
   (full&&m?'<p class="sub">'+(m.due&&!ar(c.id)?'Проверка · '+fmt(m.due)+' · ':'')+'Проверено '+m.count+' раз · ошибок '+m.miss+'</p>':'')+
   ex.slice(0,full?ex.length:c.s.length>1?1:2).map(e=>'<div class="ex"><div class="spread"><span lang="en">'+fragment(e,e.at(-1))+'</span>'+speech(e[0])+'</div><p class="sub">'+H(e[1])+'</p></div>').join('')+'</div>'
 }).join('')+(c.note?'<p class="sub space">'+H(c.note)+'</p>':'')
}
function detail(id){
 let c=card(id);
 setModal('<div class="spread">'+cap(E.unitName(owner.get(id)))+btn('dismiss',icon('close'),'circle','aria-label="Закрыть"')+'</div>'+showCard(c,true)+btn(ar(id)?'restore:'+id:'askArchive:'+id,ar(id)?'Вернуть в обучение':'Уже знаю · в архив','secondary'))
}
function startUnit(i){
 let u=units[i];idx=i;
 if(!active(u).length){
  setModal('<h2>'+E.unitName(i)+'</h2><p class="sub">Все слова в архиве</p>'+btn('dismiss','Закрыть','link')+u.cards.map(c=>wordRow(c)).join(''));return
 }
 let U=S.units[i]??=E.begin({cards:active(u)});
 if(!U.done)S.last=i;
 normalizeUnit(i);save();go('lesson')
}
function normalizeUnit(i){
 const U=S.units[i],u=units[i];if(!U||U.stage===6)return;
 if(!U.orders[1].length){if(!U.done)E.closeUnit(S,u,U);else U.stage=6;return}
 if(U.stage===1&&U.pairs?.left.length<2)U.pairs=null;
 if(!U.pairs&&U.pos>=U.orders[U.stage].length)nextStage(i)
}
function nextStage(i=idx){E.finish(S,units[i],S.units[i])}
function learnMark(U,id,i,res){
 if(res==='yes'||U.done||U.passed.includes(U.stage))return;
 let st=U.stats[id]??={};
 if(res!=='yes'){st[i]=(st[i]||0)+1;let m=E.meaning(S,id,i);m.weak=Math.min(5,(m.weak||0)+1)}
}
function advance(){
 let U=current(),a=U.orders[U.stage],id=a[U.pos];
 if(U.stage===1&&!U.pairs){
  E.state(S,id).seen=true;
  if((U.pos+1)%5===0||U.pos===a.length-1){
   let batch=a.slice(Math.floor(U.pos/5)*5,U.pos+1);
   if(batch.length>1)U.pairs={left:E.mix(batch),right:E.mix(batch),solved:[],sel:null,bad:[]}
  }
 }
 if(U.stage===3||U.stage===5)nextStage();
 else{
   if(U.stage===4)delete U.resumeRecall;
   U.pos++;Object.assign(U,{feedback:null,options:null,hint:false,draft:'',draft2:''});normalizeUnit(idx)
 }
 save();go('lesson')
}
function lesson(){
 let U=current(),u=units[idx];
 const head=lessonNav(U);
 if(U.stage===6){
   let miss=Object.keys(U.stats).filter(k=>!ar(k));
   const count=active(u).length;
   return (count?head:topBar(E.unitName(idx)))+'<section class="panel"><h1>'+(count?'Урок пройден':'Все слова в архиве')+'</h1>'+line('В повторении',count)+line('Сложных слов',miss.length)+(count?'<p class="sub">Выбирай любой этап выше для практики. График повторений сохранится.</p>':'')+btn('today','На главную')+(miss.length?btn('practice','Ещё раз трудные слова','secondary'):'')+'</section>'
 }
 let a=U.orders[U.stage],id=a[U.pos],c=card(id);
 if(U.stage===3||U.stage===5)return head+bank(U,u);
 let at=U.pairs?U.pos:U.pos+1;
 let h=head+'<section class="panel">'+cap((U.pairs?'Соедини пары':titles[U.stage])+' · '+at+' из '+a.length)+bar(at,a.length);
 if(U.pairs){
  let p=U.pairs;
  let pair=(id,k)=>btn(k+':'+id,H(k==='left'?card(id).h:primary(card(id))),'opt '+(p.solved.includes(id)?'good':k==='left'&&p.sel===id?'sel':''),p.solved.includes(id)?'disabled':'');
  h+='<p class="sub">Нажми на слово слева, затем на перевод.</p><div class="pair space">'+p.left.map((k,i)=>pair(k,'left')+pair(p.right[i],'right')).join('')+'</div>';
  if(p.solved.length===p.left.length)h+=btn('paired','Дальше')
 }else if(U.stage===1){
   h+=showCard(c)+btn('next','Дальше')+btn('archive:'+c.id,icon('archive',18)+'Уже знаю · в архив','link center')
 }else if(U.stage===2){
   if(!U.options||U.options.some(ar)){U.options=E.mix([id,...E.pickOptions(S,map,u,id,3)]);save()}
   let f=U.feedback;
   h+='<p class="sub">Выбери английский эквивалент</p><h2 class="space">'+H(primary(c))+'</h2>'+U.options.map(k=>btn('pick:'+k,H(card(k).h),'opt '+(f?k===id?'good':f.chosen===k?'wrong':'':''),f?'disabled':'')).join('');
   if(f)h+=feedback(f,c,'next')
 }else h+=typed(U,c,quizInfo().q,0,'next');
 return h+'</section>'
}
// The saved choice is also the displayed answer. No mutable <option> indices on iOS.
function openChoice(id){
 const u=current(),a=u.orders[u.stage],j=a.indexOf(id);
 if(view!=='lesson'||![3,5].includes(u.stage)||j<0||u.feedback)return;
 const {e}=E.row(card(id),u.stage,u.bank);
 let available='',used='';
 u.bank.forEach((word,index)=>{
   const others=a.flatMap((k,n)=>k!==id&&u.choices[k]===word?[n+1]:[]);
   const active=u.choices[id]===word;
   const item=btn('choose:'+id,'<span lang="en">'+H(word)+'</span>'+(active?icon('ok',18):others.length?'<small>№ '+others.join(', ')+'</small>':''),
     'opt choice'+(active?' sel':''),'data-index="'+index+'" aria-pressed="'+active+'"');
   if(active)available=item+available;
   else if(others.length)used+=item;
   else available+=item
 });
 setModal('<div class="pickHead"><div class="spread">'+cap('Предложение '+(j+1)+' из '+a.length)+btn('dismiss',icon('close'),'circle','aria-label="Закрыть"')+'</div>'+
   '<p lang="en">'+fragment(e,e.at(-1),true)+'</p></div>'+
   (u.choices[id]?btn('choose:'+id,'Убрать ответ','link center','data-index="-1"'):'')+available+
   (used?'<p class="sub space">Уже выбраны · можно использовать повторно</p>'+used:''))
}
function choose(id,index){
 const u=current(),a=u.orders[u.stage];
 if(!modal.open||view!=='lesson'||![3,5].includes(u.stage)||!a.includes(id)||u.feedback)return;
 if(index===-1)delete u.choices[id];
 else if(u.bank[index])u.choices[id]=u.bank[index];
 else return;
 u.scrollId=id;u.anchor=null;u.scrollY=Math.max(0,Math.round(window.scrollY||0));
 save();modal.close();
 const row=document.getElementById('r'+id),val=u.choices[id];
 const gap=row.querySelector('.gap');
 gap.textContent=val||'…';gap.classList.toggle('chosen',!!val);
 row.querySelector('.answerPick').setAttribute('aria-label','Ответ '+(a.indexOf(id)+1)+' · '+(val||'Выбрать'));
 row.querySelector('.answerLabel').textContent=val?'Изменить':'Выбрать…';
 if(val)row.classList.remove('missing');
 refreshCount(u)
}
function refreshCount(u){
 const a=u.orders[u.stage],count=a.filter(k=>u.choices[k]).length;
 $('#filled').textContent='Заполнено '+count+' из '+a.length;
 $('#checkCount').textContent=count+' / '+a.length;
 if($('#omissions')?.childElementCount)showMissing(u,false)
}
function showMissing(u,scroll){
 const a=u.orders[u.stage],left=a.filter(k=>!u.choices[k]);
 const box=$('#omissions');
 if(box)box.innerHTML=left.length?'<p class="warn">Без ответа · № '+left.map(k=>a.indexOf(k)+1).join(', ')+'</p>'+
   btn('skipbank','Проверить с пропусками','link center'):'';
 for(const k of a)document.getElementById('r'+k)?.classList.toggle('missing',!u.choices[k]);
 if(scroll&&left.length){
   document.getElementById('r'+left[0]).scrollIntoView({block:'center'});
   toast('Без ответа · № '+left.map(k=>a.indexOf(k)+1).join(', '))
 }
}
function bank(U,u){
 const a=U.orders[U.stage];
 const rows=a.map(k=>{let c=card(k),{i,e}=E.row(c,U.stage,U.bank);return {k,i,e,t:e.at(-1)}});
 const f=U.feedback;
 if(!U.bank){
  let opts=rows.map(r=>r.t);
  let chosen=Object.values(U.choices).filter(t=>t&&!opts.includes(t)&&list.some(c=>!ar(c.id)&&(c.h===t||E.row(c,U.stage,U.bank).e.at(-1)===t)));
  let extra=[...new Set([...chosen,...E.mix(list).filter(c=>!ar(c.id)&&!u.cards.includes(c)&&!opts.includes(c.h)).map(c=>c.h)])].slice(0,Math.max(4,chosen.length));
  U.bank=E.mix([...new Set(opts.concat(extra))]);
  for(let k of a)if(U.choices[k]&&!U.bank.includes(U.choices[k]))delete U.choices[k];
  save()
 }
 const cnt=a.filter(k=>U.choices[k]).length;
 let h=f?'<h2>Верно '+f.n+' из '+a.length+'</h2><p class="sub">В предложениях выделены правильные ответы.</p>':
   '<h2>'+titles[U.stage]+'</h2><p class="sub">'+(U.stage===5?'Вторые значения и новые ситуации.':'Выбери слово или выражение для каждого пропуска.')+'</p><p class="space" id="filled" aria-live="polite">Заполнено '+cnt+' из '+a.length+'</p>';
 for(let [j,r] of rows.entries()){
  const val=U.choices[r.k]||'',yes=val===r.t;
  h+='<section class="panel bank" id="r'+r.k+'">';
  if(f){
    h+='<div class="spread">'+cap((j+1)+' / '+a.length+' · <span class="'+(yes?'ok':'bad')+'">'+(yes?'Верно':val?'Ошибка':'Пропуск')+'</span>')+speech(r.e[0])+'</div>'+
     '<p class="sentence" lang="en">'+fragment(r.e,r.t)+'</p>'+
     '<p class="translation">'+H(r.e[1])+'</p>'+
     (!yes&&val?'<p class="bad sub">Твой ответ · '+H(val)+'</p>':'')+
     '<p class="sub meaning">'+H(card(r.k).h)+' · '+H(card(r.k).s[r.i][0])+'</p>'+
     (card(r.k).s.length>1?'<p class="sub">Другие значения · '+H(card(r.k).s.filter((_,i)=>i!==r.i).map(([g])=>g).join(' · '))+'</p>':'')
  }else{
    h+=cap((j+1)+' / '+a.length)+btn('options:'+r.k,
      '<span class="sentence" lang="en">'+fragment(r.e,r.t,true,val)+'</span><span class="answerLabel">'+(val?'Изменить':'Выбрать…')+'</span>',
      'answerPick','aria-label="Ответ '+(j+1)+' · '+H(val||'Выбрать')+'"')
  }
  h+='</section>'
 }
 if(f)h+=btn('next',E.nextOpen(U)?'Дальше · '+labels[E.nextOpen(U)]:U.done?'Завершить практику':'Завершить урок')+btn('undo','Исправить выбор','link center');
 else h+='<div id="omissions" class="center" aria-live="polite"></div>'+btn('checkbank','Проверить блок <span id="checkCount">'+cnt+' / '+a.length+'</span>');
 return h
}

function answerField(id,value,label){
 return '<input id="'+id+'" class="space" aria-label="'+label+'" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="180" placeholder="Введи ответ…" value="'+H(value||'')+'">'
}
function typed(obj,c,q,i,next){
 let title={write:'Впиши слово или фразу',piece:'Восстанови часть выражения',double:'Один ответ для двух пропусков',contrast:'Восстанови оба пропуска'}[q.kind],f=obj.feedback;
 const contrast=q.kind==='contrast';
 let lines=q.lines.map(([e,a],n)=>{
   const sentence='<p class="sentence" lang="en">'+fragment(e,a,!f)+'</p>';
   if(!f){
    if(!contrast)return sentence;
    const clue=obj.hint?' · '+H(a[0])+'… ('+a.length+')':'';
    return sentence+'<p class="sub">'+H(c.s[n][0])+clue+'</p>'+answerField(n?'answer2':'answer',n?obj.draft2:obj.draft,'Ответ '+(n+1))
   }
   const label='Прослушать предложение'+(q.lines.length>1?' '+(n+1):'');
   const result=contrast?'<p class="'+(f.parts[n]==='yes'?'ok':'warn')+'">'+H({yes:'Верно',hint:'С подсказкой',typo:'Опечатка',no:'Пока не получилось'}[f.parts[n]])+'</p>':'';
   return '<div class="recallExample">'+result+'<div class="spread">'+sentence+speech(e[0],label)+'</div>'+
     '<p class="sub">'+H(e[1])+'</p></div>'
 }).join('');
 let out='<h2>'+title+'</h2>'+lines;
 if(f)return out+feedback(f,c,next);
 if(!contrast&&q.kind!=='double')out+='<p class="sub">'+H(view==='lesson'?gloss(c):c.s[i][0])+'</p>';
 if(!contrast&&obj.hint)out+='<p class="space warn">Начало · '+H(q.target[0])+'… · букв '+q.target.replace(/[^a-z]/gi,'').length+'</p>';
 return '<form id="write">'+out+(contrast?'':answerField('answer',obj.draft,'Ответ на английском'))+'<button class="primary" type="submit">Проверить</button></form><div class="spread">'+btn('hint','Подсказка','link',obj.hint?'disabled':'')+btn('giveup','Не помню','link')+'</div>'
}
function feedback(f,c,next){
 let desc={yes:'Верно',no:'Пока не получилось',typo:'Похоже на опечатку · проверим ещё раз',hint:'С подсказкой · закрепим позже'};
 return '<div class="response"><b class="'+(f.result==='yes'?'ok':f.result==='no'?'bad':'warn')+'">'+desc[f.result]+'</b>'+
 (f.text&&f.result!=='yes'?'<p class="sub">Твой ответ · '+H(f.text)+'</p>':'')+
 '<div class="spread"><h2>'+H(f.target||c.h)+'</h2>'+speech(c.h,'Прослушать слово или выражение')+'</div><div class="sub">'+H(c.h)+' · '+H(gloss(c))+'</div>'+
 (f.next?'<p class="sub">Следующая проверка · '+fmt(f.next)+'</p>':'')+'</div>'+btn(next,'Дальше')+btn('undo','Отменить ответ','link center')
}
function checkBank(allowMissing=false){
 const U=current();if(view!=='lesson'||![3,5].includes(U.stage)||U.feedback)return;
 const a=U.orders[U.stage];
 if(!allowMissing&&a.some(id=>!U.choices[id])){showMissing(U,true);return}
 let n=a.filter(id=>E.row(card(id),U.stage,U.bank).e.at(-1)===U.choices[id]).length;
 U.feedback={n};U.scrollY=0;U.anchor=null;save();go('lesson');toast('Верно '+n+' из '+a.length)
}
function startReview(){
 if(!S.review?.q?.length){
  let items=due();
  if(!items.length){
    let dates=list.flatMap(c=>ar(c.id)?[]:(S.cards[c.id]?.m||[]).map(m=>m?.due).filter(Boolean)).sort();
    setModal('<h2>На сегодня всё</h2><p class="space">'+(dates.length?'Следующая проверка · '+fmt(dates[0]):'После завершения урока первое повторение появится через три дня.')+'</p>'+btn('dismiss','Понятно'));return
  }
  let q=items.slice(0,10).map(t=>({id:t.id,i:t.i}));
  S.review={q,total:q.length,ok:0,done:0,again:[],draft:'',hint:false,feedback:null};save()
 }
 go('review')
}
function startDrill(arr,kind){
 let q=E.mix(arr).slice(0,kind==='archive'?10:arr.length).map(c=>({id:c.id,i:Math.floor(Math.random()*c.s.length)}));
 if(!q.length)return toast('Пока нет слов для проверки');
 drill={q,total:q.length,ok:0,done:0,again:[],kind,missed:[]};go('drill')
}
function quizObj(){return view==='lesson'?current():view==='drill'?drill:S.review}
function quizInfo(){
 let R=quizObj(),learn=view==='lesson',t=learn?{id:R.orders[4][R.pos],i:0}:R.q[0],c=card(t.id);
 let m=S.cards[t.id]?.m[t.i];
 let n=t.seed??m?.count??0;
 return {R,t,c,q:E.question(c,t.i,n,learn,learn?R.resumeRecall===t.id:t.prompt23||t.prompt25),m}
}
function reviewView(){
 let {R,t,c,q}=quizInfo(),live=view==='review';
 let h=topBar(live?'Повторение':R.kind==='archive'?'Архив':'Практика');
 let n=R.done+1;
 return h+'<section class="panel">'+cap(E.unitName(owner.get(c.id))+' · '+(t.extra?'Закрепление после ошибки':n+' из '+R.total))+bar(Math.min(n,R.total),R.total)+typed(R,c,q,t.i,'reviewNext')+'</section>'+(live?'':'<p class="sub center">Эта проверка не меняет график повторений.</p>')
}
function answer(pass=false){
 let {R,t,c,q,m}=quizInfo();if(R.feedback)return;
 const contrast=q.kind==='contrast',targets=contrast?q.lines.map(line=>line[1]):[q.target];
 const inputs=targets.map((_,n)=>pass?'':$(n?'#answer2':'#answer').value.trim());
 if(!pass&&inputs.some(x=>!x)){toast(contrast?'Заполни оба пропуска или нажми «Не помню»':'Введи ответ или нажми «Не помню»');return}
 const parts=targets.map((x,n)=>{
   const result=E.spell(inputs[n],x);
   return result==='yes'&&R.hint?'hint':result
 });
 const result=['no','typo','hint','yes'].find(k=>parts.includes(k));
 let f={result,text:pass?'':inputs.join(' / '),i:t.i,target:targets.join(' / ')};
 if(contrast)f.parts=parts;
 R.feedback=f;
 if(view==='review'&&!t.extra){
   t.seed=m.count;
   let d=day();f.undo={m:structuredClone(m),day:d,stats:structuredClone(S.days[d]||null)};
   if(!E.grade(S,c.id,t.i,result,d)){R.feedback=null;R.q.shift();if(!R.q.length)S.review=null;save();go(S.review?'review':'today');return}
   f.next=m.due
 }
 if(view!=='drill')save();go(view)
}
function undo(){
 let R=quizObj(),f=R.feedback;if(!f)return;
 if(f.undo){
  let t=R.q[0];S.cards[t.id].m[t.i]=f.undo.m;
  if(f.undo.stats)S.days[f.undo.day]=f.undo.stats;else delete S.days[f.undo.day];
 }
 R.feedback=null;if(view!=='drill')save();go(view)
}
function reviewNext(){
 let R=quizObj();if(!R.feedback)return;
 let t=R.q.shift(),f=R.feedback;
 if(!t.extra){
  R.done++;if(f.result==='yes')R.ok++;else{
    R.again.push(t.id);
    if(view==='review'&&f.result==='no')R.q.splice(Math.min(4,R.q.length),0,{id:t.id,i:t.i,extra:true,seed:(t.seed||0)+1})
  }
 }
 Object.assign(R,{draft:'',hint:false,feedback:null});
 let live=view==='review';
 if(R.q.length){if(live)save();go(view);return}
 report=R;if(live){S.review=null;save()}go('result')
}
function summary(){
 let r=report,n=due().length;
 return '<section class="panel">'+cap(r.kind==='archive'?'Проверка архива':r.kind?'Практика':'Быстрое повторение')+'<h1 class="space">'+r.ok+' из '+r.done+' без подсказки</h1>'+
 (r.again.length?'<p class="sub">Ещё стоит закрепить</p>'+[...new Set(r.again)].map(k=>wordRow(card(k))).join(''):'<p class="space ok">Все ответы верны</p>')+
 (r.kind==='archive'?'<p class="sub">Слова остаются в архиве. Чтобы вернуть слово, открой его карточку.</p>':'')+
 (!r.kind&&n?btn('review','Следующие '+Math.min(n,10)+' · осталось '+n):'')+btn('today','На главную','secondary')+'</section>'
}
function status(c){let st=S.cards[c.id];return st?.a?'archive':st?.m?.some(m=>m?.due)?'rev':st?.seen?'work':'new'}
function wordRow(c){
 let st=status(c),tag={archive:'Архив',work:'В работе',new:'Новое',rev:'Повторение'}[st],d=S.cards[c.id]?.m?.map(m=>m?.due).filter(Boolean).sort()[0];
 if(st==='rev')tag=d<day()?'Просрочено':fmt(d);
 return btn('word:'+c.id,'<span><strong>'+H(c.h)+'</strong><small>'+H(gloss(c))+'</small></span><span class="pill">'+H(tag)+'</span>','dict')
}
function dictionary(){
 return '<div class="spread"><h1>Словарь</h1>'+btn('add','Добавить','link')+'</div><input id="lookup" type="search" class="space" placeholder="Слово или перевод" value="'+H(search)+'"><div class="filters">'+Object.entries({all:'Все',work:'В работе',rev:'Повторение',new:'Новые',archive:'Архив'}).map(([k,t])=>btn('filter:'+k,t,'chip '+(filter===k?'on':''))).join('')+'</div>'+(filter==='archive'?btn('testarchive','Проверить себя · до 10 слов','secondary'):'')+'<div id="words"></div>'
}
function drawDict(){
 let rows=list.filter(c=>(filter==='all'?!ar(c.id):status(c)===filter)&&E.norm(c.h+' '+(c.aliases||[]).join(' ')+' '+c.s.map(s=>s[0]).join(' ')).includes(E.norm(search)));
 $('#words').innerHTML='<p class="sub">Найдено · '+rows.length+'</p>'+rows.slice(0,dictPage).map(wordRow).join('')+(rows.length>dictPage?btn('more','Показать ещё','secondary'):'')
}
function progress(){
 let rows=list.filter(c=>!ar(c.id)).flatMap(c=>(S.cards[c.id]?.m||[]).map((m,i)=>({m,i,c})).filter(x=>x.m?.due)),agg=E.steps.map(()=>[0,0]);
 for(let d of Object.values(S.days))for(let [k,[n,ok]] of Object.entries(d.levels)){agg[k][0]+=n;agg[k][1]+=ok}
 let nComplete=Object.values(S.units).filter(u=>u.done).length;
 let h='<h1>Прогресс</h1><div class="stats">'+[[nComplete+' / '+units.length,'уроков пройдено'],[list.filter(c=>S.cards[c.id]?.seen&&!ar(c.id)).length,'слов изучалось'],[rows.length,'значений на повторении'],[list.filter(c=>ar(c.id)).length,'слов в архиве']].map(([x,l])=>'<div><strong>'+x+'</strong><small>'+l+'</small></div>').join('')+'</div>';
 let weak=rows.filter(x=>x.m.weak||x.m.miss).sort((a,b)=>((b.m.weak||0)+b.m.miss)-((a.m.weak||0)+a.m.miss));
 h+='<section class="panel"><h2>График проверок</h2><p class="sub">Одно задание на значение. Повторы по желанию, в любое время.</p>'+line('На сегодня и ранее',due().length);
 let dates=[...new Set(rows.map(x=>x.m.due).filter(d=>d>day()))].sort().slice(0,7);
 h+=dates.map(d=>line(fmt(d),rows.filter(x=>x.m.due===d).length)).join('')+btn('review','Быстрая проверка','secondary')+'</section>';
 h+='<section class="panel"><h2>Что запомнилось</h2><p class="sub">Без подсказки с первой попытки по ступеням. В скобках указан процент точных ответов.</p>'+agg.map(([n,ok],i)=>line(E.steps[i]+' дн.',n?ok+' / '+n+' ('+Math.round(ok/n*100)+'%)':'—')).join('')+'</section>';
 h+='<section class="panel"><h2>Трудные значения · '+weak.length+'</h2>'+(weak.length?weak.map(({m,i,c})=>btn('word:'+c.id,'<span>'+H(c.h)+'<small>'+H(c.s[i][0])+'</small><small>Ошибок '+m.miss+' · проверка '+fmt(m.due)+'</small></span>','dict')).join(''):'<p class="sub">Здесь появятся слова, для которых понадобилась подсказка или ещё одна попытка.</p>')+'</section>';
 return h
}

function settings(){
 let st=H(db.status());
 let conflict=false;try{conflict=!!JSON.parse(localStorage.getItem(db.key+'.conflict'))?.state}catch{}
 return '<h1>Данные</h1><section class="panel"><h2 id="dataStatus">'+st+'</h2><p class="sub">'+(db.cloud?'Этот профиль привязан к Telegram. Перед выходом дождись надписи «В Telegram» с временем. При переходе в обычный браузер открывается другой профиль.':'Облако работает при запуске мини-приложения в Telegram. По обычной ссылке данные сохраняются только в этом браузере.')+'</p>'+
 (db.remoteConflict?'<p class="sub">Сначала скачай копию с этого устройства. Выбери, какой прогресс оставить.</p>'+btn('resolve:remote','Взять из Telegram','secondary')+btn('resolve:local','Оставить с устройства','secondary'):'')+
 (conflict&&!db.frozen?btn('conflict','Вторая версия после конфликта','secondary'):'')+
 (db.frozen?btn('reload','Загрузить заново'):(db.cloud?btn('sync','Проверить синхронизацию','secondary'):''))+'</section>'+
 '<section class="panel"><h2>Резервная копия</h2><p class="sub">Файл включает график, архив, добавленные слова и незаконченные упражнения. Храни его у себя.</p>'+
 btn('export','Скачать прогресс')+btn('clipboard','Скопировать прогресс','link center')+
 (!db.frozen?btn('import','Открыть файл прогресса','secondary')+btn('paste','Вставить копию','secondary')+btn('backup','Предыдущая копия','link center')+(old?btn('old','Перенести старый профиль','link center'):''):'')+'</section>'+
 (!db.frozen?'<section class="panel"><h2>Уже проходил уроки?</h2><p class="sub">Если старая история пропала, можно сразу перейти к повторению знакомых уроков. Баллы за прошлые ответы не начисляются.</p>'+btn('recognize','Отметить пройденные уроки','secondary')+'</section><section class="panel"><h2>Добавление слов</h2><p class="sub">Личные слова дополнят неполный урок до 20. Затем появятся новые уроки в конце списка.</p>'+btn('add','Добавить слова','secondary')+'</section>':'')+
 '<section class="panel"><h2>Правила повторений</h2><p class="sub">После завершения урока · 3, 7, 14, 30, 60, 120 и 240 дней между проверками. У каждого значения отдельный график.</p><p class="sub">Ошибка — ещё одна попытка в этой серии и проверка завтра. Подсказка — через 2 дня, опечатка — через 3. Пропуск дня не считается ошибкой.</p><p class="sub">Vocab Trainer 2.6 · '+list.length+' слов и выражений · '+units.length+' уроков</p></section>'
}
let pending=null, fileMode='',newPacks=[],prior=[];
function recognize(){
 const options=units.map((u,i)=>S.units[i]||!active(u).length?'':'<label class="prior"><input type="checkbox" value="'+i+'"><span>'+E.unitName(i)+' · '+active(u).length+' '+plural(active(u).length)+'</span></label>').join('');
 if(!options)return toast('Нет новых уроков');
 setModal('<div class="spread"><h2>Знакомые уроки</h2>'+btn('dismiss',icon('close'),'circle','aria-label="Закрыть"')+'</div><p class="sub">Выбери только те уроки, которые раньше прошёл полностью. Начатые здесь не показаны.</p><div class="pickprior">'+options+'</div>'+btn('confirmPrior','Дальше'))
}
function download(obj,pre='vocab-v2'){
 const a=document.createElement('a');a.download=pre+'-'+day()+'-'+Date.now()+'.json';
 const u=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'}));a.href=u;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)
}
function inputBox(mode){
 let adding=mode==='add';
 setModal('<div class="spread"><h2>'+(adding?'Новые слова':'Восстановление')+'</h2>'+btn('dismiss',icon('close'),'circle','aria-label="Закрыть"')+'</div>'+
 (adding?'<p class="sub">Каждая строка — слово, перевод, пример и его перевод через |. Выдели ответ квадратными скобками. Повтори слово с другим переводом для нового значения.</p>':'')+
 '<textarea id="source" rows="7" class="space" spellcheck="false" placeholder="'+(adding?'stock | запас | We have enough [stock]. | У нас достаточно запасов.':'Вставь текст экспортированной копии')+'"></textarea>'+
 btn(adding?'prepare':'readpaste','Проверить')+(adding?btn('filepack','Загрузить файл карточек','secondary')+btn('example','Подставить пример','link center'):'')+'<p id="problem" class="warn small"></p>')
}
function prepare(text){
 let rows=text.trim().split(/\r?\n/).filter(l=>l.trim()),group=new Map();
 for(let [i,l] of rows.entries()){
  let a=l.split('|').map(x=>x.trim()),[h,r,en,ru]=a,m=en?.match(/\[([^\]]+)\]/);
  if(a.length!==4||a.some(x=>!x||x.length>750)||!m||!m[1].trim()||!E.norm(h))throw Error('Строка '+(i+1)+' · нужны четыре поля и ответ в [скобках].');
  let k=E.norm(h),c=group.get(k)||{h,s:[]};
  let sense=c.s.find(x=>x[0]===r);if(!sense){sense=[r,[]];c.s.push(sense)}
  if(!sense[1].some(e=>e[0]===en.replace(m[0],m[1])))sense[1].push([en.replace(m[0],m[1]),ru,m[1]]);
  group.set(k,c)
 }
 return [{name:'Личная подборка',cards:[...group.values()]}]
}
function convertCards(j){
 if(j.cards)return [j];if(Array.isArray(j))return j;
 if(!j.items||!Array.isArray(j.units))throw Error('Это не файл карточек');
 return j.units.map(u=>({name:u.title||'Личная подборка',cards:u.items.map(k=>{
  let it=j.items[k],groups=new Map();
  for(let ex of it.examples){
   let g=it.sense_plan?.[ex.sense||0]||it.rus.join(', '),a=ex.answer;
   if(!a||!ex.en.includes(a)){
    let words=it.head.toLowerCase().match(/[a-z'-]+/g)||[];
    a=(ex.en.match(/[a-z'-]+/gi)||[]).filter(w=>words.some(x=>w.toLowerCase()===x||x.length>=4&&w.toLowerCase().startsWith(x.slice(0,Math.max(4,x.length-1))))).sort((x,y)=>y.length-x.length)[0]
   }
   if(a&&ex.ru){if(!groups.has(g))groups.set(g,[]);groups.get(g).push([ex.en,ex.ru,a])}
  }
  if(!groups.size)throw Error('Укажи ответ в примере для '+it.head);
  return {h:it.head,s:[...groups.entries()],key:k}
 })}))
}
function buildExtra(packs,existing){
 let seen=new Set(existing.map(c=>E.norm(c.h))),n=0,out=[];
 for(let u of packs){
   let cards=[];
   for(let c of u.cards){
    if(seen.has(E.norm(c.h)))continue;
    let id='x'+crypto.getRandomValues(new Uint32Array(2)).join('_');
    cards.push({id,h:c.h,s:c.s,key:c.key||c.h});seen.add(E.norm(c.h));n++
   }
   for(let i=0;i<cards.length;i+=20)out.push({name:(u.name||'Личная подборка')+(cards.length>20?' · '+(i/20+1):''),cards:cards.slice(i,i+20)})
 }
 E.validate({...E.blank(),extra:out},base);return out
}
function approvePacks(packs){
 newPacks=buildExtra(packs,list);
 let all=newPacks.flatMap(u=>u.cards);
 if(!all.length)throw Error('Нет новых слов. Дубли пропущены.');
 let short=all.filter(c=>c.s.some(s=>s[1].length<3)).length;
 ask('Добавить '+all.length+' '+plural(all.length)+'?','Слова будут распределены по 20 в уроке. '+(short?'У '+short+' карточек мало примеров, поэтому предложения могут повторяться. ':'')+'Дубли пропущены.','confirmadd','Добавить')
}
function migrate(j){
 if(!j.items||!j.meta||!j.days)throw Error('Нужен файл прогресса Vocab Trainer');
 let s=E.blank();if(j.addon?.units?.length)s.extra=buildExtra(convertCards(j.addon),base.flatMap(u=>u.cards));
 const legacy=base.filter(u=>!u.added).concat(s.extra);
 for(let [i,u] of legacy.entries()){
  let oldUnit=j.meta.activeUnits?.find(a=>a.unit===i+1);
  for(let c of u.cards){
   let r=j.items[c.key];if(!r||r.st==='inbox')continue;
   let st=E.state(s,c.id);st.seen=true;
   if(r.st==='archive'){st.a=true;continue}
   if(['review','problem','mastered'].includes(r.st)||oldUnit?.day1){
    E.enroll(s,c);
    c.s.forEach((sense,si)=>{
     let prev=si===0?r:si===1?r.s2:null;if(!prev)return;
     let m=st.m[si];m.level=Math.min(6,Math.max(0,Math.floor(Number(prev.step)||0)-1));
     if(/^\d{4}-\d\d-\d\d$/.test(prev.due||''))m.due=prev.due;
     m.miss=Number(prev.lapses)||0;m.weak=r.st==='problem'?3:0;m.count=prev.hist?.length||0;
     if(prev.hist)m.old=prev.hist.slice(-80).map(e=>[e.d,e.f,e.r]);
    })
   }
  }
  let live=u.cards.filter(c=>!s.cards[c.id]?.a);
  if(!u.cards.some(c=>s.cards[c.id]))continue;
  let U=s.units[i]=E.begin({cards:live});
  if(live.every(c=>s.cards[c.id]?.m?.[0]?.due))E.closeUnit(s,u,U);
  else{
   let completed=oldUnit?.stagesDone||[];U.stage=[1,2,3].find(k=>!completed.includes(k))||4;U.passed=[1,2,3].filter(k=>completed.includes(k));
   let p=j.meta.paused,t=p?.tasks?.[p.i];
   if(U.stage===1&&p?.unitFlow===i+1&&t?.kind==='introCard')U.pos=Math.max(0,live.findIndex(c=>c.key===t.k))
  }
 }
 s.oldDays=j.days;return E.regroup(s,legacy,E.course(base,s.extra))
}
function checkImport(j){
 let v1=j?.v!==2;
 pending=E.validate(v1?migrate(j):j,base);
 let n=Object.keys(pending.cards).length;if(!n&&Object.keys(S.cards).length)throw Error('Копия пустая. Текущие данные защищены.');
 ask('Восстановить копию?',n+' карточек с данными. '+(v1?'Старые упражнения отличаются. Незаконченный этап может начаться сначала. ':'')+'Текущий профиль будет заменён. Его копия останется на этом устройстве.','restoreFile','Восстановить')
}
function pickFile(mode){fileMode=mode;$('#file').value='';$('#file').click()}
function errorUI(e){
 let t=$('#problem');if(t&&modal.open)t.textContent=e.message;
 else if(modal.open)setModal('<p>'+H(e.message)+'</p>'+btn('dismiss','Закрыть'));
 else toast(e.message||'Не удалось прочитать данные')
}
$('#file').onchange=async e=>{
 let f=e.target.files[0];if(!f)return;
 try{
  if(f.size>8000000)throw Error('Файл больше 8 МБ');
  let data=JSON.parse(await f.text());
  if(fileMode==='pack')approvePacks(convertCards(data));else checkImport(data)
 }catch(err){errorUI(err)}
};
function removeCard(id){
 E.archive(S,id,card(id).h);normalizeUnit(owner.get(id));
 if(S.review&&!S.review.q.length)S.review=null;
 save();modal.close();go(view,view==='lesson')
}
function doNext(){
 let U=current(),id=U.orders[U.stage][U.pos];
 if(U.stage!==1&&!U.feedback)return;
 if([3,5].includes(U.stage))for(let k of U.orders[U.stage]){
  let {i,e}=E.row(card(k),U.stage,U.bank);learnMark(U,k,i,U.choices[k]===e.at(-1)?'yes':'no')
 }
 else if(U.feedback){
  const shared=U.stage===4&&E.question(card(id),0,0,true).kind==='double';
  const results=U.feedback.parts||Array(shared?2:1).fill(U.feedback.result);
  results.forEach((result,i)=>learnMark(U,id,i,result))
 }
 advance()
}
async function action(a,b){
 if(!ready||!a)return;
 let [cmd,id]=a.split(':');
 if(cmd==='back'){exitLesson();return}
 if(['today','dict','data','prog'].includes(cmd)){capturePosition();if(view==='lesson'||view==='review')db.flush();go(cmd);return}
 if(cmd==='say'){say(b.dataset.text);return}
 if(cmd==='dismiss'){modal.close();return}
 if(cmd==='reload'){location.reload();return}
 if(cmd==='export'){download(S);return}
 if(cmd==='clipboard'){await navigator.clipboard.writeText(JSON.stringify(S));toast('Прогресс скопирован');return}
 if(cmd==='resolve'){ask('Применить выбранную версию?',(id==='remote'?'Будет загружена копия из Telegram.':'Облако будет обновлено данными с этого устройства.')+' Вторую копию оставим на этом устройстве.','resolved:'+id,'Применить');return}
 if(cmd==='resolved'){if(await db.resolve(id==='remote')){S=db.state;index();go('today')}return}
 if(db.frozen)return;
 switch(cmd){
 case 'recognize':recognize();break;
 case 'confirmPrior':{
  prior=[...modal.querySelectorAll('input:checked')].map(x=>Number(x.value));
  if(!prior.length){modal.querySelector('p').textContent='Сначала выбери один или несколько уроков.';break}
  ask('Перенести в повторение?','Номера уроков — '+prior.map(i=>i+1).join(', ')+'. Они будут считаться пройденными. Быстрое повторение станет доступно сегодня. Слова из архива останутся в архиве.','applyPrior','В повторение');break
 }
 case 'applyPrior':{
  for(let i of prior){
    if(S.units[i])continue;
    const u=units[i],U=S.units[i]=E.begin({cards:active(u)});
    E.closeUnit(S,u,U);U.manual=true;
    for(let c of active(u))for(let m of S.cards[c.id].m)m.due=day()
  }
  prior=[];save();go('today');toast('Уроки добавлены в повторение');break
 }
 case 'conflict':checkImport(JSON.parse(localStorage.getItem(db.key+'.conflict')).state);break;
 case 'unit':startUnit(Number(id));break;
 case 'stage':changeStage(Number(id));break;
 case 'cat':catalog=id;go('today',false);break;
 case 'archive':case 'yesarchive':removeCard(id);break;
 case 'askArchive':ask('Убрать из обучения?',card(id).h+' исчезнет из всех упражнений и повторений.','yesarchive:'+id,'В архив');break;
 case 'restore':{
   let r=E.state(S,id);r.a=false;let u=units[owner.get(id)],U=S.units[owner.get(id)];
   if(U)E.amendPages(U,id,true);
   if(U?.done||r.m.some(m=>m?.due)){E.enroll(S,card(id));r.m.forEach(m=>{if(m)m.due=day()})}
   save();modal.close();go(view,false);toast('Слово возвращено');break
 }
 case 'next':doNext();break;
 case 'left':current().pairs.sel=id;save();go(view,false);break;
 case 'right':{
    let U=current(),p=U.pairs;
    if(!p.sel){toast('Сначала выбери слово слева');break}
    if(p.sel===id){p.solved.push(id);p.sel=null}
    else{learnMark(U,p.sel,0,'no');toast('Другая пара. Попробуй ещё.')};save();go(view,false);break
 }
 case 'paired':current().pairs=null;normalizeUnit(idx);save();go(view);break;
 case 'pick':{
   let U=current(),k=U.orders[2][U.pos];if(!U.feedback){U.feedback={result:k===id?'yes':'no',chosen:id};save();go(view,false)}break
 }
 case 'hint':quizObj().hint=true;if(view!=='drill')save();go(view,false);$('#answer')?.focus();break;
 case 'giveup':answer(true);break;
 case 'undo':undo();break;
 case 'options':openChoice(id);break;
 case 'choose':choose(id,Number(b.dataset.index));break;
 case 'checkbank':checkBank();break;
 case 'skipbank':ask('Проверить с пропусками?','Пропуски будут отмечены как ошибки. Выбранные ответы останутся на месте.','confirmbank','Проверить');break;
 case 'confirmbank':modal.close();checkBank(true);break;
 case 'review':startReview();break;
 case 'reviewNext':reviewNext();break;
 case 'practice':startDrill(Object.keys(current().stats).filter(k=>!ar(k)).map(card),'practice');break;
 case 'testarchive':startDrill(list.filter(c=>ar(c.id)),'archive');break;
 case 'filter':filter=id;dictPage=100;go('dict');break;
 case 'word':detail(id);break;
 case 'more':dictPage+=100;drawDict();break;
 case 'add':case 'paste':inputBox(cmd);break;
 case 'prepare':approvePacks(prepare($('#source').value));break;
 case 'example':$('#source').value='stock | запас | We have enough [stock]. | У нас достаточно запасов.\nstock | запас | The shop is low on [stock]. | У магазина мало запасов.\nstock | акция | The [stock] rose today. | Сегодня акция подорожала.';break;
 case 'filepack':pickFile('pack');break;
 case 'import':pickFile('progress');break;
 case 'readpaste':checkImport(JSON.parse($('#source').value));break;
 case 'old':checkImport(old);break;
 case 'confirmadd':{
  const before=units;S.extra.push(...newPacks);index();E.regroup(S,before,units);newPacks=[];save();catalog='all';go('today');toast('Личные слова добавлены');break
 };
 case 'restoreFile':{
  try{localStorage.setItem(db.key+'.bak',JSON.stringify({state:S,base:db.base}));db.backTime=new Date().toDateString()}catch{throw Error('Не удалось сохранить текущую копию. Освободи место.')}
  S=pending;pending=null;old=null;index();E.extendReviews(S,list);save();go('today');break
 }
 case 'backup':{
   let raw=localStorage.getItem(db.key+'.bak'),m=db.cloud&&await db.cloud.head().catch(()=>null);
   if(m?.prev)checkImport(await db.cloud.read(m.prev));else if(raw)checkImport(JSON.parse(raw).state);else toast('Пока нет предыдущей копии');break
 }
 case 'sync':if(db.dirty)await db.flush();else if(!db.busy){location.reload();return}go('data');break
 }
}
document.addEventListener('click',e=>{let b=e.target.closest('[data-a]');if(b&&!b.disabled&&b.isConnected)action(b.dataset.a,b).catch(errorUI)});
document.addEventListener('input',e=>{
 if(e.target.id==='lookup'){search=e.target.value;dictPage=100;drawDict()}
 if(e.target.id==='answer'||e.target.id==='answer2'){quizObj()[e.target.id==='answer'?'draft':'draft2']=e.target.value;if(view!=='drill')save(true)}
});
document.addEventListener('submit',e=>{if(e.target.id==='write'){e.preventDefault();answer()}});
window.addEventListener('online',()=>db?.flush());
document.addEventListener('visibilitychange',()=>{if(document.hidden){capturePosition();db?.flush()}else if(ready&&['today','prog'].includes(view))go(view,false)});
window.addEventListener('pagehide',()=>{capturePosition();db?.flush()});
window.addEventListener('storage',e=>{if(db&&e.key===db.key&&e.newValue&&JSON.parse(e.newValue).stamp!==db.stamp)db.conflict()});
async function init(){
 try{
  if(tg?.initData){tg.ready();tg.expand();tg.BackButton?.onClick(exitLesson);if(tg.isVersionAtLeast('6.1'))tg.setHeaderColor('#0c1120')}
 }catch{}
 let res=await fetch('vocab.json?v=260');if(!res.ok)throw Error('Словарь недоступен');
 base=await res.json();
 db=new VTStore.Store(tg,x=>E.validate(x,base),syncUI);
 S=await db.load();index();
 if(!db.frozen&&E.extendReviews(S,list))save();
 try{let j=JSON.parse(localStorage.getItem('vocabTrainer.v1'));if(j?.items&&Object.values(j.items).some(r=>r.st!=='inbox')&&!S.updated&&!Object.keys(S.cards).length)old=j}catch{}
 ready=true;
 if(browser)try{
  browser.scrollRestoration='manual';
  let st=browser.state;
  if(st?.child&&st.vocabScreen==='lesson'&&S.units[st.unit]&&!db.frozen){
   idx=st.unit;view='lesson';go('lesson');return
  }
 }catch{}
 go('today');
}
init().catch(e=>{app.innerHTML='<section class="panel"><h2>Не удалось открыть тренажёр</h2><p class="sub">'+H(e.message)+'</p><button class="primary" id="retry">Повторить загрузку</button></section>';$('#retry').onclick=()=>location.reload()});
