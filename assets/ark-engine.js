/* BOK PLAY · CRYSTAL ARKANOID — original deterministic engine v5 (backward-compatible V1 replay).
   Fixed 60Hz. Every scoring event is replayable on GAS, independent of render FPS. */
var BokArkEngine=(function(){
'use strict';
var WIDTH=420,HEIGHT=600,BRICK_COLS=10,ROWS=6,MAX_TICKS=108000,MAX_INPUTS=37000,V1_TICKS=18000,V1_INPUTS=6000;
function maxTicks(version){return version===1?V1_TICKS:MAX_TICKS;}
function maxInputs(version){return version===1?V1_INPUTS:MAX_INPUTS;}
function timedOut(s){return !s.practice&&s.tick>=maxTicks(s.version);}
var kinds=['wide','multiball','slow','laser','shield','fire'];
function rnd(s){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function level(s){
 s.bricks=[];s.balls=[];s.drops=[];s.lasers=[];
 var rows=Math.min(8,5+Math.floor((s.level-1)/2)),offset=Math.floor(s.level%3);
 if(s.version===5){
  // Eight large enamel pieces. All silhouettes stay above the broad-phase cutoff.
  var motif=(s.level-1)%7,depth=Math.min(8,5+Math.floor(s.level/3));
  for(var j=0;j<depth;j++)for(var i=0;i<8;i++){
   var edge=Math.min(i,7-i),mid=Math.abs(j-(depth-1)/2);
   if([j===0&&edge===0,edge===0&&j%2===1,mid+3-edge>4.5,
       j%3===1&&edge===3,edge===j%4&&mid<2,(i+j)%5===0,mid<1&&edge<2][motif])continue;
   if(j>0&&rnd(s)<.045)continue;
   var roll=rnd(s),hp=1;
   if(s.level>=2&&roll<Math.min(.48,.1+.032*s.level))hp=2;
   if(s.level>=6&&roll<Math.min(.19,.035+.012*(s.level-6)))hp=3;
   s.bricks.push({id:j*8+i,x:19+i*48,y:52+j*28,w:45,h:25,hp:hp,max:hp,
    color:(j+edge+s.level+Math.floor(s.level/7))%6,drop:rnd(s)<.18?Math.floor(rnd(s)*6):-1});
  }
 }else for(var r=0;r<rows;r++)for(var c=0;c<BRICK_COLS;c++){
  var x=17+c*39,y=74+r*25;
  var gap=(r>0&&rnd(s)<.065)||(s.level%3===0&&Math.abs(c-4.5)<1.6&&r%2===0)||
          (s.level%4===0&&(c===0||c===9)&&r<2);
  if(gap)continue;
  var strength=(s.level>=3&&((r+c+offset)%6===0))?2:1;
  var special=rnd(s)<.155;
  s.bricks.push({id:r*10+c,x:x,y:y,w:36,h:21,hp:strength,max:strength,
   color:(r+c+s.level)%6,drop:special?Math.floor(rnd(s)*kinds.length):-1});
 }
 s.paddle={x:210,w:96,y:548};
 s.balls=[{x:210,y:532,vx:2.3,vy:-4.65,stuck:true,trail:[]}];
 s.effects={wide:0,slow:0,fire:0,laser:0};s.shield=0;
 s.combo=0;s.ready=true;s.phase='READY';s.waveEnd=false;
 if(s.version>=2)s.lastDamageTick=s.tick;
}
function init(seed,version,practice){var s={version:version===5?5:version===4?4:version===3?3:version===1?1:2,practice:version!==1&&!!practice,rng:Number(seed)>>>0||1,seed:Number(seed)>>>0||1,
 tick:0,level:1,score:0,lives:4,over:false,won:false,streak:0,
 bestCombo:0,destroyed:0,bricks:[],balls:[],drops:[],lasers:[],events:[],
 paddle:null,effects:null,shield:0,phase:'READY'};
 level(s);return s;}
function emit(s,t,x,y,value){if(s.events.length<35)s.events.push({type:t,x:x,y:y,value:value||0});}
function damage(s,b,ball,laser){
 if(b.hp<=0)return;
 b.hp--;
 var cx=b.x+b.w/2,cy=b.y+(s.version===5?12.5:11);
 if(s.version>=2)s.lastDamageTick=s.tick;
 if(b.hp>0){emit(s,'armor',cx,cy,b.hp);s.score+=10;return;}
 s.destroyed++;s.combo=Math.min(22,s.combo+1);s.bestCombo=Math.max(s.bestCombo,s.combo);
 var earned=65+Math.min(14,s.combo)*11+(laser?12:0);
 s.score+=earned;
 emit(s,'burst',cx,cy,earned);
 // Independent draw, without consuming the level generator.
 if(s.version>=3&&s.lives<4&&s.heartLevel!==s.level&&s.tick>=(s.heartAfter||0)&&!s.drops.some(function(d){return d.kind===6;})){
  var roll=Math.imul(s.seed^Math.imul(s.destroyed,2654435761),2246822519)>>>0;
  roll=Math.imul(roll^(roll>>>16),3266489917)>>>0;
  if(roll/4294967296<(s.lives===1? .14:s.lives===2? .045:.012)){
   s.drops.push({x:cx,y:b.y+12,kind:6});s.heartAfter=s.tick+720;
   return;
  }
 }
 if(b.drop>=0)s.drops.push({x:cx,y:b.y+12,kind:b.drop});
}
function power(s,kind,x,y){
 if(kind===6&&s.version>=3){s.lives=Math.min(4,s.lives+1);s.heartLevel=s.level;emit(s,'heart',x,y);return;}
 var p=s.effects,active=kinds[kind];emit(s,'pickup',x,y,kind);s.score+=75;
 if(active==='wide')p.wide=900;
 if(active==='slow')p.slow=700;
 if(active==='fire')p.fire=500;
 if(active==='laser')p.laser=620;
 if(active==='shield')s.shield=Math.min(2,s.shield+1);
 if(active==='multiball'&&s.balls.length<7){
  var orig=s.balls.find(function(b){return !b.stuck;})||s.balls[0];
  if(orig){for(var k=-1;k<=1;k+=2)if(s.balls.length<7){
   s.balls.push({x:orig.x+k*5,y:orig.y,vx:clamp(orig.vx+k*2,-6.8,6.8),
     vy:-Math.abs(orig.vy||5.2),stuck:false,trail:[]});
  }}
 }
}
function step(s,paddleMilli,launch){
 s.events=[];
 if(s.over)return s;
 s.tick++;
 var position=Number(paddleMilli);
 var target=clamp(s.version===1?(position||500):(Number.isFinite(position)?position:500),0,1000)/1000*WIDTH;
 if(s.phase==='READY'){
  s.paddle.x=clamp(target,s.paddle.w/2+8,WIDTH-s.paddle.w/2-8);
  s.balls.forEach(function(b){if(b.stuck){b.x=s.paddle.x;b.y=s.paddle.y-16;}});
  if(s.version>=4&&s.magnetUntil){
   var held=s.balls[0],v=Math.sqrt(held.vx*held.vx+held.vy*held.vy);
   held.vx=clamp((s.paddle.x-s.catchX)/110,-1,1)*v*.78;
   if(Math.abs(held.vx)<.75)held.vx=held.vx<0?-.75:.75;
   held.vy=-Math.sqrt(Math.max(1,v*v-held.vx*held.vx));
   if(s.tick>=s.magnetUntil)launch=1;
   if(launch)s.magnetUntil=0;
  }
  if(launch){s.balls.forEach(function(b){b.stuck=false;});
   s.phase='PLAY';emit(s,'launch',s.paddle.x,s.paddle.y);}
  if(timedOut(s)){s.over=true;s.phase='TIME';emit(s,'timeout',WIDTH/2,HEIGHT/2);}
  return s;
 }
 var paddle=s.paddle;
 var targetWidth=s.effects.wide>0?146:96;
 paddle.w+=(targetWidth-paddle.w)*.22;
 // Smooth but deterministic movement, keeps mouse and touch equally fair.
 paddle.x=clamp(paddle.x+(target-paddle.x)*.34,paddle.w/2+6,WIDTH-paddle.w/2-6);
 Object.keys(s.effects).forEach(function(k){if(s.effects[k]>0)s.effects[k]--;});
 if(s.effects.laser&&s.tick%18===0){
  s.lasers.push({x:paddle.x-paddle.w*.30,y:paddle.y-7});
  s.lasers.push({x:paddle.x+paddle.w*.30,y:paddle.y-7});
  emit(s,'laser',paddle.x,paddle.y);
 }
 for(var di=s.drops.length-1;di>=0;di--){
  var d=s.drops[di];d.y+=d.kind===6?1.65:2.45;
  if(Math.abs(d.x-paddle.x)<paddle.w/2+10&&Math.abs(d.y-paddle.y)<13){
   power(s,d.kind,d.x,d.y);s.drops.splice(di,1);
  }else if(d.y>HEIGHT+15)s.drops.splice(di,1);
 }
 for(var li=s.lasers.length-1;li>=0;li--){
  var shot=s.lasers[li];shot.y-=9;
  var hit=s.bricks.find(function(b){return b.hp>0&&shot.x>b.x&&shot.x<b.x+b.w&&shot.y>b.y&&shot.y<b.y+b.h;});
  if(hit){damage(s,hit,null,true);s.lasers.splice(li,1);}
  else if(shot.y<0)s.lasers.splice(li,1);
 }
 for(var bi=s.balls.length-1;bi>=0;bi--){
  var ball=s.balls[bi];
  if(ball.stuck){ball.x=paddle.x;ball.y=paddle.y-16;continue;}
  var speed=s.effects.slow>0?.77:1;
  // Three micro-steps avoid tunneling through bricks at high velocities.
  var died=false;
  for(var sub=0;sub<3;sub++){
   var oldx=ball.x,oldy=ball.y;
   ball.x+=ball.vx*speed/3;ball.y+=ball.vy*speed/3;
   if(ball.x<8){ball.x=8;ball.vx=Math.abs(ball.vx);emit(s,'wall',ball.x,ball.y);}
   else if(ball.x>WIDTH-8){ball.x=WIDTH-8;ball.vx=-Math.abs(ball.vx);emit(s,'wall',ball.x,ball.y);}
   if(ball.y<36){ball.y=36;ball.vy=Math.abs(ball.vy);emit(s,'wall',ball.x,ball.y);}
   if(ball.vy>0&&oldy<=paddle.y-8&&ball.y>=paddle.y-8&&
      Math.abs(ball.x-paddle.x)<paddle.w/2+8){
    var offset=clamp((ball.x-paddle.x)/(paddle.w*.5),-1,1);
    var magnitude=Math.min(8.15,4.65+s.level*.18+s.streak*.014);
    ball.vx=clamp(offset*magnitude*.83,-7.2,7.2);
    if(Math.abs(ball.vx)<.72)ball.vx=ball.vx<0?-.75:.75;
    ball.vy=-Math.sqrt(Math.max(8,magnitude*magnitude-ball.vx*ball.vx));
    if(s.version>=2&&s.tick-s.lastDamageTick>=900){
     var remaining=s.bricks.filter(function(b){return b.hp>0;});
     if(remaining.length>0&&remaining.length<=3){
      var dest=remaining.reduce(function(a,b){return Math.abs(b.x+b.w/2-ball.x)<Math.abs(a.x+a.w/2-ball.x)?b:a;});
      var dx=dest.x+dest.w/2-ball.x,dy=dest.y+dest.h/2-(paddle.y-9),distance=Math.sqrt(dx*dx+dy*dy)||1;
      ball.vx=magnitude*dx/distance;ball.vy=magnitude*dy/distance;
      emit(s,'assist',dest.x+dest.w/2,dest.y+dest.h/2);
     }
    }
    ball.y=paddle.y-9;s.combo=0;s.streak++;
    emit(s,'paddle',ball.x,ball.y);
    if(s.version>=4&&s.balls.length===1){
     if(s.catchLevel!==s.level){s.catchLevel=s.level;s.returns=0;}
     if(++s.returns===3){
      s.phase='READY';s.magnetUntil=s.tick+240;s.catchX=paddle.x;
      ball.x=paddle.x;ball.y=paddle.y-16;ball.stuck=true;ball.trail=[];
      emit(s,'magnet',ball.x,ball.y);
     }
    }
    break;
   }
   if(ball.y>HEIGHT+8){
    if(s.shield>0){s.shield--;ball.y=HEIGHT-13;ball.vy=-Math.abs(ball.vy);
     emit(s,'shield',ball.x,ball.y);}
    else{died=true;break;}
   }
   var hit=null;
   // The entire crystal field is above y=274; skip futile collision scans below it.
   for(var k=0;(s.version===1||ball.y-7<274)&&k<s.bricks.length;k++){
    var b=s.bricks[k];if(b.hp<=0)continue;
    if(ball.x+7>b.x&&ball.x-7<b.x+b.w&&ball.y+7>b.y&&ball.y-7<b.y+b.h){hit=b;break;}
   }
   if(hit){
    damage(s,hit,ball,false);
    if(!s.effects.fire){
     var fromLeft=oldx<=hit.x-7,fromRight=oldx>=hit.x+hit.w+7;
     if(fromLeft||fromRight){ball.vx*=-1;ball.x=oldx;}
     else {ball.vy*=-1;ball.y=oldy;}
    }
    break;
   }
  }
  if(died){s.balls.splice(bi,1);emit(s,'lost',ball.x,HEIGHT-9);}
 }
 if(!s.balls.length){
  s.lives--;s.combo=0;
  if(s.lives<=0){s.over=true;s.phase='OVER';emit(s,'over',paddle.x,paddle.y);}
  else{s.phase='READY';s.balls=[{x:paddle.x,y:paddle.y-16,vx:2.6,vy:-5.15,stuck:true,trail:[]}];emit(s,'life',paddle.x,paddle.y);}
 }
 if(!s.over&&!s.bricks.some(function(b){return b.hp>0})){
  s.score+=750*s.level;s.level++;emit(s,'level',WIDTH/2,170,s.level);
  if(s.version<5&&s.level>15){if(s.version>=2)s.level=15;s.over=true;s.won=true;s.phase='COMPLETE';emit(s,'complete',WIDTH/2,170);}
  else {s.magnetUntil=0;level(s);}
 }
 if(timedOut(s)&&!s.over){s.over=true;s.phase='TIME';emit(s,'timeout',WIDTH/2,HEIGHT/2);}
 return s;
}
function replay(seed,inputs,limit,version){
 version=version===5?5:version===4?4:version===3?3:version===1?1:2;
 var cap=maxTicks(version);
 if(!Array.isArray(inputs)||inputs.length>maxInputs(version))return null;
 var s=init(seed,version),idx=0,position=500;
 var last=-1;
 for(var i=0;i<inputs.length;i++){
  var e=inputs[i];
  if(!Array.isArray(e)||e.length!==3||!Number.isInteger(e[0])||!Number.isInteger(e[1])||
   !Number.isInteger(e[2])||e[0]<=last||e[0]<1||e[0]>cap||e[1]<0||e[1]>1000||
   (e[2]!==0&&e[2]!==1))return null;
  last=e[0];
 }
 var total=Number(limit);
 if(!Number.isInteger(total)||total<1||total>cap)return null;
 if(inputs.length&&inputs[inputs.length-1][0]>total)return null;
 for(var t=1;t<=total;t++){
  var launch=0;
  if(idx<inputs.length&&inputs[idx][0]===t){position=inputs[idx][1];launch=inputs[idx][2];idx++;}
  step(s,position,launch);
  if(s.over&&t!==total)return null;
 }
 return s.over?s:null;
}
return{init:init,step:step,replay:replay,WIDTH:WIDTH,HEIGHT:HEIGHT,MAX_TICKS:MAX_TICKS,
 MAX_INPUTS:MAX_INPUTS,maxTicks:maxTicks,maxInputs:maxInputs,kinds:kinds};
})();



