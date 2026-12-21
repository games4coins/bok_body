(function(){'use strict';
const $=id=>document.getElementById(id), {W,H,poses,shape,abs,fits,drop,rotate,filledRows,removeRows,settle,bag}=BokPoseBoard;
const canvas=$('board'),ctx=canvas.getContext('2d'),C=50,red=matchMedia('(prefers-reduced-motion: reduce)').matches;
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('bok_pose_'+k))??d}catch{return d}},save=(k,v)=>{try{localStorage.setItem('bok_pose_'+k,JSON.stringify(v))}catch{}};
const imgs=ART.map(src=>{const im=new Image();im.src=src;return im});
let guideUntil=3,seamKey="",seams=[],boardPaint;
let pieces=[],active=null,queue=[],state='ready',score=0,level=1,rows=0,parts=0,dolls=0,flex=1,pearl=1,best=get('best',0),sound=get('sound',true),uid=0,acc=0,last=0,lock=0,chain=0,fx=[],flash=[],renderPositions=new Map(),particles=[],bannerTimer=0,audio=null,elapsed=0,modalPrevious=null,pendingAssembly=false,sweepTimer=0,celebrate=false;
$('best').textContent=best;$('hero').src=ART[0];$('sound').textContent=sound?'♪':'×';
function iconImg(t){return t===8?'':ART[poses[t].asset]}
function previews(){let n=$('next');n.replaceChildren();queue.slice(0,2).forEach(t=>{let p=document.createElement('div');p.className='preview';if(t!==8){let im=document.createElement('img');im.src=iconImg(t);im.alt=poses[t].name;p.append(im)}else{p.textContent='✦';p.style.fontSize='42px'}let s=document.createElement('span');s.textContent=poses[t].name;p.append(s);n.append(p)});const t=queue[0];$('mobileNext').src=t!==undefined?iconImg(t):'';$('mobileNext').style.display=t===8||t===undefined?'none':'';$('mobileName').textContent=t===undefined?'Следующая поза':'Далее: '+poses[t].name}
function buildUI(){let col=$('collection');poses.slice(0,8).forEach((p,i)=>{let div=document.createElement('div');div.className='mini';let img=document.createElement('img');img.src=ART[i];img.alt=p.name;img.loading='lazy';let span=document.createElement('span');span.textContent=p.name;div.append(img,span);col.append(div)});['◉','◇','✋','✋','♧','♧'].forEach((em,i)=>{const a=document.createElement('div');a.className='part';a.textContent=em;a.title=['Голова','Торс','Левая рука','Правая рука','Левая нога','Правая нога'][i];$('parts').append(a)})}
buildUI();
function ui(){
 window.bokPlayLock?.((state==='play'||state==='clearing')&&$('modal').hidden);
 if(score>best){best=score;save('best',best)}$('score').textContent=score.toLocaleString('ru');$('level').textContent=level;$('best').textContent=best.toLocaleString('ru');$('dollCount').textContent=dolls;$('mobileParts').textContent=parts+'/6';$('mobileDolls').textContent='Кукол '+dolls;$('prog').style.width=parts/6*100+'%';$('partText').textContent='Детали: '+parts+'/6 · Собрано кукол: '+dolls;[...$('parts').children].forEach((e,i)=>e.classList.toggle('got',i<parts));$('flexCount').textContent='Заряды: '+flex;$('pearlCount').textContent='Заряды: '+pearl;$('flex').disabled=state!=='play'||!flex||!active||active.t===8;$('pearl').disabled=state!=='play'||!pearl||!active||active.t===8;$('mobileFlex').disabled=$('flex').disabled;$('mobilePearl').disabled=$('pearl').disabled;$('mobileFlex').textContent='↻ Гибкость · '+flex;$('mobilePearl').textContent='✦ Жемчужина · '+pearl;document.querySelectorAll('[data-act]').forEach(b=>b.disabled=state!=='play');$('pause').textContent=state==='paused'?'▶':'Ⅱ'}
