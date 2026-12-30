const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
async function run(width,lite,reduce,permission){
 const events={},storage={},callbacks=new Map(),draws=[];
 let canvas,id=0;
 const ctx=new Proxy({translate:(x,y)=>draws.push([x,y])},{get:(t,k)=>t[k]||(()=>{})});
 const h=(tag,attrs,...kids)=>({...attrs,tag,kids,setAttribute(k,v){this[k]=v},getContext:()=>ctx});
 const host={Math:Object.assign(Object.create(Math),{random:()=>.42}),innerWidth:width,innerHeight:820,devicePixelRatio:3,
  Nomerok:{h,store:(k,v)=>v===undefined?storage[k]:storage[k]=v,gridQuality:{isLite:()=>lite},toast(){}},
  DeviceOrientationEvent:{requestPermission:async()=>permission},screen:{orientation:{angle:0}},
  addEventListener:(k,fn)=>events[k]=fn,removeEventListener:k=>delete events[k],
  requestAnimationFrame:fn=>{callbacks.set(++id,fn);return id},cancelAnimationFrame:i=>callbacks.delete(i),
  matchMedia:()=>({matches:reduce}),MutationObserver:class{observe(){}},
  document:{hidden:false,createElement:h,body:{appendChild:c=>canvas=c},addEventListener:(k,fn)=>events[k]=fn}};
 host.window=host;
 const start=()=>vm.runInNewContext(fs.readFileSync('assets/snow.js','utf8'),host);
 start();
 const [toggle,tilt]=host.BokSnow.controls.kids;
 assert.equal(canvas.hidden,reduce);if(reduce)toggle.onclick();
 assert.equal(callbacks.size,1);assert(!events.deviceorientation);
 await tilt.onclick();
 assert.equal(!!events.deviceorientation,permission==='granted');
 const next=t=>{draws.length=0;const cb=callbacks.get(id);callbacks.delete(id);cb(t);return draws.map(d=>d[0]);};
 const first=next(50);
 if(events.deviceorientation){
  events.deviceorientation({gamma:45,beta:0});
  let prev=first;
  for(let i=2;i<=20;i++)prev=next(i*50);
  const end=next(1050);
  assert(end.filter((x,i)=>x>prev[i]).length>prev.length*.7);
 }
 host.document.hidden=true;events.visibilitychange();assert.equal(callbacks.size,0);
 host.document.hidden=false;events.visibilitychange();assert.equal(callbacks.size,1);
 toggle.onclick();assert(canvas.hidden);assert(!events.deviceorientation);assert.equal(callbacks.size,0);
 start();assert(canvas.hidden);
 console.log('Snow controls / motion PASS',width,first.length);
}
(async()=>{await run(320,true,true,'denied');await run(390,false,false,'granted');await run(1280,false,false,'granted')})();
