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
// V2: deterministic earned power-ups must be replayable on the server.
const special=engine.init(5,2),specialAngles=[];
let burst=false,bomb=false;
for(let i=0;i<90&&!special.over;i++){
 const angle=[-65,-50,-25,0,25,50,65][(i*3+5)%7];
 const hit=engine.shot(special,angle);assert(hit.ok);
 specialAngles.push(angle);
 if(hit.boost==='pearl-burst')burst=true;
 if(hit.bombUsed)bomb=true;
}
assert(burst,'Five-or-more match must earn an explosive pearl');
assert(bomb,'Earned explosive pearl must be consumed by next shot');
const replayV2=engine.replay(5,specialAngles,2);
assert(replayV2,'V2 replay must accept legal moves');
assert.equal(replayV2.score,special.score,'Score with boosters must be deterministic');
assert.equal(JSON.stringify(replayV2.cells),JSON.stringify(special.cells));
assert(engine.replay(5,specialAngles,1)?.score!==special.score,
  'Old sessions must retain original scoring without V2 power-ups');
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
 "E.replay(r.seed,saved,version)"])
 assert(game.includes(marker),'Missing integration '+marker);

const css=fs.readFileSync('assets/bubble.css','utf8');
assert(css.includes('-webkit-touch-callout:none'),'iOS text callout protection missing');
assert(css.includes('-webkit-user-select:none'),'iOS text selection protection missing');
assert(css.includes('touch-action:none'),'Canvas touch gestures not isolated');
assert(game.includes("el.addEventListener('contextmenu',cancelNativeGesture)"),'Context menus not blocked in game area');
assert(game.includes("el.addEventListener('selectstart',cancelNativeGesture)"),'Native selection not blocked in game area');
assert(game.includes("canvas.addEventListener('touchstart',cancelNativeGesture,{passive:false})"),'iOS touch long-press not blocked');
assert(game.includes("canvas.addEventListener('touchmove',cancelNativeGesture,{passive:false})"),'iOS drag selection not blocked');
assert(game.includes("canvas.addEventListener('lostpointercapture'"),'Pointer capture cleanup missing');
assert(html.includes('bubble.css?v=6.7.53-levels')&&html.includes('bubble-game.js?v=6.7.53-levels'),
 'New touch-control files must bypass iOS WebView caches');
assert(app.includes('bok-play-entry'),'Game card missing in BOK cabinet');
// V3: progressive levels must work without a rare full board clearance.
for(const seed of [1,5,42,998123]){
 const fresh=engine.init(seed,3),moves=[];
 let levelUps=0;
 for(let i=0;i<65&&!fresh.over;i++){
  const angle=[-65,-40,0,50,20,-30,75][i%7];
  const result=engine.shot(fresh,angle);
  assert(result.ok);moves.push(angle);
  if(result.levelUp)levelUps++;
 }
 assert(levelUps>0,'V3 difficulty must progress automatically');
 assert(fresh.level>=2,'V3 must progress past level one');
 const rerun=engine.replay(seed,moves,3);
 assert(rerun&&rerun.score===fresh.score&&rerun.level===fresh.level);
 assert.equal(JSON.stringify(rerun.cells),JSON.stringify(fresh.cells));
}
const old=engine.init(5,2);for(let i=0;i<12&&!old.over;i++)engine.shot(old,0);
assert.equal(old.level,1,'Existing V2 sessions preserve progression rules');
assert(html.includes('bp-level-progress')&&html.includes('bp-challenge'),'Missing level progress UI');
assert(game.includes('scoreFloats')&&game.includes('impact.cells'),'Missing premium particle choreography');
assert(game.includes("profile.href='https://vk.com/id'+vkId"),'VK profile link missing');
console.log('Pearl Bubble engine deterministic replay, 120-shot limit, VK game page integration PASS');
