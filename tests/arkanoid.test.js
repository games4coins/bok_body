'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const engineSrc=fs.readFileSync('assets/ark-engine.js','utf8');
const clientSrc=fs.readFileSync('assets/ark-game.js','utf8');
const home=fs.readFileSync('play.html','utf8');
const html=fs.readFileSync('arkanoid.html','utf8');
const cabinet=fs.readFileSync('assets/app.js','utf8');
const admin=fs.readFileSync('assets/admin.js','utf8');
const E=vm.runInNewContext(engineSrc+'\nBokArkEngine');
assert.equal(E.WIDTH,420);assert.equal(E.HEIGHT,600);
assert.equal(E.MAX_TICKS,108000);assert.equal(E.maxTicks(1),18000);
for(const seed of [1,5,42,9876,20261207]){
 const s=E.init(seed),moves=[],world=[];
 let p=500,last=-5;
 for(let tick=1;tick<=E.MAX_TICKS&&!s.over;tick++){
  const target=Math.max(0,Math.min(1000,Math.round(500+390*Math.sin(tick/63))));
  const launch=s.phase==='READY'?1:0;
  if((tick-last>=3&&Math.abs(target-p)>6)||launch){
   p=target;last=tick;moves.push([tick,p,launch]);
  }
  E.step(s,p,launch);
  if(s.events.some(e=>e.type==='level'))world.push(s.level);
 }
 assert(s.over,'A session must eventually finish');
 assert(s.score>=0&&s.lives>=0);
 const replay=E.replay(seed,moves,s.tick);
 assert(replay,'Valid recorded input must replay');
 assert.equal(replay.score,s.score);
 assert.equal(replay.level,s.level);
 assert.equal(replay.lives,s.lives);
 assert.equal(replay.tick,s.tick);
 const shifted=moves.map(e=>e.slice());shifted[0][0]=0;
 assert.equal(E.replay(seed,shifted,s.tick),null,'Invalid tick must be rejected');
 const duplicate=moves.map(e=>e.slice());duplicate.push(moves[moves.length-1]);
 assert.equal(E.replay(seed,duplicate,s.tick),null,'Duplicate input ticks must be rejected');
 assert.equal(E.replay(seed,moves,s.tick-1),null,'Incomplete input must be rejected');
}
for(let kind=0;kind<6;kind++){
 const s=E.init(10+kind);s.phase='PLAY';s.balls[0].stuck=false;
 const before=s.score;s.drops=[{x:s.paddle.x,y:s.paddle.y-12,kind}];
 E.step(s,500,0);
 assert(s.score>=before+75,'Power capsule must count and be collectible');
}
assert(home.includes('href="bubble.html"')&&home.includes('href="arkanoid.html"'),'Both games should be selectable at launch');
assert(/href:'play\.html(?:\?v=[0-9.]+)?'/.test(cabinet),'Cabinet must open the game picker');
assert(admin.includes("adminArkState"),'Arkanoid league must appear in admin');
assert(html.includes('ark-engine.js')&&html.includes('ark-game.js'),'Real canvas and engine assets are required');
assert(html.includes('ar-leaders')&&html.includes('ar-canvas'));
for(const feature of ['requestAnimationFrame','1000/60','pointermove','arkFinish','arkStart','arkPublic','visibilitychange','devicePixelRatio','reduced'])
 assert(clientSrc.includes(feature),'Missing mobile/high-FPS feature: '+feature);
assert(!clientSrc.includes('document.write'),'No script injection');
console.log('Crystal Arkanoid: V1 deterministic replay, 6 powers, mobile controls, two-game navigation PASS');

