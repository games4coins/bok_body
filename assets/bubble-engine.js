/* BOK PLAY Pearl Bubble: deterministic rules shared by browser & GAS.
 * Do not trust client score: server replays every angle against this engine.
 * v1 deliberately uses angle-only shots, no device speed or wall-clock physics.
 */
var BokBubbleEngine=(function(){
 'use strict';
 var W=9,H=12,COLORS=5,MAX=120,MAX_V4=4000,SCENE_LENGTH=24;
 function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function idx(r,c){return r*W+c;}
 function at(s,r,c){return r<0||c<0||r>=H||c>=W?-1:s.cells[idx(r,c)];}
 function nbr(r,c){
   var v=[[r,c-1],[r,c+1],[r-1,c],[r+1,c]];
   if(r%2){v.push([r-1,c+1],[r+1,c+1]);}
   else{v.push([r-1,c-1],[r+1,c-1]);}
   return v.filter(function(p){return p[0]>=0&&p[0]<H&&p[1]>=0&&p[1]<W;});
 }
 function color(s){return 1+Math.floor(random(s)*Math.min(s.v4?7:COLORS,4+Math.floor((s.level-1)/3)));}
 function populate(s,rows){
   for(var r=0;r<rows;r++)for(var c=0;c<W;c++)
     s.cells[idx(r,c)]=(r===rows-1&&random(s)<.18)?0:color(s);
 }
 function init(seed,version){
   if(version>=5)return init5(seed);
   var s={seed:(Number(seed)>>>0)||1,cells:Array(W*H).fill(0),
     next:0,score:0,shots:0,level:1,combo:0,over:false,won:false,
     v2:version>=2,v3:version>=3,v4:version>=4,scene:1,sceneShots:0,bombs:0,freeze:0};
   populate(s,4);s.next=color(s);return s;
 }
 function position(r,c){return {x:c+(r%2)*.5,y:r*.866};}
 function occupied(s,x,y){
   for(var r=0;r<H;r++)for(var c=0;c<W;c++){
     if(!at(s,r,c))continue;
     var p=position(r,c),dx=x-p.x,dy=y-p.y;
     if(dx*dx+dy*dy<.88)return true;
   }
   return false;
 }
 function nearestEmpty(s,x,y){
   var best=-1,dist=1e9;
   for(var r=0;r<H;r++)for(var c=0;c<W;c++){
     if(at(s,r,c))continue;
     // Only top row or adjacent to an existing pearl may be placed.
     if(r!==0&&!nbr(r,c).some(function(p){return at(s,p[0],p[1])>0;}))continue;
     var p=position(r,c),d=(p.x-x)*(p.x-x)+(p.y-y)*(p.y-y);
     if(d<dist){dist=d;best=idx(r,c);}
   }
   return best;
 }
 function flood(s,start,equalColor){
   var out=[],seen={},stack=[start],v=s.cells[start];
   while(stack.length){
     var n=stack.pop();if(seen[n])continue;seen[n]=true;
     if(!s.cells[n]||(equalColor&&s.cells[n]!==v))continue;
     out.push(n);
     nbr(Math.floor(n/W),n%W).forEach(function(p){var m=idx(p[0],p[1]);if(!seen[m])stack.push(m);});
   }
   return out;
 }
 function drop(s){
   var reachable={},todo=[];
   for(var c=0;c<W;c++)if(s.cells[c])todo.push(c);
   while(todo.length){
     var n=todo.pop();if(reachable[n]||!s.cells[n])continue;
     reachable[n]=true;
     nbr(Math.floor(n/W),n%W).forEach(function(p){var m=idx(p[0],p[1]);if(!reachable[m])todo.push(m);});
   }
   var fallen=[];
   for(var j=0;j<s.cells.length;j++)if(s.cells[j]&&!reachable[j]){fallen.push(j);s.cells[j]=0;}
   return fallen;
 }
 function cadence(s){return s.v3?Math.max(4,9-Math.floor((s.level-1)/2)):9;}
 function tier(s){return s.v3?Math.min(10,1+Math.floor(s.shots/8)):s.level;}
 function lowerRows(s){
   for(var r=H-1;r>=1;r--)for(var c=0;c<W;c++)s.cells[idx(r,c)]=s.cells[idx(r-1,c)];
   for(var x=0;x<W;x++)s.cells[x]=color(s);
 }
 function shot(s,angle){
   if(s.v5)return shot5(s,angle);
   if(s.over||(!s.v4&&s.shots>=MAX))return {ok:false,error:'Игра закончена'};
   angle=Number(angle);
   if(!Number.isInteger(angle)||angle< -75||angle>75)return {ok:false,error:'Неверное направление'};
   var x=4.25,y=H*.866+1.1,rad=angle*Math.PI/180;
   var vx=Math.sin(rad)*.12,vy=-Math.cos(rad)*.12;
   var path=[{x:x,y:y}],steps=0;
   for(;steps<250;steps++){
     x+=vx;y+=vy;
     if(x<0){x=-x;vx=Math.abs(vx);}else if(x>8.5){x=17-x;vx=-Math.abs(vx);}
     if(steps%4===0)path.push({x:x,y:y});
     if(y<=0||occupied(s,x,y))break;
   }
   var cell=nearestEmpty(s,x,y);
   if(cell<0){s.over=true;return {ok:false,error:'Поле заполнено'};}
   var pearl=s.next,bombUsed=!!(s.v2&&s.bombs>0);
   if(bombUsed)s.bombs--;
   s.cells[cell]=pearl;s.next=color(s);s.shots++;if(s.v4)s.sceneShots++;
   var previousLevel=s.level,group=flood(s,cell,true),removed=[],fallen=[],gain=0,bonus=0,boost='';
   if(bombUsed){
     // Awarded power-up automatically detonates the next shot on impact.
     // No client-declared booster use: the server derives it from replay.
     var r0=Math.floor(cell/W),c0=cell%W;
     removed=[cell];nbr(r0,c0).forEach(function(p){
       var n=idx(p[0],p[1]);if(s.cells[n])removed.push(n);
     });
     removed.forEach(function(n){s.cells[n]=0;});
     fallen=drop(s);s.combo=Math.min(8,s.combo+1);
     gain=(removed.length*48+fallen.length*55)*s.combo;
     boost='bomb';
   }else if(group.length>=3){
     group.forEach(function(n){s.cells[n]=0;});
     removed=group;fallen=drop(s);
     s.combo=Math.min(8,s.combo+1);
     gain=(group.length*30+fallen.length*55)*s.combo;
     if(s.v2&&group.length>=5){
       bonus=(group.length-4)*85;
       s.bombs=Math.min(2,s.bombs+1);
       boost='pearl-burst';
       if(group.length>=7){s.freeze=Math.min(2,s.freeze+1);boost='super-combo';}
       if(group.length>=10){bonus+=250;s.bombs=2;boost='royal-cascade';}
       gain+=bonus;
     }
   }else s.combo=0;
   s.score+=gain;
   var sceneUp=false,cleared=s.cells.every(function(v){return v===0;});
   if(s.v4){
     // New themed field every 24 shots (or after a full clear). The shot supply
     // never ends the game: only contact with the danger row is a loss.
     if(s.shots%8===0||cleared)s.level++;
     var danger=s.cells.slice((H-1)*W).some(function(v){return v!==0;});
     if(!danger&&(cleared||s.sceneShots>=SCENE_LENGTH)){
       s.scene++;sceneUp=true;s.sceneShots=0;
       s.level=Math.max(s.level,1+3*(s.scene-1));
       s.cells.fill(0);populate(s,Math.min(7,3+Math.floor((s.scene+1)/2)));
       s.score+=300*s.scene;s.next=color(s);
     }else if(!danger&&s.shots%cadence(s)===0){
       if(s.freeze>0)s.freeze--;else lowerRows(s);
     }
   }else if(cleared){
     s.level++;s.score+=500*s.level;
     populate(s,Math.min(6,3+Math.floor(s.level/3)));
   }else if(s.v3){
     s.level=Math.max(s.level,tier(s));
     if(s.shots%cadence(s)===0){
       if(s.freeze>0)s.freeze--;else lowerRows(s);
     }
   }else if(s.shots%9===0){
     if(s.v2&&s.freeze>0)s.freeze--;
     else lowerRows(s);
   }
   if(s.cells.slice((H-1)*W).some(function(v){return v!==0;}))s.over=true;
   if(!s.v4&&s.shots>=MAX){s.over=true;s.won=true;}
   return {ok:true,cell:cell,color:pearl,removed:removed,fallen:fallen,
      gain:gain,bonus:bonus,boost:boost,bombUsed:bombUsed,
      bombs:s.bombs,freeze:s.freeze,path:path,score:s.score,level:s.level,levelUp:s.level>previousLevel,
      scene:s.scene,sceneUp:sceneUp,sceneShots:s.sceneShots,descentEvery:cadence(s),combo:s.combo,over:s.over};
 }

 // V5: wider 11-column board, contact-based snapping, deterministic super
 // pearls and replayable chain reactions. All V1-V4 rules above stay intact.
 var W5=11,H5=14,C5=8;
 function i5(r,c){return r*W5+c;}
 function p5(r,c){return{x:c+(r%2)*.5,y:r*.866};}
 function near5(r,c){
  var arr=[[r,c-1],[r,c+1],[r-1,c],[r+1,c]];
  if(r%2)arr.push([r-1,c+1],[r+1,c+1]);
  else arr.push([r-1,c-1],[r+1,c-1]);
  return arr.filter(function(p){return p[0]>=0&&p[0]<H5&&p[1]>=0&&p[1]<W5;});
 }
 function color5(s){
  // Saturated, distinct color IDs; progressively introduce up to seven.
  return 1+Math.floor(random(s)*Math.min(7,5+Math.floor((s.scene-1)/2)));
 }
 function populate5(s,rows){
  for(var r=0;r<rows;r++)for(var c=0;c<W5;c++)
   s.cells[i5(r,c)]=(r===rows-1&&random(s)<.14)?0:color5(s);
  // Super pearls appear on board, not in the projectile queue.
  var count=Math.min(4,1+Math.floor(s.scene/2));
  for(var j=0;j<count;j++){
   var rr=1+Math.floor(random(s)*Math.max(1,rows-1)),cc=Math.floor(random(s)*W5);
   if(s.cells[i5(rr,cc)])s.cells[i5(rr,cc)]=C5;
  }
 }
 function init5(seed){
  var s={seed:(Number(seed)>>>0)||1,cells:Array(W5*H5).fill(0),
   next:0,score:0,shots:0,level:1,combo:0,over:false,won:false,
   v2:true,v3:true,v4:true,v5:true,version:5,width:W5,height:H5,
   scene:1,sceneShots:0,bombs:0,freeze:0};
  populate5(s,4);s.next=color5(s);return s;
 }
 function trace5(s,angle){
  var rad=angle*Math.PI/180,x=5.25,y=H5*.866+1.1,
      vx=Math.sin(rad)*.078,vy=-Math.cos(rad)*.078,
      path=[{x:x,y:y}],hit=-1,steps=0;
  for(steps=0;steps<700;steps++){
   x+=vx;y+=vy;
   if(x<0){x=-x;vx=Math.abs(vx);}
   if(x>W5-.5){x=2*(W5-.5)-x;vx=-Math.abs(vx);}
   if(steps%3===0)path.push({x:x,y:y});
   if(y<=0)break;
   var best=1e9;
   // Check only nearby grid cells, not every pearl on every 78/1000-unit
   // physics step. The search window contains every possible true contact.
   var firstRow=Math.max(0,Math.floor(y/.866)-2),
       lastRow=Math.min(H5-1,Math.ceil(y/.866)+2);
   for(var r=firstRow;r<=lastRow;r++){
    var shift=(r%2)*.5,firstCol=Math.max(0,Math.floor(x-shift)-2),
        lastCol=Math.min(W5-1,Math.ceil(x-shift)+2);
    for(var c=firstCol;c<=lastCol;c++){
     var n=i5(r,c);if(!s.cells[n])continue;
     var pt=p5(r,c),dx=x-pt.x,dy=y-pt.y,d=dx*dx+dy*dy;
     if(d<=.89&&d<best){best=d;hit=n;}
    }
   }
   if(hit>=0)break;
  }
  path.push({x:x,y:y});
  var candidates=[];
  if(hit>=0){
   var hr=Math.floor(hit/W5),hc=hit%W5;
   candidates=near5(hr,hc).map(function(v){return i5(v[0],v[1]);})
    .filter(function(n){return !s.cells[n];});
  }else if(y<=0){
   for(var t=0;t<W5;t++)if(!s.cells[t])candidates.push(t);
  }
  if(!candidates.length)return{path:path,cell:-1,hit:hit,x:x,y:y};
  candidates.sort(function(a,b){
   var ap=p5(Math.floor(a/W5),a%W5),bp=p5(Math.floor(b/W5),b%W5);
   var da=(ap.x-x)*(ap.x-x)+(ap.y-y)*(ap.y-y);
   var db=(bp.x-x)*(bp.x-x)+(bp.y-y)*(bp.y-y);
   return da-db||a-b;
  });
  return {path:path,cell:candidates[0],hit:hit,x:x,y:y};
 }
 function flood5(s,start,colorOnly){
  var c=s.cells[start],stack=[start],seen={},out=[];
  while(stack.length){
   var n=stack.pop();if(seen[n]||!s.cells[n]||(colorOnly&&s.cells[n]!==c))continue;
   seen[n]=true;out.push(n);
   near5(Math.floor(n/W5),n%W5).forEach(function(v){stack.push(i5(v[0],v[1]));});
  }
  return out;
 }
 function drop5(s){
  var stack=[],seen={},fallen=[];
  for(var c=0;c<W5;c++)if(s.cells[c])stack.push(c);
  while(stack.length){
   var n=stack.pop();if(seen[n]||!s.cells[n])continue;seen[n]=true;
   near5(Math.floor(n/W5),n%W5).forEach(function(v){stack.push(i5(v[0],v[1]));});
  }
  for(var i=0;i<s.cells.length;i++)if(s.cells[i]&&!seen[i]){fallen.push(i);s.cells[i]=0;}
  return fallen;
 }
 function danger5(s){return s.cells.slice((H5-1)*W5).some(function(v){return v!==0;});}
 function lower5(s){
  for(var r=H5-1;r>=1;r--)for(var c=0;c<W5;c++)s.cells[i5(r,c)]=s.cells[i5(r-1,c)];
  for(var c=0;c<W5;c++)s.cells[c]=color5(s);
 }
 function shot5(s,angle){
  if(s.over)return {ok:false,error:'Игра закончена'};
  angle=Number(angle);
  if(!Number.isInteger(angle)||angle< -75||angle>75)return {ok:false,error:'Неверное направление'};
  var trace=trace5(s,angle);
  if(trace.cell<0){
   // A blocked landing is a valid final shot. Record it for deterministic
   // leaderboard replay; rejecting it would strand a finished client game.
   s.shots++;s.sceneShots++;s.over=true;
   return {ok:true,cell:-1,color:s.next,removed:[],fallen:[],chain:[],
    gain:0,bonus:0,boost:'',bombUsed:false,bombs:s.bombs,freeze:s.freeze,
    path:trace.path,score:s.score,level:s.level,levelUp:false,
    scene:s.scene,sceneUp:false,sceneShots:s.sceneShots,
    descentEvery:cadence(s),combo:s.combo,over:true};
  }
  var cell=trace.cell,pearl=s.next,previousLevel=s.level,removed=[],fallen=[],
      chain=[],gain=0,boost='',bonus=0,bombUsed=s.bombs>0;
  if(bombUsed)s.bombs--;
  s.cells[cell]=pearl;s.next=color5(s);s.shots++;s.sceneShots++;
  var group=flood5(s,cell,true),erase={},queue=[],seenSuper={};
  if(bombUsed){
   // Earned bomb always detonates the closest cluster upon impact.
   queue.push(cell);boost='bomb';
  }else{
   if(group.length>=3)group.forEach(function(n){erase[n]=true;});
   // Touching a gold super pearl detonates it; explosions chain to others.
   near5(Math.floor(cell/W5),cell%W5).forEach(function(v){
    var n=i5(v[0],v[1]);if(s.cells[n]===C5)queue.push(n);
   });
   if(group.length>=5){
    s.bombs=Math.min(2,s.bombs+1);bonus+=(group.length-4)*75;
    boost=group.length>=7?'super-combo':'pearl-burst';
    if(group.length>=7)s.freeze=Math.min(2,s.freeze+1);
   }
  }
  // Chain reaction: every super sphere in the blast radius bursts in turn.
  var rounds=0;
  while(queue.length&&rounds<12){
   var center=queue.shift(),special=s.cells[center]===C5;
   if(seenSuper[center])continue;
   seenSuper[center]=true;
   chain.push(center);
   var pt=p5(Math.floor(center/W5),center%W5),radius=special?2.45:1.75;
   for(var n=0;n<s.cells.length;n++)if(s.cells[n]){
    var q=p5(Math.floor(n/W5),n%W5);
    if((q.x-pt.x)*(q.x-pt.x)+(q.y-pt.y)*(q.y-pt.y)<=radius*radius){
     if(s.cells[n]===C5&&!seenSuper[n])queue.push(n);
     erase[n]=true;
    }
   }
   rounds++;
  }
  if(chain.length)boost=chain.length>1?'super-chain':'super-pearl';
  removed=Object.keys(erase).map(Number);
  if(removed.length){
   removed.forEach(function(n){s.cells[n]=0;});
   fallen=drop5(s);s.combo=Math.min(8,s.combo+1);
   gain=(removed.length*35+fallen.length*55)*s.combo+
    bonus+chain.length*125+(chain.length>1?chain.length*150:0);
  }else s.combo=0;
  s.score+=gain;
  var cleared=s.cells.every(function(v){return !v;}),sceneUp=false;
  if(s.shots%8===0||cleared)s.level++;
  if(!danger5(s)&&(cleared||s.sceneShots>=SCENE_LENGTH)){
   s.scene++;sceneUp=true;s.sceneShots=0;
   s.level=Math.max(s.level,1+3*(s.scene-1));
   s.cells.fill(0);populate5(s,Math.min(8,3+Math.floor((s.scene+1)/2)));
   s.score+=300*s.scene;s.next=color5(s);
  }else if(!danger5(s)&&s.shots%cadence(s)===0){
   if(s.freeze>0)s.freeze--;else lower5(s);
  }
  s.over=danger5(s);
  return {ok:true,cell:cell,color:pearl,removed:removed,fallen:fallen,
   gain:gain,bonus:bonus,boost:boost,bombUsed:bombUsed,chain:chain,
   bombs:s.bombs,freeze:s.freeze,path:trace.path,score:s.score,level:s.level,
   levelUp:s.level>previousLevel,scene:s.scene,sceneUp:sceneUp,
   sceneShots:s.sceneShots,descentEvery:cadence(s),combo:s.combo,over:s.over};
 }
 function preview5(s,angle){
  if(!s||!s.v5||s.over)return null;
  if(!Number.isInteger(angle)||angle< -75||angle>75)return null;
  return trace5(s,angle);
 }
 function replay(seed,angles,version){
   if(!Array.isArray(angles)||angles.length>(version>=4?MAX_V4:MAX))return null;
   var s=init(seed,version);
   for(var i=0;i<angles.length;i++){
     var r=shot(s,angles[i]);if(!r.ok)return null;
     if(s.over&&i!==angles.length-1)return null;
   }
   return s;
 }
 return {W:W,H:H,W5:W5,H5:H5,MAX:MAX,MAX_V4:MAX_V4,SCENE_LENGTH:SCENE_LENGTH,init:init,shot:shot,replay:replay,preview:preview5,position:position,cadence:cadence};
})();