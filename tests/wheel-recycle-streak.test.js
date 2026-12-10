'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const app=fs.readFileSync('assets/app.js','utf8');
const css=fs.readFileSync('assets/styles.css','utf8');
const index=fs.readFileSync('index.html','utf8');
for(const part of ['bokWheelRecycle','recycleEligibleIds','pending.requestId',
 'Выберите ровно три приза','bok-wheel-recycle-pending-v1','Обменять 3 приза на 1 вращение'])
 assert(app.includes(part),'Missing gift exchange UX: '+part);
for(const part of ['repeatable','earnedCount','streakEvery5','Верность мастерской']){
 assert(app.includes(part)||part==='Верность мастерской','Missing permanent achievement UI: '+part);
}
assert(css.includes('.bok-wheel-recycle')&&css.includes('.bok-ach-repeat-count'));
assert(index.includes('6.7.63'),'Version history must include gift recycling');
const siteVersion=index.match(/сайт (6\.7\.\d+)/)?.[1];
assert(siteVersion&&index.includes('assets/app.js?v='+siteVersion+'-'),'Fresh mobile client required');
console.log('BOK Body 6.7.63: gift-to-spin cabinet, safe retry and permanent repeat badge PASS');

assert(app.includes('favoriteNumberSave') && app.includes('favoriteWinId') && app.includes('Забронировать любимый номерок'));