const old=E.init(11,1),long=E.init(11,2),practice=E.init(11,2,true);
for(let t=1;t<=18000;t++){E.step(old,500,0);E.step(long,500,0);E.step(practice,500,0);}
assert(old.over&&old.phase==='TIME');assert(!long.over&&!practice.over);
for(let t=18001;t<=108001;t++){E.step(long,500,0);E.step(practice,500,0);}
assert(long.over&&long.phase==='TIME'&&long.tick===108000);assert(!practice.over);
assert(E.replay(11,[],18000,1));assert(E.replay(11,[],108000,2));
assert(!E.replay(11,[],18000,2));
const transition=E.init(777,2,true);
for(let level=1;level<=15;level++){
 assert.equal(transition.level,level);
 transition.phase='PLAY';transition.balls[0].stuck=false;
 transition.bricks.forEach(b=>b.hp=0);
 E.step(transition,500,0);
 if(level<15){assert.equal(transition.phase,'READY');assert(!transition.over);E.step(transition,500,1);assert.equal(transition.phase,'PLAY');}
}
assert(transition.won&&transition.over&&transition.level===15);
const compass=E.init(13,2);compass.phase='PLAY';compass.bricks.forEach((b,i)=>b.hp=i===0?1:0);
compass.tick=1000;compass.lastDamageTick=0;compass.balls=[{x:210,y:539,vx:1,vy:6,stuck:false}];
E.step(compass,500,0);assert(compass.events.some(e=>e.type==='assist'));
assert(compass.balls[0].vy<0,'Compass must direct upwards after a real paddle hit');
const left=E.init(1,2);E.step(left,0,0);assert(left.paddle.x<100,'Left extreme must not reset paddle to middle');
for(const marker of ['saveCheckpoint','restoreCheckpoint','contextlost','if(game.over){finish();','engineVersion:5','safeRender','brickSprite','ar-serve','pose-cover.webp'])assert(clientSrc.includes(marker),marker);
console.log('V2: 15 transitions, 5-minute regression, 30-minute ranking, unlimited practice, compass and recovery PASS');

