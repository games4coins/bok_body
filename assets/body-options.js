/* Shared order editor. Keep the original label in stored quotes. */
window.BokParts=function(pricing,initial,onChange){
 const {h}=Nomerok,controls=[],rub=v=>v.toLocaleString('ru-RU')+'\u00a0₽';
 const titles={
  restore:['Восстановление устойчивости','Замена проклейки, резинок и фурнитуры, сборка тела на резинку'],
  sanding:['Шлифовка','Устранение блеска'],
  aiModel:['3D-модель по фото','Создание модели нейросетью по фотореференсу'],
  replica:['Кисть или стопа по аналогу','Изготовление по образцу']
 };
 const groups=pricing.groups.map(g=>{
  const heading=h('summary',{class:'bp-head'});
  const inputs=g.items.map(t=>{
   const v=initial?.[t.id],attrs={'aria-label':t.label,oninput:()=>onChange(read())};
   const [title,note]=titles[t.id]||[t.label];
   const price=h('span',{class:'bp-rate'},(t.from?'от ':'')+rub(t.price||0),
      t.unit?h('span',null,' / '+t.unit):null);
   let e,control,minus,plus;
   if(t.choices){
    e=h('select',{...attrs,class:'select'},t.choices.map(a=>h('option',{value:a.value,selected:a.value===v},a.name)));
    control=e;
   }else if(t.unit){
    e=h('input',{...attrs,class:'bp-number',type:'number',inputmode:t.step?'decimal':'numeric',step:t.step||1,min:0,max:t.max||99,value:String(v||0)});
    const change=delta=>{
     const n=Number(e.value)||0;
     e.value=String(Math.min(t.max||99,Math.max(0,Math.round((n+delta)*100)/100)));
     onChange(read());
    };
    const step=(d,label)=>h('button',{type:'button','aria-label':label+' · '+title,onclick:()=>change(d)},d<0?'−':'+');
    minus=step(-1,'Уменьшить');plus=step(1,'Увеличить');
    control=h('div',{class:'bp-step'},minus,e,plus);
   }else control=e=h('input',{...attrs,type:'checkbox',checked:v===1});
   const row=h(t.unit?'div':'label',{class:'bp-line'+(t.choices?' bp-choice':'')+(t.unit?' bp-quantity':'')},
    h('span',{class:'bp-info'},h('strong',null,title),note?h('span',{class:'bp-note'},note):null),price,control);
   controls.push({g,t,e,heading,row,price,minus,plus});
   return row;
  });
  return h('details',{class:'bp-group'+(g.service?' bp-service':'')},heading,inputs);
 });
 let only=false;
 function services(enabled){
  only=enabled;
  groups.forEach((el,i)=>{
   const svc=pricing.groups[i].service;
   el.hidden=only&&!svc;
   if(svc&&only)el.open=true;
  });
 }
 function read(){
  let sum=0,config={},parts=[],valid=true;
  const totals=new Map();
  controls.forEach(({g,t,e,heading,row,price,minus,plus})=>{
   if(only&&!g.service)return;
   if(!totals.has(heading))totals.set(heading,{name:g.name,num:0});
   const a=t.choices?t.choices.find(x=>x.value===e.value):t;
   if(t.choices)price.textContent=!a||a.value==='base'?'В комплекте':a.price?'+'+rub(a.price):'Без доплаты';
   if(minus){minus.disabled=Number(e.value)<=0;plus.disabled=Number(e.value)>=(t.max||99);}
   row.classList.toggle('is-picked',!!(a&&a.value!=='base'&&(t.choices|| (t.unit?Number(e.value)>0:e.checked))));
   if(!a||a.value==='base')return;
   const n=t.choices?1:t.unit?Number(e.value):Number(!!e.checked);
   if(e.validity?.badInput||!Number.isFinite(n)||Math.abs(n/(t.step||1)-Math.round(n/(t.step||1)))>1e-7||n<0||n>(t.max||99)){valid=false;return;}
   if(!n)return;
   config[t.id]=a.value||n;sum+=Math.round(a.price*n);totals.get(heading).num++;
   parts.push(t.label+(a.name?' · '+a.name:'')+(t.unit?' × '+n+(g.service?' '+t.unit:''):''));
  });
  totals.forEach(({name,num},el)=>el.textContent=name+(num?' · '+num:''));
  return {sum,config,valid,text:parts.join('; ')};
 }
 read();return {groups,read,services};
};

