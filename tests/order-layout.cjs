// Exercise real styles and order forms with synthetic data. No network or account required.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const chrome=['google-chrome','chromium','chromium-browser'].find(bin=>spawnSync(bin,['--version']).status===0);
if(!chrome){console.log('Order layout browser check skipped (no Chrome installed)');return;}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'bok-layout-'));
const read=name=>fs.readFileSync('assets/'+name,'utf8');
const fixture={ok:true,enabled:true,balance:55,rate:200,min:30,items:[],available:{},stages:['Новый заказ'],
 models:{items:[['Ольга Аленовна, 28,5 см',16500],['Алена, 27 см',15000],['Алена, 28,5 см',16500],['Алена, 32 см',19000],
 ['Алиса, 23 см',25000],['Алиса, 25 см',28000],['Анна фитоняшка, 27 см',12000],
 ['Арина для GOTZ, 36 см',18000],['Арина, 25 см',12000],['Дюймовочка 15 см',12000],
 ['Иден 33 (Morthingon)',12000],['Катя, стопа 45 мм',10000],['Настя, 17.5 см (Paola Mini)',6000],
 ['Настя, 28 см (стопа 45 мм)',7000],['Ольга Аленовна, 27 см',15000],['Оля Paola Reina, 27 см',12000],
 ['Полина Paola Reina, рост 25 см',10000],['Полина Paola Reina, рост 27 см',14000],
 ['Сашуля, 19,5 см',10000],['Сашуля, 25 см',15000],['Mia булочка, мини',6000],['Mia булочка, стандарт',9000],
 ['Подружка 34 см',18000],['Конструктор "Анна", 27 см',10000],
 ['GOTZ Арина, 36 см',18000],['GOTZ Сашуля, 36 см',18000],['Ольга Аленовна, 19,5 см',10000]]},pricing:{groups:[
 {name:'Услуги мастерской',service:true,items:[
  {id:'restore',label:'Восстановление устойчивости',price:2500,unit:'тело'},
  {id:'scan',label:'Сканирование деталей',price:3000,unit:'сканирование'},
  {id:'printGrams',label:'3D печать',step:0.1,price:35,unit:'г',max:99999}]},
 {name:'Корпус и бёдра',items:[{id:'hips',label:'Верх бёдер · пара',choices:[{value:'base',name:'Штатное исполнение'},{value:'turn',name:'Замена на поворотное',price:1500}]},
 {id:'extra',label:'Дополнительные шарнирные стопы в цвет тела',unit:'пара',price:1200}]}]}};
