/* BOK Exchange v1 — compact, lazy-loaded VK cabinet trading interface. */
(function(){
 'use strict';
 const {h,fill,toast}=window.Nomerok;
 function el(tag,props,...children){return h(tag,props,...children);}
 function btn(label,fn,kind){return el('button',{type:'button',class:'btn '+(kind||'btn-soft')+' btn-sm',onclick:fn},label);}
 function currency(n){return (Number(n)||0)+' BC';}
 function mount(host,options){
   const api=options.api, getToken=options.getToken;
   let active='mine',state=null,loading=false;
   const main=el('div',{class:'bok-x-content'});
   const status=el('p',{class:'hint'},'Откройте биржу для загрузки.');
   const tabs=el('div',{class:'bok-x-tabs'});
   const auth=async()=>({vkAccessToken:await getToken()});
   const request=async(action,payload)=>{
     const cred=await auth();if(!cred.vkAccessToken)throw Error('Войдите повторно через VK ID');
     const r=await api.post(action,Object.assign({},payload||{},cred));
     if(!r||!r.ok)throw Error(r&&r.error&&r.error.message||'Сервер не ответил');
     return r;
   };
   const update=async()=>{
     if(loading)return;loading=true;status.textContent='Обновляем данные биржи…';
     try{state=await request('bokXState');draw();status.textContent='';}
     catch(e){status.textContent=e.message||String(e);fill(main);}
     finally{loading=false;}
   };
   const action=async(name,payload,confirmText)=>{
     if(confirmText&&!confirm(confirmText))return;
     try{await request(name,payload);toast('Изменения сохранены');await update();}
     catch(e){toast(e.message||String(e),'bad',8000);}
   };
   const lines=(arr,empty)=>arr.length?arr: [el('p',{class:'hint'},empty)];
   function giftLine(g,extra){
     return el('div',{class:'bok-x-line'},
       el('span',{class:'bok-x-glyph'},'🎁'),
       el('div',{class:'bok-x-item'},el('b',null,g.title||'Подарок'),
         el('small',null,(g.source==='WHEEL'?'Приз барабана':g.event?'Эфир №'+g.event:'Коллекция BOK')+' · '+currency(g.bc))),
       extra||el('span',{class:'bok-x-muted'},g.received?'Получен':'Ожидает'));
   }
   function draw(){
     if(!state)return;
     const enabled=!!state.capabilities.enabled;
     const links=[['mine','Мои'],['market','Биржа'],['shop','Мастерская'],['deals','Сделки']];
     fill(tabs,...links.map(([id,label])=>btn(label,()=>{active=id;draw();},
       active===id?'btn-primary':'btn-soft')));
     if(!enabled){fill(main,el('p',{class:'msg'},'BOK Exchange пока настраивается. Организатор задаёт курс BC и остатки подарков. Ваши выигрыши остаются без изменений.'));return;}
     if(active==='mine')drawMine();else if(active==='market')drawMarket();
     else if(active==='shop')drawShop();else drawDeals();
   }
   function drawMine(){
     const gifts=state.myGifts||[],pending=gifts.filter(g=>!g.received),
        received=gifts.filter(g=>g.received);
     const myOpen=(state.myLots||[]).filter(l=>l.status==='OPEN'||l.status==='MATCHED');
     const giftOptions=pending.filter(g=>!g.locked&&!g.onlyStudio);
     const selector=el('select',{class:'input','aria-label':'Выберите подарок'},
       ...giftOptions.map(g=>el('option',{value:g.id},g.title)));
     const wish=el('input',{class:'input',maxlength:'160',placeholder:'Что хотите получить взамен (необязательно)'});
     const create=giftOptions.length?el('div',{class:'bok-x-add'},el('h4',null,'📣 Выставить на биржу'),
       el('p',{class:'hint'},'Подарки с отметкой «Только мастерской» здесь не показываются, но доступны во вкладке «Мастерская». Все остальные можно свободно предлагать участницам.'),
       selector,wish,
       btn('Выставить подарок',()=>action('bokXList',{giftId:selector.value,wish:wish.value},
         'Выставить этот подарок на обмен?'),'btn-primary')):null;
     const pendingView=el('details',{class:'bok-x-group',open:true},
       el('summary',null,'📦 Ожидают выдачи · '+pending.length),
       ...lines(pending.slice(0,3).map(g=>giftLine(g,el('span',{class:'bok-x-muted'},g.locked?'На бирже':g.onlyStudio?'🔒 Только мастерской':'Доступен'))),
           'Нет ожидающих подарков'),
       pending.length>3?el('details',{class:'bok-x-more'},el('summary',null,'Показать ещё '+(pending.length-3)),
         ...pending.slice(3).map(g=>giftLine(g))):null);
     const receivedView=el('details',{class:'bok-x-group'},
       el('summary',null,'✅ Получены · '+received.length),
       ...lines(received.slice(0,3).map(g=>giftLine(g)),'Полученных подарков пока нет'),
       received.length>3?el('details',{class:'bok-x-more'},el('summary',null,'Показать ещё '+(received.length-3)),
         ...received.slice(3).map(g=>giftLine(g))):null);
     fill(main,el('div',{class:'bok-x-stats'},
       el('span',null,'📦 Ожидают: '+pending.length),
       el('span',null,'✅ Получены: '+received.length),
       el('span',null,'🔁 На бирже: '+myOpen.length)),
       pendingView,receivedView,create,
       el('h4',null,'Мои объявления'),
       ...lines(myOpen.map(l=>el('div',{class:'bok-x-line'},
          el('span',{class:'bok-x-item'},l.wish||'Обмен подарком · '+l.giftId.slice(0,8)),
          l.status==='OPEN'?btn('Снять',()=>action('bokXCancelLot',{id:l.id})) :
          el('span',{class:'bok-x-muted'},'Предложение принято'))),'Активных лотов нет'));
   }
   function pickGifts(callback,mode){
     const possible=(state.myGifts||[]).filter(g=>!g.received&&!g.locked&&(mode!=='P2P'||!g.onlyStudio));
     const chosen=new Set(),out=el('div',{class:'bok-x-picker'}),summary=el('p',{class:'hint'});
     function change(){summary.textContent='Выбрано: '+chosen.size+' · максимум 8';callback(Array.from(chosen));}
     fill(out,...possible.map(g=>{
       const cb=el('input',{type:'checkbox',onchange:e=>{
         if(e.target.checked){if(chosen.size>=8){e.target.checked=false;return toast('Максимум 8 подарков','bad');}chosen.add(g.id);}
         else chosen.delete(g.id);change();
       }});
       return el('label',{class:'bok-x-check'},cb,el('span',null,g.title));
     }));
     summary.textContent='Выбрано: 0 · максимум 8';
     return {node:el('div',null,out,summary),ids:()=>Array.from(chosen)};
   }
   function drawMarket(){
     const lots=(state.market||[]).filter(l=>!l.own);
     const entries=lots.map(l=>{
       const pick=pickGifts(()=>{},'P2P');
       const form=el('details',{class:'bok-x-offer'},
         el('summary',null,'Предложить обмен'),
         el('p',{class:'hint'},'Выберите свои подарки. Подруга подтвердит предложение, затем администратор завершит сделку.'),
         pick.node,
         btn('Отправить предложение',()=>action('bokXOffer',{type:'P2P',lotId:l.id,giftIds:pick.ids()},
           'Отправить предложение об обмене?'),'btn-primary'));
       return el('div',{class:'bok-x-card'},el('b',null,l.title),
         el('p',{class:'hint'},'Владелица: '+l.ownerName+' · ориентир '+currency(l.bc)),
         l.wish?el('p',{class:'hint'},'Хочет: '+l.wish):null,form);
     });
     fill(main,el('p',{class:'hint'},'Обмены только невручёнными подарками. BC — справочный курс, не деньги.'),
       ...lines(entries,'Пока нет объявлений других участниц.'));
   }
   function drawShop(){
     const available=(state.shop||[]).filter(p=>p.enabled);
     const rates=(state.shop||[]);
     const options=available.map(p=>el('option',{value:p.id},p.title+' · '+currency(p.bc)));
     const select=el('select',{class:'input'},...options);
     const quote=el('p',{class:'hint'});
     const owned=pickGifts(()=>refreshQuote(),'SHOP');
     function refreshQuote(){
       const chosen=(state.myGifts||[]).filter(g=>owned.ids().includes(g.id));
       let total=0;
       chosen.forEach(g=>{total+=Number(g.bc)||0;});
       const target=available.find(p=>p.id===select.value);
       quote.textContent='Предложение: '+currency(total)+' · желаемый подарок: '+currency(target?target.bc:0)+
         (target&&total<target.bc?' · недостаточно BC':' · подходит по курсу');
     }
     select.addEventListener('change',refreshQuote);
     if(!available.length){fill(main,el('p',{class:'hint'},'Мастерская пока не выставила подарки для обмена.'));return;}
     fill(main,el('h4',null,'🏪 Обмен с мастерской'),
       el('p',{class:'hint'},'Можно предложить до 8 небольших подарков за один более ценный. Решение принимает администратор; остаток проверяется при подтверждении.'),
       el('label',null,'Хочу получить'),select,
       el('label',null,'Отдаю мастерской'),owned.node,quote,
       btn('Предложить обмен',()=>action('bokXOffer',{type:'SHOP',target:select.value,giftIds:owned.ids()},
          'Отправить подарки в заявку на обмен мастерской? До подтверждения они остаются у вас.'),'btn-primary'));
     refreshQuote();
   }
   function drawDeals(){
     const statusText={PENDING:'Ожидает ответа',APPROVED:'Ожидает проверки мастерской',
      REJECTED:'Отклонено',DONE:'Обмен завершён',FINALIZING:'На проверке администратора',
      CANCELLED:'Отменено'};
     const outgoing=(state.myOffers||[]).slice().reverse().slice(0,30).map(o=>
       el('div',{class:'bok-x-line'},el('span',{class:'bok-x-item'},
         el('b',null,o.type==='SHOP'?'🏪 Мастерская':'🔁 Обмен с участницей'),
         el('small',null,statusText[o.status]||o.status)),
         o.status==='PENDING'?btn('Отменить',()=>action('bokXCancelOffer',{id:o.id})) : null));
     const incoming=(state.incoming||[]).filter(x=>x.status==='PENDING').map(o=>
       el('div',{class:'bok-x-card'},el('b',null,o.actorName+' предлагает:'),
         el('p',{class:'hint'},o.titles.join(', ')),
         el('div',{class:'bok-x-actions'},
           btn('Принять',()=>action('bokXDecision',{id:o.id,accept:true},
             'Подтвердить обмен? После подтверждения администратор завершит сделку.'),'btn-primary'),
           btn('Отклонить',()=>action('bokXDecision',{id:o.id,accept:false})))));
     fill(main,el('h4',null,'Входящие предложения · '+incoming.length),
       ...lines(incoming,'Нет новых предложений'),el('h4',null,'Мои сделки'),
       ...lines(outgoing,'История обменов пока пуста.'));
   }
   const details=el('details',{class:'bok-x-root'},
     el('summary',null,'🔁 BOK Exchange · Биржа подарков'),
     el('div',{class:'bok-x-layout'},tabs,status,main));
   details.addEventListener('toggle',()=>{if(details.open&&!state)update();});
   fill(host,details);
   return {refresh:update};
 }
 window.BokExchange={mount:mount};
})();
