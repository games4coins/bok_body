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
  (el.listeners.click || []).forEach((f) => f({ currentTarget: el, target: el, preventDefault() {}, stopPropagation() {} }));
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
const {app,body,ctx}=boot(['assets/common.js']);
function run(name,marker,add){vm.runInContext(fs.readFileSync('assets/'+name+'.js','utf8').split(marker)[0]+add+'})();',ctx)}
run('admin','  // ───── Запуск','A.st={event:{number:244}};window.gifts=giftsView;');
let title='Кисти',saved;
ctx.Nomerok.api.post=async(a,x)=>{
 if(a==='adminGiftCatalogRename'){saved=x;title=x.title;return {ok:true,linked:1};}
 return {ok:true,catalog:[{title,id:'p1',active:true}],gifts:[{id:'g',catalogId:'p1',title,name:'Анна',key:'vk1'}]};
};
app.append(ctx.gifts());await sleep(5);
click(buttonByText(app,'Переименовать'));
const input=findAll(body,e=>e.attrs['aria-label']==='Новое название')[0];
input.value='Кисти №2';click(buttonByText(body,'Сохранить название'));await sleep(10);
assert.equal(saved.id,'p1');assert.equal(saved.previous,'Кисти');assert(hasText(app,'Кисти №2'));
click(buttonByText(app,'Анна'));assert(hasText(app,'Кисти №2'));click(buttonByText(app,'Редактировать'));assert.equal(findAll(app,e=>e.attrs['aria-label']==='Позиция каталога')[0].value,'p1');console.log('Catalog rename UI PASS');
const sample=[['Архив',true,'2026-10-12'],['Кисти',false,'2026-12-19'],['Недавний',true,'20.12.2026'],['Перетяжка',false,'2026-01-01']].map(([title,received,date],i)=>({id:String(i),name:'Тест',catalogId:'1',key:'1',event:'222',title,received,receivedAt:received?date:'',wonAt:date,category:'LIVE'}));
ctx.Nomerok.api.post=async(a,x)=>{
 if(a==='adminGiftReceived'){sample[x.id].received=x.received;sample[x.id].receivedAt='2026-12-21';}
 return {ok:true,gifts:sample,catalog:[]};
};
app.replaceChildren(ctx.gifts());await sleep(5);click(buttonByText(app,'Тест'));
const titles=(root,cls)=>findAll(root,e=>e.className?.split(' ').includes(cls)).map(e=>findAll(e,k=>k.tag==='b')[0].textContent);
const expected=['Перетяжка','Кисти','Недавний','Архив'];
assert.deepEqual(titles(app,'gift-item-row'),expected);
assert.equal(findAll(app,e=>e.className?.includes('gift-received')).length,2);
assert.equal(sample[0].title,'Архив');
click(buttonByText(app,'Выдать подарок'));await sleep(5);
assert.deepEqual(titles(app,'gift-item-row'),['Кисти','Перетяжка','Недавний','Архив']);
click(buttonByText(app,'Отменить выдачу'));await sleep(5);
assert.deepEqual(titles(app,'gift-item-row'),expected);
ctx.sample=sample;
const block=fs.readFileSync('assets/app.js','utf8').split('      const myGifts=')[1].split('      const exchangeHost=')[0];
vm.runInContext('(()=>{const h=Nomerok.h,p={gifts:sample};const myGifts='+block+'window.panel=gifts;})();',ctx);
assert.deepEqual(titles(ctx.panel,'bok-cab-gift-row'),expected);
assert.equal(findAll(ctx.panel,e=>e.className?.includes('gift-received')).length,2);
assert(hasText(ctx.panel,'Получен 12.10.2026'));
console.log('Gift sorting, delivery, reversal, cabinet PASS');process.exit(0);
})();
