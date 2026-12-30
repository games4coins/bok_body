(function(){
 'use strict';
 const $=id=>document.getElementById(id), E=window.BokWinter, api=window.Nomerok?.api, vk=window.BokVK;
 const field=$('board'), tiles=[], lamps=[], reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const art=[
  ['сердечко','#ffabba','#f54865','#96133c','<path d="M32 51C3 33 25 18 32 31C39 18 61 33 32 51Z"/>'],
  ['звезда','#fff2aa','#ffb538','#bc570d','<path d="M32 20L36 31L48 31L39 39L42 50L32 44L22 50L25 39L16 31L28 31Z"/>'],
  ['снежинка','#c8fcff','#41bbed','#2357ae','<path d="M32 20V52M18 28L46 44M18 44L46 28M27 24L32 28L37 24M27 48L32 44L37 48M19 34L25 32L24 26M40 46L39 40L45 38M19 38L25 40L24 46M40 26L39 32L45 34" fill="none" stroke="#fff9e3" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>'],
  ['ёлочка','#adffdb','#26b993','#07645c','<path d="M32 19L21 33H26L18 41H24L17 48H30V52H34V48H47L40 41H46L38 33H43Z"/>'],
  ['месяц','#f1dcff','#b17af9','#6235a6','<path d="M35 21A15 15 0 1 0 47 43A17 17 0 0 1 35 21M43 23L45 29L51 31L45 33L43 39L41 33L35 31L41 29Z"/>']
 ];
 // Only the local, fixed illustration data is parsed as SVG.
 const defs=document.createElementNS('http://www.w3.org/2000/svg','svg');
 defs.style.cssText='position:absolute;width:0;height:0;overflow:hidden';
 defs.setAttribute('aria-hidden','true');
 defs.innerHTML='<defs>'+art.map((a,i)=>
   '<radialGradient id="glass'+i+'" cx=".36" cy=".25" r=".75"><stop stop-color="'+a[1]+'"/><stop offset=".48" stop-color="'+a[2]+'"/><stop offset=".91" stop-color="'+a[3]+'"/><stop offset="1" stop-color="'+a[2]+'"/></radialGradient>'+
   '<symbol id="bauble'+i+'" viewBox="0 0 64 64"><path d="M29 9C24 0 40 0 35 9" stroke="#efbe72" fill="none" stroke-width="2"/>'+
   '<rect x="25" y="7" width="14" height="9" rx="3" fill="#f3b568"/><path d="M28 9V14M32 9V14M36 9V14" stroke="#fff2b5" stroke-width="2"/>'+
   '<circle cx="32" cy="36" r="25" fill="url(#glass'+i+')" stroke="'+a[1]+'" stroke-width=".8"/>'+
   '<path d="M13 30Q17 16 31 16Q21 20 18 29Z" fill="#fff" opacity=".65"/><circle cx="15" cy="34" r="2" fill="#fff" opacity=".7"/>'+
   '<g fill="#fff9e3" stroke="'+a[3]+'" stroke-opacity=".35" stroke-width=".9">'+a[4]+'</g>'+
   '<path d="M23 56Q38 62 49 48" fill="none" stroke="'+a[1]+'" stroke-width="1.5" opacity=".65" stroke-linecap="round"/></symbol>').join('')+'</defs>';
 document.body.prepend(defs);
 const icon=i=>'<svg aria-hidden="true" viewBox="0 0 64 64"><use href="#bauble'+i+'"/></svg>';
 const num=n=>n.toLocaleString('ru-RU'),feedback=t=>$('feedback').textContent=t,notice=t=>$('notice').textContent=t;
 const storeKey='bok-winter-1:', profile=()=>String(vk?.profile?.()?.id||'');
 let state=E.start(252),moves=[],round=null,playing=false,busy=false,animating=false,loading=false;
 for(let i=0;i<36;i++){
  const t=document.createElement('button');
  t.type='button';t.addEventListener('click',()=>play(i));field.append(t);tiles.push(t);
 }
 for(let i=0;i<E.limit;i++){
  const el=document.createElement('i');document.querySelector('.lights').append(el);lamps.push(el);
 }
 function save(){
  if(!round)return;
  try{localStorage.setItem(storeKey+round.user,JSON.stringify({id:round.id,moves}));}catch(_){}
 }
 function restore(){
  let data;
  try{data=JSON.parse(localStorage.getItem(storeKey+round.user));}catch(_){}
  if(data?.id!==round.id||!Array.isArray(data.moves)||data.moves.length>E.limit)return;
  const trial=E.start(round.seed);
  if(data.moves.every(i=>E.move(trial,i))){state=trial;moves=data.moves.slice();}
 }
 function controls(){
  $('rank').disabled=$('practice').disabled=$('retry').disabled=busy;
  $('rank').textContent=profile()?'Играть в рейтинге':'Войти через VK ID';
  $('actions').hidden=playing;
  $('prize').hidden=playing;
  $('mode').textContent=playing?(round?'Рейтинг недели':'Тренировка'):'Новогодняя игра';
  document.body.classList.toggle('playing',playing);
 }
 function render(result){
  $('score').textContent=num(state.score);
  $('left').textContent=E.limit-state.moves;
  $('target').innerHTML=icon(state.target);
  $('target').setAttribute('role','img');
  $('target').setAttribute('aria-label','Желание Варежки — '+art[state.target][0]);
  lamps.forEach((lamp,i)=>lamp.classList.toggle('on',i<state.moves));
  tiles.forEach((t,i)=>{
   const c=state.cells[i];
   t.classList.remove('glow');
   t.setAttribute('aria-label','Ряд '+(1+Math.floor(i/6))+', место '+(i%6+1)+', '+art[c][0]);
   if(t.dataset.color!==String(c)){t.innerHTML=icon(c);t.dataset.color=c;}
   const drop=result?.falls[i];
   if(drop&&!reduce.matches)t.firstChild.animate?.([{transform:'translateY(-'+100*drop+'%)'}, {transform:'translateY(4%)',offset:.84},{transform:'none'}],{duration:166+drop*15,easing:'ease-out'});
  });
 }
 function hint(){
  const g=E.hint(state);
  tiles.forEach((t,i)=>t.classList.toggle('glow',g.includes(i)));
  if(g.length)feedback('Попробуйте группу из '+g.length+' · '+art[state.cells[g[0]]][0]);
 }
 function sparkle(i,r){
  if(reduce.matches||!field.animate)return;
  const pop=document.createElement('span');
  pop.className='flying';pop.textContent=(r.wish?'✦ ':'')+'+'+num(r.earned);
  pop.style.left=Math.max(16,Math.min(84,100*(i%6+.5)/6))+'%';
  pop.style.top=Math.max(16,100*(Math.floor(i/6)+.5)/6)+'%';
  field.append(pop);
  const a=pop.animate([{opacity:1,transform:'translate(-50%,-40%) scale(.8)'},{opacity:1,transform:'translate(-50%,-90%) scale(1.1)',offset:.4},{opacity:0,transform:'translate(-50%,-180%)'}],{duration:730});
  a.onfinish=()=>pop.remove();
 }
 function play(i){
  if(!playing||busy||animating)return;
  const r=E.move(state,i);
  if(!r){feedback('Нужны хотя бы две рядом');return;}
  moves.push(i);save();animating=true;
  feedback((r.wish?'Желание исполнено! ':'')+'+'+num(r.earned)+' очков');
  if(!reduce.matches)r.group.forEach(j=>tiles[j].firstChild.animate?.([{transform:'scale(1)'},{transform:'scale(1.1)'},{transform:'scale(.1)',opacity:0}],{duration:125,fill:'forwards'}));
  setTimeout(()=>{
   for(const j of r.group)delete tiles[j].dataset.color;
   render(r);sparkle(i,r);
   setTimeout(()=>{
    animating=false;
    if(state.moves===E.limit)finish();
   },reduce.matches?0:245);
  },reduce.matches?0:120);
 }
 function begin(session){
  round=session;moves=[];state=E.start(round?.seed||1+Math.floor(Math.random()*4294967294));
  if(round)restore();
  playing=true;busy=false;$('retry').hidden=true;$('login').hidden=true;
  $('intro').textContent='Ищите группы одинаковых игрушек. Значок над полем показывает желание Варежки на этот ход.';
  field.inert=false;$('hint').disabled=false;
  controls();render();notice(round?'Лучший счёт попадёт в рейтинг.':'Тренировка без записи в рейтинг.');
  feedback(round?'Рейтинг · 24 хода':'Тренировка · 24 хода');
  if(moves.length)feedback('Партия восстановлена');
  if(state.moves===E.limit){finish();return;}
  window.scrollTo(0,0);
 }
 function login(){
  if(!vk?.mount){notice('Войдите через кабинет BOK и вернитесь к игре.');return;}
  $('login').hidden=false;
  vk.mount($('login'),()=>{$('login').hidden=true;controls();notice('Вы вошли. Можно начать партию в рейтинге.');},
    e=>notice(e?.message||'Войти не удалось. Попробуйте ещё раз.'));
 }
 async function startRank(){
  if(busy||playing)return;
  busy=true;controls();notice('Проверяем вход через VK ID…');
  try{
   const token=await vk?.ensureToken?.();
   if(!token){notice('Для участия в рейтинге нужен VK ID.');login();return;}
   const user=profile();
   const r=await api.post('winterStart',{vkAccessToken:token});
   if(!r?.ok||!r.id||!r.seed)throw Error(r?.error?.message||'Не удалось начать партию.');
   begin({id:r.id,seed:r.seed,user});
  }catch(e){notice(e.message||'Нет соединения. Доступна тренировка.');}
  finally{busy=false;controls();}
 }
 function finish(){
  playing=false;field.inert=true;$('hint').disabled=true;controls();
  $('intro').textContent='Ёлка украшена! Вы набрали '+num(state.score)+' очков. Желаний исполнено — '+state.stars+'.';
  $('mode').textContent=round?'Рейтинг недели':'Тренировка завершена';
  feedback('Все 24 хода сделаны');window.scrollTo(0,0);
  if(round)submit();else notice('Сыграйте в рейтинге, чтобы побороться за приз.');
 }
 async function submit(){
  if(busy||!round||moves.length!==E.limit)return;
  busy=true;controls();notice('Проверяем результат…');$('retry').hidden=true;
  try{
   const token=await vk.ensureToken();
   if(!token||profile()!==round.user){login();throw Error('Для отправки вернитесь в тот же аккаунт VK ID.');}
   const r=await api.post('winterFinish',{id:round.id,moves:moves.slice(),vkAccessToken:token});
   if(!r?.ok){
    if(['SESSION','MOVES','CLOSED'].includes(r?.error?.code))round=null;
    throw Error(r?.error?.message||'Нет ответа от сервера.');
   }
   try{localStorage.removeItem(storeKey+round.user);}catch(_){}
   notice('В рейтинг принято '+num(r.score)+' очков.');round=null;
   refresh(true);
  }catch(e){notice(e.message||'Не удалось отправить результат.');$('retry').hidden=!round;}
  finally{busy=false;controls();}
 }
 let again=false;
 async function refresh(force=false){
  if(loading){if(force)again=true;return;}
  loading=true;$('reload').disabled=true;
  try{
   const r=await api.post('winterPublic',{});
   if(!r?.ok||!r.enabled)throw Error();
   const date=t=>new Date(t).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long'});
   $('period').textContent=date(r.week)+' — '+date(Date.parse(r.nextReset)-1)+' · по Москве';
   const prev=r.previousWinner;
   $('previous').textContent=prev?'Прошлая неделя · '+prev.name+' · '+num(prev.score)+' очков':'';
   const list=r.leaders.map(row=>{
    const li=document.createElement('li');
    for(const [tag,value] of [['b',row.rank===1?'★ 1':row.rank],['span',row.name],['strong',num(row.score)]]){
     const n=document.createElement(tag);n.textContent=value;li.append(n);
    }
    return li;
   });
   $('leaders').replaceChildren(...list);
   if(!list.length)$('period').textContent+=' · Пока нет результатов';
  }catch(_){$('period').textContent='Рейтинг не обновился. Тренировка доступна.';}
  finally{loading=false;$('reload').disabled=false;if(again){again=false;refresh();}}
 }
 $('practice').onclick=()=>begin(null);$('rank').onclick=startRank;$('reload').onclick=()=>refresh(true);
 $('retry').onclick=submit;$('hint').onclick=hint;
 field.inert=true;$('hint').disabled=true;controls();render();feedback('Выберите режим игры');refresh();
})();