// Execute the actual client against a tiny DOM/Canvas harness, never the live ranking.
function boot(saved){
 const nodes=new Map(),storage=saved||new Map(),queue=[],listeners={};
 const gradient={addColorStop(){}};
 const gfx=new Proxy({}, {get(target,k){if(k in target)return target[k];if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>gradient;return ()=>{};}});
 class El{
  constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.textContent='';this.value='';this.disabled=false;this.hidden=false;this.children=[];this.handlers={};this.classList={add(){},remove(){},toggle(){}};}
  getContext(){return gfx;}
  addEventListener(k,fn){this.handlers[k]=fn;}
  append(...a){this.children.push(...a);}
  replaceChildren(...a){this.children=a;}
  getBoundingClientRect(){return{left:0,width:420};}
 }
 const doc={hidden:false,body:new El(),getElementById(id){if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id);},createElement:t=>new El(t),addEventListener:(k,fn)=>listeners[k]=fn};
 const env={document:doc,navigator:{deviceMemory:2},matchMedia:()=>({matches:false}),performance:{now:()=>0},Image:class{constructor(){this.complete=false;this.naturalWidth=0;}},
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},
  requestAnimationFrame:fn=>{queue.push(fn);return queue.length;},setTimeout:()=>0,clearTimeout(){},confirm:()=>true,
  addEventListener:(k,fn)=>listeners[k]=fn,console,devicePixelRatio:3,
  Nomerok:{api:{post:async()=>({ok:true,enabled:false,leaders:[]})}},
  BokVK:{profile:()=>null,token:()=>null,ensureToken:async()=>null}};
 env.window=env;vm.createContext(env);vm.runInContext(engineSrc+'\n'+clientSrc,env);
 return{env,nodes,queue,storage,listeners,frame(ms){const job=queue.shift();if(job)job(ms);}};
}
(async()=>{
 const first=boot();
 await first.nodes.get('ar-launch').onclick();
 for(let i=1;i<=20;i++)first.frame(i*17);
 first.nodes.get('ar-pause').onclick();
 assert.match(first.nodes.get('ar-pause').textContent,/Продолжить/);
 const saved=JSON.parse(first.storage.get('bok_ark_active_v2'));
 assert(saved.game.tick>0&&!saved.ranked);
 const restored=boot(first.storage);
 assert.match(restored.nodes.get('ar-tip').textContent,/Восстановлена/);
 assert.equal(restored.nodes.get('ar-level').textContent,1);
 restored.nodes.get('ar-pause').onclick();restored.frame(16.7);restored.listeners.pagehide();
 assert(JSON.parse(restored.storage.get('bok_ark_active_v2')).game.tick>saved.game.tick);
 const g=E.init(123,2,true);
 for(let i=1;i<6;i++){g.bricks.forEach(b=>b.hp=0);g.phase='PLAY';g.balls[0].stuck=false;E.step(g,500,0);}
 g.tick=18010;g.phase='PLAY';g.balls[0].stuck=false;g.bricks.forEach(b=>b.hp=0);
 const progress=new Map([['bok_ark_active_v2',JSON.stringify({schema:2,game:g,ranked:false,session:null,inputs:[],lastInput:-5,lastInputPos:500,aim:500,at:Date.now()})]]);
 const sixth=boot(progress);assert.equal(sixth.nodes.get('ar-level').textContent,6);
 sixth.nodes.get('ar-pause').onclick();sixth.frame(17);sixth.frame(120);
 assert.equal(sixth.nodes.get('ar-level').textContent,7);assert(!sixth.nodes.get('ar-serve').hidden);
 sixth.nodes.get('ar-serve').onclick();sixth.frame(240);assert(sixth.nodes.get('ar-serve').hidden);
 sixth.env.document.hidden=true;sixth.listeners.visibilitychange();
 assert.match(sixth.nodes.get('ar-pause').textContent,/Продолжить/);
 assert.equal(sixth.nodes.get('ar-canvas').width,420);
 console.log('Client harness: real frame loop, pause, recovery, level 6→7 after old time cap, launch and lightweight canvas PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});

{
 const counts=[0,0,0,0,0];
 for(let seed=1;seed<=2000;seed++)for(let lives=1;lives<=4;lives++){
  const g=E.init(seed,3);g.phase='PLAY';g.lives=lives;
  const b=g.bricks[0];b.hp=1;g.lasers.push({x:b.x+10,y:b.y+14});E.step(g,500,0);
  if(g.drops.some(d=>d.kind===6))counts[lives]++;
 }
 assert(counts[1]>counts[2]&&counts[2]>counts[3]&&counts[3]>0&&counts[4]===0);
 console.log('Heart drops per 2000 seeds, lives 1–4:',counts.slice(1));
}


{
 const v5=E.init(2026,5,true);
 let layers=0;
 for(let level=1;level<=125;level++){
  assert.equal(v5.level,level);assert(!v5.over&&v5.bricks.length);
  E.step(v5,500,1);
  const b=v5.bricks.find(b=>b.hp===3);
  if(b){
   layers++;
   for(let hp=2;hp>=0;hp--){
    v5.lasers.push({x:b.x+10,y:b.y+14});E.step(v5,500,0);
    assert.equal(b.hp,hp);
    assert(v5.events.some(e=>e.type===(hp?'armor':'burst')));
   }
  }
  v5.bricks.forEach(b=>b.hp=0);E.step(v5,500,0);
 }
 assert(layers>90);
 for(let seed=1;seed<=5;seed++){
  const g=E.init(seed,5),moves=[];let x=500;
  while(!g.over){
   const tick=g.tick+1,launch=Number(g.phase==='READY'&&(!g.magnetUntil||g.magnetUntil-g.tick<212));
   if(tick%4===0||launch){x=tick>2900?0:Math.round(g.balls[0].x/420*1000);moves.push([tick,x,launch]);}
   E.step(g,x,launch);
  }
  assert.equal(E.replay(seed,moves,g.tick,5).score,g.score);
 }
 console.log('V5: endless transitions, armour, ice and seeded replay PASS');
}
