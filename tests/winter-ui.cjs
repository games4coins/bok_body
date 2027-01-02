const harness=require('fs').readFileSync(__dirname+'/ui76.cjs','utf8').split("run('admin',")[0];
eval(harness+`
run('admin','  // ───── Запуск','window.ui={bokExchangeAdminPanel,gameHistory};');
const data={ok:true,version:'2.0',enabled:true,rates:[{id:'one',title:'Приз'}],
 market:[{id:'L',title:'Котёнок',ownerName:'Лена',category:'LIVE',bc:10}],
 offers:[{id:'proposal',actorName:'Анна',ownerName:'Лена',lotTitle:'Котёнок',type:'P2P',status:'PENDING',titles:['Стопы']},
 {id:'agreed',actorName:'Мария',ownerName:'Оля',lotTitle:'Детали',type:'P2P',status:'APPROVED',titles:['Кисти']},
 {id:'shop',actorName:'Вера',type:'SHOP',target:'one',status:'PENDING',titles:['Кресло']}]};
let requests=0;
ctx.Nomerok.api.post=async action=>{assert.equal(action,'adminBokXState');requests++;return data};
const panel=ctx.ui.bokExchangeAdminPanel();app.append(panel);panel.open=true;panel.listeners.toggle[0]();
await sleep(5);
assert(hasText(app,'Все активные · 4'));click(buttonByText(app,'От участников · 3'));
assert(!hasText(app,'Кресло'));click(buttonByText(app,'Лоты участников · 1'));
assert(hasText(app,'Котёнок')&&!hasText(app,'Кисти'));click(buttonByText(app,'Между участниками · 2'));
const query=app.querySelector('input[type=search]');query.value='котенок';query.listeners.input[0]();
assert(hasText(app,'Анна')&&!hasText(app,'Мария'));
assert(!buttonByText(app,'Подтвердить и провести')&&!buttonByText(app,'Отклонить'));
query.value='';query.listeners.input[0]();click(buttonByText(app,'К проведению · 2'));
assert(hasText(app,'Мария')&&hasText(app,'Вера')&&!hasText(app,'Анна'));
assert.equal(requests,1);
console.log('PASS admin lot / P2P / ready filters, no premature settlement, 1 server request');
let submits=0;
const page=fs.readFileSync('winter.html','utf8'),nodes={};
for(const m of page.matchAll(/ id="([a-z]+)"/g))nodes[m[1]]=new FEl(m[1]);
const el=k=>nodes[k];
ctx.document.getElementById=el;ctx.document.querySelector=()=>new FEl('lights');
FEl.prototype.dataset=null;
ctx.document.createElement=t=>Object.assign(new FEl(t),{dataset:{}});
body.prepend=x=>body.append(x);ctx.scrollTo=()=>{};
ctx.Nomerok.api.post=async (action,b)=>{
 if(action==='winterPublic')return {ok:true,enabled:true,week:'2026-12-28',nextReset:'2027-01-03T21:00:00Z',leaders:[]};
 if(action==='winterStart')return {ok:true,id:'session',seed:25,version:5};
 if(action==='winterFinish'){submits++;assert(b.moves.length>=36&&b.moves.length<=54);assert.equal(b.score,undefined);
   return submits===1?{ok:false,error:{code:'NETWORK'}}:{ok:true,score:ctx.BokWinter.replay(25,b.moves).score};}
 throw Error(action);
};
ctx.BokVK={profile:()=>({id:'1'}),ensureToken:async()=>'test'};
let pops=0,vibrations=0,crunches=0,visits=0;
ctx.matchMedia=()=>({matches:false});
FEl.prototype.animate=()=>({finished:Promise.resolve(),cancel(){}});
el('board').clientWidth=el('board').clientHeight=360;
el('sheep').content={firstElementChild:{cloneNode(){
 visits++;const lamb=new FEl('svg');lamb.style.setProperty=()=>{};return lamb;
}}};
ctx.Math=Object.create(Math);ctx.Math.random=()=>24/4294967294;
ctx.navigator.vibrate=p=>{if(p)vibrations++;};
const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
ctx.AudioContext=class{
 sampleRate=24000;
 createBuffer(n,size){return {getChannelData:()=>new Float32Array(size)};}
 createBufferSource(){return {connect(){},start(){crunches++;}};}
 createOscillator(){return {frequency:param,start(){pops++},stop(){},connect(){}};}
 createGain(){return {gain:param,connect(){}};}
};
for(const f of ['winter-engine','winter'])vm.runInContext(fs.readFileSync('assets/'+f+'.js','utf8'),ctx);
let swipes=0;
const step=async()=>{el('hint').onclick();const group=buttons(el('board')).filter(b=>b.classList.contains('glow'));assert(group.length>=2);const board=buttons(el('board'));
if(group.length===2&&hasText(el('feedback'),'Поменяйте')){
 const key=board.indexOf(group[1])-board.indexOf(group[0])===1?'ArrowRight':'ArrowDown';
 if(++swipes%2){
  const t=group[0];t.offsetWidth=50;t.setPointerCapture=()=>{};
  for(const type of ['pointerdown','pointermove','pointerup']){
   const d=type==='pointerdown'?0:45;
   t.listeners[type][0]({type,pointerId:1,isPrimary:true,button:0,clientX:key==='ArrowRight'?d:0,clientY:key==='ArrowDown'?d:0});
  }
 }else group[0].listeners.keydown[0]({key,preventDefault(){}});
}else click(group[0]);
await sleep(3);};
assert.equal(buttons(el('board')).length,36);el('practice').onclick();
for(let i=0;i<54&&Number(el('left').textContent);i++)await step();
assert(visits>0);assert(crunches>=visits&&crunches<=visits*3);assert(pops>=36);assert(vibrations>0);
el('sound').onclick();el('vibro').onclick();
assert.equal(ctx.localStorage.getItem('bok-winter-fx:sound'),'off');
assert.equal(ctx.localStorage.getItem('bok-winter-fx:vibro'),'off');
const silent=[pops,vibrations,crunches];
assert.equal(submits,0);assert.equal(el('left').textContent,'0');
const restored=ctx.BokWinter.start(25),first=ctx.BokWinter.hint(restored)[0];
ctx.BokWinter.move(restored,first);
ctx.localStorage.setItem('bok-winter-5:1',JSON.stringify({id:'session',moves:[first]}));
await el('rank').onclick();assert.equal(el('left').textContent,String(restored.left));
assert(hasText(el('feedback'),'восстановлена'));assert(swipes>0);
for(let i=0;i<54&&Number(el('left').textContent);i++)await step();
assert.equal(submits,1);assert.equal(el('retry').hidden,false);await el('retry').onclick();
assert.deepEqual([pops,vibrations,crunches],silent);assert.equal(submits,2);assert(hasText(el('notice'),'В рейтинг принято'));
console.log('PASS training, slides, cascades, ranked moves, offline retry and server replay');
})().catch(err=>{console.error(err);process.exitCode=1;});
`);
