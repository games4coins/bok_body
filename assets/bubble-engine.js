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
 function replay(seed,angles,version){
   if(!Array.isArray(angles)||angles.length>(version>=4?MAX_V4:MAX))return null;
   var s=init(seed,version);
   for(var i=0;i<angles.length;i++){
     var r=shot(s,angles[i]);if(!r.ok)return null;
     if(s.over&&i!==angles.length-1)return null;
   }
   return s;
 }
 return {W:W,H:H,MAX:MAX,MAX_V4:MAX_V4,SCENE_LENGTH:SCENE_LENGTH,init:init,shot:shot,replay:replay,position:position,cadence:cadence};
})();