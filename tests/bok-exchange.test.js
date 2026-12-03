'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const x=fs.readFileSync('assets/exchange.js','utf8');
const app=fs.readFileSync('assets/app.js','utf8');
const admin=fs.readFileSync('assets/admin.js','utf8');
const css=fs.readFileSync('assets/styles.css','utf8');
const index=fs.readFileSync('index.html','utf8');
const adminHtml=fs.readFileSync('admin.html','utf8');
for(const marker of ["window.BokExchange={mount:mount}","request('bokXState')",
 "request('bokXOffer'","request('bokXList'","request('bokXDecision'",
 "request('bokXCancelOffer'","giftIds:pick.ids()","type:'SHOP'",
 "getToken()","!state.capabilities.enabled"])
 assert(x.includes(marker),'Missing exchange UI marker '+marker);
for(const marker of ["giftGroup('📦 Ожидают выдачи'","giftGroup('✅ Получены'",
 "bok-cab-gift-more","BokExchange.mount","'📦 Ожидают выдачи'"])
 assert(app.includes(marker),'Missing compact gift and wheel history '+marker);
for(const marker of ["adminBokXRate","adminBokXEnable","adminBokXSettle","adminBokXReject",
 "bokExchangeAdminPanel()"])
 assert(admin.includes(marker),'Missing exchange administration marker '+marker);
assert(css.includes('.bok-x-root')&&css.includes('.bok-cab-gift-row'));
assert(index.includes('assets/exchange.js?v=6.7.41-bok-exchange'));
assert(index.indexOf('assets/exchange.js')<index.indexOf('assets/app.js'));
assert(index.includes('6.7.41')&&adminHtml.includes('6.7.41'));
console.log('BOK Exchange cabinet/admin UI and compact gift categories PASS');
