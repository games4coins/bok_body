'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const x=fs.readFileSync('assets/exchange.js','utf8');
const app=fs.readFileSync('assets/app.js','utf8');
const admin=fs.readFileSync('assets/admin.js','utf8');
const css=fs.readFileSync('assets/styles.css','utf8');
const index=fs.readFileSync('index.html','utf8');
const adminHtml=fs.readFileSync('admin.html','utf8');
for(const marker of ["window.BokExchange={mount:mount}","request('bokXState')",
 "action('bokXOffer'","action('bokXList'","action('bokXDecision'",
 "action('bokXCancelOffer'","giftIds:pick.ids()","type:'SHOP'",
 "getToken()","!state.capabilities.enabled"])
 assert(x.includes(marker),'Missing exchange UI marker '+marker);
for(const marker of ["giftGroup('📦 Ожидают выдачи'","giftGroup('✅ Получены'",
 "bok-cab-gift-more","BokExchange.mount","'📦 Ожидают выдачи'"])
 assert(app.includes(marker),'Missing compact gift and wheel history '+marker);
for(const marker of ["adminBokXRate","adminBokXEnable","adminBokXSettle","adminBokXReject",
 "bokExchangeAdminPanel()"])
 assert(admin.includes(marker),'Missing exchange administration marker '+marker);
assert(css.includes('.bok-x-root')&&css.includes('.bok-cab-gift-row'));
assert(index.includes('assets/exchange.js?v=6.7.64-gift-club'));
assert(index.indexOf('assets/exchange.js')<index.indexOf('assets/app.js'));
assert(index.includes('6.7.44')&&adminHtml.includes('6.7.44'));
assert(admin.includes("adminBokXSetup"),'Admin must offer creation of separate DB');
assert(admin.includes("onlyStudio:studioOnly.checked"),'Studio-only checkbox must save');
assert(admin.includes("spreadsheetUrl"),'Admin must expose separate Google Sheet URL');
assert(x.includes("mode!=='P2P'||!g.onlyStudio"),'P2P gift picker must hide studio-only gifts');
for(const marker of ["action('bokXRevise'","studioLotId:target.studioLotId",
 "type:'SHOP'","const specials=(state.studioLots||[])",
 "currency(g.buyBc==null?g.bc:g.buyBc)"])
 assert(x.includes(marker),'Missing BOK Exchange v2 UI '+marker);
for(const marker of ['adminBokXStudioLot','adminBokXCloseStudioLot','adminBokXCounter',
 'acceptShortfall:shortage>0','Принимаем за BC','Выдаём за BC'])
 assert(admin.includes(marker),'Missing workshop bargaining feature '+marker);
assert(app.includes("g.event==='BOK Exchange'"),'Cabinet must show dated exchange instead of fake event number');
assert(admin.includes("g.event==='BOK Exchange'"),'Gift administration must show exchange origin');
assert(index.includes('6.7.59')&&adminHtml.includes('6.7.59'),'Release history must be updated');
console.log('BOK Exchange v2, studio specials, bargain UI, BC values and dated provenance PASS');