async function testForm(admin){
 const q=s=>document.querySelector(s),wait=()=>new Promise(r=>setTimeout(r,40));
 if(admin){
  q('#app').appendChild(registry(true));await wait();
  const click=text=>[...document.querySelectorAll('button')].find(e=>e.textContent===text).click();
  click('+ Новый заказ');q('[placeholder="Имя заказчика"]').value='Клиент мастерской';click('К оформлению');await wait();
 }else await exchangeBody();
 const pick=[...document.querySelectorAll('.sheet select')].find(e=>e.textContent.includes('Услуги мастерской'));
 const failures=[];
 for(const index of [1,2]){
  const menu=q('.bm-menu');
  menu.open=true;await wait();
  if(!pick.hidden||!q('.bm-row.bm-service'))throw Error('catalog fallback');
  const search=q('.bm-menu input');
  search.value='28.5';search.dispatchEvent(new Event('input'));
  if(document.querySelectorAll('.bm-row').length!==2)throw Error('model search');
  search.value='27см Полина';search.dispatchEvent(new Event('input'));
  if(document.querySelectorAll('.bm-row').length!==1||!q('.bm-row').textContent.includes('Полина'))throw Error('combined search');
  search.value='';search.dispatchEvent(new Event('input'));
  document.querySelectorAll('.bm-row')[index-1].click();
  if(menu.open||!q('.bm-row[aria-pressed=true]'))throw Error('model choice');
  document.querySelectorAll('.bp-group').forEach(e=>e.open=true);
  q('.bp-step button:last-child').click();
  if(Number(q('.bp-number').value)!==index)throw Error('quantity step');
  menu.open=true;await wait();
  for(const width of [320,360,375,390,428,640,768,900,1440]){
   frameElement.width=width;
   void frameElement.offsetWidth;
   await wait();
   if(innerWidth!==width)throw Error('viewport '+innerWidth+' / '+width);
   const rows=[...document.querySelectorAll('.bm-row')];
   if(rows[0].offsetWidth<q('.bm-list').clientWidth-1||q('.bm-list').offsetWidth<menu.offsetWidth-5||new Set(rows.slice(0,3).map(e=>getComputedStyle(e).backgroundColor)).size!==3)throw Error('row colors or width '+[width,rows[0].offsetWidth,menu.offsetWidth,rows.slice(0,3).map(e=>getComputedStyle(e).backgroundColor)]);
   for(const e of document.querySelectorAll('.sheet,.sheet *')){
    if(!e.clientWidth||e.matches('input,textarea,select'))continue;
    if(e.scrollWidth>e.clientWidth+1)failures.push([index,width,e.tagName,e.className,e.scrollWidth,e.clientWidth]);
    if(e.matches('.bp-rate,.bm-money,.bm-title')&&e.offsetHeight>32)failures.push([width,'price wrap']);
   }
   if(width<900&&getComputedStyle(q('.bp-bill')||q('.sheet')).position==='sticky')failures.push([width,'overlay']);
  }
 }
 const menu=q('.bm-menu');
 const end=Array.from(document.querySelectorAll('.bm-row')).at(-1);
 end.click();await wait();
 const cost=q('[placeholder="В рублях"]');
 if(admin){cost.value='12345';cost.dispatchEvent(new Event('input'));}
 menu.open=true;await wait();
 const viewport=q('.bm-list').getBoundingClientRect(),pos=end.getBoundingClientRect();
 if(pos.bottom>viewport.bottom+1||pos.top<viewport.top-1)throw Error('lost current selection');
 end.click();
 if(admin&&cost.value!=='12345')throw Error('manual price overwritten');
 return JSON.stringify(failures.slice(0,8));
}
try{
 const frame=(admin)=>{
  const js=admin?read('admin.js').split('  // ───── Запуск')[0]+'window.registry=winnerRegistry;})();':read('app.js').split('  refresh().finally(scheduleRefresh);')[0]+'window.exchangeBody=bodyExchange;})();';
  return '<!doctype html><html lang="ru"><style>'+read('styles.css')+' *{animation:none!important;transition:none!important}::-webkit-scrollbar{display:none}</style><body><div id="demo"></div><main id="app"></main>'+
   [read('common.js'),read('body-options.js'),'window.BokVK={ensureToken:async()=>"test"};Nomerok.api.post=async()=>('+JSON.stringify(fixture)+');',js,
    '('+testForm+')('+admin+').then(x=>parent.report('+admin+',x)).catch(e=>parent.report('+admin+',String(e)))'].map(s=>'<script>'+s.replace(/<\/script/gi,'<\\/script')+'</script>').join('');
 };
 const file=path.join(temp,'layout.html');
 fs.writeFileSync(file,'<!doctype html><body><pre id="report"></pre><script>window.report=(a,x)=>document.querySelector("pre").textContent+=a+"="+x+";";for(const src of '+JSON.stringify([frame(false),frame(true)]).replace(/</g,'\\u003c')+'){let f=document.createElement("iframe");f.height=860;f.srcdoc=src;document.body.appendChild(f)}</script>');
 const result=spawnSync(chrome,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--user-data-dir='+path.join(temp,'chrome'),'--virtual-time-budget=6000','--dump-dom','file://'+file],{encoding:'utf8',timeout:30000,maxBuffer:16000000});
 const report=result.stdout?.match(/<pre id="report">(.*?)<\/pre>/)?.[1];
 console.log('Order layout (client and admin, 320–1440px)',report||result.stderr?.slice(-500));
 if(!report?.includes('false=[];')||!report.includes('true=[];'))throw Error('Order layout check failed');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