function beep(kind='move'){if(!sound)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const notes={move:[280],rotate:[490],drop:[190,130],clear:[523,659,784],assembly:[392,523,659,784,1047],over:[440,329,220],boost:[620,930]}[kind]||[400];notes.forEach((f,i)=>{let t=audio.currentTime+i*.075,o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(kind==='move'?.018:.055,t+.013);g.gain.exponentialRampToValueAtTime(.001,t+.17);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.18)})}catch{}}
function buzz(ms=15){if(!red&&navigator.vibrate)try{navigator.vibrate(ms)}catch{}}
function announce(txt){const b=$('banner');b.textContent=txt;b.classList.remove('show');void b.offsetWidth;b.classList.add('show')}
function ensureQ(){while(queue.length<3)queue.push(...bag(poseRandom))}
function spawn(){ensureQ();let t=queue.shift();ensureQ();let s=shape(t,0);active={id:++uid,t,r:0,x:Math.floor((W-s.w)/2),y:0};acc=lock=0;chain=0;previews();if(!fits(active,pieces)){active=null;end();return}ui()}
function overlay(show,title,desc,action){$('overlay').hidden=!show;$('otitle').textContent=title||'';$('odesc').textContent=desc||'';$('start').textContent=action||'Продолжить';$('restart').hidden=state!=='paused'}
function begin(seed,sess){window.scrollTo?.(0,0);guideUntil=3;seamKey="";poseRandom=BokPoseReplay.rng(seed);poseSession=sess;poseLog='';pieces=[];active=null;queue=[];score=rows=parts=dolls=uid=chain=lock=acc=elapsed=0;level=1;flex=pearl=1;fx=[];particles=[];flash=[];renderPositions.clear();pendingAssembly=false;celebrate=false;sweepTimer=0;state='play';overlay(false);beep('boost');spawn();ui()}
function end(){state='over';ui();beep('over');overlay(true,'Мастерская закрыта','Результат: '+score.toLocaleString('ru')+' очков · кукол собрано: '+dolls,'Играть снова');finishRank()}
function pause(){if(state==='play'){touch=null;state='paused';overlay(true,'Пауза','Твоя мастерская ждёт тебя.','Продолжить');ui()}else if(state==='paused'){state='play';overlay(false);acc=0;ui()}}
$('start').addEventListener('click',()=>state==='paused'?pause():start());$('restart').onclick=start;$('pause').onclick=pause;$('sound').onclick=()=>{sound=!sound;save('sound',sound);$('sound').textContent=sound?'♪':'×';$('sound').setAttribute('aria-pressed',sound);beep('boost')};
function modal(title,body,assembly=false){modalPrevious=state;if(state==='play')state='modal';$('modalTitle').textContent=title;$('modalContent').innerHTML=body;$('modal').hidden=false;$('closeModal').textContent=assembly?'В мастерскую':'Понятно';$('closeModal').focus();ui()}
$('closeModal').onclick=()=>{$('modal').hidden=true;if(modalPrevious==='play'&&state==='modal'){state='play';acc=0}modalPrevious=null;ui()};
$('help').onclick=()=>modal('Правила мастерской','<p>Укладывай позы на игровую сетку 8 × 12. Поворот и подсказка-призрак помогают найти место.</p><p><b>Целый ряд:</b> все фигурки, касающиеся заполненной линии, исчезают целиком. Остальные опускаются, могут возникнуть каскады.</p><p><b>6 рядов:</b> собирается новая кукла, очищается зона у дна и выдаются бонусы.</p><p><b>Гибкость:</b> меняет текущую позу. <b>Жемчужина:</b> превращает её в одну клетку.</p><p>Управление: кнопки, свайпы или стрелки на ПК. Пробел — быстро опустить.</p>');
function move(dx,dy){if(state!=='play'||!active)return false;let q={...active,x:active.x+dx,y:active.y+dy};if(!fits(q,pieces))return false;active=q;lock=0;return true}
function act(s){if(state!=='play'||!active)return;switch(s){case'left':if(move(-1,0)){record('L');beep();}break;case'right':if(move(1,0)){record('R');beep();}break;case'rotate':{let q=rotate(active,pieces,1);if(q!==active){record('T');active=q;lock=0;beep('rotate')}}break;case'down':record('D');if(move(0,1)){score++;ui()}else place();break;case'drop':{record('H');let q=drop(active,pieces);score+=Math.max(0,q.y-active.y)*2;active=q;place()}break}}
function burst(x,y,color,n=12){if(red)return;for(let i=0;i<n&&particles.length<350;i++){let a=Math.random()*Math.PI*2,s=35+Math.random()*140;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-35,ttl:.55+Math.random()*.45,max:1,color,size:1.6+Math.random()*3})}}
function effectFor(removed,lineRows,color='#f8d394'){for(let p of removed){fx.push({...p,ttl:.5});for(let [x,y] of abs(p))burst((x+.5)*C,(y+.5)*C,color,5)}for(let y of lineRows){flash.push({y,ttl:.55});burst(W*C/2,(y+.5)*C,color,20)}}
function place(){if(!active)return;pieces.push({...active});score+=shape(active.t,active.r).cells.length*5;for(const [x,y] of abs(active))burst((x+.5)*C,(y+.9)*C,poses[active.t].color,2);active=null;beep('drop');buzz(11);resolve();ui()}
function resolve(){let f=filledRows(pieces);if(f.length){guideUntil=uid+3;chain++;let {removed,kept}=removeRows(pieces,f);effectFor(removed,f);pieces=settle(kept);rows+=f.length;score+=f.length*100*chain+removed.length*15;level=1+Math.floor(rows/5);parts+=f.length;while(parts>=6){parts-=6;dolls++;score+=500;flex=Math.min(5,flex+1);pearl=Math.min(5,pearl+1);pendingAssembly=true}if(chain>1)announce('КАСКАД ×'+chain+'!');else announce(f.length===1?'✦ ЗОЛОТАЯ НИТЬ · 3 ХОДА':f.length+' РЯДА!');beep('clear');buzz(35);state='clearing';sweepTimer=red?.06:.38;ui();return}
if(pendingAssembly){pendingAssembly=false;celebrate=true;let hit=pieces.filter(p=>abs(p).some(([,y])=>y>=H-2));effectFor(hit,[H-2,H-1],'#ffe8ae');pieces=settle(pieces.filter(p=>!hit.includes(p)));beep('assembly');buzz([25,25,50]);state='clearing';announce('КУКЛА СОБРАНА +500');if(!red){for(let i=0;i<50;i++)burst(Math.random()*W*C,Math.random()*H*C,'#ffe6a5',1)}sweepTimer=red?.03:.5;ui();return}
state='play';spawn();if(celebrate&&state==='play'){celebrate=false;modal('Новая кукла собрана!', '<div class="assemblyart"><div class="orbit" aria-hidden="true"><i style="--x:-82px;--y:-50px">✦</i><i style="--x:65px;--y:-48px">✧</i><i style="--x:-90px;--y:4px">✦</i><i style="--x:72px;--y:10px">✧</i><i style="--x:-70px;--y:50px">✦</i><i style="--x:68px;--y:49px">✦</i></div><img src="'+(BONUS||ART[0])+'" alt="Готовая коллекционная кукла"></div><p style="text-align:center;color:#ffe4b6;font-size:22px;font-weight:bold">+500 очков</p><p>Два нижних ряда очищены. Получены новые заряды гибкости и жемчужины!</p>',true)}}
$('flex').onclick=()=>{if(state!=='play'||!active||!flex||active.t===8)return;record('F');let available=BokPoseReplay.flexOrder(active.t,poseRandom);for(const t of available){let q={...active,t,r:0};for(const dx of [0,-1,1,-2,2]){let p={...q,x:q.x+dx};if(fits(p,pieces)){active=p;flex--;lock=0;announce('ГИБКОСТЬ');beep('boost');ui();return}}}announce('Нет свободного места')};
$('pearl').onclick=()=>{if(state==='play'&&active&&pearl&&active.t!==8){const candidates=abs(active);let p=candidates.find(([x,y])=>fits({...active,t:8,r:0,x,y},pieces));if(!p)return;record('P');active={...active,t:8,r:0,x:p[0],y:p[1]};pearl--;lock=0;announce('ЖЕМЧУЖИНА');beep('boost');ui()}};
$('mobileFlex').onclick=()=>$('flex').click();$('mobilePearl').onclick=()=>$('pearl').click();document.querySelectorAll('[data-act]').forEach(b=>{let s=b.dataset.act,timer=null,interval=null,suppress=false;let stop=()=>{clearTimeout(timer);clearInterval(interval);timer=interval=null};b.addEventListener('pointerdown',e=>{if(e.isPrimary===false||state!=='play')return;suppress=true;act(s);if(!['left','right','down'].includes(s))return;try{b.setPointerCapture(e.pointerId)}catch{}timer=setTimeout(()=>interval=setInterval(()=>act(s),90),230)});b.addEventListener('pointerup',stop);b.addEventListener('pointercancel',()=>{stop();suppress=false});b.addEventListener('lostpointercapture',stop);window.addEventListener('blur',stop);b.addEventListener('click',e=>{if(suppress&&e.detail!==0){suppress=false;return}act(s)})});
const keys={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'rotate',ArrowDown:'down',' ':'drop'};window.addEventListener('keydown',e=>{if(e.target.matches('button,input,textarea')&&e.key===' ')return;if(e.key==='Escape'&&!$('modal').hidden){$('closeModal').click();return}if(e.key.toLowerCase()==='p'||e.key==='Escape'){if(!e.repeat)pause();return}if(keys[e.key]&&state==='play'){e.preventDefault();if(e.key===' '&&e.repeat)return;act(keys[e.key])}});
let touch=null;canvas.addEventListener('pointerdown',e=>{if(state!=='play'||e.isPrimary===false)return;touch={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now(),dx:0};try{canvas.setPointerCapture(e.pointerId)}catch{}});canvas.addEventListener('pointermove',e=>{if(!touch||touch.id!==e.pointerId)return;let step=canvas.getBoundingClientRect().width/W;let dx=Math.trunc((e.clientX-touch.x)/step);while(dx>touch.dx){act('right');touch.dx++}while(dx<touch.dx){act('left');touch.dx--}});canvas.addEventListener('pointerup',e=>{if(!touch||touch.id!==e.pointerId)return;let dy=e.clientY-touch.y,dx=e.clientX-touch.x;if(dy>40&&Math.abs(dy)>Math.abs(dx))act('drop');else if(Math.abs(dx)<12&&Math.abs(dy)<12)act('rotate');else if(dy<-40&&Math.abs(dy)>Math.abs(dx))act('rotate');touch=null});for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(touch?.id===e.pointerId)touch=null});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')pause()});
function round(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function renderPiece(p,ghost=false,alpha=1,dt=0){const s=shape(p.t,p.r),col=poses[p.t].color;let tx=p.x*C,ty=p.y*C;
 if(!ghost&&alpha===1){let pos=renderPositions.get(p.id)||{x:tx,y:ty};let a=red?1:1-Math.exp(-25*dt);pos.x+=(tx-pos.x)*a;pos.y+=(ty-pos.y)*a;renderPositions.set(p.id,pos);tx=pos.x;ty=pos.y}
 ctx.save();ctx.translate(tx,ty);ctx.globalAlpha=alpha;
 if(ghost){ctx.strokeStyle='#ffdfab';ctx.setLineDash([6,4]);ctx.lineWidth=2;for(let [x,y] of s.cells){round(x*C+3,y*C+3,C-6,C-6,8);ctx.stroke()}ctx.restore();return}
 for(let [x,y] of s.cells){let x0=x*C+2,y0=y*C+2,g=ctx.createLinearGradient(x0,y0,x0+C,y0+C);g.addColorStop(0,'#ffe9c9b8');g.addColorStop(.24,col+'cd');g.addColorStop(.58,col+'74');g.addColorStop(1,col+'42');ctx.fillStyle=g;round(x0,y0,C-4,C-4,7);ctx.fill();ctx.strokeStyle=col+'d9';ctx.lineWidth=1;ctx.stroke()}
 if(p.t===8){let r=C*.30,g=ctx.createRadialGradient(C*.38,C*.33,2,C*.5,C*.5,r);g.addColorStop(0,'#fffdfa');g.addColorStop(.2,'#fff1cb');g.addColorStop(.66,'#dbb7ae');g.addColorStop(1,'#85608f');ctx.fillStyle=g;ctx.beginPath();ctx.arc(C/2,C/2,r,0,Math.PI*2);ctx.fill();ctx.restore();return}
 let im=imgs[poses[p.t].asset];if(im?.complete&&im.naturalWidth){ctx.save();ctx.beginPath();for(const [x,y] of s.cells)ctx.rect(x*C+1,y*C+1,C-2,C-2);ctx.clip();
 const orig=shape(p.t,0);ctx.translate(s.w*C/2,s.h*C/2);ctx.rotate(p.r*Math.PI/2);let w=orig.w*C-4,h=orig.h*C-4,ratio=Math.min(w/im.naturalWidth,h/im.naturalHeight);let dw=im.naturalWidth*ratio,dh=im.naturalHeight*ratio;ctx.drawImage(im,-dw/2,-dh/2,dw,dh);ctx.restore()}
 ctx.restore()}
function draw(dt){ctx.clearRect(0,0,400,600);if(!boardPaint){let g=ctx.createLinearGradient(0,0,400,600);g.addColorStop(0,'#302344');g.addColorStop(.5,'#191729');g.addColorStop(1,'#502744');boardPaint=g}ctx.fillStyle=boardPaint;ctx.fillRect(0,0,400,600);for(let y=0;y<H;y++)for(let x=0;x<W;x++){ctx.fillStyle=(x+y)%2?'#ffffff04':'#ffffff08';round(x*C+2,y*C+2,C-4,C-4,7);ctx.fill();ctx.strokeStyle='#efc5ab2e';ctx.lineWidth=.7;ctx.stroke()}
 if(active&&state==='play'){const p=drop(active,pieces);if(p.y!==active.y)renderPiece(p,true);
  if(uid<=guideUntil){
   const key=[uid,p.x,p.y,p.r,p.t,pieces.length].join('/');
   if(key!==seamKey){seamKey=key;seams=filledRows([...pieces,p])}
  }
 }
 for(const p of pieces)renderPiece(p,false,1,dt);
 if(active&&state==='play'&&uid<=guideUntil&&seams.length){
  ctx.save();
  for(const row of seams){
   const y=row*C;
   ctx.fillStyle='#ffda752b';ctx.fillRect(0,y,W*C,C);
   ctx.fillStyle='#ffdf86';ctx.fillRect(0,y+1,W*C,3);ctx.fillRect(0,y+C-4,W*C,3);
   ctx.fillStyle='#fff9cf';for(let x=6;x<W*C;x+=16)ctx.fillRect(x,y+C/2,8,2);
  }
  ctx.restore();
 }
 if(active)renderPiece(active,false,1,dt);for(let p of fx)renderPiece(p,false,Math.max(0,p.ttl/.5));
 for(let f of flash){let a=f.ttl/.55;let gr=ctx.createLinearGradient(0,0,W*C,0);gr.addColorStop(0,'#f2bb6910');gr.addColorStop(.5,'#fff0bc');gr.addColorStop(1,'#f2bb6910');ctx.globalAlpha=a;ctx.fillStyle=gr;ctx.fillRect(0,f.y*C+3,W*C,C-6);ctx.globalAlpha=1}
 for(let p of particles){ctx.fillStyle=p.color;ctx.globalAlpha=Math.max(0,p.ttl);ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
}
function tick(now){let dt=Math.min(.045,(now-last)/1000||0);last=now;
 if(state==='play'){elapsed+=dt;acc+=dt;let delay=Math.max(.16,.93-(level-1)*.073);if(active){if(!fits({...active,y:active.y+1},pieces)){lock+=dt;if(lock>.42){record('K');place()}}else{lock=0;if(acc>=delay){acc-=delay;if(move(0,1))record('G')}}}}
 else if(state==='clearing'){sweepTimer-=dt;if(sweepTimer<=0)resolve()}
 if(state!=='paused'&&state!=='modal'){for(let p of particles){p.ttl-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=90*dt}particles=particles.filter(p=>p.ttl>0);for(let p of fx)p.ttl-=dt;fx=fx.filter(p=>p.ttl>0);for(let f of flash)f.ttl-=dt;flash=flash.filter(f=>f.ttl>0)}
 const live=new Set([...pieces,...(active?[active]:[]),...fx].map(p=>p.id));for(const id of renderPositions.keys())if(!live.has(id))renderPositions.delete(id);draw(dt);requestAnimationFrame(tick)}
if(new URLSearchParams(location.search).has('test'))window.BOK_DEBUG={snapshot:()=>({state,score,level,rows,parts,dolls,active:{...active},pieces:pieces.map(p=>({...p})),queue:[...queue],poseLog,poseSession}),act};

const api=window.Nomerok?.api,VK=window.BokVK,PENDING='bok_pose_pending_rank_v1';
let poseRandom=BokPoseReplay.rng(1),poseSession=null,poseLog='',rankBusy=false,serverReady=false,submitting=false;
function status(msg){$('rankStatus').textContent=msg}
function record(c){if(poseSession){if(poseLog.length<BokPoseReplay.MAX_LOG)poseLog+=c;else{poseSession=null;status('Партия очень длинная; продолжается как тренировка.')}}}
async function token(){try{return await Promise.race([VK?.ensureToken?.()||Promise.resolve(''),new Promise(r=>setTimeout(()=>r(''),7000))])}catch(_){return''}}
function pending(){const p=get(PENDING,null);return p&&p.id&&typeof p.log==='string'&&Date.now()-p.at<BokPoseReplay.MAX_AGE?p:null}
function formatDay(s){return String(s||'').split('-').reverse().join('.')}
function rankRow(p){let row=document.createElement('div');row.className='rank-entry';let n=document.createElement('span');n.textContent=p.rank+'.';let av=document.createElement(p.avatar&&/^https:\/\//.test(p.avatar)?'img':'span');if(av.tagName==='IMG'){av.src=p.avatar;av.alt='';av.referrerPolicy='no-referrer';av.onerror=()=>{av.removeAttribute('src')}}else{av.className='ava';av.textContent='✦'}let name=document.createElement('strong');name.textContent=p.name;let val=document.createElement('b');val.textContent=Number(p.score).toLocaleString('ru');row.append(n,av,name,val);return row}
async function refreshRank(){try{
 if(!api)throw Error('Нет соединения');const r=await api.post('posePublic',{});if(!r?.ok||!r.enabled)throw Error('Турнир ещё не опубликован');
 serverReady=true;$('rankDay').textContent='Неделя с '+formatDay(r.day)+' · МСК';$('rankLeaders').replaceChildren();
 if(!(r.leaders||[]).length)$('rankLeaders').textContent='Будьте первой в рейтинге!';
 (r.leaders||[]).slice(0,30).forEach(p=>$('rankLeaders').append(rankRow(p)));
 $('rankWinner').textContent=r.previousWinner?'👑 Прошлая неделя · '+r.previousWinner.name+' · '+Number(r.previousWinner.score).toLocaleString('ru')+' очков · '+(r.previousWinner.status==='ISSUED'?'бонус разыгран':'приз фиксируется'):'✦ За первое место недели колесо автоматически ускорит отправку на 1, 3, 5 или 7 дней.';
 $('rankHistory').replaceChildren();if(!(r.winners||[]).length)$('rankHistory').textContent='Пока нет зафиксированных победителей.';
 (r.winners||[]).forEach(p=>{let d=document.createElement('div');d.className='day-record';d.textContent=formatDay(p.day)+' · '+p.name+' · '+Number(p.score).toLocaleString('ru')+' · '+(p.status==='ISSUED'?(p.day<'2026-12-21'?'✓ вращение начислено':'✓ бонус разыгран'):'ожидает начисления');$('rankHistory').append(d)});
 if(state==='ready'&&!pending())status(r.autoAward?'Турнир активен · вход VK ID для участия':'Первый рейтинговый запуск проверит автоматическую выдачу призов.');
 }catch(e){serverReady=false;$('rankLeaders').textContent='Рейтинг пока не опубликован. Тренировка доступна.';if(state==='ready'&&!pending())status('Тренировка · сервер рейтинга пока недоступен.');}}
async function start(){
 if(rankBusy||submitting||state==='play'||state==='clearing'||state==='modal')return;
 if(pending()){if(!confirm('Предыдущий результат ещё не отправлен. Начать новую партию без него?'))return;save(PENDING,null);$('rankRetry').hidden=true;}
 rankBusy=true;state='loading';$('start').disabled=true;$('restart').disabled=true;status('Проверяем VK ID и игровой сервер…');ui();
 let sess=null,seed=(Math.random()*4294967294+1)>>>0;
 try{if(api&&VK?.profile?.()){const t=await token();if(t){const r=await api.post('poseStart',{vkAccessToken:t});if(r?.ok&&r.id&&r.seed&&r.engineVersion===1){sess={id:r.id,seed:r.seed};seed=r.seed}else status('Тренировка: '+(r?.error?.message||'турнир ещё не доступен'));}}}
 catch(_){status('Тренировка: сервер не ответил.');}
 finally{rankBusy=false;$('start').disabled=false;$('restart').disabled=false;}
 $('rankMode').textContent=sess?'🏆 Рейтинг недели':'Тренировка';status(sess?'Рейтинговая партия · результат подтвердит сервер':'Тренировка · очки не влияют на рейтинг');
 begin(seed,sess);
}
async function submit(data){if(submitting)return;submitting=true;$('rankRetry').disabled=true;try{
 const t=await token();if(!t)throw Error('Войдите через VK ID');
 const r=await api.post('poseFinish',{id:data.id,log:data.log,vkAccessToken:t});
 if(!r?.ok)throw Error(r?.error?.message||'Сервер не подтвердил результат');
 save(PENDING,null);$('rankRetry').hidden=true;status('🏆 '+Number(r.score).toLocaleString('ru')+' очков подтверждено · '+formatDay(r.day));refreshRank();
 }catch(e){status('Результат сохранён на устройстве. '+e.message);$('rankRetry').hidden=false;}
 finally{submitting=false;$('rankRetry').disabled=false;}}
function finishRank(){if(!poseSession||!poseLog)return;const data={id:poseSession.id,log:poseLog,at:Date.now()};save(PENDING,data);poseSession=null;status('Сервер проверяет партию…');submit(data)}
function authUI(){const profile=VK?.profile?.();$('rankLogin').textContent=profile?'Обновить VK ID':'Войти VK ID';$('rankLogin').hidden=!!(profile&&VK?.token?.());if(!profile)$('rankMode').textContent='Тренировка'}
$('rankLogin').onclick=()=>{if(!VK?.mount){status('Сервис VK ID недоступен. Войдите через кабинет.');return;}$('rankAuth').hidden=false;VK.mount($('rankAuth'),()=>{$('rankAuth').hidden=true;authUI();refreshRank()},e=>{$('rankAuth').hidden=true;status(e?.message||'Не удалось войти')})};
$('rankRefresh').onclick=refreshRank;$('rankRetry').onclick=()=>{const p=pending();if(p)submit(p);else{$('rankRetry').hidden=true;status('Срок сохранённой партии истёк.')}};
authUI();refreshRank();if(pending()){$('rankRetry').hidden=false;status('Есть сохранённый результат. Повторите отправку.')}
ui();requestAnimationFrame(tick);


})();



