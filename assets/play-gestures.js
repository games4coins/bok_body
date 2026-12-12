// Mobile game surface. Never cancel a single tap on a click-driven button.
(function(){
 'use strict';
 const root=document.documentElement;
 const viewport=document.querySelector('meta[name="viewport"]');
 const mobile=matchMedia('(max-width:740px), (pointer:coarse)');
 let playing=false,locked=false,original='';
 function prevent(e){if(e.cancelable)e.preventDefault()}
 function guard(e){
  if(e.type==='touchstart'||e.type==='touchend'){
   if(e.touches.length>1||e.changedTouches.length>1||
      (window.PointerEvent&&e.target.closest?.('#ar-pad,#ar-canvas,#board,[data-act]')))prevent(e);
   return;
  }
  prevent(e);
 }
 const events=['touchstart','touchmove','touchend','gesturestart','gesturechange','gestureend','dblclick','contextmenu','selectstart'];
 function sync(){
  const wanted=playing&&mobile.matches&&!document.hidden;
  if(wanted===locked)return;
  locked=wanted;
  root.classList.toggle('play-locked',locked);
  if(viewport){
   if(locked)original=viewport.content;
   viewport.content=locked?original+',minimum-scale=1,maximum-scale=1,user-scalable=no':original;
  }
  for(const name of events){
   if(locked)document.addEventListener(name,guard,{capture:true,passive:false});
   else document.removeEventListener(name,guard,true);
  }
 }
 window.bokPlayLock=active=>{playing=!!active;sync()};
 mobile.addEventListener?.('change',sync);
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pagehide',()=>window.bokPlayLock(false));
})();