/* The native picker on iOS controls its own popup width. Use an inline
   disclosure with real buttons, keeping the select as the form's data source. */
window.BokModelMenu=function(select,items,label,modelField=null){
 const {h,fill}=Nomerok;
 const caption=h('summary',{'aria-label':label});
 const search=h('input',{type:'search',class:'input',placeholder:'Поиск по названию или росту','aria-label':'Поиск модели',autocomplete:'off'});
 const list=h('div',{class:'bm-list'});
 const none=h('div',{class:'bm-none',role:'status'},'Совпадений нет. Измените запрос.');
 const menu=h('details',{class:'bm-menu'},caption,search,list);
 const norm=v=>v.toLowerCase().replace(/ё/g,'е').replace(/(\d),(?=\d)/g,'$1.').replace(/[,()·]/g,' ').replace(/\s+/g,' ').trim();
 const names=items.map(([name])=>norm(name).replace(/(\d)\s*см/g,'$1 см'));
 const text=(name,price)=>{
  const short=name.replace(/, рост /i,', ').replace(/\s+\(стопа (\d+) мм\)/i,' · $1 мм');
  return [h('span',{class:'bm-title',title:name},short),name==='Услуги мастерской'?null:h('b',{class:'bm-money'},price.toLocaleString('ru-RU')+'\u00a0₽')];
 };
 const rows=items.map(([name,price],i)=>{
  const service=name==='Услуги мастерской';
  return h('button',{type:'button',class:'bm-row'+(service?' bm-service':''),title:name,onclick:()=>{
    if(!modelField||modelField.value.trim()!==name){
     select.selectedIndex=i+1;
     select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    sync(name);menu.open=false;caption.focus({preventScroll:true});caption.scrollIntoView({block:'nearest'});
  }},text(name,price));
 });
 function sync(name){
  const n=items.findIndex(a=>a[0]===name);
  caption.setAttribute('aria-label',name?label+' · '+name:label);
  fill(caption,n<0?'Выберите тело или услуги':text(...items[n]));
  caption.classList.toggle('bm-service',name==='Услуги мастерской');
  rows.forEach((row,i)=>row.setAttribute('aria-pressed',String(i===n)));
 }
 function filter(){
  const q=norm(search.value).replace(/(\d)см/g,'$1 см').split(' ');
  const hits=rows.filter((row,i)=>q.every(term=>names[i].includes(term)));
  fill(list,hits.length?hits:none);
  list.scrollTop=0;
 }
 search.addEventListener('input',filter);
 menu.addEventListener('toggle',()=>{
  if(!menu.open)return;
  search.value='';filter();
  const active=list.querySelector('[aria-pressed=true]');
  if(active)list.scrollTop=active.getBoundingClientRect().top-list.getBoundingClientRect().top-(list.clientHeight-active.offsetHeight)/2;
  menu.scrollIntoView({block:'nearest'});
 });
 menu.addEventListener('keydown',e=>{
  if(menu.open&&e.key==='Escape'){e.stopPropagation();menu.open=false;caption.focus();}
  if(e.target===search&&e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click();}
 });
 select.hidden=true;
 if(modelField){
  modelField.addEventListener('input',()=>sync(modelField.value.trim()));
  modelField.addEventListener('change',()=>sync(modelField.value.trim()));
 }
 sync(modelField?.value||'');filter();
 return h('div',{class:'bm-field'},h('div',{class:'bm-label'},label),select,menu);
};
