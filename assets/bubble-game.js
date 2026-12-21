(function(){
'use strict';
const E=window.BokBubbleEngine,api=window.Nomerok.api,VK=window.BokVK,Feel=window.BokBubbleFeel;
const $=id=>document.getElementById(id);
const canvas=$('pearl-board'),ctx=canvas.getContext('2d');
const WORLDS=[
 {name:'Лунная лагуна',emoji:'🌙',sky:'#322c70',mid:'#14214c',deep:'#20123b',aura:'#8cd8ff',colors:['','#ff77b8','#8be5ff','#ffe39a','#ba9bff','#75f2cf','#ff8b86','#eee3ff']},
 {name:'Коралловый сад',emoji:'🪸',sky:'#803a79',mid:'#3c2358',deep:'#211b49',aura:'#ffb3be',colors:['','#ff729f','#ffce92','#91f3db','#a9a8ff','#fff09f','#fb91eb','#91dbff']},
 {name:'Северное сияние',emoji:'✨',sky:'#134c65',mid:'#113747',deep:'#101d4b',aura:'#6bffcc',colors:['','#99f7c8','#74d9ff','#f1c7ff','#f9eaa3','#ec88c7','#8d9dff','#ffad85']},
 {name:'Золотое созвездие',emoji:'🌟',sky:'#5e3e61',mid:'#352d50',deep:'#171633',aura:'#ffe0a0',colors:['','#ffd37c','#ffa3ba','#acd9ff','#b9f0c0','#e9b0ff','#f7c195','#9ef2f0']},
 {name:'Аметистовые сны',emoji:'💜',sky:'#683c8b',mid:'#372565',deep:'#25153f',aura:'#ddaaff',colors:['','#e7adff','#9ad9ff','#fcb6e0','#ffe4ab','#a2f4d8','#b5b1ff','#ffa8a4']},
 {name:'Жемчужная галактика',emoji:'🪐',sky:'#243b74',mid:'#241e52',deep:'#0d1936',aura:'#a2a7ff',colors:['','#ff9ecf','#b7b1ff','#84edff','#ffe2a1','#78dfb4','#ffab95','#f6c8ff']}
];
const V5_COLORS=['','#ff2788','#00d9f9','#ffc928','#8153ff','#00dc91','#ff7430','#ebefff','#ffd447'];
const colors=WORLDS[0].colors.slice();
let worldIndex=0,sceneTransition=null;
function worldFor(scene){return WORLDS[(Math.max(1,scene)-1)%WORLDS.length];}
function setWorld(scene){
 const index=(Math.max(1,scene)-1)%WORLDS.length;
 if(index===worldIndex)return;
 worldIndex=index;
 colors.splice(0,colors.length,...(state?.v5?V5_COLORS:WORLDS[index].colors));
 pearlTextures.length=0;
 document.documentElement.style.setProperty('--bp-world-a',WORLDS[index].sky);
 document.documentElement.style.setProperty('--bp-world-b',WORLDS[index].deep);
}
const UI={score:$('bp-score'),level:$('bp-level'),shots:$('bp-shots'),combo:$('bp-combo'),
 msg:$('bp-message'),status:$('bp-status'),next:$('bp-next'),board:$('bp-leaders'),
 week:$('bp-week'),player:$('bp-player'),auth:$('bp-auth'),login:$('bp-login'),
 start:$('bp-start'),end:$('bp-end'),result:$('bp-result'),label:$('bp-aim-label')};
let state=null,session=null,angles=[],aim=0,anim=null,burst=[],busy=false,raf=0,lastFrame=0;
let pointerDown=false,leaders=[],me=null,gameFinished=false,serverReady=null,ghost=null;
const W=460,H=610,UNIT=45,OX=28,OY=40;
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const flash=$('bp-combo-flash'),launch=$('bp-launch'),intro=$('bp-intro');
let rings=[],glints=[],shake=0,impact=null,scoreFloats=[],levelBannerUntil=0,levelBannerText='',deathSplashUntil=0;
function P(x,y){return state?.v5?{x:33+x*37,y:36+y*37}:{x:OX+x*UNIT,y:OY+y*UNIT};}
function ballRadius(){return state?.v5?17.7:21;}
function arenaWidth(){return state?.width||E.W;}
function arenaHeight(){return state?.height||E.H;}
function shooterPos(){return P(state?.v5?5.25:4.25,arenaHeight()*.866+1.1);}
let sight=0,forecast=[],previewAngle=null,previewState=null,previewShots=-1;
function refreshGhost(){
 if(previewState===state&&previewAngle===aim&&previewShots===state?.shots)return;
 previewState=state;previewAngle=aim;previewShots=state?.shots;forecast=[];
 ghost=state?.v5&&!state.over?E.preview(state,aim):null;
 if(ghost&&sight&&ghost.cell>=0){
  const sim=E.shot({...state,cells:state.cells.slice()},aim);
  if(sim.ok)forecast=sim.removed.concat(sim.fallen).filter(i=>i!==ghost.cell&&state.cells[i]).map(i=>{
   const pos=E.position(Math.floor(i/arenaWidth()),i%arenaWidth());
   return P(pos.x,pos.y);
  });
 }
}
function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
function tint(hex,alpha){return hex+Math.floor(alpha*255).toString(16).padStart(2,'0');}
function circle(x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
// Rasterize one high-resolution jewel per color. Reuse cached textures
// across frames instead of allocating ~100 gradients at 60 FPS on phones.
const pearlTextures=[];
function textureFor(color){
 if(pearlTextures[color])return pearlTextures[color];
 const surface=document.createElement('canvas'),size=104,r=43,x=52,y=52;
 surface.width=surface.height=size;
 const g=surface.getContext('2d');
 const radial=g.createRadialGradient(x-r*.35,y-r*.45,r*.1,x,y,r*1.15);
 radial.addColorStop(0,'#fff');radial.addColorStop(.18,colors[color]);
 radial.addColorStop(.72,colors[color]);radial.addColorStop(1,'#513b77');
 g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=radial;g.fill();
 const rim=g.createLinearGradient(x-r,y-r,x+r,y+r);
 rim.addColorStop(0,'#ffffffdd');rim.addColorStop(.5,'#ffffff08');rim.addColorStop(1,'#ffffff88');
 g.strokeStyle=rim;g.lineWidth=3;g.stroke();
 g.beginPath();g.arc(x+r*.38,y+r*.31,r*.14,0,Math.PI*2);
 g.fillStyle='rgba(255,255,255,.24)';g.fill();
 g.beginPath();g.arc(x-r*.35,y-r*.4,r*.19,0,Math.PI*2);
 g.fillStyle='rgba(255,255,255,.85)';g.fill();
 if(state?.v5){
  // Bake high-contrast symbols into cached textures, not 150+ text draws
  // on every animation frame (important for older iPhones).
  g.beginPath();g.arc(x,y,r*.89,0,Math.PI*2);
  g.strokeStyle=color===8?'#fff5b8':'#0d153a';g.lineWidth=color===8?6:5;g.stroke();
  g.textAlign='center';g.textBaseline='middle';
  if(color===8){g.shadowColor='#ffe65d';g.shadowBlur=22;
   g.fillStyle='#fff9d6';g.font='900 47px sans-serif';g.fillText('✦',x,y+2);}
  else{const glyphs=['','◆','●','✦','▲','✿','■','✧'];
   g.fillStyle=color===7?'#252748':'#fff';g.font='900 33px sans-serif';
   g.fillText(glyphs[color]||'',x,y+2);}
 }
 g.beginPath();g.arc(x,y,r*.76,3.55,4.95);g.lineWidth=4;g.strokeStyle='#ffffffb0';g.stroke();
 g.beginPath();g.arc(x,y,r*.74,.3,1.35);g.lineWidth=3;g.strokeStyle='#fff9c785';g.stroke();
 pearlTextures[color]=surface;return surface;
}
function pearl(x,y,color,r=20,alpha=1){
 if(color<=0)return;
 ctx.save();ctx.globalAlpha=alpha;
 const width=r*2.42;
 ctx.drawImage(textureFor(color),x-width/2,y-width/2,width,width);

 ctx.restore();
}
let backdrop;
function draw(ts){
 if(!canvas.isConnected)return;
 if(ts-lastFrame<(lowMotion?32:15)){raf=requestAnimationFrame(draw);return;}
 lastFrame=ts;ctx.clearRect(0,0,W,H);
 ctx.save();if(shake>0&&!lowMotion){ctx.translate(Math.sin(ts*.17)*shake,Math.cos(ts*.13)*shake*.6);shake*=.76;if(shake<.15)shake=0;}
 if(sceneTransition&&!sceneTransition.switched&&ts-sceneTransition.start>=sceneTransition.duration*.50){
  sceneTransition.switched=true;setWorld(sceneTransition.to);
 }
 const theme=WORLDS[worldIndex];
 if(backdrop?.theme!==theme){
 const glow=ctx.createRadialGradient(W*.50,H*.24,10,W*.50,H*.24,H*.80);
 glow.addColorStop(0,theme.aura+'44');glow.addColorStop(1,theme.deep+'00');
 const bg=ctx.createLinearGradient(0,0,0,H);
 bg.addColorStop(0,theme.sky);bg.addColorStop(.6,theme.mid);bg.addColorStop(1,theme.deep);
 backdrop={theme,bg,glow};}
 ctx.fillStyle=backdrop.bg;ctx.fillRect(0,0,W,H);ctx.fillStyle=backdrop.glow;ctx.fillRect(0,0,W,H);
 if(!lowMotion){
  ctx.save();
  for(let i=0;i<16;i++){
   const x=(i*137+21*Math.sin(ts*.0009+i)+W)%W,y=H-(i*83+ts*(.015+.006*(i%4)))%H,r=3+i%8;
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle='#bbfaff38';ctx.lineWidth=1.3;ctx.stroke();
   circle(x-r*.4,y-r*.45,1.5,'#fffada80');
  }
  ctx.restore();
  ctx.save();ctx.globalAlpha=.11;ctx.strokeStyle=theme.aura;ctx.lineWidth=20;
  for(let j=0;j<3;j++){ctx.beginPath();for(let x=0;x<=W;x+=17){
   const y=130+j*130+Math.sin(x/70+ts/2400+j)*25;
   if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }ctx.stroke();}ctx.restore();
 }
 for(let i=0;i<50;i++){
  const x=(i*113+17)%W,y=(i*139+31)%H;
  circle(x,y,((i%3)+1)*.45,'rgba(255,255,255,'+(0.12+0.15*Math.sin(ts/1300+i))+')');
 }
 ctx.strokeStyle='rgba(197,151,244,.14)';ctx.lineWidth=1;
 for(let k=0;k<arenaHeight();k++){const y=P(0,k*.866).y;ctx.beginPath();ctx.moveTo(19,y);ctx.lineTo(W-19,y);ctx.stroke();}
 if(state){
  const sceneT=sceneTransition?clamp((ts-sceneTransition.start)/sceneTransition.duration,0,1):0;
  const cells=anim?anim.before:sceneTransition&&sceneT<.5?sceneTransition.before:impact?impact.cells:state.cells;
  const impactT=impact?clamp((ts-impact.start)/impact.duration,0,1):0;
  for(let r=0;r<arenaHeight();r++)for(let c=0;c<arenaWidth();c++){
   const i=r*arenaWidth()+c,value=cells[i];if(!value)continue;
   const p=E.position(r,c),q=P(p.x,p.y);
   if(impact&&impact.removed.has(i)){
    const scale=Math.max(0,1-impactT*1.75),lift=Math.sin(impactT*Math.PI)*7;
    if(scale>0){pearl(q.x,q.y-lift,value,ballRadius()*scale,1-impactT*.65);
     if(state.v5){
      const flame=Math.sin(Math.min(1,impactT*1.7)*Math.PI);
      ctx.save();ctx.globalAlpha=(1-impactT)*.78;ctx.shadowColor='#ff6a1a';ctx.shadowBlur=22;
      circle(q.x,q.y-12*flame,Math.max(1,ballRadius()*(1-impactT)*.85),'#ffb229');
      circle(q.x,q.y-13*flame,Math.max(.5,ballRadius()*(1-impactT)*.44),'#fff4bf');ctx.restore();
     }
    }
   }else if(impact&&impact.fallen.has(i)){
    const fall=impactT*impactT*(H+90),alpha=1-impactT;
    if(alpha>0)pearl(q.x+Math.sin(impactT*5+i)*impactT*8,q.y+fall,value,ballRadius(),alpha);
   }else pearl(q.x,q.y,value,ballRadius());
  }
  const shooter=shooterPos();
  // Guide mirrors the start direction; full trajectory resolves on release.
  if(!anim&&!impact&&!sceneTransition&&!gameFinished){
   const rad=aim*Math.PI/180,dx=Math.sin(rad),dy=-Math.cos(rad);
   if(precision){
    ctx.save();ctx.fillStyle='#231638ed';ctx.fillRect(114,4,232,32);ctx.font='bold 17px sans-serif';ctx.fillStyle='#ffe1a3';ctx.textAlign='center';ctx.fillText('◎ Точный прицел  '+aim+'°',230,26);ctx.restore();
   }
   ctx.setLineDash([5,10]);ctx.lineWidth=3;ctx.strokeStyle=precision?'#ffde82':'rgba(245,231,255,.64)';
   ctx.beginPath();ctx.moveTo(shooter.x,shooter.y);
   if(state.v5&&ghost){ghost.path.forEach((v,i)=>{const q=P(v.x,v.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});}
   else ctx.lineTo(shooter.x+dx*170,shooter.y+dy*170);
   ctx.stroke();ctx.setLineDash([]);
   if(state.v5&&ghost&&ghost.cell>=0){
    if(forecast.length){
     ctx.save();ctx.strokeStyle='#ffec9a';ctx.lineWidth=2.5;
     for(const pt of forecast){
      ctx.beginPath();ctx.arc(pt.x,pt.y,15,0,Math.PI*2);ctx.stroke();
      circle(pt.x,pt.y,5,'#35203b');circle(pt.x,pt.y,3,'#fff5b4');
     }
     ctx.restore();
    }
    const c=ghost.cell%arenaWidth(),r=Math.floor(ghost.cell/arenaWidth()),pt=E.position(r,c),q=P(pt.x,pt.y);
    ctx.save();ctx.shadowColor='#fff5a9';ctx.shadowBlur=12;ctx.strokeStyle='#fff6b8';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(q.x,q.y,ballRadius()+3,0,Math.PI*2);ctx.stroke();ctx.restore();
   }
   for(let n=1;n<=5;n++)circle(shooter.x+dx*n*30,shooter.y+dy*n*30,3,'rgba(255,244,255,'+(1-n*.16)+')');
  }
  const displayed=anim?anim.color:state.next;
  if(anim){
   const dur=lowMotion?220:450,p=clamp((ts-anim.start)/dur,0,1),path=anim.path;
   const at=p*(path.length-1),i=Math.floor(at),a=path[i],b=path[Math.min(i+1,path.length-1)];
   if(a&&b){const x=a.x+(b.x-a.x)*(at-i),y=a.y+(b.y-a.y)*(at-i),q=P(x,y);
    if(!lowMotion)for(let k=1;k<=8;k++){
     const v=path[Math.max(0,i-k*2)],pt=P(v.x,v.y);
     circle(pt.x,pt.y,10-k,tint(colors[displayed],.48-k*.05));
    }
    pearl(q.x,q.y,displayed,ballRadius());}
   if(p>=1){const completed=anim;anim=null;
    if(completed.result.sceneUp){
     sceneTransition={start:ts,duration:lowMotion?580:1550,from:completed.result.scene-1,
       to:completed.result.scene,before:completed.before.slice(),switched:false};
     impact=null;
    }else if(completed.result.removed.length||completed.result.fallen.length){
     const cells=completed.before.slice();cells[completed.result.cell]=completed.color;
     impact={start:ts,duration:lowMotion?180:610,cells:cells,
       removed:new Set(completed.result.removed),fallen:new Set(completed.result.fallen),chain:completed.result.chain||[]};
    }
    showImpact(completed.result,completed.color);
    sync();if(state.over&&!impact&&!sceneTransition)finish();}
  }else if(!gameFinished)pearl(shooter.x,shooter.y,displayed,ballRadius()+1+Math.sin(ts/220)*.75);
  // Soft launcher halo.
  ctx.beginPath();ctx.arc(shooter.x,shooter.y,ballRadius()+10,0,2*Math.PI);
  ctx.lineWidth=2;ctx.strokeStyle='#b18af5';ctx.stroke();
 }
 if(impact&&ts-impact.start>=impact.duration){impact=null;sync();if(state&&state.over&&!gameFinished)finish();}
 if(sceneTransition&&ts-sceneTransition.start>=sceneTransition.duration){setWorld(sceneTransition.to);sceneTransition=null;sync();}
 rings=rings.filter(r=>ts-r.time<830);
 rings.forEach(r=>{const t=clamp((ts-r.time)/830,0,1);ctx.beginPath();ctx.arc(r.x,r.y,6+t*r.radius,0,Math.PI*2);ctx.strokeStyle='rgba(255,224,184,'+(1-t)*.85+')';ctx.lineWidth=4*(1-t)+.2;ctx.stroke();
  if(t<.65){const halo=ctx.createRadialGradient(r.x,r.y,1,r.x,r.y,14+t*r.radius);halo.addColorStop(0,'rgba(255,249,222,'+(.29*(1-t))+')');halo.addColorStop(1,'rgba(255,179,238,0)');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(r.x,r.y,14+t*r.radius,0,Math.PI*2);ctx.fill();}});
 burst=burst.filter(b=>ts-b.time<1100);
 burst.forEach(b=>{
  let t=clamp((ts-b.time)/1100,0,1);const x=b.x+b.vx*t*125,free=b.y+b.vy*t*125+210*t*t,y=free>H-6?H-6-(free-H+6)*.43:free;
  const opacity=1-t;circle(x,y,Math.max(.1,b.size*(1-t)),tint(colors[b.color],opacity));
  if(b.size>3){circle(x-1,y-1,Math.max(.1,b.size*.25*(1-t)),'rgba(255,255,255,'+opacity+')');
   ctx.strokeStyle='rgba(255,250,228,'+(opacity*.7)+')';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-b.vx*6,y-b.vy*6);ctx.lineTo(x,y);ctx.stroke();}
 });
 scoreFloats=scoreFloats.filter(f=>ts-f.time<1400);
 scoreFloats.forEach(f=>{const t=clamp((ts-f.time)/1400,0,1);ctx.save();ctx.globalAlpha=1-t;
  ctx.font='900 '+Math.round(24+10*Math.sin(t*Math.PI))+'px Manrope, sans-serif';ctx.textAlign='center';
  ctx.shadowColor='#ffc4f7';ctx.shadowBlur=18;ctx.fillStyle='#fff0bb';ctx.fillText(f.text,f.x,f.y-t*95);ctx.restore();});
 if(sceneTransition){
  const t=clamp((ts-sceneTransition.start)/sceneTransition.duration,0,1);
  const veil=Math.pow(Math.max(0,1-Math.abs(t-.50)*2),.75);
  ctx.save();ctx.fillStyle='rgba(16,11,44,'+(.86*veil)+')';ctx.fillRect(0,0,W,H);
  if(!lowMotion){
   for(let n=0;n<4;n++){
    const rad=30+Math.max(0,t)*W*(.6+n*.20);
    ctx.beginPath();ctx.arc(W/2,H*.43,rad,0,Math.PI*2);
    ctx.lineWidth=Math.max(.3,3-n*.55);ctx.strokeStyle='rgba(255,234,188,'+(.55*(1-Math.abs(t-.5)*1.6))+')';ctx.stroke();
   }
  }
  const alpha=Math.min(1,t*5,(1-t)*5);ctx.globalAlpha=Math.max(0,alpha);
  ctx.textAlign='center';ctx.shadowColor='#ffe7ce';ctx.shadowBlur=28;
  ctx.fillStyle='#fff5dc';ctx.font='900 42px Manrope,sans-serif';
  ctx.fillText('МИР '+sceneTransition.to,W/2,H*.40);
  ctx.font='800 19px Manrope,sans-serif';ctx.fillStyle='#ffcaef';
  ctx.fillText(worldFor(sceneTransition.to).emoji+' '+worldFor(sceneTransition.to).name,W/2,H*.48);
  ctx.font='600 13px Manrope,sans-serif';ctx.fillStyle='#e0d8f8';
  ctx.fillText('+'+(300*sceneTransition.to)+' очков · НОВЫЕ ЖЕМЧУЖИНЫ',W/2,H*.55);
  ctx.restore();
 }
 if(ts<deathSplashUntil&&!sceneTransition){
  const t=Math.max(0,(deathSplashUntil-ts)/1700);
  ctx.save();ctx.globalAlpha=Math.min(.92,t*4);
  ctx.fillStyle='rgba(32,16,57,.87)';ctx.fillRect(30,H*.32,W-60,160);
  ctx.textAlign='center';ctx.shadowColor='#ff8ccc';ctx.shadowBlur=28;
  ctx.fillStyle='#ffe0f0';ctx.font='900 30px Manrope,sans-serif';ctx.fillText('💔 ИГРА ОКОНЧЕНА',W/2,H*.40);
  ctx.font='800 21px Manrope,sans-serif';ctx.fillStyle='#ffedb8';ctx.fillText('✦ '+(state?.score||0).toLocaleString('ru-RU')+' очков',W/2,H*.46);
  ctx.font='600 13px Manrope,sans-serif';ctx.shadowBlur=0;ctx.fillStyle='#ede1ff';
  ctx.fillText('Откройте ещё больше миров!',W/2,H*.52);ctx.restore();
 }
 if(ts<levelBannerUntil&&!sceneTransition){const t=clamp((levelBannerUntil-ts)/1600,0,1);ctx.save();ctx.globalAlpha=Math.min(1,t*4);
  ctx.fillStyle='rgba(28,17,57,.82)';ctx.fillRect(25,H*.38,W-50,120);
  ctx.textAlign='center';ctx.shadowColor='#ffc8f0';ctx.shadowBlur=25;
  ctx.font='900 29px Manrope,sans-serif';ctx.fillStyle='#ffe7a8';ctx.fillText(levelBannerText,W/2,H*.38+49);
  ctx.font='600 14px Manrope,sans-serif';ctx.shadowBlur=0;ctx.fillStyle='#fae4ff';ctx.fillText('СЛОЖНОСТЬ РАСТЁТ ✦',W/2,H*.38+79);ctx.restore();}
 ctx.restore();raf=requestAnimationFrame(draw);
}
function sync(){
 if(!state)return;
 UI.score.textContent=state.score.toLocaleString('ru-RU');
 UI.level.textContent=state.level;UI.shots.textContent=state.v4?state.sceneShots+'/'+E.SCENE_LENGTH:state.shots+'/'+E.MAX;
 const shotLabel=document.querySelector('.bp-stat:has(#bp-shots) span');
 if(shotLabel)shotLabel.textContent=state.v4?'ЖЕМЧУЖИНЫ МИРА':'ВЫСТРЕЛЫ · СТАРЫЕ ПРАВИЛА';
 const worldLabel=$('bp-world'),sceneProgress=$('bp-scene-progress');
 if(worldLabel)worldLabel.textContent=worldFor(state.scene||1).emoji+' МИР '+(state.scene||1)+' · '+worldFor(state.scene||1).name;
 if(sceneProgress)sceneProgress.style.width=(state.v4?(state.sceneShots/E.SCENE_LENGTH)*100:0)+'%';
 const progress=$('bp-level-progress'),challenge=$('bp-challenge');
 if(progress)progress.style.width=(state.v3?((state.shots%8)/8)*100:0)+'%';
 if(challenge)challenge.textContent=state.v4?'✦ '+(E.SCENE_LENGTH-state.sceneShots)+' жемчужин до нового мира · всего выстрелов: '+state.shots+' · спуск каждые '+E.cadence(state):state.v3?'✦ До следующего уровня: '+(8-state.shots%8)+' выстр. · спуск каждые '+E.cadence(state):'✦ Следующий уровень после очистки поля';
 UI.combo.textContent=state.combo>1?'×'+state.combo:'—';
 const boosts=$('bp-active-boosts');
 if(boosts)boosts.textContent=state.v2?(state.bombs?'💥 Взрывной выстрел ×'+state.bombs+' · ':'')+(state.freeze?'❄️ Защита от спуска ×'+state.freeze:'')||'✦ Соберите 5+ жемчужин для бонуса':'Обычные правила · рейтинговые бустеры ожидают обновления GAS';
 UI.next.style.background=colors[state.next]||'#fff';
 UI.start.disabled=!!state&&!gameFinished;
 launch.hidden=!!state&&!gameFinished;
 intro.hidden=!!state;
 UI.end.disabled=!state||busy||!!anim||!!impact||!!sceneTransition||(gameFinished&&UI.result.dataset.retry!=='1');
 UI.status.textContent=gameFinished?'Партия завершена':session&&session.ranked?'🏆 Рейтинговая партия':'✨ Тренировочная партия';
}
function message(v,type){UI.msg.textContent=v;UI.msg.dataset.type=type||'';}
let precision=null,focusTimer;
function releaseAim(){clearTimeout(focusTimer);precision=null;pointerDown=false;}
function angleFromPoint(evt){
 const rect=canvas.getBoundingClientRect(),x=(evt.clientX-rect.left)/rect.width*W,
 y=(evt.clientY-rect.top)/rect.height*H,origin=shooterPos();
 const degrees=Math.atan2(x-origin.x,origin.y-y)*180/Math.PI;
 const raw=clamp(degrees,-75,75);
 return clamp(Math.round(precision?precision.anchor+(raw-precision.anchor)*.35:raw),-75,75);
}
// iPhone Safari / VK browser: long-press must aim, not select text or
// trigger the native Copy / Find / Translate popup.
const cancelNativeGesture=e=>{if(e.cancelable)e.preventDefault();};
const gameSurface=canvas.parentElement;
for(const el of [canvas,gameSurface]){
 el.addEventListener('contextmenu',cancelNativeGesture);
 el.addEventListener('selectstart',cancelNativeGesture);
 el.addEventListener('dragstart',cancelNativeGesture);
}
// Non-passive listeners are intentional: iOS may recognize long-press
// selection even if touch-action:none is applied to a canvas.
canvas.addEventListener('touchstart',cancelNativeGesture,{passive:false});
canvas.addEventListener('touchmove',cancelNativeGesture,{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'||e.pointerType==='pen')cancelNativeGesture(e);
 if(e.isPrimary===false)return;
 Feel?.unlock();
 releaseAim();pointerDown=true;
 if(e.pointerType==='touch'||e.pointerType==='pen')focusTimer=setTimeout(()=>{
  if(pointerDown){precision={anchor:aim};UI.label.textContent='◎ '+aim+'°';}
 },550);
 aim=angleFromPoint(e);refreshGhost();
 try{canvas.setPointerCapture(e.pointerId);}catch(_){}
});
canvas.addEventListener('pointermove',e=>{
 if(pointerDown&&e.isPrimary!==false){
  cancelNativeGesture(e);aim=angleFromPoint(e);refreshGhost();UI.label.textContent=(precision?'◎ ':'')+aim+'°';
 }
});
canvas.addEventListener('pointerup',e=>{
 if(!pointerDown||e.isPrimary===false)return;
 cancelNativeGesture(e);aim=angleFromPoint(e);releaseAim();refreshGhost();
 if(state&&!state.over&&!anim&&!impact&&!sceneTransition&&!busy){Feel?.haptic('shot',true);}
 fire();
});
canvas.addEventListener('pointercancel',releaseAim);
canvas.addEventListener('lostpointercapture',releaseAim);
canvas.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();aim=clamp(aim+(e.key==='ArrowLeft'?-5:5),-75,75);refreshGhost();UI.label.textContent=(precision?'◎ ':'')+aim+'°';}
 if(e.key===' '||e.key==='Enter'){e.preventDefault();fire();}});
