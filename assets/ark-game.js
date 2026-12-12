/* BOK PLAY · Crystal Arkanoid: smooth premium 60Hz Canvas client. */
(function(){
'use strict';
const E=window.BokArkEngine,F=window.BokBubbleFeel,VK=window.BokVK,api=window.Nomerok?.api;
if(!E)return;
const $=id=>document.getElementById(id),canvas=$('ar-canvas');
let ctx=canvas.getContext('2d',{alpha:false});
if(!ctx){$('ar-tip').textContent='Устройство не поддерживает игровой экран. Попробуйте открыть игру в браузере.';return;}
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
 {name:'☀ Золотая комета',a:'#2b2342',b:'#462532',glow:'#ffe48d'},
 {name:'✦ Шёлковый сад',a:'#25364b',b:'#523e63',glow:'#eac2ff'},
 {name:'✦ Нефритовый бал',a:'#0e3339',b:'#184844',glow:'#a3ffc7'},
 {name:'✦ Лунный жемчуг',a:'#192641',b:'#374b70',glow:'#d1e8ff'},
 {name:'✦ Рубиновый закат',a:'#45182f',b:'#691e43',glow:'#ffac91'},
 {name:'✦ Сапфировая ночь',a:'#111d4a',b:'#263e72',glow:'#8ebdff'},
 {name:'✦ Мятная фантазия',a:'#113e43',b:'#24584f',glow:'#b1ffe5'},
 {name:'✦ Бархатная роза',a:'#35213f',b:'#662d55',glow:'#ffc1e8'},
 {name:'✦ Звёздный подиум',a:'#182842',b:'#4b3b62',glow:'#fce7ac'},
 {name:'✦ Сияние алмаза',a:'#1e3150',b:'#1e5164',glow:'#ddf8ff'},
 {name:'✦ Корона BOK',a:'#342142',b:'#533e32',glow:'#ffe9a8'}];
const BRICK_COLORS=['#ff56bf','#48e8ff','#ffc94f','#a78aff','#4fffc3','#ff8170'];
const CAPS=['↔','◉','❄','⚡','◇','🔥'];
const initSeed=()=>((Math.random()*0xffffffff)>>>0)||42;
const format=n=>Number(n||0).toLocaleString('ru-RU');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowDevice=reduced||(navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4);
let lite=!!lowDevice;try{const pref=localStorage.getItem('bok_ark_graphics');if(pref)lite=pref==='lite';}catch(_){}
let backdrop=null,backdropKey='',sprites=new Map(),renderFailures=0,paintAt=0,labelAt=0,checkpointAt=0;
const pictures=['pose-cover.webp','pose-cover-side.webp'].map(src=>{const img=new Image();img.onload=()=>{backdropKey='';if(!running||paused)safeRender(performance.now());};img.src='assets/'+src;return img;});
let game=E.init(initSeed(),4,true),running=false,paused=false,finished=false,ranked=false,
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
 if(lite)n=Math.min(4,n);
 for(let i=0;i<n;i++){
  const a=Math.random()*Math.PI*2,v=1+Math.random()*5;
  particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1,
    size:1+Math.random()*3,life:18+Math.random()*26,max:44,color});
 }
 const cap=lite?65:150;if(particles.length>cap)particles.splice(0,particles.length-cap);
}
function setupCanvas(){
 // Fixed-resolution logical canvas, DPR capped to avoid oversized allocations.
 const pixelRatio=Math.min(lite?1:1.5,Math.max(1,window.devicePixelRatio||1));
 backdropKey='';sprites.clear();document.body.classList.toggle('ar-lite',lite);
 canvas.width=Math.round(E.WIDTH*pixelRatio);
 canvas.height=Math.round(E.HEIGHT*pixelRatio);
 ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
}
let paddleFinish,finishReady=false;
function circle(x,y,r,color){
 ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,Math.max(.25,r),0,Math.PI*2);ctx.fill();
}
function worldPalette(){return PALETTES[Math.min(14,Math.max(0,game.level-1))];}
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function scene(){
 const key=game.level+'|'+lite;
 if(backdrop&&backdropKey===key)return backdrop;
 const pal=worldPalette(),c=surface(E.WIDTH,E.HEIGHT),g=c.getContext('2d');if(!g)return null;
 const bg=g.createLinearGradient(0,0,E.WIDTH,E.HEIGHT);bg.addColorStop(0,pal.a);bg.addColorStop(1,pal.b);
 g.fillStyle=bg;g.fillRect(0,0,E.WIDTH,E.HEIGHT);
 const aura=g.createRadialGradient(210,280,8,210,280,285);aura.addColorStop(0,pal.glow+'55');aura.addColorStop(1,'#00000000');
 g.fillStyle=aura;g.fillRect(0,0,E.WIDTH,E.HEIGHT);
 const im=pictures[(game.level-1)%pictures.length];
 if(im.complete&&im.naturalWidth){
  const scale=Math.min(330/im.naturalWidth,395/im.naturalHeight),w=im.naturalWidth*scale,h=im.naturalHeight*scale;
  g.globalAlpha=lite?.20:.33;g.drawImage(im,210-w/2,115+(398-h)/2,w,h);g.globalAlpha=1;
 }
 // Transparent veil preserves ball visibility even over light photos.
 const shade=g.createLinearGradient(0,0,0,E.HEIGHT);shade.addColorStop(0,'#080e2755');shade.addColorStop(.64,'#11112212');shade.addColorStop(1,'#080d28bb');
 g.fillStyle=shade;g.fillRect(0,0,E.WIDTH,E.HEIGHT);
 g.strokeStyle=pal.glow+'45';g.lineWidth=1;g.strokeRect(16,46,388,512);
 g.lineWidth=1.5;g.beginPath();g.moveTo(20,318);g.lineTo(210,132);g.lineTo(400,318);g.lineTo(210,506);g.closePath();g.stroke();
 for(const st of stars.slice(0,lite?28:56)){g.fillStyle='rgba(240,223,255,'+st.alpha+')';g.fillRect(st.x,st.y,st.s,st.s);}
 g.font='600 10px sans-serif';g.textAlign='center';g.fillStyle='#ffefbca0';g.fillText('B O K   C R Y S T A L   C O L L E C T I O N',210,590);
 backdrop=c;backdropKey=key;return c;
}
function brickSprite(b){
 const marker=b.hp===2?'◆':b.drop>=0?'✦':'',key=b.color+'|'+marker+'|'+lite;
 if(sprites.has(key))return sprites.get(key);
 const c=surface(46,31),g=c.getContext('2d');if(!g)return null;
 const color=BRICK_COLORS[b.color],x=5,y=5,w=36,h=21;
 if(!lite){g.shadowColor=color;g.shadowBlur=6;}
 const grad=g.createLinearGradient(x,y,x+w,y+h);grad.addColorStop(0,'#fdfaff');grad.addColorStop(.22,color);grad.addColorStop(.72,color);grad.addColorStop(1,'#271b4d');
 g.fillStyle=grad;g.fillRect(x,y,w,h);g.shadowBlur=0;
 g.strokeStyle='#ffffffaa';g.strokeRect(x+.7,y+.7,w-1.4,h-1.4);
 g.fillStyle='#ffffff45';g.beginPath();g.moveTo(x,y);g.lineTo(x+w*.68,y);g.lineTo(x+w*.25,y+h);g.lineTo(x,y+h);g.closePath();g.fill();
 g.fillStyle='#15182d';g.textAlign='center';g.textBaseline='middle';g.font='900 12px sans-serif';if(marker)g.fillText(marker,x+w/2,y+h/2);
 sprites.set(key,c);return c;
}
function render(t){
 ctx.save();
 const bg=scene();
 if(bg)ctx.drawImage(bg,0,0);else{ctx.fillStyle=worldPalette().a;ctx.fillRect(0,0,E.WIDTH,E.HEIGHT);}
 if(!lite&&!paused){
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<3;i++){
   ctx.beginPath();ctx.moveTo(-20,410);
   for(let x=-20;x<=450;x+=15)ctx.lineTo(x,390+44*Math.sin(x*.013+t*.0007+i)+i*28);
   ctx.strokeStyle=['#7b57ff19','#39cfff16','#ff72bf12'][i];ctx.lineWidth=12+i*7;ctx.stroke();
  }
  for(const st of stars){const y=(st.y+600-(t*.012*st.s)%600)%600;
   const a=.5+.45*Math.sin(st.x+t*.002);ctx.globalAlpha=a;
   ctx.fillStyle='#ffedcd';ctx.fillRect(st.x,y,st.s,st.s);
   if(a>.9&&st.s>2){ctx.fillRect(st.x-3,y,8,1);ctx.fillRect(st.x,y-3,1,8)}
  }ctx.restore();
 }
 if(shake>.4&&!lite){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=.72;}
 const remaining=game.bricks.filter(b=>b.hp>0);
 for(const b of remaining){
  const sprite=brickSprite(b);
  if(sprite)ctx.drawImage(sprite,b.x-5,b.y-5);else{ctx.fillStyle=BRICK_COLORS[b.color];ctx.fillRect(b.x,b.y,b.w,b.h);}
  if(remaining.length<=3&&!game.over){ctx.strokeStyle='#fff4c0';ctx.lineWidth=2;ctx.strokeRect(b.x-2,b.y-2,b.w+4,b.h+4);}
 }
 for(const d of game.drops){
  if(d.kind===6){
   ctx.save();
   if(!lite){circle(d.x,d.y,19+2*Math.sin(game.tick*.09),'#ff457450');}
   circle(d.x,d.y,15,'#ffecbb');circle(d.x,d.y,13,'#b20f49');
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 21px sans-serif';ctx.fillStyle='#fff9ef';
   ctx.fillText('♥',d.x,d.y+1);ctx.restore();continue;
  }
  const c=['#ff9dda','#73edff','#bdfbff','#ffdb62','#c5a5ff','#ffad71'][d.kind];
  ctx.save();ctx.shadowColor=c;ctx.shadowBlur=lite?0:8;ctx.fillStyle=c;
  ctx.beginPath();ctx.roundRect(d.x-12,d.y-9,24,18,8);ctx.fill();
  ctx.fillStyle='#182038';ctx.font='900 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(CAPS[d.kind],d.x,d.y+1);ctx.restore();
 }
 for(const shot of game.lasers){ctx.save();ctx.shadowColor='#76e3ff';ctx.shadowBlur=lite?0:8;ctx.strokeStyle='#a7f5ff';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(shot.x,shot.y+8);ctx.lineTo(shot.x,shot.y-9);ctx.stroke();ctx.restore();}
 const p=game.paddle;
 ctx.save();ctx.shadowColor='#ed8bff';ctx.shadowBlur=lite?0:12;ctx.fillStyle='#dfabff';
 ctx.beginPath();ctx.roundRect(p.x-p.w/2,p.y-7,p.w,13,7);ctx.fill();
 let pg=paddleFinish||(paddleFinish=ctx.createLinearGradient(0,p.y-10,0,p.y+9));if(!finishReady){pg.addColorStop(0,'#fff2bc');pg.addColorStop(.35,'#ffffff');pg.addColorStop(.6,'#89e9ff');pg.addColorStop(1,'#603aba');finishReady=true;}
 ctx.fillStyle=pg;ctx.beginPath();ctx.roundRect(p.x-p.w/2+4,p.y-6,p.w-8,8,4);ctx.fill();ctx.restore();
 if(game.shield>0){ctx.save();ctx.strokeStyle='#64ffe8';ctx.shadowColor='#64ffe8';ctx.shadowBlur=lite?0:8;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(9,574);ctx.quadraticCurveTo(210,590,411,574);ctx.stroke();ctx.restore();}
 for(const b of game.balls){
  if(b.stuck&&game.magnetUntil){
   for(let i=1;i<=15;i++){
    const u=b.x+b.vx*i*2.2;
    circle(u<8?16-u:u>412?824-u:u,b.y+b.vy*i*2.2,2.7,'#ffec99');
   }
  }
  if(!b.trail)b.trail=[];
  b.trail.unshift({x:b.x,y:b.y});if(b.trail.length>(lite?4:13))b.trail.pop();
  b.trail.forEach((v,i)=>{const a=(1-i/b.trail.length)*.40;circle(v.x,v.y,Math.max(1,7.8-i*.50),game.effects.fire>0?'rgba(255,132,52,'+a+')':'rgba(126,232,255,'+a+')');});
  ctx.save();ctx.shadowColor=game.effects.fire>0?'#ff8b38':'#97edff';ctx.shadowBlur=lite?0:10;
  circle(b.x,b.y,11.5,'#67deff60');
  circle(b.x,b.y,9.6,game.effects.fire>0?'#ffbd67':'#e7fcff');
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
  if(rings.length<(lite?5:15))rings.push({x:ev.x,y:ev.y,radius:8,life:24,color:col});
  if(game.combo>=4&&game.combo%4===0){banner('⚡ КОМБО ×'+game.combo);shake=Math.max(shake,4);}
  F?.play('pop');
 }else if(ev.type==='armor'){scatter(ev.x,ev.y,'#ffffff',5);F?.play('tap');}
 else if(ev.type==='pickup'){
  const n=['ШИРОКАЯ ПЛАТФОРМА','МУЛЬТИШАР!','ЗАМЕДЛЕНИЕ','ЛАЗЕРЫ!','ЩИТ!','ОГНЕННЫЙ ШАР!'][ev.value];
  banner('✦ '+n);shake=5;scatter(ev.x,ev.y,col,25);F?.feedback('bonus',{haptic:'combo'});
 }else if(ev.type==='level'){
  banner('✧ '+(game.won?'КОЛЛЕКЦИЯ СОБРАНА':worldPalette().name));shake=4;F?.play('world');
  if(!game.over)notify('Новый уровень! Коснитесь поля или кнопки «Запустить шар».');
  for(let n=0;n<45;n++)scatter(Math.random()*E.WIDTH,80+Math.random()*140,BRICK_COLORS[n%6],1);
 }else if(ev.type==='over'||ev.type==='timeout'||ev.type==='complete'){F?.play(ev.type==='complete'?'world':'defeat');}
 else if(ev.type==='assist'){banner('✧ КРИСТАЛЬНЫЙ КОМПАС');}
 else if(ev.type==='magnet'){banner('✦ МАГНИТ · ПРИЦЕЛЬТЕСЬ');F?.play('bonus');}
 else if(ev.type==='heart'){banner('♥ +1 ЖИЗНЬ');scatter(ev.x,ev.y,'#ffbb86',16);F?.feedback('bonus',{haptic:'combo'});}
 else if(ev.type==='life'){F?.play('defeat');banner('♡ ЖИЗНЕЙ · '+game.lives);}
 else if(ev.type==='paddle'){if(!lite){scatter(ev.x,ev.y,'#9bfcff',10);rings.push({x:ev.x,y:ev.y,radius:5,life:27,color:'#87eaff'})}F?.play('tap');F?.haptic('shot');}
 else if(ev.type==='launch'){F?.play('shot');}
 else if(ev.type==='shield'){banner('◇ ЩИТ СПАС!');F?.play('bonus');}
}
function updateLabels(){
 document.body.classList.toggle('ar-playing',running);
 UI.score.textContent=format(game.score);UI.level.textContent=Math.min(15,game.level);
 UI.lives.textContent='♥ '.repeat(Math.max(0,game.lives)).trim()||'—';
 UI.combo.textContent=game.combo>1?'×'+game.combo:'—';
 UI.world.textContent=worldPalette().name+' · УРОВЕНЬ '+Math.min(15,game.level);
 const remain=game.bricks.filter(b=>b.hp>0).length,total=game.bricks.length||1;
 $('ar-progress').value=total-remain;$('ar-progress').max=total;$('ar-remaining').textContent=remain+' кристаллов';
 const secs=Math.max(0,Math.ceil((E.maxTicks(game.version)-game.tick)/60));
 $('ar-time').textContent=ranked?Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'):'∞ Тренировка';
 $('ar-serve').hidden=!(running&&!paused&&game.phase==='READY');
 if(game.phase==='READY')$('ar-serve').textContent=game.magnetUntil?'▶ Запустить шар · '+Math.ceil((game.magnetUntil-game.tick)/60):'▶ Запустить шар';
 UI.mode.textContent=paused?'Ⅱ ПАУЗА':game.phase==='READY'?'ЗАПУСТИ ШАР':game.over?'ПАРТИЯ ЗАВЕРШЕНА':'● В ИГРЕ';
 const buffs=[];if(game.effects.wide>0)buffs.push('↔ ШИРИНА');
 if(game.effects.slow>0)buffs.push('❄ ЗАМЕДЛЕНИЕ');
 if(game.effects.laser>0)buffs.push('⚡ ЛАЗЕР');
 if(game.effects.fire>0)buffs.push('🔥 ОГОНЬ');
 if(game.shield>0)buffs.push('◇ ЩИТ '+game.shield);
 UI.power.textContent=buffs.length?buffs.join(' · '):'✧ Без усилений';
}
function safeRender(t){
 try{render(t);renderFailures=0;return true;}catch(e){
  // Optional effects must never interrupt the deterministic simulation.
  try{ctx.restore();setupCanvas();}catch(_){}
  if(!lite){lite=true;$('ar-graphics').value='lite';backdrop=null;backdropKey='';sprites.clear();try{setupCanvas();render(t);renderFailures=0;return true;}catch(_){}}
  if(++renderFailures>=2&&running&&!paused){pauseForRecovery('Графика временно недоступна. Партия сохранена. Нажмите «Продолжить».');}
  return false;
 }
}
function kick(){if(!raf&&!document.hidden)raf=requestAnimationFrame(frame);}
function frame(ms){
 raf=0;
 if(!running||paused||document.hidden)return;
 try{
  const dt=lastTime?Math.max(0,Math.min(50,ms-lastTime)):16.67;lastTime=ms;acc+=dt;
  let n=0;
  while(acc>=1000/60&&n<3&&!game.over){
   acc-=1000/60;n++;
   const tick=game.tick+1,clamped=Math.max(0,Math.min(1000,Math.round(aim))),
    shouldRecord=tick-lastInput>=3&&Math.abs(clamped-lastInputPos)>6;
   const startBall=game.phase==='READY'&&launchNext;
   if(shouldRecord||startBall){
    if(ranked)tickInputs.push([tick,clamped,startBall?1:0]);
    lastInput=tick;lastInputPos=clamped;
   }
   launchNext=false;
   E.step(game,lastInputPos,startBall?1:0);
   for(const ev of game.events){try{gameEvent(ev);}catch(_){}}
   if(game.over){finish();break;}
  }
  if(ms-labelAt>=100||!running){labelAt=ms;updateLabels();}
  if(ms-paintAt>=1000/(lite?30:60)-1||!running){paintAt=ms;safeRender(ms);}
  if(running&&ms-checkpointAt>=12000){checkpointAt=ms;saveCheckpoint();}
 }catch(e){pauseForRecovery('Игра приостановлена из-за ошибки. Прогресс сохранён; можно продолжить.');}
 if(running&&!paused)kick();
}
let launchNext=false;
function launchBall(){
 if(!running||paused)return;
 if(game.phase==='READY'){launchNext=true;F?.unlock();kick();}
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
 if(running||sessionSaving||UI.play.disabled)return;
 if(pendingRead()){
  if(!confirm('Сохранён результат предыдущей рейтинговой партии, который ещё не отправлен. Новая игра может сделать его недоступным. Начать новую и отказаться от старого результата?'))return;
  pendingClear();
 }
 F?.unlock();
 UI.cover.hidden=true;UI.result.hidden=true;UI.launch.disabled=true;UI.play.textContent='↻ Новая партия';UI.play.disabled=true;
 UI.pause.disabled=true;UI.quit.disabled=true;UI.pause.textContent='Ⅱ Пауза';
 clearCheckpoint();game=E.init(initSeed(),4,true);aim=500;lastInput=-5;lastInputPos=500;tickInputs=[];acc=0;lastTime=0;
 running=false;paused=false;finished=false;ranked=false;session=null;launchNext=true;
 particles=[];rings=[];shake=0;updateLabels();notify('Проверяем профиль VK ID. После проверки начнётся партия…');
 if(serverReady||VK?.profile()){
  const token=await authToken();
  if(token){
   try{
    const r=await api?.post('arkStart',{vkAccessToken:token,engineVersion:4});
    if(r?.ok&&r.seed&&r.id){
     const version=r.engineVersion===4?4:r.engineVersion===3?3:r.engineVersion===2?2:1;
     game=E.init(r.seed,version);ranked=true;session={id:r.id,seed:r.seed,version,startedAt:Date.now(),owner:String(VK?.profile()?.id||'')};
     tickInputs=[];lastInput=-5;lastInputPos=500;
     notify('🏆 Рейтинговая партия! Результат будет проверен сервером после завершения.');
    }else if(r?.error?.message)notify('Тренировка: '+r.error.message);
   }catch(_){notify('Тренировка без записи в рейтинг · сервер недоступен');}
  }
 }
 // Never replace a live player's seed after their first recorded movements.
 running=true;UI.pause.disabled=false;UI.quit.disabled=false;checkpointAt=performance.now();
 notify(ranked?'🏆 Рейтинговая игра · '+(game.version>=2?'30 минут':'5 минут')+' игрового времени':'Тренировка без таймера · ведите платформу пальцем');
 updateLabels();saveCheckpoint();if(document.hidden)pauseForRecovery('Партия на паузе. Нажмите «Продолжить».');else kick();
}
const PENDING_KEY='bok_ark_pending_score_v1';
function pendingRead(){try{const p=JSON.parse(localStorage.getItem(PENDING_KEY)||'null');
 return p&&p.id&&Array.isArray(p.inputs)&&Date.now()-p.at<(p.version>=2?LONG_TTL:ARK_SAVE_TTL)?p:null;}catch(_){return null;}}
