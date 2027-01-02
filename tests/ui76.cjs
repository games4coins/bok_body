/**
 * Дымовой тест фронтенда без браузера: минимальный фейковый DOM + встроенный демо-бэкенд.
 * Проверяет, что страницы собираются, кликабельные элементы работают и сценарий брони проходит.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class FNode {}
class FText extends FNode {
  constructor(t) { super(); this.text = String(t); this.parent = null; }
  get textContent() { return this.text; }
}
class FEl extends FNode {
  constructor(tag) {
    super(); this.tag = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.style = {};
    this.className = ''; this.parent = null; this.value = ''; this.disabled = false; this.open = false;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'value') this.value = String(v); if (k === 'disabled') this.disabled = true; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  appendChild(c) { if (c.parent) c.parent.children = c.parent.children.filter((x) => x !== c); c.parent = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(typeof c === 'string' ? new FText(c) : c)); }
  replaceChildren(...cs) { this.children.forEach((c) => { c.parent = null; }); this.children = []; cs.forEach((c) => this.appendChild(c)); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null; } }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener() {}
  get isConnected() {return this.tag==='body'||!!this.parent?.isConnected;}
  closest(sel) {return this.matches(sel)?this:this.parent?.closest(sel)||null;}
  get childElementCount(){return this.children.filter(n=>n instanceof FEl).length;}
  get classList() {
    const self = this;
    const set = () => new Set(self.className.split(/\s+/).filter(Boolean));
    return {
      add(c) { const s = set(); s.add(c); self.className = [...s].join(' '); },
      remove(c) { const s = set(); s.delete(c); self.className = [...s].join(' '); },
      contains(c) { return set().has(c); },
      toggle(c, force) { const s = set(); const on = force === undefined ? !s.has(c) : force; on ? s.add(c) : s.delete(c); self.className = [...s].join(' '); }
    };
  }
  get textContent() { return this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children = [new FText(v)]; }
  focus() {} select() {} setSelectionRange() {}
  matches(sel) {
    if(sel==='input, textarea, select')return ['input','textarea','select'].includes(this.tag);
    if(sel.startsWith('.'))return this.classList.contains(sel.slice(1));
    if (sel === '[data-act]') return 'data-act' in this.attrs;
    if (sel === 'input[type=search]') return this.tag === 'input' && this.attrs.type === 'search';
    return false;
  }
  querySelectorAll(sel) { return findAll(this, (e) => e.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function findAll(root, pred, out = []) {
  if (root instanceof FEl) {
    if (pred(root)) out.push(root);
    root.children.forEach((c) => findAll(c, pred, out));
  }
  return out;
}
const textOf = (el) => el.textContent;
const hasText = (el, t) => textOf(el).includes(t);
const buttons = (root) => findAll(root, (e) => e.tag === 'button');
const buttonByText = (root, t) => buttons(root).find((b) => textOf(b).includes(t));
function click(el) {
  if (el.disabled) return;
  (el.listeners.click || []).forEach((f) => f({ target: el, preventDefault() {}, stopPropagation() {} }));
}

function boot(files) {
  const body = new FEl('body');
  const app = new FEl('main'), demo = new FEl('div');
  body.append(demo, app);
  const byId = { app, demo };
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const timers = [];
  const clip = [];
  const audio = { osc: 0 };
  class FakeAudio {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createOscillator() { audio.osc++; return { frequency: {}, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    resume() {}
  }
  const sandbox = {
    AudioContext: FakeAudio,
    console, Math, JSON, Object, Array, String, Number, Boolean, Date, Promise, Set, Map, Uint8Array, RegExp, Error, isFinite, parseInt,
    URLSearchParams, setTimeout, clearTimeout, setInterval: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearInterval() {}, crypto: webcrypto,
    Node: FNode,
    document: {
      documentElement:body,body, title: '', hidden: false,
      createElement: (t) => new FEl(t), createElementNS: (ns, t) => new FEl(t), createTextNode: (t) => new FText(t),
      getElementById: (id) => byId[id] || null, addEventListener() {}, removeEventListener() {},
      querySelectorAll: (sel) => body.querySelectorAll(sel), execCommand: () => true
    },
    navigator: { clipboard: { writeText: async (t) => { clip.push(t); } } },
    localStorage: storage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { reload() {} },
    matchMedia: () => ({ matches: true }),
    confirm: () => true
  };
  sandbox.window = sandbox;
  sandbox.NOMEROK_CONFIG = { API_URL: '' };   // тесты всегда работают на демо-бэкенде, независимо от боевого config.js
  sandbox.window.matchMedia = sandbox.matchMedia;
  sandbox.window.confirm = () => true;
  const ctx = vm.createContext(sandbox);
  files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  return { app, body, demo, ctx, sandbox, timers, audio, clip };
}
(async()=>{
const {app,body,ctx,clip}=boot(['assets/common.js']);
function run(name,marker,add){vm.runInContext(fs.readFileSync('assets/'+name+'.js','utf8').split(marker)[0]+add+'})();',ctx)}
run('admin','  // ───── Запуск','window.historyUI=gameHistory;window.registry=winnerRegistry;window.info=shipmentInfo;');
const events=new Map();
ctx.addEventListener=ctx.document.addEventListener=(name,fn)=>events.set(name,fn);
ctx.removeEventListener=ctx.document.removeEventListener=(name,fn)=>{if(events.get(name)===fn)events.delete(name);};
function stay(kind){
 const overlay=findAll(body,e=>e.className==='overlay').at(-1);
 const prompts=[];
 ctx.confirm=message=>{prompts.push(message);return false;};
 click(overlay);
 assert(overlay.isConnected);assert.equal(prompts.length,0);
 click(findAll(overlay,e=>e.className==='x')[0]);
 assert(overlay.isConnected);
 events.get('keydown')({key:'Escape'});
 assert(overlay.isConnected);assert.equal(prompts.length,2);
 assert(prompts.every(text=>text.includes('несохранённый '+kind)));
 let warned=false;
 events.get('beforeunload')({preventDefault(){warned=true;}});
 assert(warned);
 ctx.confirm=()=>true;
}
const midnight=Date.parse('2026-12-16T21:00:00Z');
assert.equal(ctx.info('Сборка','2026-12-17',midnight-1).text,'1 день');
assert.equal(ctx.info('Сборка','2026-12-17',midnight).text,'Сегодня');
assert.equal(ctx.info('Сборка','2026-12-16',midnight).text,'Просрочка 1 дн.');
assert.equal(ctx.info('Сборка','',midnight).text,'Нет даты');
assert.equal(ctx.info('Получен','2026-12-10',midnight).text,'Получен');
assert.equal(ctx.info('Отправлен','2026-12-10',midnight).text,'Отправлен');
let saved;
ctx.Nomerok.api.post=async(a,x)=>a==='adminWinnerList'?{ok:true,models:{rev:0,items:[['Полина',15000]]},available:{100:[{id:'g1',title:'Кисти',event:'242'}]},items:['Анна','Ольга'].map((name,i)=>({name,vkId:'132292598',mods:'27 см, Грудь №2',key:'100',event:String(i+1),status:'Новый',hidden:false,won:'2026-12-16',ship:'',notes:'',...(i===1&&saved&&!saved.create?{...saved,parcel:saved.giftIds.map(id=>({id,title:'Кисти'}))}:{})})),stages:['Новый','Сборка']}:{ok:true,rev:1,notes:(saved=x).notes,parcel:x.giftIds.map(id=>({id,title:'Кисти'}))};
FEl.prototype.selectedIndex=0;
app.append(ctx.registry());await sleep(5);
const q=app.querySelector('input[type=search]');q.value='Ольга';q.listeners.input[0]();
assert(!hasText(app,'Анна'));click(findAll(app,e=>e.className==='wrLine')[0]);
const picker=findAll(body,e=>e.attrs['aria-label']==='Модель тела')[0];picker.selectedIndex=1;picker.listeners.change[0]();assert.equal(findAll(body,e=>e.attrs.placeholder==='В рублях')[0].value,'15000');
findAll(body,e=>e.attrs.placeholder==='Например, Полина')[0].value='Полина';findAll(body,e=>e.attrs.placeholder==='В рублях')[0].value='15000';findAll(body,e=>e.attrs.type==='checkbox'&&!e.attrs['aria-label'])[1].checked=true;
findAll(body,e=>e.attrs.type==='checkbox'&&!e.attrs['aria-label'])[0].checked=true;
const labelled=name=>findAll(body,e=>e.attrs['aria-label']===name)[0];
assert.equal(findAll(body,e=>e.tag==='a')[0].attrs.href,'https://vk.ru/gim227093583/convo/132292598?entrypoint=list_all');
assert.equal(findAll(body,e=>e.attrs.type==='checkbox'&&e.attrs['aria-label']).length,12);
assert(labelled('Грудь №2').checked);
labelled('Шарнирная стопа').checked=true;
labelled('Шарнирная стопа').listeners.change[0]();
stay('заказ');assert(labelled('Шарнирная стопа').checked);
for(const [placeholder,label,value] of [['+7','Телефон получателя','+7 000 000'],['Город, улица, дом','Адрес доставки','Тестовый адрес'],['ОЗОН, Яндекс, СДЭК, WB, Почта РФ','Предпочитаемый способ доставки','Код 008']]){
 findAll(body,e=>e.attrs.placeholder===placeholder)[0].value=value;
 click(labelled('Копировать · '+label));await sleep(1);assert.equal(clip.at(-1),value);
}
click(buttons(body).find(b=>textOf(b)==='Сохранить'));await sleep(5);
assert.equal(saved.mods,'Грудь №2, Шарнирная стопа, 27 см');
assert.equal(saved.phone,'+7 000 000');assert.equal(saved.pvz,'Код 008');assert.equal(saved.address,'Тестовый адрес');
assert(!hasText(app,'Полина'));
const v=findAll(app,e=>e.attrs['aria-label']==='Видимость')[0];
v.selectedIndex=1;v.listeners.change[0]();assert(hasText(app,'Полина'));assert(hasText(app,'Кисти'));
console.log('Registry search, edit, hide, filter PASS');
ctx.crypto={randomUUID:()=> '00000000-0000-4000-8000-111111111111'};
app.replaceChildren(ctx.registry(true));await sleep(5);
assert(!hasText(app,'Ольга'));
click(buttons(app).find(b=>textOf(b)==='+ Новый заказ'));
findAll(body,e=>e.attrs.placeholder==='Имя заказчика')[0].value='Клиент';
stay('заказ');
click(buttonByText(body,'К оформлению'));await sleep(5);
const select=labelled('Модель тела');select.selectedIndex=1;select.listeners.change[0]();
const toggleFree=name=>{
 const box=labelled(name);assert(box);
 box.checked=!box.checked;box.listeners.change[0]();
};
stay('заказ');toggleFree('Грудь №1');
const pay=labelled('Статус оплаты');pay.value='yes';pay.listeners.change[0]();
assert.equal(findAll(body,e=>e.attrs.placeholder==='Сумма в рублях')[0].value,'15000');
click(buttons(body).find(b=>textOf(b)==='Сохранить'));await sleep(10);
assert(!events.has('beforeunload'));assert.equal(saved.mods,'Грудь №1');assert.equal(saved.create,true);assert.equal(saved.name,'Клиент');assert.equal(saved.due,'15000');assert(saved.paidOn);
ctx.Nomerok.api.post=async()=>({ok:true,timer:true,items:[{game:'Арканоид',name:'Тест',score:980,period:'2026-12-14',prize:1,at:1}]});
app.replaceChildren(ctx.historyUI());await sleep(5);assert(hasText(app,'+1 вращение'));assert(hasText(app,'980 очков'));
console.log('Workshop creation, payment date and game history PASS');
run('app','  refresh().finally(scheduleRefresh);','window.exchangeBody=bodyExchange;window.panel=myOrdersPanel;window.orders=cabinetOrders;S.st={info:{},price:"250 ₽"};');
const b={status:'ОЖИДАЕТ',numbers:[28,50],code:'B1',created:123,event:'243'};
const orders=balance=>ctx.orders({bookings:[b],deposit:{enabled:true,pending:[{...b,affordable:balance>=500,amount:500,balance}]}});
app.replaceChildren(orders(500));assert(buttonByText(app,'Списать 500'));
click(buttonByText(app,'Оплатить переводом'));assert(buttonByText(body,'Я оставил'));
assert(hasText(orders(250),'Не хватает 250'));console.log('Booking payment buttons PASS');
ctx.BokVK={token:()=> 'T'};
let payload;
const order={paidOn:'2026-12-20',due:'1500',kind:'ОБМЕН',status:'Сборка',id:'exchange:1',rev:2,won:'2026-12-19',ship:'2027-01-19',gifts:['Кисти'],tickets:30,discount:6000,recipient:'Тест',phone:'+70000000000',pvz:'008'};
ctx.Nomerok.api.post=async(a,x)=>a==='vkMyOrders'?{ok:true,orders:[order,{...order,status:'Получен'}]}:(payload=x,{ok:true,rev:3});
app.replaceChildren(ctx.panel('T'));
click(buttonByText(app,'Мои победы'));await sleep(5);
assert(hasText(app,'Оплачено 20.12.2026'));assert(hasText(app,'19.01.2027'));assert(hasText(app,'Кисти'));
assert.equal(buttons(app).filter(b=>textOf(b).includes('Сохранить доставку')).length,1);
click(buttonByText(app,'Сохранить доставку'));await sleep(5);
assert.equal(payload.pvz,'008');assert.equal(payload.id,order.id);assert.equal(payload.rev,2);
assert(hasText(app,'Данные доставки сохранены'));
console.log('Private delivery and read-only shipped orders PASS');
vm.runInContext(fs.readFileSync('assets/body-options.js','utf8'),ctx);
const pricing={rev:0,groups:[{name:'Детали',items:[{id:'set',label:'Шарниры',unit:'шт.',price:600},{id:'leg',label:'Голень',price:800}]}]},models={rev:0,items:[['Алена',15000]]};
const items=[1,2].map(n=>({id:'x'+n,rev:0,kind:'ОБМЕН',key:'123',name:'Марина',won:'2026-12-10',ship:'',event:'',hidden:false,qty:1,mergeable:true,spec:{approved:false},status:'Новый заказ',tickets:30,discount:6000,parcel:[],notes:'',options:''}));
ctx.Nomerok.api.post=async(a,x)=>a==='adminWinnerList'?{ok:true,models,pricing,available:{},items,stages:['Новый заказ','Согласование конфигурации']}:{ok:true,rev:1,notes:(saved=x).notes,parcel:[]};
app.replaceChildren(ctx.registry());await sleep(5);
assert(hasText(app,'30 ном.'));click(findAll(app,e=>e.className==='wrLine')[0]);assert(hasText(body,'Без доплаты'));click(buttonByText(body,'Объединить обмены'));
const check=findAll(body,e=>e.tag==='input'&&e.attrs.type==='checkbox').at(-1);check.checked=true;check.listeners.change[0]();
assert(hasText(body,'60 номерков'));click(buttonByText(body,'Собрать один заказ'));
const bodyPick=labelled('Модель тела');bodyPick.selectedIndex=1;bodyPick.listeners.change[0]();
const joint=labelled('Шарниры');joint.value='1';joint.listeners.input[0]();
assert.equal(findAll(body,e=>e.attrs.placeholder==='Сумма в рублях')[0].value,'3600');
toggleFree('Поворотное бедро');stay('обмен');
toggleFree('Обычная стопа');toggleFree('Обычная стопа');
assert.equal(findAll(body,e=>e.attrs.placeholder==='Сумма в рублях')[0].value,'3600');
labelled('Утверждено мастерской').checked=true;click(buttons(body).find(b=>textOf(b)==='Сохранить'));await sleep(10);
assert.equal(saved.mods,'Поворотное бедро');assert.equal(saved.due,'3600');assert.equal(saved.merge.length,2);assert.equal(saved.approved,true);assert.equal(saved.quote,15600);
console.log('Compact totals, admin-only merge and option pricing PASS');
ctx.BokVK.ensureToken=async()=> 'T';
ctx.Nomerok.api.post=async(a,x)=>a==='vkBodyCatalog'?{ok:true,enabled:true,pricing,models,balance:30,rate:200,min:30}:(payload=x,{ok:false,error:{message:'test'}});
await ctx.exchangeBody();
const selectBody=findAll(body,e=>e.tag==='select'&&hasText(e,'Выберите тело'))[0];selectBody.selectedIndex=1;selectBody.listeners.change[0]();
const cabinetJoint=findAll(body,e=>e.attrs['aria-label']==='Шарниры').at(-1);cabinetJoint.value='2';cabinetJoint.listeners.input[0]();
stay('обмен');
click(buttonByText(body,'Подтвердить обмен'));await sleep(5);
stay('обмен');
const activeDialog=findAll(body,e=>e.className==='overlay').at(-1);
click(findAll(activeDialog,e=>e.className==='x')[0]);
assert(!activeDialog.isConnected);assert(!events.has('beforeunload'));
assert.equal(payload.quote,16200);assert.equal(payload.tickets,30);assert.equal(payload.model,'Алена');assert(!('merge' in payload));
console.log('Single cabinet exchange with live quote PASS');
pricing.groups.unshift({name:'Услуги мастерской',service:true,items:[{id:'printGrams',price:35,label:'3D печать',unit:'г',max:99999,step:0.1}]});
await ctx.exchangeBody();
const selectSvc=findAll(body,e=>e.tag==='select'&&hasText(e,'Выберите тело')).at(-1);selectSvc.selectedIndex=1;selectSvc.listeners.change[0]();
const lastLabel=l=>findAll(body,e=>e.attrs['aria-label']===l).at(-1);
const grams=lastLabel('3D печать');grams.value='20';grams.listeners.input[0]();
click(buttons(body).filter(b=>textOf(b)==='Подтвердить обмен').at(-1));await sleep(5);
assert.equal(payload.quote,700);assert.equal(payload.tickets,3);assert.equal(payload.config.printGrams,20);
let undo;
items[0].refundable=true;
ctx.Nomerok.api.post=async(a,x)=>a==='adminWinnerList'?{ok:true,models,pricing,available:{},items,exchangeRate:200,stages:['Новый заказ','Получен','Отправлен']}:a==='adminOrderProfile'?{ok:true,key:'432123',vkId:'432123',name:'Новый',exists:false}:a==='adminExchangeRefund'?(undo=x,{ok:true,refunded:30,balance:43}):{ok:true,rev:1,notes:(saved=x).notes,parcel:[]};
app.replaceChildren(ctx.registry());await sleep(5);
click(findAll(app,e=>e.className==='wrLine')[0]);click(buttonByText(body,'Отменить обмен и вернуть'));await sleep(10);assert.equal(undo.id,'x1');assert.equal(undo.tickets,30);
click(buttons(app).find(b=>textOf(b)==='+ Новый заказ'));
findAll(body,e=>e.attrs.placeholder==='Имя или ссылка ВК нового клиента').at(-1).value='https://vk.ru/id432123';
click(buttons(body).filter(b=>textOf(b)==='К оформлению').at(-1));await sleep(5);
const sel=lastLabel('Модель тела');sel.selectedIndex=1;sel.listeners.change[0]();
const mass=lastLabel('3D печать');mass.value='200';mass.listeners.input[0]();
click(buttons(body).filter(b=>textOf(b)==='Сохранить').at(-1));await sleep(10);
assert.equal(saved.orderVk,'https://vk.ru/id432123');assert.equal(saved.qty,0);assert.equal(saved.quote,7000);assert.equal(saved.due,'7000');
console.log('VK order, admin refund and cabinet workshop service PASS');
click(buttonByText(app,'+ Старый обмен'));
const ctl=label=>findAll(body,e=>e.attrs.placeholder===label).at(-1);
ctl('Имя заказчика').value='Архив';stay('обмен');
const oldTickets=ctl('Например, 30');oldTickets.value='30';oldTickets.listeners.input[0]();
assert.equal(ctl('Сумма в рублях').value,'6000');ctl('Сумма в рублях').value='4900';
click(buttons(body).filter(b=>textOf(b)==='К оформлению').at(-1));await sleep(5);
findAll(body,e=>e.attrs.type==='date').at(-3).value='2024-01-02';
ctl('Не указана').value='425';lastLabel('Оплата доставки').value='no';
click(buttons(body).filter(b=>textOf(b)==='Сохранить').at(-1));await sleep(10);
assert.equal(saved.pastExchange?.tickets,30);assert.equal(saved.pastExchange.discount,4900);
assert.equal(saved.freight,'425');assert.equal(saved.freightPay,'no');assert.equal(saved.won,'2024-01-02');
console.log('Past exchange and freight form PASS');
const recent={...items[0],id:'recent',key:'123',won:'2026-12-11',recipient:'Марина',address:'Пункт 7',pvz:'ОЗОН',phone:'89991234567',status:'Получен'};
const target={...items[1],id:'blank',won:'2026-12-15',rev:4,phone:'+7 999 123-45-67',status:'Новый заказ'};
const history=[target,{...recent,id:'first',won:'2026-11-03',address:'Старый'},recent,
 {...recent,id:'other',key:'456',won:'2026-12-14',address:'Чужой'},
 {...recent,id:'refund',refunded:5,won:'2026-12-13',address:'Отмена'}];
const draft=ctx.Nomerok.deliveryDraft;
for(const kind of ['ПОБЕДА','ОБМЕН','ЗАКАЗ']){
 const x=draft({...target,kind},history);
 assert.equal(x.phone,target.phone);assert.equal(x.address,recent.address);
}
assert.equal(draft({...target,key:''},history).address,undefined);
assert.equal(draft({...target,recipient:'Другой'},history).address,undefined);
assert.equal(draft({...target,key:undefined},[recent],true).address,recent.address);
items.splice(0,items.length,{...target,won:'2025-01-01'},recent);
app.replaceChildren(ctx.registry());await sleep(5);
click(findAll(app,e=>e.className==='wrLine').at(-1));
assert(!ctl('Город, улица, дом').value);
click(buttons(body).filter(b=>textOf(b)==='Заполнить из истории').at(-1));
assert.equal(ctl('Город, улица, дом').value,'Пункт 7');assert.equal(ctl('+7').value,target.phone);
click(buttons(body).filter(b=>textOf(b)==='Сохранить').at(-1));await sleep(10);
assert.equal(saved.address,'Пункт 7');assert.equal(saved.recipient,'Марина');
console.log('Saved cards, client identity, manual history and delivery persistence PASS');
process.exit(0);
})();
