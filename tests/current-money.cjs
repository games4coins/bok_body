const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('assets/admin.js','utf8');
const calc=new Function(src.slice(src.indexOf('  const giftPrefix='),src.indexOf('  function bookingMoneyView'))+'return bookingMoney;')();
const ok='ПОДТВЕРЖДЕНА';
const row=(code,numbers,note='',status=ok)=>({code,numbers,note,status,source:'админ'});
const state={event:{number:'251',priceText:'250 ₽'},counts:{taken:7},bookings:[
 row('a',[1,2]),row('b',[3],'[Подарок] репост'),
 row('c',[4,5],' | ОПЛАЧЕНО ИЗ ДЕПОЗИТА 400 ₽ · САМОСТОЯТЕЛЬНО · op'),
 row('d',[6],'Тестовый баланс: grid-id'),row('e',[7],''),
 ...['ОЖИДАЕТ','ОПЛАТА ЗАЯВЛЕНА','БЛОК','ОТМЕНЕНА','ИСТЕКЛА'].map(s=>row('z',[8],'',s))]};
const ledger=new Map([['["251","d"]',250],['["250","a"]',500]]);
const r=calc(state,ledger);
assert.deepEqual(r.groups.map(g=>[g.items.length,g.places,g.sum]),[[2,3,650],[2,3,750],[1,1,0]]);
assert.equal(r.sum,1400);assert.equal(r.count,5);assert.equal(r.incomplete,false);
assert.equal(calc(state).sum,null);
assert.equal(calc({...state,event:{number:'251',priceText:'не задана'}},ledger).sum,null);
assert.equal(calc({...state,counts:{taken:8}},ledger).incomplete,true);
assert.equal(calc({...state,bookings:[],counts:{taken:0}},ledger).sum,0);
console.log('Current event money PASS');