const ARK_SAVE_TTL=35*60000;
const CHECKPOINT_KEY='bok_ark_active_v2',LONG_TTL=3*60*60000;
function clearCheckpoint(){try{localStorage.removeItem(CHECKPOINT_KEY);}catch(_){}}
function saveCheckpoint(){
 if(!running||finished||game.over)return;
 try{localStorage.setItem(CHECKPOINT_KEY,JSON.stringify({schema:2,game,ranked,session,inputs:tickInputs,lastInput,lastInputPos,aim,at:Date.now()},(k,v)=>k==='trail'||k==='events'?[]:v));}catch(_){}
}
function pauseForRecovery(message){
 if(!running)return;paused=true;dragging=false;lastTime=0;acc=0;UI.pause.textContent='▶ Продолжить';
 notify(message);saveCheckpoint();updateLabels();
}
function restoreCheckpoint(){
 try{
  const data=JSON.parse(localStorage.getItem(CHECKPOINT_KEY)||'null'),g=data?.game;
  if(!data||data.schema!==2||!g||g.over||![1,2,3,4].includes(g.version)||!Number.isInteger(g.tick)||g.tick<0||!Number.isInteger(g.level)||g.level<1||g.level>15||!Array.isArray(g.bricks)||g.bricks.length>80||!Array.isArray(g.balls)||g.balls.length>7||!g.paddle||!g.effects||!Array.isArray(data.inputs))return false;
  if(data.ranked&&(!data.session?.id||!data.session.owner||String(VK?.profile()?.id||'')!==data.session.owner||Date.now()-data.session.startedAt>(g.version>=2?LONG_TTL:ARK_SAVE_TTL)||g.tick>=E.maxTicks(g.version)||data.inputs.length>E.maxInputs(g.version)))return false;
  game=g;ranked=!!data.ranked;session=data.session;tickInputs=data.inputs;lastInput=data.lastInput;lastInputPos=data.lastInputPos;aim=data.aim;
  running=true;paused=true;finished=false;launchNext=false;lastTime=0;acc=0;
  UI.cover.hidden=true;UI.play.disabled=true;UI.pause.disabled=false;UI.quit.disabled=false;UI.pause.textContent='▶ Продолжить';
  notify('Восстановлена незавершённая партия · уровень '+game.level+'. Нажмите «Продолжить».');updateLabels();return true;
 }catch(_){return false;}
}
function pendingStore(data){try{localStorage.setItem(PENDING_KEY,JSON.stringify(data));}catch(_){}}
function pendingClear(){try{localStorage.removeItem(PENDING_KEY);}catch(_){}}
async function submitSavedResult(data){
 if(data.owner&&String(VK?.profile()?.id||'')!==data.owner)throw Error('Для записи результата войдите через тот же VK ID');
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
  if(sessionSaving)return;button.disabled=true;sessionSaving=true;UI.play.disabled=true;UI.launch.disabled=true;
  try{await submitSavedResult(data);}
  catch(e){p.textContent=e.message;button.disabled=false;}
  finally{sessionSaving=false;UI.play.disabled=false;UI.launch.disabled=false;}
 };
 UI.result.append(p,button);
}
async function finish(){
 if(finished)return;finished=true;running=false;paused=false;
 UI.play.disabled=ranked;UI.launch.disabled=ranked;UI.pause.disabled=true;UI.quit.disabled=true;UI.play.textContent='✦ Играть ещё';
 const score=game.score,level=Math.min(15,game.level),won=game.won;
 UI.result.hidden=false;UI.result.textContent='✦ '+(won?'ВСЕ МИРЫ ПРОЙДЕНЫ!':game.phase==='TIME'?'ВРЕМЯ РЕЙТИНГОВОЙ ПАРТИИ ИСТЕКЛО':'ИГРА ОКОНЧЕНА')+
   ' · '+format(score)+' очков · уровень '+level+(ranked?' · подтверждаем рейтинг…':' · тренировка');
 try{const key='bok_ark_local_best';const best=Number(localStorage.getItem(key))||0;
  if(score>best)localStorage.setItem(key,String(score));}catch(_){}
 if(ranked&&session&&!sessionSaving){
  sessionSaving=true;
  const data={id:session.id,inputs:tickInputs,ticks:game.tick,at:Date.now(),version:game.version,owner:session.owner};
  pendingStore(data);clearCheckpoint();
  try{await submitSavedResult(data);}
  catch(e){retryButton(data,'Результат сохранён на устройстве, но пока не записан в рейтинг: '+e.message);}
  finally{sessionSaving=false;UI.play.disabled=false;UI.launch.disabled=false;}
 }else clearCheckpoint();
}
async function quit(){
 if(!running)return;
 if(!confirm('Выйти из партии? Текущий результат не попадёт в рейтинг.'))return;
 const prev=session;running=false;paused=false;finished=true;updateLabels();clearCheckpoint();UI.play.disabled=false;UI.launch.disabled=false;
 UI.pause.disabled=true;UI.quit.disabled=true;UI.result.hidden=false;UI.play.textContent='✦ Начать заново';
 UI.result.textContent='Партия завершена без записи рейтинга';
 if(ranked&&prev){
  const token=await authToken();if(token)api.post('arkAbandon',{vkAccessToken:token,id:prev.id}).catch(()=>{});
 }
}
function togglePause(){
 if(!running)return;
 paused=!paused;UI.pause.textContent=paused?'▶ Продолжить':'Ⅱ Пауза';
 lastTime=0;acc=0;F?.play('ui');updateLabels();
 if(paused){saveCheckpoint();safeRender(performance.now());}else{notify(game.phase==='READY'?'Коснитесь поля или нажмите «Запустить шар».':'Партия продолжена');kick();}
}
function movePointer(e){
 const rect=canvas.getBoundingClientRect();
 if(rect.width>0)aim=Math.max(0,Math.min(1000,(e.clientX-rect.left)/rect.width*1000));
}
const pad=$('ar-pad');
let padId=null;
pad.addEventListener('pointerdown',e=>{
 if(!running||paused||padId!==null)return;
 e.preventDefault();padId=e.pointerId;pad.setPointerCapture(padId);movePointer(e);
 if(!game.magnetUntil)launchBall();
});
pad.addEventListener('pointermove',e=>{if(e.pointerId===padId)movePointer(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{if(e.pointerId===padId)padId=null});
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
 if(document.hidden&&running&&!paused)pauseForRecovery('Пауза: вы переключились в другое приложение. Нажмите «Продолжить».');
});
window.addEventListener('pagehide',saveCheckpoint);
 canvas.addEventListener('contextlost',e=>{e.preventDefault();pauseForRecovery('Экран игры временно недоступен. Прогресс сохранён.');});
 canvas.addEventListener('contextrestored',()=>{ctx=canvas.getContext('2d',{alpha:false})||ctx;setupCanvas();safeRender(performance.now());});
 UI.launch.onclick=start;UI.play.onclick=start;UI.pause.onclick=togglePause;UI.quit.onclick=quit;$('ar-serve').onclick=launchBall;
 $('ar-graphics').value=lite?'lite':'premium';$('ar-graphics').onchange=e=>{lite=e.target.value==='lite';try{localStorage.setItem('bok_ark_graphics',e.target.value);}catch(_){}setupCanvas();safeRender(performance.now());};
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
setupCanvas();
authUI();refreshRank();
const pending=pendingRead();
if(pending)retryButton(pending,'Есть результат предыдущей игры, который не удалось передать на сервер. Можно повторить отправку.');
else restoreCheckpoint();
updateLabels();safeRender(0);
})();


