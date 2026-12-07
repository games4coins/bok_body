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
assert(html.includes('bubble.css?v=6.7.60-v5')&&html.includes('bubble-game.js?v=6.7.60-v5'),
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
// V4: no 120-shot game-over, growing chapter difficulty and a new board every 24 shots.
assert.equal(engine.SCENE_LENGTH,24);
const endless=engine.init(10239,4),chapterMoves=[];
let chapters=0;
for(let j=0;j<90&&!endless.over;j++){
 const a=[0,40,-50,65,-30,18,-64][j%7],hit=engine.shot(endless,a);
 assert(hit.ok);chapterMoves.push(a);
 if(hit.sceneUp){chapters++;assert.equal(endless.sceneShots,0);}
}
assert(chapters>=2,'Several different new pearl worlds must open during survival');
assert.equal(endless.scene,chapters+1);
const checked=engine.replay(10239,chapterMoves,4);
assert(checked&&checked.score===endless.score&&checked.level===endless.level);
assert.equal(JSON.stringify(checked.cells),JSON.stringify(endless.cells));
assert.equal(endless.over,endless.cells.slice((engine.H-1)*engine.W).some(Boolean),
 'V4 must only end after touching the danger row');
const legacy=engine.init(12,3);legacy.shots=120;
assert.equal(engine.shot(legacy,0).ok,false,'Old sessions retain their 120-shot limit');
assert(html.includes('bp-scene-progress')&&html.includes('bp-world'),'New world indicator missing');
assert(/Количество игр не ограничено/.test(html),'Unlimited game copy missing');
assert(game.includes("api.post('bubbleAbandon'"),'Abandon game without score is required');
assert(game.includes('sceneTransition')&&game.includes('WORLDS=['),'World transitions must be illustrated');
assert(html.includes('bp-sensory-button')&&html.includes('bp-sound-on')&&html.includes('bp-haptic-on')&&html.includes('bp-sound-volume'),'Sensory settings missing');
assert(html.includes('assets/bubble-feel.js?v=6.7.55-sensory'),'Audio engine must load before game');
assert(game.includes("Feel?.haptic('shot',true)"),'Direct gesture feedback missing');
assert(game.includes("Feel?.feedback('world'"),'World transition sound missing');
assert(html.includes('bp-server-version'),'Missing warning for outdated GAS deployments');
assert(game.includes('version<4?'),'V3 fallback must explain old 120-shot cap');
// V5 retains historical replays while adding a wide 11 x 14 arena and
// deterministic placement to the first contacted pearl, not any free cell.
for(const seed of [1,5,42,10239,999123]){
 const s=engine.init(seed,5),moves=[];let explosions=0,worlds=0;
 assert.equal(s.cells.length,11*14);
 for(let i=0;i<100&&!s.over;i++){
  const angle=[-65,-40,0,50,20,-30,75][i%7],preview=engine.preview(s,angle);
  assert(preview&&preview.cell>=0,'V5 trajectory must predict a real neighboring landing cell');
  const landed=engine.shot(s,angle);assert(landed.ok);
  assert.equal(landed.cell,preview.cell,'Predicted landing must exactly equal server result');
  moves.push(angle);explosions+=(landed.chain||[]).length;
  if(landed.sceneUp)worlds++;
 }
 const replay=engine.replay(seed,moves,5);
 assert(replay&&replay.score===s.score&&replay.cells.join()===s.cells.join(),'V5 replay mismatch');
 assert(explosions>0,'Super pearls must trigger during a normal round');
 assert(worlds>=1,'V5 worlds should progress automatically');
}
const blocked=engine.init(12345,5);
blocked.cells.fill(1);
const terminal=engine.shot(blocked,0);
assert(terminal.ok&&terminal.over&&terminal.cell===-1,'No-space collision must be scored as a legal final shot');
assert(blocked.over&&blocked.shots===1,'Blocked shot must be counted to permit final replay');
assert(html.includes('bp-previous-champion'),'Public fixed champion should be visible');
assert(game.includes('V5_COLORS')&&game.includes('refreshGhost()'),'Contrasting colors and predicted aim required');
assert(html.includes('bubble-engine.js?v=6.7.60-v5'),'Browser must load updated engine, not old V4');
console.log('BOK PLAY V1-V5 replay, precise contact, super cascades and fixed champion UI PASS');
