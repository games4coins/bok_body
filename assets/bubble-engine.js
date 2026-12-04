/* BOK Pearl Bubble deterministic engine v1.
 * Identical code runs in browser and Apps Script to verify every ranked shot.
 * Pure JS: no DOM, time, network, Math.random or player-provided scores.
 */
var BOK_BUBBLE_ENGINE=(function(){
 'use strict';
 var COLS=9,ROWS=12,R=18,DX=40,DY=34.65,CX=20,W=400,H=550;
 var PALETTE=['#ff638f','#55cbce','#ffcb59','#9c88ee'];
 function hash(x){x=(x|0)^0x9e3779b9;x=Math.imul(x^(x>>>16),0x85ebca6b);x=Math.imul(x^(x>>>13),0xc2b2ae35);return (x^(x>>>16))>>>0;}
 function pick(seed,n){return hash((seed|0)+Math.imul((n|0)+1,0x9e3779b1))%4+1;}
 function pt(r,c){return{x:CX+c*DX+(r%2)*20,y:24+r*DY};}
 function inside(r,c){return r>=0&&r<ROWS&&c>=0&&c<COLS;}
 function neighbors(r,c){
  var out=[],a=pt(r,c),rr,cc,b;
  for(rr=r-1;rr<=r+1;rr++)for(cc=c-1;cc<=c+1;cc++){
   if(!inside(rr,cc)||(rr===r&&cc===c))continue;
   b=pt(rr,cc);
   if(Math.pow(a.x-b.x,2)+Math.pow(a.y-b.y,2)<45*45)out.push(rr*COLS+cc);
  }
  return out;
 }
 function init(seed){
  seed=(Number(seed)||0)|0;
  var grid=Array(ROWS*COLS).fill(0);
  for(var r=0;r<5;r++)for(var c=0;c<COLS;c++){
   grid[r*COLS+c]=pick(seed,r*COLS+c);
  }
  return{seed:seed,grid:grid,moves:0,score:0,combo:0,bestCombo:0,popped:0,
    lastGain:0,lastRemoved:[],lastPath:[],lastLanding:-1,done:false,win:false,
    next:pick(seed,1000),maxMoves:50};
 }
 function nearest(grid,x,y,limit){
  var best=-1,d=Infinity;
  for(var i=0;i<grid.length;i++){
   if(grid[i])continue;
   var p=pt(Math.floor(i/COLS),i%COLS),d2=(p.x-x)*(p.x-x)+(p.y-y)*(p.y-y);
   if(d2>=d||d2>limit*limit)continue;
   var around=neighbors(Math.floor(i/COLS),i%COLS);
   if(i<COLS||around.some(function(j){return!!grid[j];})){best=i;d=d2;}
  }
  return best;
 }
 function flood(grid,start){
  var color=grid[start];if(!color)return[];
  var todo=[start],seen={},out=[];seen[start]=true;
  while(todo.length){var i=todo.pop();out.push(i);
   neighbors(Math.floor(i/COLS),i%COLS).forEach(function(n){
    if(!seen[n]&&grid[n]===color){seen[n]=true;todo.push(n);}
   });
  }return out;
 }
 function hanging(grid){
  var seen={},stack=[];
  for(var i=0;i<COLS;i++)if(grid[i]){seen[i]=true;stack.push(i);}
  while(stack.length){var j=stack.pop();
   neighbors(Math.floor(j/COLS),j%COLS).forEach(function(n){
    if(grid[n]&&!seen[n]){seen[n]=true;stack.push(n);}
   });
  }
  var lost=[];for(var k=0;k<grid.length;k++)if(grid[k]&&!seen[k])lost.push(k);
  return lost;
 }
 function shoot(state,angle){
  if(state.done)throw Error('GAME_DONE');
  if(!Number.isInteger(angle)||angle< -72||angle>72)throw Error('INVALID_AIM');
  var g=state.grid,rad=angle*Math.PI/180;
  var x=200,y=516,vx=Math.sin(rad)*6,vy=-Math.cos(rad)*6;
  var trail=[{x:x,y:y}],hit=false;
  for(var t=0;t<240;t++){
   x+=vx;y+=vy;
   if(x<18){x=36-x;vx=-vx;}if(x>382){x=764-x;vx=-vx;}
   if(t%4===0)trail.push({x:x,y:y});
   if(y<=24){hit=true;break;}
   for(var k=0;k<g.length;k++){
    if(!g[k])continue;
    var p=pt(Math.floor(k/COLS),k%COLS);
    if((p.x-x)*(p.x-x)+(p.y-y)*(p.y-y)<36*36){hit=true;break;}
   }
   if(hit)break;
  }
  if(!hit)throw Error('FLIGHT_BOUNDS');
  var landing=nearest(g,x,y,63);
  if(landing<0){state.done=true;state.win=false;state.lastPath=trail;state.lastGain=0;return state;}
  var color=state.next;
  g[landing]=color;
  state.moves++;
  state.lastLanding=landing;
  state.lastPath=trail;
  var matched=flood(g,landing),lost=[],gain=0;
  if(matched.length>=3){
   matched.forEach(function(i){g[i]=0;});
   lost=hanging(g);lost.forEach(function(i){g[i]=0;});
   state.combo++;state.bestCombo=Math.max(state.bestCombo,state.combo);
   gain=matched.length*100+lost.length*140+Math.min(state.combo,8)*55;
   state.popped+=matched.length+lost.length;
   state.lastRemoved=matched.concat(lost);
  }else{state.combo=0;state.lastRemoved=[];}
  state.score+=gain;state.lastGain=gain;
  // Predictable upcoming color, independently verifiable by server replay.
  state.next=pick(state.seed,1000+state.moves);
  if(state.moves%9===0&&state.moves<state.maxMoves&&g.some(Boolean)){
   for(var row=ROWS-1;row>=1;row--)for(var col=0;col<COLS;col++){
    g[row*COLS+col]=g[(row-1)*COLS+col];
   }
   for(var col=0;col<COLS;col++)g[col]=pick(state.seed,2000+state.moves*COLS+col);
  }
  if(!g.some(Boolean)){state.done=true;state.win=true;state.score+=2500;state.lastGain+=2500;}
  if(state.moves>=state.maxMoves||g.slice((ROWS-2)*COLS).some(Boolean)){state.done=true;}
  return state;
 }
 function replay(seed,shots){
  if(!Array.isArray(shots)||!shots.length||shots.length>50)throw Error('INVALID_SHOTS');
  var s=init(seed);
  for(var i=0;i<shots.length;i++){if(s.done)throw Error('SHOTS_AFTER_END');shoot(s,shots[i]);}
  return s;
 }
 return{COLS:COLS,ROWS:ROWS,W:W,H:H,R:R,PALETTE:PALETTE,init:init,
  shoot:shoot,replay:replay,point:pt,neighbors:neighbors};
})();