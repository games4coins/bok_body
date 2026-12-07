/* BOK PLAY · Crystal Arkanoid: smooth premium 60Hz Canvas client. */
(function(){
'use strict';
const E=window.BokArkEngine,F=window.BokBubbleFeel,VK=window.BokVK,api=window.Nomerok?.api;
if(!E)return;
const $=id=>document.getElementById(id),canvas=$('ar-canvas'),ctx=canvas.getContext('2d',{alpha:false});
// Older Android VK WebViews may lack CanvasRenderingContext2D.roundRect.
if(ctx&&typeof ctx.roundRect!=='function')ctx.roundRect=function(x,y,w,h,r){
 r=Math.min(Math.max(0,Number(r)||0),w/2,h/2);
 this.moveTo(x+r,y);this.lineTo(x+w-r,y);this.quadraticCurveTo(x+w,y,x+w,y+r);
 this.lineTo(x+w,y+h-r);this.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
 this.lineTo(x+r,y+h);this.quadraticCurveTo(x,y+h,x,y+h-r);
 this.lineTo(x,y+r);this.quadraticCurveTo(x,y,x+r,y);return this;
};
const UI={score:$('ar-score'),level:$('ar-level'),lives:$('ar-lives'),combo:$('ar-combo'),
 world:$('ar-world'),mode:$('ar-mode'),cover:$('ar-cover'),flash:$('ar-flash'),tip:$('ar-tip'),
 power:$('ar-power'),play:$('ar-play'),pause:$('ar-pause'),quit:$('ar-quit'),
 launch:$('ar-launch'),result:$('ar-result'),player:$('ar-player'),login:$('ar-login'),
 auth:$('ar-auth'),leaders:$('ar-leaders'),week:$('ar-week')};
const PALETTES=[
 {name:'✦ Кристальная бухта',a:'#10183d',b:'#241443',glow:'#44dcff'},
 {name:'🌸 Розовая туманность',a:'#2f1645',b:'#4b173c',glow:'#ff71dd'},
 {name:'🌌 Северное сияние',a:'#0e2842',b:'#10355a',glow:'#52e9c2'},
 {name:'☄ Аметистовая ночь',a:'#211548',b:'#49224c',glow:'#c88cff'},
 {name:'☀ Золотая комета',a:'#2b2342',b:'#462532',glow:'#ffe48d'}];
const BRICK_COLORS=['#ff56bf','#48e8ff','#ffc94f','#a78aff','#4fffc3','#ff8170'];
const CAPS=['↔','◉','❄','⚡','◇','🔥'];
const initSeed=()=>((Math.random()*0xffffffff)>>>0)||42;
const format=n=>Number(n||0).toLocaleString('ru-RU');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let game=E.init(initSeed()),running=false,paused=false,finished=false,ranked=false,
    session=null,tickInputs=[],lastInput=-5,lastInputPos=500,aim=500,
    acc=0,lastTime=0,raf=0,particles=[],rings=[],stars=[],shimmer=0,shake=0,
    flashTimer=0,sessionSaving=false,logged=false,serverReady=false,dragging=false;
for(let i=0;i<80;i++)stars.push({x:((i*97)%419)+.5,y:(i*127)%590,s:(i%3)+.4,
 alpha:.12+(i%7)*.07,phase:i*.61});
function notify(text){
 UI.tip.textContent=text;
}
function banner(text){
 UI.flash.textContent=text;UI.flash.classList.add('show');
 clearTimeout(flashTimer);flashTimer=setTimeout(()=>UI.flash.classList.remove('show'),900);
}
function scatter(x,y,color,n=12){
 if(reduced)n=Math.min(5,n);
 for(let i=0;i<n;i++){
  const a=Math.random()*Math.PI*2,v=1+Math.random()*5;
  particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1,
    size:1+Math.random()*3,life:18+Math.random()*26,max:44,color});
 }
 if(particles.length>240)particles.splice(0,particles.length-240);
}
function setupCanvas(){
 // Fixed-resolution logical canvas, DPR capped to avoid oversized allocations.
 const pixelRatio=Math.min(2,Math.max(1,window.devicePixelRatio||1));
 canvas.width=Math.round(E.WIDTH*pixelRatio);
 canvas.height=Math.round(E.HEIGHT*pixelRatio);
 ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
}
function circle(x,y,r,color){
 ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,Math.max(.25,r),0,Math.PI*2);ctx.fill();
}
function render(t){
 const pal=PALETTES[(game.level-1)%PALETTES.length];
 ctx.save();
 if(shake>.4&&!reduced){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=.84;}
 const bg=ctx.createLinearGradient(0,0,E.WIDTH,E.HEIGHT);
 bg.addColorStop(0,pal.a);bg.addColorStop(1,pal.b);
 ctx.fillStyle=bg;ctx.fillRect(0,0,E.WIDTH,E.HEIGHT);
 let aura=ctx.createRadialGradient(E.WIDTH*.5,115,5,E.WIDTH*.5,115,310);
 aura.addColorStop(0,pal.glow+'36');aura.addColorStop(1,'#00000000');
 ctx.fillStyle=aura;ctx.fillRect(0,0,E.WIDTH,E.HEIGHT);
 for(const star of stars){
  const alpha=star.alpha*(.75+.25*Math.sin(t*.0016+star.phase));
  circle(star.x,star.y,star.s,'rgba(240,223,255,'+Math.max(0,alpha)+')');
 }
 ctx.strokeStyle='#e3c8ff1b';ctx.lineWidth=1;
 for(let y=42;y<600;y+=52){ctx.beginPath();ctx.moveTo(14,y);ctx.lineTo(406,y);ctx.stroke();}
 ctx.save();ctx.shadowBlur=reduced?0:12;
 for(const b of game.bricks){
  if(b.hp<=0)continue;
  const color=BRICK_COLORS[b.color],x=b.x,y=b.y,w=b.w,h=b.h;
  ctx.shadowColor=color;ctx.shadowBlur=reduced?0:9;ctx.fillStyle=color;
  ctx.beginPath();ctx.roundRect(x,y,w,h,4);ctx.fill();
  const hl=ctx.createLinearGradient(x,y,x,y+h);hl.addColorStop(0,'#ffffffaa');hl.addColorStop(.4,'#ffffff17');hl.addColorStop(1,'#1410256e');
  ctx.fillStyle=hl;ctx.beginPath();ctx.roundRect(x+1.6,y+1.6,w-3.2,h-3.2,3);ctx.fill();
  ctx.strokeStyle='#ffffff88';ctx.lineWidth=.85;ctx.strokeRect(x+3,y+3,w-6,h-6);
  if(b.hp===2){
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 11px sans-serif';ctx.fillStyle='#192342';
   ctx.fillText('◆',x+w/2,y+h/2+1);
  }else if(b.drop>=0){ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 12px sans-serif';ctx.fillStyle='#24163a';ctx.fillText('✦',x+w/2,y+h/2+1);}
 }
 ctx.restore();
 for(const d of game.drops){
  const c=['#ff9dda','#73edff','#bdfbff','#ffdb62','#c5a5ff','#ffad71'][d.kind];
  ctx.save();ctx.shadowColor=c;ctx.shadowBlur=15;ctx.fillStyle=c;
  ctx.beginPath();ctx.roundRect(d.x-12,d.y-9,24,18,8);ctx.fill();
  ctx.fillStyle='#182038';ctx.font='900 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(CAPS[d.kind],d.x,d.y+1);ctx.restore();
 }
 for(const shot of game.lasers){ctx.save();ctx.shadowColor='#76e3ff';ctx.shadowBlur=16;ctx.strokeStyle='#a7f5ff';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(shot.x,shot.y+8);ctx.lineTo(shot.x,shot.y-9);ctx.stroke();ctx.restore();}
 const p=game.paddle;
 ctx.save();ctx.shadowColor='#ed8bff';ctx.shadowBlur=25;ctx.fillStyle='#dfabff';
 ctx.beginPath();ctx.roundRect(p.x-p.w/2,p.y-7,p.w,13,7);ctx.fill();
 let pg=ctx.createLinearGradient(0,p.y-10,0,p.y+9);pg.addColorStop(0,'#ffffff');pg.addColorStop(1,'#9166fa');
 ctx.fillStyle=pg;ctx.beginPath();ctx.roundRect(p.x-p.w/2+4,p.y-6,p.w-8,8,4);ctx.fill();ctx.restore();
 if(game.shield>0){ctx.save();ctx.strokeStyle='#64ffe8';ctx.shadowColor='#64ffe8';ctx.shadowBlur=17;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(9,574);ctx.quadraticCurveTo(210,590,411,574);ctx.stroke();ctx.restore();}
 for(const b of game.balls){
  if(!b.trail)b.trail=[];
  b.trail.unshift({x:b.x,y:b.y});if(b.trail.length>15)b.trail.pop();
  b.trail.forEach((v,i)=>{const a=(1-i/b.trail.length)*.40;circle(v.x,v.y,Math.max(1,6.6-i*.3),game.effects.fire>0?'rgba(255,132,52,'+a+')':'rgba(126,232,255,'+a+')');});
  ctx.save();ctx.shadowColor=game.effects.fire>0?'#ff8b38':'#97edff';ctx.shadowBlur=22;
  circle(b.x,b.y,8.7,game.effects.fire>0?'#ffbd67':'#e7fcff');
  circle(b.x-2.5,b.y-3,3,'#ffffff');ctx.restore();
 }
 for(const p of particles){circle(p.x,p.y,p.size*p.life/p.max,p.color);}
 ctx.save();for(const ring of rings){
  ctx.strokeStyle=ring.color;ctx.globalAlpha=Math.max(0,ring.life/30)*.7;
  ctx.lineWidth=3;ctx.beginPath();ctx.arc(ring.x,ring.y,ring.radius+(30-ring.life)*2,0,Math.PI*2);ctx.stroke();
 }ctx.restore();
 if(paused){ctx.fillStyle='#0c1026ac';ctx.fillRect(0,0,E.WIDTH,E.HEIGHT);
  ctx.fillStyle='#f9ecff';ctx.textAlign='center';ctx.font='900 28px system-ui';ctx.fillText('Ⅱ ПАУЗА',E.WIDTH/2,HEIGHT/2);}
 ctx.restore();
 particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.09;p.life--;});particles=particles.filter(p=>p.life>0);
 rings.forEach(p=>p.life--);rings=rings.filter(p=>p.life>0);
}
const HEIGHT=E.HEIGHT;
function gameEvent(ev){
 const col=ev.type==='burst'?BRICK_COLORS[(Math.floor(ev.y/25)+Math.floor(ev.x/39))%BRICK_COLORS.length]:
  ev.type==='pickup'?'#ffe9a8':'#7dedff';
 if(ev.type==='burst'){
  scatter(ev.x,ev.y,col,12);
  rings.push({x:ev.x,y:ev.y,radius:8,life:24,color:col});
  if(game.combo>=4&&game.combo%4===0){banner('⚡ КОМБО ×'+game.combo);shake=Math.max(shake,7);}
  F?.play('pop');
 }else if(ev.type==='armor'){scatter(ev.x,ev.y,'#ffffff',5);F?.play('tap');}
 else if(ev.type==='pickup'){
  const n=['ШИРОКАЯ ПЛАТФОРМА','МУЛЬТИШАР!','ЗАМЕДЛЕНИЕ','ЛАЗЕРЫ!','ЩИТ!','ОГНЕННЫЙ ШАР!'][ev.value];
  banner('✦ '+n);shake=5;scatter(ev.x,ev.y,col,25);F?.feedback('bonus',{haptic:'combo'});
 }else if(ev.type==='level'){
  banner('✧ МИР '+game.level);shake=8;F?.play('world');
  for(let n=0;n<45;n++)scatter(Math.random()*E.WIDTH,80+Math.random()*140,BRICK_COLORS[n%6],1);
 }else if(ev.type==='over'||ev.type==='timeout'||ev.type==='complete'){F?.play(ev.type==='complete'?'world':'defeat');finish();}
 else if(ev.type==='life'){F?.play('defeat');banner('♡ ОСТАЛОСЬ '+game.lives+' ЖИЗНИ');}
 else if(ev.type==='paddle'){F?.play('tap');F?.haptic('shot');}
 else if(ev.type==='launch'){F?.play('shot');}
 else if(ev.type==='shield'){banner('◇ ЩИТ СПАС!');F?.play('bonus');}
}
function updateLabels(){
 UI.score.textContent=format(game.score);UI.level.textContent=game.level;
 UI.lives.textContent='♥ '.repeat(Math.max(0,game.lives)).trim()||'—';
 UI.combo.textContent=game.combo>1?'×'+game.combo:'—';
 UI.world.textContent=PALETTES[(game.level-1)%PALETTES.length].name+' · УРОВЕНЬ '+game.level;
 UI.mode.textContent=paused?'Ⅱ ПАУЗА':game.phase==='READY'?'ЗАПУСТИ ШАР':game.over?'ПАРТИЯ ЗАВЕРШЕНА':'● В ИГРЕ';
 const buffs=[];if(game.effects.wide>0)buffs.push('↔ ШИРИНА');
 if(game.effects.slow>0)buffs.push('❄ ЗАМЕДЛЕНИЕ');
 if(game.effects.laser>0)buffs.push('⚡ ЛАЗЕР');
 if(game.effects.fire>0)buffs.push('🔥 ОГОНЬ');
 if(game.shield>0)buffs.push('◇ ЩИТ '+game.shield);
 UI.power.textContent=buffs.length?buffs.join(' · '):'✧ Без усилений';
}
function frame(ms){
 raf=requestAnimationFrame(frame);
 let dt=lastTime?Math.min(50,ms-lastTime):16.67;lastTime=ms;
 if(!running||paused){render(ms);return;}
 acc+=dt;
 let n=0;
 while(acc>=1000/60&&n<3&&!game.over){
  acc-=1000/60;n++;
  const tick=game.tick+1,clamped=Math.max(0,Math.min(1000,Math.round(aim))),
   shouldRecord=tick-lastInput>=3&&Math.abs(clamped-lastInputPos)>6;
  const startBall=game.phase==='READY'&&launchNext;
  if(shouldRecord||startBall){
   tickInputs.push([tick,clamped,startBall?1:0]);
   lastInput=tick;lastInputPos=clamped;
  }
  launchNext=false;
  E.step(game,lastInputPos,startBall?1:0);
  for(const ev of game.events)gameEvent(ev);
  if(tickInputs.length>E.MAX_INPUTS){running=false;paused=true;notify('Достигнут предел записи движений. Завершите тренировку.');}
 }
 updateLabels();render(ms);
}
let launchNext=false;
function launchBall(){
 if(!running||paused)return;
 if(game.phase==='READY'){launchNext=true;F?.unlock();}
}
async function authToken(){
 try{return await Promise.race([VK?.ensureToken?.()||Promise.resolve(''),
  new Promise(resolve=>setTimeout(()=>resolve(''),7000))]);}catch(_){return'';}
}
async function refreshRank(){
 if(!api){UI.leaders.textContent='Рейтинг будет доступен после загрузки сервиса.';return;}
 try{
  const r=await api.post('arkPublic',{});
  if(!r?.ok){UI.leaders.textContent='Рейтинг пока не опубликован. Играть бесплатно можно уже сейчас.';return;}
  serverReady=!!r.enabled;
  UI.week.textContent=r.week?'Неделя с '+r.week.split('-').reverse().join('.'):'Текущая неделя';
  UI.leaders.replaceChildren();
  if(!r.leaders?.length){UI.leaders.textContent='Пока нет завершённых рейтинговых партий. Будьте первой!';return;}
  r.leaders.slice(0,20).forEach(p=>{
   const row=document.createElement('div');row.className='ar-rank';
   const rank=document.createElement('span');rank.textContent=p.rank+'.';row.append(rank);
   const img=p.avatar&&/^https:\/\//.test(p.avatar)?document.createElement('img'):document.createElement('span');
   if(img.tagName==='IMG'){img.src=p.avatar;img.referrerPolicy='no-referrer';img.alt='';img.onerror=()=>img.replaceWith(document.createTextNode('✦'));}
   else{img.className='fallback';img.textContent='✦';}
   const name=document.createElement('strong');name.textContent=p.name;
   const val=document.createElement('b');val.textContent=format(p.score);
   row.append(img,name,val);UI.leaders.append(row);
  });
 }catch(_){UI.leaders.textContent='Рейтинг сейчас недоступен. Тренировка работает без сервера.';}
}
async function start(){
 if(running)return;
 if(pendingRead()){
  if(!confirm('Сохранён результат предыдущей рейтинговой партии, который ещё не отправлен. Новая игра может сделать его недоступным. Начать новую и отказаться от старого результата?'))return;
  pendingClear();
 }
 F?.unlock();
 UI.cover.hidden=true;UI.result.hidden=true;UI.play.textContent='↻ Новая партия';UI.play.disabled=true;
 UI.pause.disabled=true;UI.quit.disabled=true;UI.pause.textContent='Ⅱ Пауза';
 game=E.init(initSeed());aim=500;lastInput=-5;lastInputPos=500;tickInputs=[];acc=0;
 running=false;paused=false;finished=false;ranked=false;session=null;launchNext=true;
 particles=[];rings=[];shake=0;updateLabels();notify('Проверяем профиль VK ID. После проверки начнётся партия…');
 if(serverReady||VK?.profile()){
  const token=await authToken();
  if(token){
   try{
    const r=await api?.post('arkStart',{vkAccessToken:token});
    if(r?.ok&&r.seed&&r.id){
     game=E.init(r.seed);ranked=true;session={id:r.id,seed:r.seed};
     tickInputs=[];lastInput=-5;lastInputPos=500;
     notify('🏆 Рейтинговая партия! Результат будет проверен сервером после завершения.');
    }else if(r?.error?.message)notify('Тренировка: '+r.error.message);
   }catch(_){notify('Тренировка без записи в рейтинг · сервер недоступен');}
  }
 }
 // Never replace a live player's seed after their first recorded movements.
 running=true;UI.pause.disabled=false;UI.quit.disabled=false;
 notify(ranked?'🏆 Рейтинговая игра: результат проверит сервер':'Тренировка · ведите платформу пальцем');
}
const PENDING_KEY='bok_ark_pending_score_v1';
function pendingRead(){try{const p=JSON.parse(localStorage.getItem(PENDING_KEY)||'null');
 return p&&p.id&&Array.isArray(p.inputs)&&Date.now()-p.at<ARK_SAVE_TTL?p:null;}catch(_){return null;}}
