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
  return h('details',{class:'bp-group'},heading,inputs);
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
