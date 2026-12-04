'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('assets/bubble-engine.js','utf8');
const engine=vm.runInNewContext(src+';BokBubbleEngine');
assert.equal(engine.W,9);assert.equal(engine.H,12);assert.equal(engine.MAX,120);
for(const seed of [1,42,10239,998123,4294967295]){
 const a=engine.init(seed),moves=[];
 for(let i=0;i<65&&!a.over;i++){
  const angle=[0,40,-50,65,-30,18,-64][i%7];
  const r=engine.shot(a,angle);assert(r.ok);moves.push(angle);
 }
 const again=engine.replay(seed,moves);assert(again);
 assert.equal(again.score,a.score);
 assert.equal(again.level,a.level);
 assert.equal(again.shots,a.shots);
 assert.equal(JSON.stringify(again.cells),JSON.stringify(a.cells));
}
assert.equal(engine.replay(1,[90]),null,'Invalid angle must fail replay');
assert.equal(engine.replay(1,Array(121).fill(0)),null,'Excessive shots rejected');
const html=fs.readFileSync('bubble.html','utf8');
const game=fs.readFileSync('assets/bubble-game.js','utf8');
const app=fs.readFileSync('assets/app.js','utf8');
for(const marker of ['pearl-board','bp-leaders','bp-login','bp-start','bp-end',
 'assets/bubble-game.js','assets/bubble-engine.js'])
 assert(html.includes(marker),'Missing game markup '+marker);
for(const marker of ["api.post('bubbleStart'","api.post('bubbleFinish'",
 "api.post('bubblePublic'","ensureToken","VK.mount","localStorage.setItem('bok_bubble_'",
 "E.replay(r.seed,saved)"])
 assert(game.includes(marker),'Missing integration '+marker);
assert(app.includes('bok-play-entry'),'Game card missing in BOK cabinet');
console.log('Pearl Bubble engine deterministic replay, 120-shot limit, VK game page integration PASS');