const ARK_SAVE_TTL=35*60000;
function pendingStore(data){try{localStorage.setItem(PENDING_KEY,JSON.stringify(data));}catch(_){}}
function pendingClear(){try{localStorage.removeItem(PENDING_KEY);}catch(_){}}
async function submitSavedResult(data){
 const token=await authToken();
 if(!token)throw Error('Для записи результата войдите через VK ID');
 const response=await api.post('arkFinish',{id:data.id,vkAccessToken:token,
  inputs:data.inputs,ticks:data.ticks});
 if(!response?.ok)throw Error(response?.error?.message||'Сервер не подтвердил результат');
 pendingClear();UI.result.replaceChildren();
 const text=document.createElement('strong');
 text.textContent='🏆 '+format(response.score)+' очков · уровень '+response.level+
  (response.ranked?' · результат внесён в рейтинг!':' · проверено сервером');
 UI.result.append(text);refreshRank();
 return response;
}
function retryButton(data,message){
 UI.result.hidden=false;UI.result.replaceChildren();
 const p=document.createElement('p');p.textContent=message;
 const button=document.createElement('button');button.className='ar-main-btn';
 button.textContent='↻ Повторить отправку результата';button.onclick=async()=>{
  button.disabled=true;
  try{await submitSavedResult(data);}
  catch(e){p.textContent=e.message;button.disabled=false;}
 };
 UI.result.append(p,button);
}
async function finish(){
 if(finished)return;finished=true;running=false;paused=false;
 UI.play.disabled=false;UI.pause.disabled=true;UI.quit.disabled=true;UI.play.textContent='✦ Играть ещё';
 const score=game.score,level=game.level,won=game.won;
 UI.result.hidden=false;UI.result.textContent='✦ '+(won?'ВСЕ МИРЫ ПРОЙДЕНЫ!':'ИГРА ОКОНЧЕНА')+
   ' · '+format(score)+' очков · уровень '+level+(ranked?' · подтверждаем рейтинг…':' · тренировка');
 try{const key='bok_ark_local_best';const best=Number(localStorage.getItem(key))||0;
  if(score>best)localStorage.setItem(key,String(score));}catch(_){}
 if(ranked&&session&&!sessionSaving){
  sessionSaving=true;
  const data={id:session.id,inputs:tickInputs,ticks:game.tick,at:Date.now()};
  pendingStore(data);
  try{await submitSavedResult(data);}
  catch(e){retryButton(data,'Результат сохранён на устройстве, но пока не записан в рейтинг: '+e.message);}
  finally{sessionSaving=false;}
 }
}
async function quit(){
 if(!running)return;
 if(!confirm('Выйти из партии? Текущий результат не попадёт в рейтинг.'))return;
 const prev=session;running=false;paused=false;finished=true;UI.play.disabled=false;
 UI.pause.disabled=true;UI.quit.disabled=true;UI.result.hidden=false;UI.play.textContent='✦ Начать заново';
 UI.result.textContent='Партия завершена без записи рейтинга';
 if(ranked&&prev){
  const token=await authToken();if(token)api.post('arkAbandon',{vkAccessToken:token,id:prev.id}).catch(()=>{});
 }
}
function togglePause(){
 if(!running)return;
 paused=!paused;UI.pause.textContent=paused?'▶ Продолжить':'Ⅱ Пауза';
 lastTime=0;acc=0;F?.play('ui');
}
function movePointer(e){
 const rect=canvas.getBoundingClientRect();
 aim=Math.max(0,Math.min(1000,(e.clientX-rect.left)/rect.width*1000));
}
canvas.addEventListener('pointerdown',e=>{e.preventDefault();dragging=true;F?.unlock();movePointer(e);
 try{canvas.setPointerCapture(e.pointerId);}catch(_){}launchBall();},{passive:false});
