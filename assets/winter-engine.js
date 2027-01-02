// Shared by BOK PLAY and Apps Script. Cell indexes are row-major, starting at zero.
function bokWinterRules(connected,sheep,smart){
 'use strict';
 var size=6, limit=36;
 function next(s,n){
  s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;
  return Math.floor(s.seed*n/4294967296);
 }
 function group(s,i){
  if(!Number.isInteger(i)||i<0||i>=36)return [];
  var cells=[i],color=s.cells[i];
  for(var k=0;k<cells.length;k++){
   var j=cells[k];
   [j-6,j+6,j%6?j-1:-1,j%6<5?j+1:-1].forEach(function(v){
    if(s.cells[v]===color&&cells.indexOf(v)<0)cells.push(v);
   });
  }
  return cells;
 }
 function hint(s){
  var visited={},best=[],max=0;
  for(var i=0;i<36;i++){
   if(visited[i])continue;
   var g=group(s,i);
   g.forEach(function(j){visited[j]=1;});
   var value=points(s,g);
   if(value>max){best=g;max=value;}
  }
  return best;
 }
 function points(s,g){
  var n=g.length;
  return n<2?0:n*(10*n+(s.cells[g[0]]===s.target?30:0));
 }
 function lines(c){
  var runs=[],all=[],longest=0,cross=false;
  for(var d of [1,6]){
   for(var i=0;i<36;i++){
    var pos=d===1?i%6:Math.floor(i/6);
    if(pos>3||pos&&c[i-d]===c[i])continue;
    var run=[i];
    for(var k=1;pos+k<6&&c[i+k*d]===c[i];k++)run.push(i+k*d);
    if(run.length<3)continue;
    runs.push(run);longest=Math.max(longest,run.length);
    run.forEach(function(j){if(all.indexOf(j)<0)all.push(j);else cross=true;});
   }
  }
  return {group:all,longest:longest,cross:cross,count:runs.length};
 }
 // Only a moved ball can start a match. Its entire orthogonal component burns.
 function clusters(c,changed){
  var all=[],seen=[],count=0,largest=0,base=0;
  for(var i of changed){
   if(seen[i])continue;
   var part=group({cells:c},i);
   part.forEach(function(j){seen[j]=true;});
   if(part.length<3)continue;
   count++;base+=part.length*part.length;largest=Math.max(largest,part.length);all=all.concat(part);
  }
  var shape=lines(c.map(function(v,j){return all.includes(j)?v:-1-j;}));
  shape.group=all;shape.count=Math.max(count,shape.count);shape.largest=largest;shape.base=base;
  return shape;
 }
 function swap(c,a,b){
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=36||b>=36||
     Math.abs(a%6-b%6)+Math.abs(Math.floor(a/6)-Math.floor(b/6))!==1||c[a]===c[b])return null;
  var copy=c.slice();copy[a]=c[b];copy[b]=c[a];
  var match=connected?clusters(copy,[a,b]):lines(copy);
  if(!match.group.includes(a)&&!match.group.includes(b))return null;
  return {cells:copy,match:match};
 }
 function suggest(s){
  var best=null;
  for(var i=0;i<36;i++)for(var j of [i+1,i+6]){
   var x=swap(s.cells,i,j);
   if(x&&(!best||x.match.group.length>best.group.length))best={a:i,b:j,group:x.match.group};
  }
  return best;
 }
 function settle(s,removed,depth){
  var falls=[];
  removed.forEach(function(j){s.cells[j]=-1;});
  for(var x=0;x<size;x++){
   var to=30+x;
   for(var j=to;j>=0;j-=size){
    if(s.cells[j]===-1)continue;
    s.cells[to]=s.cells[j];falls[to]=(to-j)/size;to-=size;
   }
   var depth=(to-x)/size+1;
   for(;to>=0;to-=size){s.cells[to]=next(s,5);falls[to]=depth;}
  }
  if(connected){
   // Avoid long self-playing chains from newly spawned balls.
   for(var j=35;j>=0;j--){
    if(!falls[j]||j>=falls[j]*6)continue;
    if(!depth&&next(s,3)===0)continue;
    for(var tries=0;tries<5&&group(s,j).length>=3;tries++)s.cells[j]=(s.cells[j]+1)%5;
   }
  }
  return falls;
 }
 function fresh(s){
  s.cells=[];
  for(var i=0;i<36;i++){
   var v=next(s,5);
   while((i%6>=2&&v===s.cells[i-1]&&v===s.cells[i-2])||
    (i>=12&&v===s.cells[i-6]&&v===s.cells[i-12]))v=(v+1)%5;
   s.cells.push(v);
  }
  if(!hint(s).length){s.cells[0]=s.cells[1];if(lines(s.cells).group.length)fresh(s);}
 }
 function start(seed){
  var s={seed:seed>>>0,moves:0,left:limit,score:0,target:0,stars:0,freeze:0,
   bonus:0,streak:0,swaps:0,chains:0,best:1,quads:0};
  fresh(s);s.target=next(s,5);return s;
 }
 // Taps are 0..35. A directed slide is 36 + origin * 36 + destination.
 // Resolve gravity and all cascades first. Protect every ball in a legal
 // one-slide match, including stationary neighbours and both moving pieces.
 function graze(s,frame,previousTarget){
  var c=s.cells,protectedCells=[],pool=[],bites=[];
  for(var i=0;i<36;i++){
   if(c[i]===previousTarget||c[i]===s.target||group(s,i).length>1)protectedCells[i]=true;
   for(var j of [i+1,i+6]){
    if(j>=36||(j===i+1&&j%6===0)||c[i]===c[j])continue;
    var a=c[i],b=c[j];c[i]=b;c[j]=a;
    for(var k of [i,j]){
     var part=group(s,k);
     if(part.length>=3){
      protectedCells[i]=protectedCells[j]=true;
      part.forEach(function(p){protectedCells[p]=true;});
     }
    }
    c[i]=a;c[j]=b;
   }
  }
  for(var i=0;i<36;i++)if(!protectedCells[i])pool.push(i);
  // A separate stream keeps the next wish and refills independent of the sheep.
  var rng={seed:s.seed},before=c.slice();
  while(pool.length&&bites.length<3){
   var p=pool.splice(next(rng,pool.length),1)[0],old=c[p];
   if(group(s,p).length!==1)continue;
   var start=next(rng,5),pick=old;
   for(var t=0;t<5;t++){
    var color=(start+t)%5;
    if(color===old)continue;
    c[p]=color;
    var length=group(s,p).length;
    if(length===2){pick=color;break;}
    if(length===1)pick=color;
   }
   c[p]=pick;
   if(pick!==old)bites.push(p);
  }
  if(bites.length){frame.snacks=before;frame.bites=bites;frame.after=c.slice();}
 }
 function move(s,i){
  if(!s.left||!Number.isInteger(i)||i<0||i>=1332)return null;
  var slide=i>=36,a=slide?Math.floor((i-36)/36):i,b=i%36;
  var match;
  if(slide){
   var x=swap(s.cells,a,b);if(!x)return null;
   s.cells=x.cells;match=x.match;s.swaps++;
  }else{
   var g=group(s,i);if(g.length<2)return null;
   match=connected&&g.length>=3?clusters(s.cells,[i]):{group:g,count:1,longest:0,cross:false};
  }
  var result={frames:[],earned:0,steps:0,ice:0,free:s.freeze>0,slide:slide,wish:false};
  if(s.freeze)s.freeze--;else s.left--;
  s.moves++;
  while(match.group.length){
   var cells=match.group,n=cells.length,depth=result.frames.length;
   var wants=cells.filter(function(j){return s.cells[j]===s.target;}).length;
   if(!depth)s.streak=wants?s.streak+1:0;
   if(wants)result.wish=true;
   var square=cells.some(function(j){return j%6!==5&&cells.includes(j+1)&&cells.includes(j+6)&&cells.includes(j+7);});
   var multi=Math.min(5,1+depth+Math.min(2,Math.max(0,s.streak-1))+(match.count>1?1:0));
   var earned=((match.base||n*n)*10+30*wants+(slide&&!depth?60:0))*multi;
   var ice=match.cross||match.longest>=5||square;
   var more=match.longest===4||match.largest>=5||(!slide&&!depth&&n>=5);
   if(ice||more)s.quads++;
   var gain=Math.min(18-s.bonus,ice?2:more?1:0);
   s.bonus+=gain;
   if(ice){result.ice+=gain;s.freeze+=gain;}
   else {result.steps+=gain;s.left+=gain;}
   var frame={group:cells,before:s.cells.slice(),earned:earned,multi:multi,
    label:match.cross?'Перекрёсток':square?'Квадрат':match.longest>=4?match.longest+' в ряд':match.count>1?(connected?'Двойная фигура':'Двойной ряд'):connected&&match.largest>=4?'Фигура':depth?'Каскад':slide?'Сдвиг':n>=5?'Букет':''};
   var removed=cells;
   if(sheep&&!smart&&n>=5){
    // Eat three distinct survivors before gravity. Refill first only on a near-clear.
    if(n>33){
     var firstFall=settle(s,cells,depth);
     frame.refill=s.cells.slice();removed=[];
    }
    var pool=[];
    for(var pos=0;pos<36;pos++)if(!removed.includes(pos))pool.push(pos);
    frame.bites=[];
    for(var bite=0;bite<3;bite++)frame.bites.push(pool.splice(next(s,pool.length),1)[0]);
    removed=removed.concat(frame.bites);
   }
   frame.falls=settle(s,removed,depth);
   s.score+=earned;result.earned+=earned;
   match=connected?clusters(s.cells,s.cells.map(function(_,j){return j;}).filter(function(j){return frame.falls[j]>0||(frame.refill&&firstFall[j]>0);})):lines(s.cells);
   if((depth>=11&&match.group.length)||(!match.group.length&&!hint(s).length)){
    fresh(s);match=lines(s.cells);frame.shuffle=true;
   }
   frame.after=s.cells.slice();result.frames.push(frame);
  }
  if(result.frames.length>1)s.chains++;
  s.best=Math.max(s.best,result.frames.length);
  if(result.wish)s.stars++;
  if(!s.left&&s.freeze){s.freeze--;s.left++;}
  var previousTarget=s.target;
  s.target=(s.target+1+next(s,4))%5;
  if(smart&&result.frames.some(function(f){return f.group.length>=5;}))
   graze(s,result.frames[result.frames.length-1],previousTarget);
  return result;
 }
 function replay(seed,moves){
  if(!Array.isArray(moves)||moves.length<limit||moves.length>limit+18)return null;
  var s=start(seed);
  for(var i=0;i<moves.length;i++)if(!move(s,moves[i]))return null;
  return s.left?null:s;
 }
 return {start:start,group:group,move:move,hint:hint,suggest:suggest,swap:swap,limit:limit,replay:replay};
}
var BokWinter=bokWinterRules(true,true,true);
