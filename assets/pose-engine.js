/* BOK Pose Studio v1.0.0 — original rigid-piece puzzle engine (pure JS) */
const BokPoseBoard = (() => {
  const W=8,H=12;
  const poses=[
    {name:'Стойка',icon:'01',color:'#bd79b2',mask:['1','1','1'],asset:0},
    {name:'Уголок',icon:'02',color:'#d3a56f',mask:['110','110','111'],asset:1},
    {name:'Шаг',icon:'03',color:'#70bcb7',mask:['11','11','11'],asset:2},
    {name:'Клубочек',icon:'04',color:'#aa8ee2',mask:['11','11'],asset:3},
    {name:'Ласточка',icon:'05',color:'#e18d91',mask:['110','111','010'],asset:4},
    {name:'Растяжка',icon:'06',color:'#739fd6',mask:['110','111'],asset:5},
    {name:'Балерина',icon:'07',color:'#d4bd75',mask:['1','1','1','1'],asset:6},
    {name:'Мечтательница',icon:'08',color:'#9bc48d',mask:['100','111'],asset:7},
    {name:'Жемчужина',icon:'✦',color:'#e9d6a3',mask:['1'],asset:-1}
  ];
  const cellsOf=m=>m.flatMap((row,y)=>[...row].flatMap((v,x)=>v==='1'?[[x,y]]:[]));
  function shape(t,r=0){
    let m=poses[t].mask, w=m[0].length,h=m.length, cells=cellsOf(m);
    for(let i=0;i<((r%4)+4)%4;i++){cells=cells.map(([x,y])=>[h-1-y,x]);[w,h]=[h,w]}
    return {w,h,cells};
  }
  const abs=p=>shape(p.t,p.r).cells.map(([x,y])=>[x+p.x,y+p.y]);
  function fits(p, pieces, w=W,h=H){
    const occupied=new Set(pieces.flatMap(q=>abs(q).map(([x,y])=>y*w+x)));
    return abs(p).every(([x,y])=>x>=0&&x<w&&y>=0&&y<h&&!occupied.has(y*w+x));
  }
  function drop(p,pieces){let q={...p};while(fits({...q,y:q.y+1},pieces))q.y++;return q}
  function rotate(p,pieces,dir=1){
    const r=(p.r+dir+4)%4;
    for(const [dx,dy] of [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1],[0,-2]]){
      const q={...p,r,x:p.x+dx,y:p.y+dy};if(fits(q,pieces))return q
    }return p;
  }
  function filledRows(pieces){
    const rows=Array.from({length:H},()=>new Set());
    for(const p of pieces)for(const [x,y] of abs(p))if(y>=0&&y<H)rows[y].add(x);
    return rows.flatMap((s,y)=>s.size===W?[y]:[]);
  }
  function removeRows(pieces,rows){
    const hit=new Set(rows);return {removed:pieces.filter(p=>abs(p).some(([,y])=>hit.has(y))),kept:pieces.filter(p=>!abs(p).some(([,y])=>hit.has(y)))}
  }
  function settle(pieces){
    let arr=pieces.map(p=>({...p}));let moved=true,steps=0;
    while(moved&&steps++<H*arr.length+1){moved=false;arr.sort((a,b)=>b.y+shape(b.t,b.r).h-a.y-shape(a.t,a.r).h);
      for(let i=0;i<arr.length;i++){let p=arr[i],q={...p,y:p.y+1};if(fits(q,arr.filter((_,j)=>j!==i))){arr[i]=q;moved=true}}
    }return arr;
  }
  function bag(random=Math.random){let a=[0,1,2,3,4,5,6,7,8,8];for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
  return {W,H,poses,shape,abs,fits,drop,rotate,filledRows,removeRows,settle,bag}
})();