canvas.addEventListener('pointermove',e=>{if(dragging||e.pointerType==='mouse')movePointer(e);},{passive:true});
canvas.addEventListener('pointerup',()=>{dragging=false;});
canvas.addEventListener('pointercancel',()=>{dragging=false;});
canvas.addEventListener('selectstart',e=>e.preventDefault());
canvas.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  if(running&&!paused){e.preventDefault();aim=Math.max(0,Math.min(1000,aim+(e.key==='ArrowLeft'?-34:34)));}}
 if(e.key===' '){if(running){e.preventDefault();launchBall();}}
 if(e.key==='Escape'){if(running)togglePause();}
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&running&&!paused)togglePause();
});
UI.launch.onclick=start;UI.play.onclick=start;UI.pause.onclick=togglePause;UI.quit.onclick=quit;
$('ar-refresh').onclick=refreshRank;
$('ar-sensory-button').onclick=()=>{
 const panel=$('ar-sensory');panel.hidden=!panel.hidden;F?.unlock();F?.play('ui');
};
const settings=F?.get()||{sound:true,haptics:true,volume:.23};
$('ar-sound').checked=settings.sound;$('ar-haptic').checked=settings.haptics;
$('ar-volume').value=Math.round(settings.volume*100);
$('ar-sound').onchange=e=>F?.set({sound:e.target.checked});
$('ar-haptic').onchange=e=>F?.set({haptics:e.target.checked});
$('ar-volume').oninput=e=>F?.set({volume:Number(e.target.value)/100});
async function authUI(){
 const profile=VK?.profile();
 UI.player.textContent=profile?(profile.name||'Участница VK'):'Гость · тренировка';
 const token=VK?.token();
 UI.login.hidden=!!(profile&&token);
 if(profile&&!token){VK?.ensureToken?.().then(t=>{if(t)authUI();}).catch(()=>{});}
 UI.login.onclick=()=>{
  UI.auth.hidden=false;UI.login.hidden=true;
  VK?.mount?.(UI.auth,()=>{UI.auth.hidden=true;authUI();refreshRank();},err=>{
   UI.auth.hidden=true;UI.login.hidden=false;notify(err?.message||'Не удалось войти в VK ID');
  });
 };
}
setupCanvas();render(0);raf=requestAnimationFrame(frame);
authUI();refreshRank();
const pending=pendingRead();
if(pending)retryButton(pending,'Есть результат предыдущей игры, который не удалось передать на сервер. Можно повторить отправку.');
})();
