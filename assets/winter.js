(function(){
 'use strict';
 const $=id=>document.getElementById(id), E=window.BokWinter, api=window.Nomerok?.api, vk=window.BokVK;
 const field=$('board'), tiles=[], lamps=[], reduce=matchMedia('(prefers-reduced-motion: reduce)');
 // One quiet glass pop per wave, regardless of the number of balls.
 const Audio=window.AudioContext||window.webkitAudioContext;
 const settings={sound:!!Audio,vibro:typeof navigator.vibrate==='function'};
 let audio=null;
 function unlock(){
  if(!settings.sound)return;
  try{
   if(!audio)audio=new Audio();
   if(audio.state==='suspended'||audio.state==='interrupted')audio.resume()?.catch(()=>{});
  }catch(_){}
 }
 function pop(level){
  if(!settings.sound||!audio||document.hidden)return;
  try{
   const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
   const hz=470+Math.min(level,4)*62;
   osc.type='sine';osc.frequency.setValueAtTime(hz*1.28,t);
   osc.frequency.exponentialRampToValueAtTime(hz,t+.055);
   gain.gain.setValueAtTime(.0001,t);
   gain.gain.linearRampToValueAtTime(.048,t+.009);
   gain.gain.exponentialRampToValueAtTime(.0001,t+.24);
   osc.connect(gain);gain.connect(audio.destination);
   osc.onended=()=>{osc.disconnect();gain.disconnect();};
   osc.start(t);osc.stop(t+.25);
  }catch(_){}
 }
 function pulse(pattern){
  if(settings.vibro&&!document.hidden)try{navigator.vibrate(pattern);}catch(_){}
 }
 for(const k of Object.keys(settings)){
  const button=$(k),key='bok-winter-fx:'+k;
  if(!settings[k]){button.hidden=true;continue;}
  try{settings[k]=localStorage.getItem(key)!=='off';}catch(_){}
  const update=()=>{
   button.setAttribute('aria-pressed',String(settings[k]));
   button.title=(settings[k]?'Выключить ':'Включить ')+(k==='sound'?'звук':'вибрацию');
  };
  update();
  button.onclick=()=>{
   settings[k]=!settings[k];update();
   try{localStorage.setItem(key,settings[k]?'on':'off');}catch(_){}
   if(k==='sound'){if(settings.sound){unlock();pop(0);}}
   else if(settings.vibro)pulse(14);
   else try{navigator.vibrate(0);}catch(_){}
  };
 }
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
 const storeKey='bok-winter-3:', profile=()=>String(vk?.profile?.()?.id||'');
 let state=E.start(252),moves=[],round=null,playing=false,busy=false,animating=false,loading=false;
 for(let i=0;i<36;i++){
  const t=document.createElement('button');
  t.type='button';drag(t,i);t.addEventListener('click',e=>{if(!e.detail||Date.now()>suppress)play(i);});field.append(t);tiles.push(t);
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
  if(data?.id!==round.id||!Array.isArray(data.moves)||data.moves.length>E.limit+18)return;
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
 function sparkle(i,r){
  if(reduce.matches||!field.animate)return;
  const pop=document.createElement('span');
  pop.className='flying';pop.textContent=(r.multi>1?'×'+r.multi+'  ':'')+'+'+num(r.earned);
  pop.style.left=Math.max(16,Math.min(84,100*(i%6+.5)/6))+'%';
  pop.style.top=Math.max(16,100*(Math.floor(i/6)+.5)/6)+'%';
  field.append(pop);
  const a=pop.animate([{opacity:1,transform:'translate(-50%,-40%) scale(.8)'},{opacity:1,transform:'translate(-50%,-90%) scale(1.1)',offset:.4},{opacity:0,transform:'translate(-50%,-180%)'}],{duration:730});
  a.onfinish=()=>pop.remove();
 }
 let gesture=null,suppress=0;
 function arrow(i,delta){
  return (delta===1&&i%6===5)||(delta===-1&&i%6===0)||i+delta<0||i+delta>=36?-1:i+delta;
 }
 function drag(t,i){
  t.addEventListener('keydown',e=>{
   const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-6,ArrowDown:6}[e.key];
   if(!d)return;
   e.preventDefault();const j=arrow(i,d);
   if(j>=0&&!e.repeat)play(36+i*36+j);
  });
  t.addEventListener('pointerdown',e=>{
   if(!playing||busy||animating||gesture||e.button!==0||!e.isPrimary)return;
   gesture={id:e.pointerId,x:e.clientX,y:e.clientY,width:t.offsetWidth,j:-1};
   t.setPointerCapture(e.pointerId);
  });
  function track(e){
   const g=gesture;
   if(!g||e.pointerId!==g.id)return;
   const x=e.clientX-g.x,y=e.clientY-g.y,h=Math.abs(x)>=Math.abs(y);
   const v=h?x:y,d=(h?1:6)*Math.sign(v);
   if(g.j>=0)tiles[g.j].classList.remove('landing');
   g.j=Math.abs(v)>g.width*.24?arrow(i,d):-1;
   if(g.j>=0)tiles[g.j].classList.add('landing');
   g.dragged=g.dragged||Math.abs(v)>g.width*.24;
   const distance=Math.sign(v)*Math.min(Math.abs(v),g.width*(g.j<0 ? .16 : .8));
   t.style.zIndex='4';
   t.style.transform='translate('+(h?distance:0)+'px,'+(h?0:distance)+'px)';
  }
  function release(e){
   if(!gesture||gesture.id!==e.pointerId)return;
   if(e.type==='pointerup')track(e);
   const g=gesture;gesture=null;
   if(g.j>=0)tiles[g.j].classList.remove('landing');
   t.style.transform='';t.style.zIndex='';
   if(e.type!=='pointerup'||!g.dragged)return;
   suppress=Date.now()+320;
   if(g.j<0){feedback('Сдвигайте на соседнее место');return;}
   play(36+i*36+g.j,[e.clientX-g.x,e.clientY-g.y]);
  }
  t.addEventListener('pointermove',track);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])t.addEventListener(name,release);
 }
 const tasks=[['stars',12,'Желания'],['swaps',8,'Сдвиги'],['chains',6,'Каскады'],['quads',3,'Бонусные фигуры'],['best',3,'Длина каскада']];
 const ornaments=['Золотая звезда','Мятная ёлочка','Сердце зимы','Снежинка','Лунный свет','Колокольчик','Праздничный бант'];
 const day=()=>Math.floor((Date.now()+10800000)/86400000);
 let daily=day(),album={},albumKey='';
 function readAlbum(){
  daily=day();album={};albumKey='bok-baubles:'+profile();
  try{album=JSON.parse(localStorage.getItem(albumKey))||{};}catch(_){}
 }
 function quest(done=false){
  const [key,goal,title]=tasks[daily%tasks.length],value=state.moves?Math.min(goal,state[key]):0;
  const count=()=>Object.keys(album).length;
  if(done&&value>=goal&&!album[daily]){
   album[daily]=ornaments[count()%7];
   try{localStorage.setItem(albumKey,JSON.stringify(album));}catch(_){}
  }
  $('daily').textContent=album[daily]?'✦ '+album[daily]+' · собрано '+count():
    'Задание дня · '+title+' '+value+'/'+goal;
  $('daily').classList.toggle('won',!!album[daily]||value>=goal);
  $('album').textContent=album[daily]?'Сегодня получено украшение «'+album[daily]+'». Завтра будет новое задание.':
   'За одну партию — '+title.toLowerCase()+' · '+goal+'. Приз — «'+ornaments[count()%7]+'».';
  const progress=Math.min(count(),7);
  if($('collection').getAttribute('data-total')!==String(count())){
   $('collection').setAttribute('data-total',String(count()));
   $('collection').replaceChildren(...ornaments.map((name,i)=>{
    const item=document.createElement('span');
    item.className=i<progress?'unlocked':'locked';
    item.title=(i<progress?'Собрано · ':'Впереди · ')+name;
    item.setAttribute('aria-label',item.title);item.setAttribute('role','img');
    if(i<5)item.innerHTML=icon([1,3,0,2,4][i]);else item.textContent=i===5?'🔔':'🎀';
    return item;
   }));
  }
 }
 function paint(cells){
  tiles.forEach((t,i)=>{
   const c=cells[i];
   t.classList.remove('glow');t.classList.remove('landing');
   t.setAttribute('aria-label','Ряд '+(1+Math.floor(i/6))+', место '+(i%6+1)+', '+art[c][0]);
   if(t.dataset.color!==String(c)){t.innerHTML=icon(c);t.dataset.color=c;}
  });
 }
 function render(){
  $('score').textContent=num(state.score);
  $('left').textContent=String(state.left);
  $('target').innerHTML=icon(state.target);
  $('target').setAttribute('role','img');
  $('target').setAttribute('aria-label','Желание Варежки — '+art[state.target][0]);
  $('power').textContent=(state.freeze?'❄ '+state.freeze+'  ·  ':'')+'×'+Math.min(3,1+state.streak);
  $('power').classList.toggle('icy',!!state.freeze);
  lamps.forEach((lamp,i)=>lamp.classList.toggle('on',i<Math.min(E.limit,state.left)));
  paint(state.cells);quest();
 }
 function hint(){
  if(!playing||animating||gesture)return;
  const x=E.suggest(state),g=x?[x.a,x.b]:E.hint(state);
  tiles.forEach((t,i)=>t.classList.toggle('glow',g.includes(i)));
  if(x)feedback(x.b-x.a===1?'↔ Поменяйте подсвеченную пару':'↕ Поменяйте подсвеченную пару');
  else feedback('Нажмите на группу из '+g.length);
 }
 async function tween(el,frames,duration,easing='ease-out',delay=0){
  if(reduce.matches||!el?.animate)return;
  const anim=el.animate(frames,{duration,easing,delay,fill:'both'});
  try{await anim.finished;}catch(_){}finally{anim.cancel();}
 }
 async function exchange(a,b,valid,offset){
  const t=tiles[a],u=tiles[b],dx=u.offsetLeft-t.offsetLeft,dy=u.offsetTop-t.offsetTop;
  const shift=(x,y)=>({transform:'translate('+x+'px,'+y+'px)'});
  const from=offset?shift(dx?Math.sign(dx)*Math.min(Math.abs(offset[0]),Math.abs(dx)*.8):0,dy?Math.sign(dy)*Math.min(Math.abs(offset[1]),Math.abs(dy)*.8):0):shift(0,0);
  const end=shift(0,0);
  await Promise.all([tween(t,[from,shift(dx,dy),...(valid?[]:[end])],valid?155:300,'ease-in-out'),
    tween(u,[end,shift(-dx,-dy),...(valid?[]:[end])],valid?155:300,'ease-in-out')]);
 }
 async function burst(frame){
  const focus=frame.group[Math.floor(frame.group.length/2)];
  sparkle(focus,frame);
  await Promise.all(frame.group.map(async(j,k)=>{
   const t=tiles[j];
   if(!reduce.matches&&field.animate){
    const ring=document.createElement('span');ring.className='ring';
    ring.style.left=t.offsetLeft+t.offsetWidth/2+'px';ring.style.top=t.offsetTop+t.offsetHeight/2+'px';
    field.append(ring);
    tween(ring,[{transform:'scale(.25)',opacity:0},{opacity:1,offset:.35},{transform:'scale(1.65)',opacity:0}],380).then(()=>ring.remove());
   }
   await tween(t.firstChild,[{transform:'scale(1)'},{transform:'scale(1.16)',filter:'brightness(1.65)',offset:.38},{transform:'scale(.1) rotate(25deg)',opacity:0}],210,'ease-in',Math.min(65,k*13));
   if(t.firstChild?.style)t.firstChild.style.opacity='0';
   delete t.dataset.color;
  }));
  paint(frame.after);
  await Promise.all(tiles.map((t,i)=>{
   const d=frame.falls[i];
   if(frame.shuffle)return tween(t,[{opacity:0},{opacity:1}],220);
   if(d)return tween(t,[{transform:'translateY(-'+100*d+'%)'}, {transform:'translateY(5%)',offset:.8},{transform:'none'}],210+d*37,'cubic-bezier(.36,.02,.56,1)');
  }));
 }
 async function play(i,offset){
  if(!playing||busy||animating||gesture)return;
  unlock();
  const r=E.move(state,i);
  animating=true;
  try{
   if(r){moves.push(i);save();}
   if(i>=36)await exchange(Math.floor((i-36)/36),i%36,!!r,offset);
   if(!r){feedback(i>=36?'Соедините от трёх шаров · ход сохранён':'Нажмите на пару или сдвиньте шар');return;}
   let total=state.score-r.earned;
   for(const [k,f] of r.frames.entries()){
    paint(f.before);
    feedback((k?'Каскад '+(k+1):f.label||'Игрушки')+' · ×'+f.multi+' · +'+num(f.earned));
    if(!reduce.matches||!k)pop(k);
    if(k===1||(!k&&(f.group.length>=4||f.multi>1)))pulse(k===1?[12,35,16]:12);
    await burst(f);total+=f.earned;$('score').textContent=num(total);
   }
   render();
   const label=r.frames.find(f=>f.label&&f.label!=='Сдвиг'&&f.label!=='Каскад')?.label;
   feedback([label,r.frames.length>1?'Каскад '+r.frames.length:r.wish?'Желание ★':'',r.steps?'+'+r.steps+' ход.':'',r.ice?'❄ +'+r.ice:'','+'+num(r.earned)].filter(Boolean).join(' · '));
  }finally{animating=false;if(!state.left)finish();}
 }
 function begin(session){
  readAlbum();round=session;moves=[];state=E.start(round?.seed||1+Math.floor(Math.random()*4294967294));
  if(round)restore();
  playing=true;busy=false;$('retry').hidden=true;$('login').hidden=true;
  $('intro').textContent='Меняйте соседние шарики местами или нажимайте на группу. Собирайте загаданный цвет подряд для серии.';
  field.inert=false;$('hint').disabled=false;
  controls();render();notice(round?'Лучший счёт попадёт в рейтинг.':'Тренировка без записи в рейтинг.');
  feedback('Сдвигайте шарики или нажмите на пару');
  if(moves.length)feedback('Партия восстановлена');
  if(!state.left){finish();return;}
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
   const r=await api.post('winterStart',{vkAccessToken:token,version:3});
   if(!r?.ok||!r.id||!r.seed)throw Error(r?.error?.message||'Не удалось начать партию.');
   if(r.version!==3)throw Error("Сервер обновляется. Попробуйте позже или выберите тренировку.");
   begin({id:r.id,seed:r.seed,user});
  }catch(e){notice(e.message||'Нет соединения. Доступна тренировка.');}
  finally{busy=false;controls();}
 }
 function finish(){
  playing=false;field.inert=true;$('hint').disabled=true;controls();
  $('intro').textContent='Ёлка украшена! Вы набрали '+num(state.score)+' очков. Желаний исполнено — '+state.stars+'.';
  $('mode').textContent=round?'Рейтинг недели':'Тренировка завершена';
  quest(true);feedback('Ходов · '+state.moves+'   Лучший каскад · '+state.best);window.scrollTo(0,0);
  if(round)submit();else notice('Сыграйте в рейтинге, чтобы побороться за приз.');
 }
 async function submit(){
  if(busy||!round||state.left!==0)return;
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
 readAlbum();field.inert=true;$('hint').disabled=true;controls();render();feedback('Выберите режим игры');refresh();
})();
