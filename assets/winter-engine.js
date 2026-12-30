// Shared by BOK PLAY and Apps Script. Cell indexes are row-major, starting at zero.
var BokWinter = (function(){
 'use strict';
 var size=6, limit=24;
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
 function ensure(s){
  if(hint(s).length)return;
  var i=next(s,6)*6+next(s,5);
  s.cells[i+1]=s.cells[i];
 }
 function start(seed){
  var s={seed:seed>>>0,cells:[],moves:0,score:0,target:0,stars:0};
  for(var i=0;i<36;i++)s.cells.push(next(s,5));
  ensure(s);s.target=next(s,5);
  return s;
 }
 function move(s,i){
  if(s.moves>=limit)return null;
  var g=group(s,i),earned=points(s,g);
  if(!earned)return null;
  var wish=s.cells[i]===s.target,falls=[];
  if(wish)s.stars++;
  s.score+=earned;s.moves++;
  g.forEach(function(j){s.cells[j]=-1;});
  for(var x=0;x<size;x++){
   var to=30+x;
   for(var j=to;j>=0;j-=size){
    if(s.cells[j]===-1)continue;
    s.cells[to]=s.cells[j];falls[to]=(to-j)/size;to-=size;
   }
   var depth=(to-x)/size+1;
   for(;to>=0;to-=size){s.cells[to]=next(s,5);falls[to]=depth;}
  }
  ensure(s);s.target=(s.target+1+next(s,4))%5;
  return {group:g,earned:earned,wish:wish,falls:falls};
 }
 function replay(seed,moves){
  if(!Array.isArray(moves)||moves.length!==limit)return null;
  var s=start(seed);
  for(var i=0;i<moves.length;i++)if(!move(s,moves[i]))return null;
  return s;
 }
 return {start:start,group:group,move:move,hint:hint,limit:limit,replay:replay};
})();