// Shared client/server deterministic ranked replay. No client score is accepted.
var BokPoseReplay=(function(){
  var MAX_LOG=40000,MAX_AGE=6*3600000;
  function rng(seed){var x=Number(seed)>>>0;if(!x)x=1;return function(){x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
  function flexOrder(current,random){var a=[0,1,2,3,4,5,6,7].filter(t=>t!==current);for(var i=a.length-1;i>0;i--){var j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  function replay(seed,log){
    if(typeof log!=='string'||!log.length||log.length>MAX_LOG||!/^[LRTHDGKFP]+$/.test(log))return null;
    var random=rng(seed),pieces=[],queue=[],active=null,uid=0,score=0,rows=0,parts=0,dolls=0,flex=1,pearl=1,over=false,placements=0;
    function ensure(){while(queue.length<3)queue.push(...BokPoseBoard.bag(random));}
    function spawn(){ensure();var t=queue.shift();ensure();active={id:++uid,t:t,r:0,x:Math.floor((BokPoseBoard.W-BokPoseBoard.shape(t).w)/2),y:0};if(!BokPoseBoard.fits(active,pieces)){active=null;over=true;}}
    function place(){pieces.push({...active});score+=BokPoseBoard.shape(active.t,active.r).cells.length*5;placements++;active=null;var chain=0,pending=false,loops=0;
      while(loops++<BokPoseBoard.H*2+10){var full=BokPoseBoard.filledRows(pieces);
        if(full.length){chain++;var r=BokPoseBoard.removeRows(pieces,full);pieces=BokPoseBoard.settle(r.kept);rows+=full.length;score+=full.length*100*chain+r.removed.length*15;parts+=full.length;
          while(parts>=6){parts-=6;dolls++;score+=500;flex=Math.min(5,flex+1);pearl=Math.min(5,pearl+1);pending=true;}continue;}
        if(pending){pending=false;pieces=BokPoseBoard.settle(pieces.filter(p=>!BokPoseBoard.abs(p).some(([,y])=>y>=BokPoseBoard.H-2)));continue;}break;
      }spawn();
    }
    function move(dx,dy){var q={...active,x:active.x+dx,y:active.y+dy};if(!BokPoseBoard.fits(q,pieces))return false;active=q;return true;}
    spawn();for(var i=0;i<log.length;i++){
      if(over||!active)return null;var c=log[i];
      if(c==='L'){if(!move(-1,0))return null;}
      else if(c==='R'){if(!move(1,0))return null;}
      else if(c==='T'){var q=BokPoseBoard.rotate(active,pieces,1);if(q===active)return null;active=q;}
      else if(c==='G'){if(!move(0,1))return null;}
      else if(c==='D'){if(move(0,1))score++;else place();}
      else if(c==='K'){if(BokPoseBoard.fits({...active,y:active.y+1},pieces))return null;place();}
      else if(c==='H'){var d=BokPoseBoard.drop(active,pieces);score+=Math.max(0,d.y-active.y)*2;active=d;place();}
      else if(c==='P'){if(!pearl||active.t===8)return null;var p=BokPoseBoard.abs(active).find(([x,y])=>BokPoseBoard.fits({...active,t:8,r:0,x,y},pieces));if(!p)return null;active={...active,t:8,r:0,x:p[0],y:p[1]};pearl--;}
      else if(c==='F'){if(!flex||active.t===8)return null;var available=flexOrder(active.t,random),found=false;
        for(var t of available){for(var dx of [0,-1,1,-2,2]){var p={...active,t:t,r:0,x:active.x+dx};if(BokPoseBoard.fits(p,pieces)){active=p;flex--;found=true;break;}}if(found)break;}}
      else return null;
    }
    return {over:over,score:score,rows:rows,level:1+Math.floor(rows/5),dolls:dolls,placements:placements};
  }
  return {rng:rng,flexOrder:flexOrder,replay:replay,MAX_LOG:MAX_LOG,MAX_AGE:MAX_AGE};
})();
if(typeof module!=='undefined')module.exports={BokPoseBoard,BokPoseReplay};
