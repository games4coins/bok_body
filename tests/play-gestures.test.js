'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const viewport={content:'width=device-width,initial-scale=1,viewport-fit=cover'},initial=viewport.content;
const listeners=new Map(),mobile={matches:true},classes=new Set();
const document={hidden:false,querySelector:()=>viewport,documentElement:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}},
 addEventListener(type,fn,opt){if(type!=='visibilitychange'){assert.equal(opt.passive,false);assert(opt.capture)}assert(!listeners.has(type));listeners.set(type,fn)},
 removeEventListener(type,fn,capture){assert(capture);assert.equal(listeners.get(type),fn);listeners.delete(type)}};
const window={PointerEvent:true,addEventListener:(type,fn)=>listeners.set(type,fn)};
vm.runInNewContext(fs.readFileSync('assets/play-gestures.js','utf8'),{window,document,matchMedia:()=>mobile});
function fire(name,count=1,surface=false){
 let stopped=false;
 listeners.get(name)?.({type:name,target:{closest:()=>surface},touches:Array(count),changedTouches:[1],cancelable:true,preventDefault(){stopped=true}});
 return stopped;
}
function free(){assert.equal(viewport.content,initial);assert(!classes.size);assert(!fire('touchmove'));assert(!fire('gesturestart'))}
free();
for(let i=0;i<20;i++){
 window.bokPlayLock(true);window.bokPlayLock(true);
 assert(classes.has('play-locked'));assert(viewport.content.includes('maximum-scale=1'));
 for(const type of ['touchmove','dblclick','gesturestart','gesturechange','gestureend','contextmenu'])assert(fire(type));
 assert(fire('touchstart',2));assert(fire('touchstart',1,true));assert(fire('touchend',0,true));
 assert(!fire('touchstart'));assert(!fire('touchend',0));
 document.hidden=true;fire('visibilitychange');free();
 document.hidden=false;fire('visibilitychange');assert(fire('touchmove'));
 window.bokPlayLock(false);free();
}
window.bokPlayLock(true);fire('pagehide');free();
mobile.matches=false;window.bokPlayLock(true);free();
console.log('PASS gesture lock, double tap, pinch, click controls, visibility, unlock, desktop');
