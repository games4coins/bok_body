'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const base=path.join(__dirname,'..','assets'),{BokPoseBoard:E,BokPoseReplay:R}=require(path.join(base,'pose-engine'));
class El {constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.dataset={};this.hidden=false;this.disabled=false;this.events={};this.classList={toggle(){},add(){},remove(){}};this.textContent='';this.offsetWidth=200}append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}addEventListener(k,f){this.events[k]=f}setAttribute(){}focus(){}matches(){return false}click(){if(!this.disabled){this.onclick?.();this.events.click?.({})}}}
const gradient={addColorStop(){}};const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient}, {get:(o,p)=>p in o?o[p]:(()=>{})});
let els=new Map(),el=id=>{if(!els.has(id))els.set(id,new El());return els.get(id)};el('board').getContext=()=>ctx;el('modal').hidden=true;
const controls=['left','rotate','right','down','drop'].map(act=>{const e=new El();e.dataset.act=act;return e});
let frame,now=0,seed=223466,submitted=null;const local={};const document={getElementById:el,createElement:tag=>new El(tag),querySelectorAll:()=>controls,addEventListener(){},hidden:false};
const S={console,document,navigator:{},location:{search:'?test'},URLSearchParams,localStorage:{getItem:k=>local[k]??null,setItem:(k,v)=>local[k]=v},Image:class{constructor(){this.complete=true;this.naturalWidth=100;this.naturalHeight=160}},matchMedia:()=>({matches:true}),requestAnimationFrame:f=>frame=f,setTimeout:()=>0,clearTimeout,clearInterval,setInterval,performance:{now:()=>now},addEventListener(){},confirm:()=>true};
S.window=S;S.BokVK={profile:()=>({name:'Test'}),ensureToken:async()=> 'valid',token:()=> 'valid'};
S.Nomerok={api:{post:async(action,body)=>{if(action==='posePublic')return{ok:true,enabled:true,day:'2026-12-07',leaders:[],winners:[],autoAward:true};if(action==='poseStart')return{ok:true,id:'fake-server-id',seed,engineVersion:1};if(action==='poseFinish'){submitted=R.replay(seed,body.log);return{ok:!!submitted?.over,...submitted,day:'2026-12-07'}}throw Error('unexpected route '+action)}}};
vm.createContext(S);
vm.runInContext(fs.readFileSync(path.join(base,'pose-engine.js'),'utf8')+'\nconst ART=Array(8).fill("data:image/webp;base64,");const BONUS="";\n'+fs.readFileSync(path.join(base,'pose-game.js'),'utf8'),S);
const snapshot=()=>S.BOK_DEBUG.snapshot(),advance=(n=1)=>{for(let i=0;i<n;i++){now+=16;frame(now)}},wait=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 await wait();el('start').click();await wait();assert.equal(snapshot().state,'play');assert.equal(snapshot().poseSession.seed,seed);
 el('pause').click();assert.equal(snapshot().state,'paused');el('start').click();assert.equal(snapshot().state,'play');
 // Include deterministic flex and pearl actions, gravity, rotation, soft drop.
 if(snapshot().active.t!==8)el('flex').click();if(snapshot().active.t!==8)el('pearl').click();
 advance(75);S.BOK_DEBUG.act('rotate');S.BOK_DEBUG.act('left');S.BOK_DEBUG.act('down');S.BOK_DEBUG.act('drop');advance(80);
 const initial=snapshot();assert.equal(initial.score,R.replay(seed,initial.poseLog).score);
 // Play using only the actual frontend action pipeline. Prefer a filled row.
 for(let i=0;i<400;i++){let b=snapshot();if(b.state==='over')break;if(b.state==='modal'){el('closeModal').click();continue}if(b.state==='clearing'){advance(100);continue}
  if(i<34){let opts=[];for(let rot=0;rot<4;rot++)for(let x=0;x<E.W;x++){let p={...b.active,x,r:rot};if(!E.fits(p,b.pieces))continue;let d=E.drop(p,b.pieces);opts.push({rot,x,score:d.y+E.filledRows([...b.pieces,d]).length*35})}
   opts.sort((a,b)=>b.score-a.score);let o=opts[0];if(o){for(let r=0;r<o.rot;r++)S.BOK_DEBUG.act('rotate');let p=snapshot().active;for(let j=0;j<Math.abs(o.x-p.x);j++)S.BOK_DEBUG.act(o.x<p.x?'left':'right')}}
  S.BOK_DEBUG.act('drop');advance(45);
  b=snapshot();const result=R.replay(seed,b.poseLog);assert(result,'valid replay');assert.equal(b.score,result.score,'score equals replay');if(b.state==='over')break;
 }
 await wait();assert(submitted?.over);assert.equal(submitted.score,snapshot().score);assert(submitted.rows>=1);assert.equal(R.replay(seed,'ZZ'),null);assert.equal(R.replay(seed,'K'),null);assert.equal(R.replay(seed,snapshot().poseLog+'H'),null);
 console.log('PASS frontend actions, server replay, score match, invalid replay rejected, submission, rows='+submitted.rows);
})().catch(e=>{console.error(e);process.exit(1)});
