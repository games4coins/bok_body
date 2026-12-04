'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('assets/bubble-feel.js','utf8');
const writes=new Map();
let pulses=[],sounds=0;
const storage={getItem:k=>writes.get(k)||null,setItem:(k,v)=>writes.set(k,v)};
class Audio{
 constructor(){this.currentTime=1;this.state='running';}
 createOscillator(){return {type:'sine',frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},
  start(){sounds++},stop(){},disconnect(){}};}
 createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
 createBiquadFilter(){return {type:'lowpass',frequency:{value:0},Q:{value:0},connect(){},disconnect(){}};}
 resume(){this.state='running';return Promise.resolve()}
 suspend(){this.state='suspended';return Promise.resolve()}
 get destination(){return {}}
}
const root={localStorage:storage,AudioContext:Audio,
 navigator:{userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome',vibrate:n=>{pulses.push(n);return true}},
 document:{getElementById:()=>null}};
vm.runInNewContext(src,{window:root,Date,JSON});
const feel=root.BokBubbleFeel;
assert(feel,'Feedback controller must exist');
assert.equal(feel.get().sound,true);
assert.equal(feel.get().haptics,true);
assert.equal(feel.get().volume,.23);
assert.equal(feel.play('pop'),true,'Synth should work after user interaction / available audio context');
assert(sounds>0,'Audio oscillator should start');
assert.equal(feel.haptic('tap',true),true,'Android vibrate must be called');
assert(pulses.length===1&&pulses[0]<=15,'Haptics should be a gentle tap');
feel.set({sound:false,haptics:false});
assert.equal(feel.play('world'),false,'Mute should suppress audio');
assert.equal(feel.haptic('world',true),false,'Mute should suppress vibrations');
assert.equal(writes.has('bok_play_feel_v1'),true,'Settings must persist locally');
const ios={localStorage:storage,document:{getElementById:()=>null},
 navigator:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)',maxTouchPoints:5}};
vm.runInNewContext(src,{window:ios,Date,JSON});
assert.equal(ios.BokBubbleFeel.canVibrate,false,'Do not misrepresent Safari as Vibration API capable');
assert.equal(ios.BokBubbleFeel.ios,true);
assert.equal(ios.BokBubbleFeel.get().sound,false,'Mute should carry over reloads');
assert.equal(ios.BokBubbleFeel.get().haptics,false,'Haptic mute should carry over reloads');
console.log('BOK PLAY gentle synthesized sound, Android haptic, iOS fallback and local settings PASS');
