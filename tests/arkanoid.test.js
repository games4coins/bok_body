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
assert(E.MAX_TICKS>=12000);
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
assert(cabinet.includes("href:'play.html'"),'Cabinet must open the game picker');
assert(admin.includes("adminArkState"),'Arkanoid league must appear in admin');
assert(html.includes('ark-engine.js')&&html.includes('ark-game.js'),'Real canvas and engine assets are required');
assert(html.includes('ar-leaders')&&html.includes('ar-canvas'));
for(const feature of ['requestAnimationFrame','1000/60','pointermove','arkFinish','arkStart','arkPublic','visibilitychange','devicePixelRatio','reduced'])
 assert(clientSrc.includes(feature),'Missing mobile/high-FPS feature: '+feature);
assert(!clientSrc.includes('document.write'),'No script injection');
console.log('Crystal Arkanoid: V1 deterministic replay, 6 powers, mobile controls, two-game navigation PASS');
