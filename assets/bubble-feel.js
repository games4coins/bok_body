/* BOK PLAY: gentle, optional audio and haptic feedback.
 * Audio is synthesised locally, without files, streams or background playback.
 * iOS WebKit has no navigator.vibrate; the native switch bridge is best-effort.
 */
(function(root){
 'use strict';
 const KEY='bok_play_feel_v1';
 const defaults={sound:true,haptics:true,volume:0.23};
 const patterns={
  shot:{freq:470,end:305,duration:.064,shape:'sine',gain:.54},
  tap:{freq:620,end:410,duration:.085,shape:'sine',gain:.75},
  pop:{freq:680,end:365,duration:.105,shape:'sine',gain:.85},
  combo:{freq:760,end:520,duration:.16,shape:'sine',gain:.9},
  bonus:{freq:925,end:600,duration:.20,shape:'sine',gain:1},
  level:{freq:530,end:790,duration:.23,shape:'sine',gain:.84},
  world:{freq:440,end:940,duration:.38,shape:'sine',gain:1},
  defeat:{freq:415,end:290,duration:.23,shape:'sine',gain:.68},
  ui:{freq:580,end:500,duration:.07,shape:'sine',gain:.43}
 };
 function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
 function storageRead(){
  try{
   const value=JSON.parse(root.localStorage.getItem(KEY)||'null');
   if(value&&typeof value==='object')return {
    sound:value.sound!==false,haptics:value.haptics!==false,
    volume:clamp(Number.isFinite(Number(value.volume))?Number(value.volume):defaults.volume,0,1)
   };
  }catch(_){}
  return Object.assign({},defaults);
 }
 let settings=storageRead(),ctx=null,lastAudio=0,lastPulse=0,iosBridge=null;
 const ios=/iPad|iPhone|iPod/.test(root.navigator?.userAgent||'')||
    (/Macintosh/.test(root.navigator?.userAgent||'')&&root.navigator?.maxTouchPoints>1);
 const canVibrate=typeof root.navigator?.vibrate==='function';
 function save(){try{root.localStorage.setItem(KEY,JSON.stringify(settings));}catch(_){}}
 function ensureAudio(){
  if(!settings.sound)return null;
  try{
   if(!ctx){const Ctx=root.AudioContext||root.webkitAudioContext;if(!Ctx)return null;ctx=new Ctx();}
   if(ctx.state==='suspended'){const p=ctx.resume();if(p&&typeof p.catch==='function')p.catch(()=>{});}
   return ctx;
  }catch(_){return null;}
 }
 function unlock(){ensureAudio();}
 function play(name){
  if(!settings.sound||settings.volume<=0||!patterns[name])return false;
  const now=Date.now();
  if(name!=='world'&&name!=='level'&&now-lastAudio<65)return false;
  const ac=ensureAudio();if(!ac||ac.state==='closed')return false;
  lastAudio=now;
  try{
   const p=patterns[name],t=ac.currentTime+.006;
   const o=ac.createOscillator(),g=ac.createGain(),filter=ac.createBiquadFilter();
   filter.type='lowpass';filter.frequency.value=1700;filter.Q.value=.55;
   o.type=p.shape;o.frequency.setValueAtTime(p.freq,t);
   o.frequency.exponentialRampToValueAtTime(Math.max(80,p.end),t+p.duration);
   const max=clamp(settings.volume,0,1)*.067*p.gain;
   g.gain.setValueAtTime(.0001,t);
   g.gain.exponentialRampToValueAtTime(Math.max(.0002,max),t+.016);
   g.gain.exponentialRampToValueAtTime(.0001,t+p.duration);
   o.connect(filter);filter.connect(g);g.connect(ac.destination);
   o.start(t);o.stop(t+p.duration+.012);
   o.onended=()=>{try{o.disconnect();filter.disconnect();g.disconnect();}catch(_){}};
   return true;
  }catch(_){return false;}
 }
 // Apple exposes a native tactile tick on genuine interaction with an iOS
 // checkbox switch. WebKit does not promise that synthetic clicks will tick.
 function setupIOSBridge(){
  if(!ios||canVibrate||iosBridge||!root.document?.body)return;
  try{
   const label=root.document.createElement('label');
   label.setAttribute('aria-hidden','true');
   label.style.cssText='position:fixed;left:-100px;top:-100px;width:1px;height:1px;opacity:0;pointer-events:none';
   const input=root.document.createElement('input');input.type='checkbox';
   input.setAttribute('switch','');input.tabIndex=-1;
   label.appendChild(input);root.document.body.appendChild(label);
   iosBridge=label;
  }catch(_){}
 }
 function haptic(kind='tap',direct=false){
  if(!settings.haptics)return false;
  const now=Date.now();if(now-lastPulse<92)return false;lastPulse=now;
  if(canVibrate){
   try{return !!root.navigator.vibrate(kind==='world'?[12,30,16]:kind==='combo'?[10,24,12]:kind==='shot'?7:10);}
   catch(_){return false;}
  }
  if(ios&&direct){
   setupIOSBridge();
   try{iosBridge?.click();return !!iosBridge;}catch(_){}
  }
  return false;
 }
 function feedback(name,opts){
  opts=opts||{};
  play(name);
  if(opts.haptic)haptic(opts.haptic,!!opts.direct);
 }
 function set(next){settings={...settings,...next};settings.volume=clamp(Number(settings.volume)||0,0,1);save();return get();}
 function get(){return {...settings};}
 function mount(){
  const panel=root.document?.getElementById('bp-sensory');
  const toggle=root.document?.getElementById('bp-sensory-button');
  const sound=root.document?.getElementById('bp-sound-on');
  const vibration=root.document?.getElementById('bp-haptic-on');
  const volume=root.document?.getElementById('bp-sound-volume');
  const value=root.document?.getElementById('bp-volume-value');
  const support=root.document?.getElementById('bp-haptic-support');
  if(!panel||!toggle||!sound||!vibration||!volume)return;
  sound.checked=settings.sound;vibration.checked=settings.haptics;
  volume.value=String(Math.round(settings.volume*100));
  if(value)value.textContent=Math.round(settings.volume*100)+'%';
  if(support)support.textContent=canVibrate?'Android / совместимый браузер: поддерживается':
    ios?'iPhone: вибрация зависит от версии iOS и ограничений Safari':
    'Это устройство или браузер может не поддерживать виброотклик';
  function paint(){
   const on=settings.sound;
   volume.disabled=!on;toggle.setAttribute('aria-expanded',String(!panel.hidden));
   toggle.setAttribute('aria-label',panel.hidden?'Открыть настройки ощущений':'Закрыть настройки ощущений');
  }
  toggle.addEventListener('click',()=>{unlock();panel.hidden=!panel.hidden;feedback('ui',{haptic:'tap',direct:true});paint();});
  sound.addEventListener('change',()=>{set({sound:sound.checked});unlock();feedback('ui',{haptic:'tap',direct:true});paint();});
  vibration.addEventListener('change',()=>{set({haptics:vibration.checked});haptic('tap',true);paint();});
  volume.addEventListener('input',()=>{set({volume:Number(volume.value)/100});if(value)value.textContent=volume.value+'%';});
  volume.addEventListener('change',()=>{unlock();play('tap');});
  root.document.addEventListener('visibilitychange',()=>{
   if(root.document.hidden&&ctx&&ctx.state==='running'){try{ctx.suspend();}catch(_){}}
  });
  paint();
 }
 root.BokBubbleFeel={mount,unlock,play,haptic,feedback,get,set,canVibrate,ios};
})(window);