function fire(){
 if(!state||state.over||anim||impact||sceneTransition||gameFinished||busy)return;
 const before=state.cells.slice(),color=state.next,result=E.shot(state,aim);
 if(!result.ok){message(result.error,'error');return;}
 sight=state.v5&&result.removed.length+result.fallen.length>=5?3:Math.max(0,sight-1);
 angles.push(aim);
 refreshGhost();
 Feel?.play('shot');
 if(session){try{localStorage.setItem('bok_bubble_'+session.id,JSON.stringify(angles));}catch(_){}}
 anim={start:performance.now(),path:result.path,before:before,color:color,result:result};
 message(sight?'✦ Жемчужный взгляд · осталось выстрелов: '+sight:result.chain?.length?'🔥 Супер-жемчужина! Цепная реакция!':result.removed.length?'✨ Попадание!':'Ловите следующую жемчужину');
 sync();
}
function showImpact(result,color){
 if(result.removed.length){
  const count=result.removed.length+result.fallen.length;
  Feel?.feedback(result.chain?.length||result.bombUsed||count>=10?'bonus':count>=5?'combo':'pop',{haptic:count>=5?'combo':'tap'});
 }
 if(result.sceneUp)Feel?.feedback('world',{haptic:'world'});
 else if(result.levelUp)Feel?.feedback('level',{haptic:'tap'});
 if(result.over&&state?.v4){Feel?.feedback('defeat',{haptic:'tap'});}
 if(result.over&&state?.v4){deathSplashUntil=performance.now()+(lowMotion?700:1700);if(!lowMotion)shake=12;}
 if(result.levelUp&&!result.sceneUp){levelBannerText='УРОВЕНЬ '+result.level;levelBannerUntil=performance.now()+(lowMotion?550:1600);
  message('✨ Новый уровень '+result.level+'! Поле становится сложнее.','success');}
 if(result.removed.length){
  const cleared=result.removed.length+result.fallen.length;
  if(cleared>=5||result.bombUsed||result.chain?.length){
   const name=result.chain?.length>1?'🔥 ЦЕПНАЯ РЕАКЦИЯ!':result.chain?.length?'🌟 СУПЕР-ЖЕМЧУЖИНА!':result.bombUsed?'💥 БОМБА!':result.boost==='royal-cascade'?'💎 КОРОЛЕВСКИЙ КАСКАД!':result.boost==='super-combo'?'⚡ СУПЕРКОМБО!':'✦ ЖЕМЧУЖНЫЙ ВЗРЫВ!';
   flash.textContent=name+' · '+cleared+' жемчужин';flash.style.animation='none';void flash.offsetWidth;flash.style.animation='';
   if(!lowMotion)shake=Math.min(11,cleared*1.1);
  }
  message('✨ '+(result.combo>1?'КОМБО ×'+result.combo+' · ':'')+'+'+result.gain+' очков!','success');
  if(result.gain>0)scoreFloats.push({x:W/2,y:H*.40,text:'+'+result.gain,time:performance.now()});
  result.removed.concat(result.fallen).forEach((i,k)=>{
   const p=E.position(Math.floor(i/arenaWidth()),i%arenaWidth()),q=P(p.x,p.y);
   if(!lowMotion&&k%2===0)rings.push({x:q.x,y:q.y,radius:Math.min(85,37+cleared*4),time:performance.now()});
   for(let n=0;n<(lowMotion?2:9);n++)burst.push({x:q.x,y:q.y,vx:Math.cos(k+n*2.399)*(0.6+n*.23),
     vy:Math.sin(k+n*2.399)*(.6+n*.17)-.8,color:color,size:2+n%5,time:performance.now()});
   if(burst.length>260)burst.splice(0,burst.length-260);
  });
 }else if(!result.sceneUp)message('Попробуйте соединить 3 одинаковых жемчужины');
 if(result.sceneUp){
  message('✨ Открыт мир '+result.scene+' — '+worldFor(result.scene).name+'! +'+(300*result.scene)+' очков','success');
  flash.textContent='🌟 НОВЫЙ МИР '+result.scene;flash.style.animation='none';void flash.offsetWidth;flash.style.animation='';
  if(!lowMotion)shake=8;
 }
 if(sight&&!state.over)message('✦ Жемчужный взгляд · выстрелов: '+sight+' · ищите золотые кольца','success');
 sync();
}
async function loggedToken(){return VK&&VK.ensureToken?await VK.ensureToken():'';}
async function start(){
 Feel?.unlock();Feel?.play('ui');
 if(busy)return;busy=true;UI.start.disabled=true;UI.result.hidden=true;
 UI.result.dataset.retry='';UI.end.textContent='Выйти';angles=[];aim=0;
 sight=0;previewState=null;session=null;gameFinished=false;impact=null;sceneTransition=null;setWorld(1);burst=[];rings=[];ghost=null;scoreFloats=[];levelBannerUntil=0;deathSplashUntil=0;message('Создаём новую партию…');
 try{
  const token=await loggedToken();
  if(token){
   const r=await api.post('bubbleStart',{vkAccessToken:token});
   if(r&&r.ok){session=r.ranked&&r.id?{id:r.id,ranked:true}:null;const version=r.engineVersion===5?5:r.engineVersion===4?4:r.engineVersion===3?3:r.engineVersion===2?2:1;state=E.init(r.seed,version);
    if(r.resumed&&session){
      try{
        const saved=JSON.parse(localStorage.getItem('bok_bubble_'+session.id)||'[]');
        const replay=E.replay(r.seed,saved,version);
        if(replay){state=replay;angles=saved;setWorld(state.scene||1);}
      }catch(_){}
    }
    message(version<4?
      '⚠ Сервер BOK PLAY ещё V'+version+'. Здесь действует лимит 120 выстрелов. Для бесконечных миров необходимо обновить развёртывание GAS.':
      r.resumed?'🔄 Партия восстановлена. Продолжайте игру.':
      r.ranked?'🏆 '+(version===5?'Арена V5 · супер-жемчужины и честный прицел':'Бесконечные миры V4')+' · результат после поражения попадёт в рейтинг':
      '✨ Играйте бесплатно. Для рейтинга войдите через VK ID.',version<4?'error':'success');
   }else{
    const code=String(r?.error?.code||'');
    // A linked-account problem is not an unavailable game server. Keep
    // ranking visible and tell the visitor exactly what the administrator needs.
    if(!['LINK','VK_NOT_LINKED','VK_DUPLICATE','VK_CONFLICT','VK_AUTH'].includes(code))serverReady=false;
    state=E.init(Math.floor(Math.random()*2**31),5);
    const problem=r?.error?.message||'сервер игры пока недоступен';
    message('✨ Тренировка без рейтинга: '+problem+
     (code==='VK_NOT_LINKED'||code==='LINK'?' · Попросите мастерскую привязать ваш числовой VK ID к карточке участника.':''),'error');
   }
  }else{state=E.init(Math.floor(Math.random()*2**31),5);
   UI.login.hidden=!(!VK?.token?.());
   message(serverReady===false?'✨ Рейтинг пока настраивается. Играем бесплатно без ожидания сервера.':
     'Тренировка без входа VK ID. Авторизуйтесь для участия в рейтинге.');}
 }catch(_){state=E.init(Math.floor(Math.random()*2**31),5);message('Сервер пока недоступен — можно играть в тренировочном режиме.','error');}
 finally{busy=false;colors.splice(0,colors.length,...(state?.v5?V5_COLORS:WORLDS[worldIndex].colors));pearlTextures.length=0;refreshGhost();sync();}
}
async function finish(){
 if(!state||busy||anim||impact||sceneTransition||(gameFinished&&UI.result.dataset.retry!=='1'))return;
 if(state.v4&&!state.over){message('Очки попадут в рейтинг только после поражения.','error');return;}
 gameFinished=true;busy=true;UI.result.dataset.retry='';sync();
 UI.result.hidden=false;UI.result.textContent='Считаем и проверяем результат…';
 try{
  if(session){
   const token=await loggedToken();if(!token)throw Error('Сессия VK ID истекла');
   const r=await api.post('bubbleFinish',{vkAccessToken:token,id:session.id,angles:angles});
   if(!r||!r.ok)throw Error(r?.error?.message||'Не удалось подтвердить результат');
   try{localStorage.removeItem('bok_bubble_'+session.id);}catch(_){}
   UI.result.textContent=(r.ranked?'🏆 Результат засчитан':'✨ Тренировка завершена')+
     ' · '+Number(r.score).toLocaleString('ru-RU')+' очков · уровень '+r.level;
   message(r.ranked?'Ваш результат записан в рейтинг!':'Хорошая тренировка!','success');
  }else UI.result.textContent='✨ Тренировка завершена · '+state.score.toLocaleString('ru-RU')+' очков';
  UI.end.textContent='Выйти';await board();
 }catch(e){UI.result.textContent='⚠ '+e.message+'. Можно безопасно повторить сохранение той же партии.';
  UI.result.dataset.retry='1';UI.end.textContent='↻ Проверить сохранение';message('Сервер не подтвердил запись результата','error');}
 finally{busy=false;sync();}
}
async function board(){
 try{
  const r=await api.post('bubblePublic',{});
  if(!r?.ok)throw Error('Нет данных');
  serverReady=!!r.enabled;
  const serverInfo=$('bp-server-version');
  if(serverInfo){
   const version=Number(r.engineVersion||0);
   serverInfo.hidden=!r.enabled||version>=4;
   if(!serverInfo.hidden)serverInfo.textContent='⚠ Игровой сервер V'+version+' — для бесконечных миров и игры без лимита нужен GAS V4';
  }
  UI.week.textContent=r.week?'Неделя с '+r.week.split('-').reverse().join('.'):'';
   const champion=$('bp-previous-champion');
   if(champion){
    const p=r.previousWinner;
    champion.hidden=!p;
    if(p){champion.replaceChildren();
     const medal=document.createElement('span');medal.textContent='👑';
     const desc=document.createElement('div');
     const name=document.createElement('strong');name.textContent='Чемпионка прошлой недели — '+p.name;
     const detail=document.createElement('small');
     detail.textContent=Number(p.score||0).toLocaleString('ru-RU')+' очков · '+p.week+
       (p.status==='ISSUED'?(p.week<'2026-12-21'?' · 🎡 вращение начислено':' · 🎁 подарок назначен'):' · 🎡 вращение на эфире');
     desc.append(name,detail);champion.append(medal,desc);
    }
   }
  leaders=(Array.isArray(r.leaders)?r.leaders:[]).slice().sort((a,b)=>Number(b.score||0)-Number(a.score||0)||Number(a.rank||0)-Number(b.rank||0));
  UI.board.replaceChildren();
  if(!r.enabled){UI.board.textContent='Таблица рейтинга появится после создания игровой базы администратором.';return;}
  if(!leaders.length){UI.board.textContent='Рейтинговых результатов пока нет. Станьте первой!';return;}
  const myId=VK?.profile?.()?.id;
  leaders.forEach((p,index)=>{
   const row=document.createElement('div');row.className='bp-rank'+(String(p.vkId)===String(myId)?' bp-rank-me':'');
   const place=document.createElement('b');place.className='bp-place';place.textContent=index<3?['🥇','🥈','🥉'][index]:String(index+1);
   const avatar=document.createElement('img');avatar.alt='';avatar.loading='lazy';
   avatar.referrerPolicy='no-referrer';avatar.src=p.avatar&&/^https:\/\//.test(p.avatar)?p.avatar:'assets/bubble-avatar.svg';
   avatar.onerror=()=>{avatar.onerror=null;avatar.src='assets/bubble-avatar.svg';};
   const info=document.createElement('div');info.className='bp-player-info';
   const name=document.createElement('span');name.className='bp-player-name';name.textContent=p.name||'Участница BOK';
   const vkId=String(p.vkId||'');
   if(/^\d+$/.test(vkId)){
    const profile=document.createElement('a');profile.className='bp-player-vk';
    profile.textContent='VK ID '+vkId;profile.href='https://vk.com/id'+vkId;
    profile.target='_blank';profile.rel='noopener noreferrer';info.append(name,profile);
   }else info.append(name);
   const score=document.createElement('strong');score.textContent=Number(p.score).toLocaleString('ru-RU');
   row.append(place,avatar,info,score);UI.board.append(row);
  });
 }catch(_){serverReady=false;UI.board.textContent='Рейтинг временно недоступен. Попробуйте позже.';}
}
function setupLogin(){
 const profile=VK?.profile?.();UI.player.textContent=profile?.name||'Гость · тренировка';
 const valid=!!(profile&&VK?.token?.());
 UI.login.hidden=valid;UI.auth.hidden=valid;
 if(profile&&!valid&&VK?.ensureToken&&!setupLogin.restoring){
  setupLogin.restoring=true;
  Promise.resolve(VK.ensureToken()).then(token=>{
   if(token&&String(VK.profile()?.id)===String(profile.id)){
    setupLogin();message('🔐 Сессия VK ID восстановлена. Рейтинговые партии доступны.','success');
   }
  }).catch(()=>{}).finally(()=>{setupLogin.restoring=false;});
 }
 UI.login.onclick=()=>{UI.auth.hidden=false;
  VK.mount(UI.auth,()=>{UI.auth.hidden=true;setupLogin();board();message('VK ID подключён. Если игра не даёт начать рейтинговую партию, проверьте привязку VK ID к карточке участника.','success');},
    e=>message('Ошибка VK ID: '+(e?.message||'повторите вход'),'error'));};
}
Feel?.mount();
UI.start.addEventListener('click',start);
launch.addEventListener('click',()=>{start();document.querySelector('.bp-stage')?.scrollIntoView({behavior:lowMotion?'instant':'smooth',block:'start'});});
UI.end.addEventListener('click',async()=>{
 if(gameFinished&&UI.result.dataset.retry==='1')return finish();
 if(!state||busy)return;
 if(state.v4&&!state.over){
  if(!window.confirm('Выйти из текущей партии? Незавершённые очки не попадут в рейтинг.'))return;
  busy=true;UI.end.disabled=true;
  try{
   if(session){
    const token=await loggedToken();
    if(!token)throw Error('Сессия VK ID истекла');
    const r=await api.post('bubbleAbandon',{vkAccessToken:token,id:session.id});
    if(!r||!r.ok)throw Error(r?.error?.message||'Не удалось выйти из партии');
    try{localStorage.removeItem('bok_bubble_'+session.id);}catch(_){}
   }
   gameFinished=true;state.over=true;session=null;UI.result.hidden=false;
   UI.result.textContent='Партия завершена досрочно · без рейтингового результата.';
   message('Нажмите «Начать игру», чтобы попробовать ещё раз.');
  }catch(e){message('Не удалось выйти: '+e.message,'error');}
  finally{busy=false;sync();}
 }else return finish();
});
$('bp-refresh').addEventListener('click',board);
$('bp-rule').addEventListener('click',()=>{$('bp-rules').hidden=!$('bp-rules').hidden;});
setupLogin();board();raf=requestAnimationFrame(draw);
})();

