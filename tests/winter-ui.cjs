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
 if(action==='winterStart')return {ok:true,id:'session',seed:25};
 if(action==='winterFinish'){submits++;assert.equal(b.moves.length,24);assert.equal(b.score,undefined);
   return submits===1?{ok:false,error:{code:'NETWORK'}}:{ok:true,score:ctx.BokWinter.replay(25,b.moves).score};}
 throw Error(action);
};
ctx.BokVK={profile:()=>({id:'1'}),ensureToken:async()=>'test'};
for(const f of ['winter-engine','winter'])vm.runInContext(fs.readFileSync('assets/'+f+'.js','utf8'),ctx);
const step=async()=>{el('hint').onclick();const group=buttons(el('board')).filter(b=>b.classList.contains('glow'));assert(group.length>=2);click(group[0]);await sleep(8);};
assert.equal(buttons(el('board')).length,36);el('practice').onclick();
for(let i=0;i<24;i++)await step();
assert.equal(submits,0);assert.equal(el('left').textContent,'0');
await el('rank').onclick();for(let i=0;i<24;i++)await step();
assert.equal(submits,1);assert.equal(el('retry').hidden,false);await el('retry').onclick();
assert.equal(submits,2);assert(hasText(el('notice'),'В рейтинг принято'));
console.log('PASS training, 24 ranked moves, offline retry and server replay');
})().catch(err=>{console.error(err);process.exitCode=1;});
`);
