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
const version=index.match(/сайт (6\.7\.\d+)/)[1];
assert(index.includes('assets/exchange.js?v='+version+'-'));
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

assert(app.includes('BokExchange.mount(exchangeHost,{api,players,actorUrl:p.url'), 'Use already loaded participant directory');
// Exercise actual recipient UI and the API payload without transferring a real gift.
const vm=require('node:vm');
class Element {
  constructor(tag,attrs,children){this.tag=tag;this.attrs=attrs||{};this.children=[];this.listeners={};
    this.value=this.attrs.value||'';this.disabled=!!this.attrs.disabled;this.open=false;
    Object.entries(this.attrs).forEach(([k,v])=>{if(k.startsWith('on'))this.listeners[k.slice(2)]=v;});
    this.replaceChildren(...children);}
  replaceChildren(...xs){this.children=xs.flat(Infinity).filter(x=>x!=null&&x!==false);
    if(this.tag==='select'&&this.children[0])this.value=this.children[0].attrs.value;}
  set textContent(v){this.children=[v];}
  get textContent(){return this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
  addEventListener(type,fn){this.listeners[type]=fn;}
  fire(type){return this.listeners[type]?.({target:this});}
}
const h=(tag,attrs,...children)=>new Element(tag,attrs,children);
const fill=(node,...children)=>node.replaceChildren(...children);
const find=(node,predicate)=>{if(!(node instanceof Element))return null;if(predicate(node))return node;
  for(const child of node.children){const match=find(child,predicate);if(match)return match;}return null;};
const common=fs.readFileSync('assets/common.js','utf8');
const searchSource=common.slice(common.indexOf('  function bokSearchSlug('),common.indexOf('  // Shared lightweight/premium UI preference.'));
const global={Nomerok:{h,fill,toast:()=>{},avatar:()=>h('img',{})}};
const context=vm.createContext({window:global,global,confirm:()=>true,crypto:{randomUUID:()=>'mock-request'}});
vm.runInContext(searchSource,context);
vm.runInContext(x,context);
const players=[{name:'Алёна Иванова',url:'https://vk.com/id101'}, {name:'Анна Петрова',url:'https://vk.ru/anna.pet'}, {name:'Владелица',url:'https://vk.com/id99'}];
const posts=[];
const response={ok:true,capabilities:{enabled:true,giftClub:true,version:'2.0'},myGifts:[{id:'gift1',title:'Подарок',category:'CABINET'}]};
const host=h('section',{});
const mounted=global.BokExchange.mount(host,{players,actorUrl:players[2].url,getToken:async()=> 'token',
  api:{post:async(action,payload)=>{posts.push({action,payload});return response;}}});
(async()=>{
  response.market=[{id:'one',ownerName:'Вера',title:'Кисти',category:'LIVE',wish:'Стопы'},
    {id:'two',ownerName:'Оля',title:'Котик',category:'CABINET'},
    {id:'own',ownerName:'Владелица',own:true,title:'Свой лот'}];
  response.incoming=[{actorName:'Вера',status:'PENDING',titles:['Стопы']},
    {actorName:'Просрочено',status:'PENDING',titles:['Сюрприз'],expiresAt:1}];
  response.myOffers=[{type:'P2P',status:'PENDING',bokXActive:true,note:'Активный отклик'},
    ...Array(31).fill({type:'P2P',status:'DONE',note:'Архивный отклик'})];
  await mounted.refresh();
  const tap=title=>find(host,e=>e.tag==='button'&&e.textContent===title).fire('click');
  assert(host.textContent.includes('Кисти')&&host.textContent.includes('Котик')&&!host.textContent.includes('Свой лот'));
  tap('Кабинет · 1');assert(!host.textContent.includes('Кисти'));
  tap('Все · 2');
  const search=find(host,e=>e.attrs['aria-label']==='Поиск лотов');
  search.value='стопы';search.fire('input');
  assert(host.textContent.includes('Кисти')&&!host.textContent.includes('Котик'));
  tap('Входящие · 1');assert(!host.textContent.includes('Просрочено')&&host.textContent.includes('Активный отклик'));
  assert(!host.textContent.includes('Архивный отклик'));
  tap('Архив · 31');assert(host.textContent.includes('Архивный отклик'));
  tap('Мои подарки');
  const getInput=()=>find(host,e=>e.attrs['aria-label']==='Поиск подруги для подарка');
  const getSend=()=>find(host,e=>e.tag==='button'&&e.textContent==='Подарить');
  const input=getInput(),send=getSend();
  assert(input&&send&&send.disabled);
  input.value='алена';input.fire('input');
  const match=find(host,e=>e.tag==='button'&&e.textContent.includes('Алёна Иванова'));
  assert(match,'Ё/Е name search must show matching participant');
  assert(send.disabled,'Typing a name alone cannot silently select a recipient');
  match.fire('click');
  assert.equal(input.value,'Алёна Иванова');assert.equal(send.disabled,false);
  input.value='anna.pet';input.fire('input');
  assert(send.disabled,'Editing must invalidate prior recipient');
  const second=find(host,e=>e.tag==='button'&&e.textContent.includes('Анна Петрова'));
  assert(second,'VK nickname search should work');second.fire('click');
  send.fire('click');
  await new Promise(resolve=>setImmediate(resolve));
  const gift=posts.find(p=>p.action==='bokGiftClubGive');
  assert.equal(gift.payload.recipient,'https://vk.com/anna.pet');assert.equal(gift.payload.giftId,'gift1');
  const next=getInput(),nextSend=getSend();
  next.value='https://vk.ru/id99';next.fire('input');assert(nextSend.disabled,'Cannot gift to own profile');
  next.value='https://example.com/id101';next.fire('input');assert(nextSend.disabled,'Invalid manual URL stays disabled');
  next.value='https://vk.com/id555';next.fire('input');assert(!nextSend.disabled,'Manual VK profile link remains possible');
  assert.equal(next.value,'https://vk.com/id555','Typing must not move cursor or replace input');
  next.value='id101';next.fire('input');assert(find(host,e=>e.tag==='button'&&e.textContent.includes('Алёна Иванова')));
  console.log('Gift lookup: name, nickname, id, editing, self, manual link and actual request PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
