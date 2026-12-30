'use strict';
// Telegram storage is scoped by Telegram to this bot and user. No bot credentials in the page.
const VTStore=(()=>{
 const metaKey='v2_head',blockSize=3900,maxBlocks=330;
 function uid(){return Date.now().toString(36)+'_'+crypto.getRandomValues(new Uint32Array(2)).join('_')}
 function sum(str){let x=2166136261;for(let i=0;i<str.length;i++)x=Math.imul(x^str.charCodeAt(i),16777619);return x>>>0}
 async function pack(s){
   let z=typeof CompressionStream!=='undefined'&&typeof DecompressionStream!=='undefined';
   let stream=new Blob([JSON.stringify(s)]).stream();
   if(z)stream=stream.pipeThrough(new CompressionStream('gzip'));
   let bytes=new Uint8Array(await new Response(stream).arrayBuffer()),str='';
   for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return (z?'Z':'J')+btoa(str)
 }
 async function unpack(str){
   let bytes=Uint8Array.from(atob(str.slice(1)),x=>x.charCodeAt(0));
   let stream=new Blob([bytes]).stream();
   if(str[0]==='Z')stream=stream.pipeThrough(new DecompressionStream('gzip'));
   return JSON.parse(await new Response(stream).text())
 }
 class Cloud{
  constructor(api){this.api=api}
  call(method,...args){return new Promise((ok,fail)=>{
    const id=setTimeout(()=>fail(Error('Сервер не подтвердил запись')),10000);
    try{this.api[method](...args,(err,val)=>{clearTimeout(id);if(err||val===false||val==null)fail(Error('Ошибка Telegram'));else ok(val)})}catch(e){clearTimeout(id);fail(e)}
  })}
  async head(){
   let values=await this.call('getItems',[metaKey]);
   if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Ошибка чтения');
   let raw=values[metaKey];if(raw==null||raw==='')return null;
   let head=JSON.parse(raw);
   if(!head?.rev||![0,1,2].includes(head.slot)||!Number.isInteger(head.n)||head.n>maxBlocks||head.n<1)throw Error('Ошибка версии');
   return head
  }
  key(m,i){return 'vt2_'+m.slot+'_'+i}
  async read(m){
   if(!m||!m.rev||!Number.isInteger(m.n)||m.n>maxBlocks||m.n<1||![0,1,2].includes(m.slot))throw Error('Нет копии');
   let data='';
   for(let n=0;n<m.n;n+=24){
    let keys=Array.from({length:Math.min(24,m.n-n)},(_,i)=>this.key(m,n+i));
    let vals=await this.call('getItems',keys);
    data+=keys.map(k=>vals[k]||'').join('')
   }
   if(sum(data)!==m.hash)throw Error('Неполная копия');
   return unpack(data)
  }
  // Commit only after every chunk has been acknowledged and verified. Keep the previous snapshot.
  async put(snapshot,base){
    let last=await this.head();if((last?.rev||'')!==base)throw Error('conflict');
    let data=await pack(snapshot),n=Math.ceil(data.length/blockSize);
    if(n>maxBlocks)throw Error('limit');
    let m={n,rev:uid(),slot:((last?.slot??-1)+1)%3,hash:sum(data),time:Date.now()};
    if(last){let {prev,...old}=last;m.prev=old}
    for(let i=0;i<n;i+=3){
     await Promise.all(Array.from({length:Math.min(n-i,3)},(_,j)=>this.call('setItem',this.key(m,i+j),data.slice((i+j)*blockSize,(i+j+1)*blockSize))))
    }
    await this.read(m);
    if(((await this.head())?.rev||'')!==base)throw Error('conflict');
    await this.call('setItem',metaKey,JSON.stringify(m));
    if((await this.head())?.rev!==m.rev)throw Error('conflict');
    return m
  }
 }
 class Store{
   constructor(tg,check,onStatus){
    const user=tg?.initDataUnsafe?.user?.id;
    this.tg=tg;this.check=check;this.changed=onStatus;
    this.key='vocabTrainer.v2.'+(user?'tg.'+user:'browser');
    this.cloud=user&&tg.initData&&tg.CloudStorage&&tg.isVersionAtLeast?.('6.9')?new Cloud(tg.CloudStorage):null;
    this.base='';this.local=true;this.dirty=false;this.busy=false;this.frozen=false;this.stamp='';this.reason='';this.at=0;
    this.limited=!!(tg?.initData&&!this.cloud);
   }
   localRead(){
    try{return localStorage.getItem(this.key)}catch{this.local=false;return null}
   }
   persist(){
    if(this.frozen)return;
    try{
     const old=this.localRead();
     if(old&&JSON.parse(old).stamp!==this.stamp){this.conflict();return}
     let next=uid(),raw=JSON.stringify({stamp:next,base:this.base,at:this.at,dirty:this.dirty,state:this.state});
     if(old&&this.backTime!==new Date().toDateString()){
       try{localStorage.setItem(this.key+'.bak',old);this.backTime=new Date().toDateString()}catch{}
     }
     localStorage.setItem(this.key,raw);this.stamp=next;this.local=true
    }catch{this.local=false}
   }
   async load(){
    let raw=this.localRead(),has=false;
    this.state=Vocab.blank();
    if(raw){
     try{
      let r=JSON.parse(raw);this.state=this.check(r.state);this.base=r.base;this.stamp=r.stamp;this.dirty=r.dirty;this.at=r.at;has=true
     }catch{
      try{localStorage.setItem(this.key+'.invalid',raw);let bk=JSON.parse(localStorage.getItem(this.key+'.bak'));this.state=this.check(bk.state);this.base=bk.base;this.at=bk.at;has=true;localStorage.removeItem(this.key);this.reason='Вернули предыдущую копию'}catch{this.frozen=true;this.reason='Ошибка чтения. Сохрани файл до восстановления.'}
     }
    }
    if(this.cloud){
     try{
       let m=await this.cloud.head();
       if(this.dirty&&has&&(m?.rev||'')!==this.base){
         // The app may have closed after committing the header, before the response arrived.
         if(m&&JSON.stringify(this.check(await this.cloud.read(m)))===JSON.stringify(this.state)){
           this.base=m.rev;this.dirty=false;this.at=m.time;this.persist()
         }else this.conflict(true)
       }
       else if(m&&(!has||m.rev!==this.base)){
         let snapshot;
         try{snapshot=this.check(await this.cloud.read(m))}
         catch{
           if(has)throw Error('Keep local copy');
           snapshot=this.check(await this.cloud.read(m.prev));this.reason='Загружена предыдущая копия';this.recovered=true
         }
         if(this.frozen){
           localStorage.setItem(this.key+'.invalid',raw);localStorage.removeItem(this.key);
           this.stamp='';this.frozen=false;this.reason='Восстановлено из Telegram'
         }
         this.state=snapshot;this.base=m.rev;this.at=this.recovered?m.prev.time:m.time;this.dirty=false;
         this.persist()
       }else if(!m&&this.base){this.conflict(true)}
     }catch{
       this.reason=has?'Нет связи с Telegram':'Не удалось загрузить облако';
       if(!has)this.frozen=true
     }
    }
    if(this.dirty&&!this.frozen)this.queue(400);
    this.changed();return this.state
   }
   conflict(remote=false){this.frozen=true;this.remoteConflict=remote;this.reason='Другая версия. Сохрани копию и открой заново.';this.changed()}
   async resolve(useRemote){
    if(!this.frozen||!this.remoteConflict||this.busy)return false;
    let m=await this.cloud.head();
    let remote=m&&this.check(await this.cloud.read(m));
    if(useRemote&&!remote)throw Error('Облачной копии нет');
    const old=this.localRead();
    if(old&&JSON.parse(old).stamp!==this.stamp)throw Error('Открой заново. Данные на устройстве изменились.');
    localStorage.setItem(this.key+'.conflict',JSON.stringify({state:useRemote?this.state:remote}));
    this.base=m?.rev||'';this.at=m?.time||0;this.frozen=false;this.reason='';this.remoteConflict=false;
    this.state=useRemote?remote:this.state;this.dirty=!useRemote;this.persist();
    if(this.dirty)await this.flush();
    this.changed();return true
   }
   save(state,slow=false){
    if(this.frozen)return;
    state.updated=Date.now();this.state=state;this.dirty=!!this.cloud;this.seq=(this.seq||0)+1;
    this.persist();
    if(this.cloud){try{this.tg.enableClosingConfirmation()}catch{}this.queue(slow?800:180)}
    this.changed()
   }
   queue(ms){clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),ms)}
   async flush(){
     if(!this.cloud||this.busy||this.frozen||!this.dirty)return;
     this.busy=true;this.reason='';this.changed();
     let seq=this.seq;
     try{
       let m=await this.cloud.put(JSON.parse(JSON.stringify(this.state)),this.base);
       this.base=m.rev;this.at=m.time;this.dirty=seq!==this.seq;this.recovered=false;
       this.persist();if(!this.dirty)try{this.tg.disableClosingConfirmation()}catch{}
       if(this.dirty)this.queue(120)
     }catch(e){
       if(e.message==='conflict')this.conflict(true);
       else if(e.message==='limit')this.reason='Мало места в облаке. Экспортируй данные.';
       else{this.reason='Ждёт связи с Telegram';this.queue(12000)}
     }finally{this.busy=false;this.changed()}
   }
   status(){
     if(this.frozen)return this.reason;
     if(!this.local&&(!this.cloud||this.dirty))return 'Нет локальной копии. Экспортируй данные.';
     if(this.reason)return this.reason;
     if(!this.cloud)return this.limited?'Только здесь · обнови Telegram':'На этом устройстве';
     if(this.busy||this.dirty)return 'Синхронизация…';
     return this.at?'В Telegram · '+new Date(this.at).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}):'Telegram подключён'
   }
 }
 return {Store,Cloud,pack,unpack};
})();
if(typeof module!=='undefined')module.exports=VTStore;
