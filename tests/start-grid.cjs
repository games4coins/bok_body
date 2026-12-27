// Reuse the lightweight DOM before the registry scenarios.
const harness=require('fs').readFileSync(__dirname+'/ui76.cjs','utf8').split("run('admin',")[0];
eval(harness+`
run('admin','  // ───── Запуск','window.ui={A,eventStart,mskMillis,gridView,startPicker};renderTab=()=>{};');
const {A,eventStart,mskMillis,gridView,startPicker}=ctx.ui;
assert.equal(eventStart('27.12.2026 в 16:00 МСК'),'2026-12-27T16:00');
assert.equal(eventStart('2 сентября 2027 в 9:05 МСК'),'2027-09-02T09:05');
assert.equal(eventStart('31.02.2027 в 20:00'),'');
assert.equal(mskMillis('2027-01-01T00:15'),Date.UTC(2026,11,31,21,15));
const input=new FEl('input'); input.value='1 января 2027 в 0:15';
const picker=startPicker(input);
assert.equal(picker.value(),0);picker.enabled.checked=true;
assert.equal(picker.value(),Date.UTC(2026,11,31,21,15));
A.st={tickets:[{n:2,s:'b',code:'x'},{n:3,s:'b',code:'y'},{n:4,s:'f'}],bookings:[],event:{number:'251'}};
const tile=n=>buttons(gridView()).find(b=>b.attrs['aria-label']?.startsWith('Номерок '+n+' '));
click(tile(2));click(tile(3));
assert.equal(A.unlock.size,2);
assert(hasText(gridView(),'Разблокировать'));
click(tile(3));assert.equal(A.unlock.size,1);
A.st.tickets[0].code='new';gridView();assert.equal(A.unlock.size,0);
console.log('MSK schedule and blocked selection PASS');
process.exit(0);
})();
`);
