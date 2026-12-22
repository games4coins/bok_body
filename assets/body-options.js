/* One set of price controls shared by the private cabinet and workshop. */
window.BokParts=function(pricing,initial,onChange){
 const {h}=Nomerok,controls=[],rub=v=>v.toLocaleString('ru-RU')+' ₽';
 const groups=pricing.groups.map(g=>{
  const heading=h('summary',{style:{cursor:'pointer',padding:'10px 0',fontWeight:700}});
  const inputs=g.items.map(t=>{
   const style={display:'flex',gap:'8px',alignItems:'center',justifyContent:'space-between',padding:'7px 0',borderTop:'1px solid #eee6de'};
   const v=initial?.[t.id],attrs={'aria-label':t.label,oninput:()=>onChange(read())};
   let e;
   if(t.choices){
    style.display='block';
    e=h('select',{...attrs,class:'select',style:{width:'100%'}},t.choices.map(a=>h('option',{value:a.value,selected:a.value===v},a.name+(a.value==='base'?'':' · +'+rub(a.price)))));
   }else if(t.unit)e=h('input',{...attrs,class:'input',type:'number',step:1,min:0,max:99,value:String(v||0),style:{width:'78px',flexShrink:0}});
   else e=h('input',{...attrs,type:'checkbox',checked:v===1,style:{width:'21px',height:'21px',flexShrink:0}});
   controls.push({g,t,e,heading});
   return h('label',{style},h('span',null,t.label,t.choices?null:h('b',{style:{color:'#9c390d'}},' · '+(t.from?'от ':'')+rub(t.price)+(t.unit?' / '+t.unit:''))),e);
  });
  return h('details',{style:{borderBottom:'1px solid #dacdbd'}},heading,inputs);
 });
 function read(){
  let sum=0,config={},parts=[],valid=true;
  const totals=new Map();
  controls.forEach(({g,t,e,heading})=>{
   if(!totals.has(heading))totals.set(heading,{name:g.name,num:0});
   const a=t.choices?t.choices.find(x=>x.value===e.value):t;
   if(!a||a.value==='base')return;
   const n=t.choices?1:t.unit?Number(e.value):Number(!!e.checked);
   if(!Number.isInteger(n)||n<0||n>99){valid=false;return;}
   if(!n)return;
   config[t.id]=a.value||n;sum+=a.price*n;totals.get(heading).num++;
   parts.push(t.label+(a.name?' · '+a.name:'')+(t.unit?' × '+n:''));
  });
  totals.forEach(({name,num},el)=>el.textContent=name+(num?' · '+num:''));
  return {sum,config,valid,text:parts.join('; ')};
 }
 read();return {groups,read};
};
