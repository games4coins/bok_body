/* BOK Exchange v2 — studio bargaining, specials, two-rate BC and no wallet. */
(function(){
 'use strict';
 const {h,fill,toast}=window.Nomerok;
 function el(tag,props,...children){return h(tag,props,...children);}
 function btn(label,fn,kind){return el('button',{type:'button',class:'btn '+(kind||'btn-soft')+' btn-sm',onclick:fn},label);}
 function category(g){return g&&g.category||(g.source==='WHEEL'?'CABINET':'LIVE');}
 function categoryLabel(g){return category(g)==='CABINET'?'Кабинет':'Эфир';}
 function currency(n){return (Number(n)||0)+' BC';}
 function mount(host,options){
   const api=options.api, getToken=options.getToken;
   let active='market',state=null,loading=false,acting=false;
   let scope='ALL',search='',dealTab='active';
   function current(o){
     if(o.status==='APPROVED'||o.status==='FINALIZING')return true;
     return ['PENDING','COUNTERED'].includes(o.status)&&o.bokXActive!==false&&
       (!o.expiresAt||new Date(o.expiresAt).getTime()>Date.now());
   }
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
     try{state=await request('bokXState');status.textContent='';draw();}
     catch(e){status.textContent=e.message||String(e);fill(main);}
     finally{loading=false;}
   };
   const action=async(name,payload,confirmText)=>{
     if(acting||loading||confirmText&&!confirm(confirmText))return;
     acting=true;
     try{await request(name,payload);toast('Изменения сохранены');await update();}
     catch(e){toast(e.message||String(e),'bad',8000);}
     finally{acting=false;}
   };
   const lines=(arr,empty)=>arr.length?arr: [el('p',{class:'hint'},empty)];
   function giftLine(g,extra){
     return el('div',{class:'bok-x-line'},
       el('span',{class:'bok-x-glyph'},'🎁'),
       el('div',{class:'bok-x-item'},el('b',null,g.title||'Подарок'),
         el('small',null,(g.event==='BOK Exchange'?'BOK Exchange'+(g.wonAt?' · '+g.wonAt:''):
           g.source==='WHEEL'?'Приз барабана':g.event?'Эфир №'+g.event:'Коллекция BOK')+
         ' · '+categoryLabel(g)+' · ценность '+currency(g.bc)+' · мастерская принимает за '+currency(g.buyBc==null?g.bc:g.buyBc))),
       extra||el('span',{class:'bok-x-muted'},g.received?'Получен':'Ожидает'));
   }
   function draw(){
     if(!state)return;
     const enabled=!!state.capabilities.enabled;
     const count=(state.market||[]).filter(l=>!l.own).length;
     const incoming=(state.incoming||[]).filter(current).length;
     const links=[['market','Лоты · '+count],['deals','Входящие · '+incoming],['mine','Мои подарки'],['shop','Мастерская']];
     fill(tabs,...links.map(([id,label])=>btn(label,()=>{active=id;if(id==='deals')dealTab='active';draw();},
       active===id?'btn-primary':'btn-soft')));
     if(!enabled){fill(main,el('p',{class:'msg'},'BOK Exchange пока настраивается. Организатор задаёт курс BC и остатки подарков. Ваши выигрыши остаются без изменений.'));return;}
     if(String(state.capabilities.version||'1.0').indexOf('2.')!==0)
       status.textContent='⚠ Для торга и лотов мастерской нужен сервер BOK Exchange V2. Старые обмены пока работают по прежним правилам.';
     if(active==='mine')drawMine();else if(active==='market')drawMarket();
     else if(active==='shop')drawShop();else drawDeals();
   }
   // Use the same participant directory and search as the authenticated cabinet.
   function giftForm(giveSelector){
     const search=window.BokPlayerSearch;
     const directory=Array.isArray(options.players)?options.players:[];
     const ownSlug=search.slug(options.actorUrl);
     const isOwn=url=>!!ownSlug&&search.slug(url)===ownSlug;
     // Only accept an actual VK profile link for the manual-entry fallback.
     const profileUrl=value=>{
       const match=String(value||'').trim().match(/^(?:https?:\/\/)?(?:www\.|m\.|new\.)?vk\.(?:com|ru)\/([\w.]+)\/?(?:[?#][^\s]*)?$/i);
       return match?'https://vk.com/'+match[1]:'';
     };
     const playerUrl=p=>profileUrl(p.url||p.vkUrl);
     let chosen=null;
     const recipient=el('input',{class:'input',type:'search',placeholder:'Имя подруги или ссылка ВК',
       autocomplete:'off','aria-label':'Поиск подруги для подарка'});
     const results=el('div',{class:'bok-friend-results','aria-label':'Найденные участницы'});
     const feedback=el('p',{class:'bok-friend-recipient',role:'status','aria-live':'polite'},
       'Введите имя и выберите участницу из базы. Можно вставить ссылку ВК.');
     const send=btn('Подарить',()=>{
       if(!chosen)return;
       action('bokGiftClubGive',{giftId:giveSelector.value,recipient:chosen.url,
         requestId:crypto.randomUUID?crypto.randomUUID():String(Date.now())+'_'+Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2)},
         'Передать выбранный подарок '+(chosen.name||chosen.url)+'?');
     },'btn-primary');
     send.disabled=true;
     function choose(p){
       const url=playerUrl(p);
       if(!url||isOwn(url))return;
       chosen={url,name:String(p.name||url)};
       recipient.value=chosen.name;
       fill(results);
       feedback.textContent='💝 Подарок получит: '+chosen.name;
       send.disabled=false;
     }
     recipient.addEventListener('input',()=>{
       chosen=null;send.disabled=true;
       const value=recipient.value.trim(),url=profileUrl(value);
       if(value.length<2){fill(results);feedback.textContent='Введите имя (от 2 букв) или ссылку ВК.';return;}
       if(url&&isOwn(url)){fill(results);feedback.textContent='Нельзя подарить подарок самому себе.';return;}
       const rows=search.filter(directory.filter(p=>playerUrl(p)&&!isOwn(playerUrl(p))),value,12);
       fill(results,...rows.map(p=>el('button',{type:'button',class:'btn btn-soft btn-block',
         onclick:()=>choose(p)},window.Nomerok.avatar(p.name,p.photo,30),el('span',{style:{display:'grid',textAlign:'left',overflowWrap:'anywhere'}},el('strong',null,String(p.name||playerUrl(p))),el('small',null,playerUrl(p).replace('https://',''))))));
       if(url){
         const exact=rows.find(p=>search.slug(playerUrl(p))===search.slug(url));
         if(exact){chosen={url:playerUrl(exact),name:String(exact.name||url)};send.disabled=false;feedback.textContent='💝 Подарок получит: '+chosen.name;return;}
         chosen={url,name:''};send.disabled=false;feedback.textContent='💝 Получатель по ссылке: '+url;
       }else feedback.textContent=rows.length?'Выберите получательницу из списка.':'Участница не найдена. Попробуйте другое имя или ссылку ВК.';
     });
     return el('div',{class:'bok-x-add'},el('h4',null,'💝 Подарить подруге'),giveSelector,
       el('label',null,'Кому подарить',recipient),results,feedback,send);
   }
   function drawMine(){
     const gifts=state.myGifts||[],pending=gifts.filter(g=>!g.received),
        received=gifts.filter(g=>g.received);
     const myOpen=(state.myLots||[]).filter(l=>l.status==='OPEN'||l.status==='MATCHED');
     const giftOptions=pending.filter(g=>!g.locked&&!g.onlyStudio);
     const selector=el('select',{class:'input','aria-label':'Выберите подарок'},
       ...giftOptions.map(g=>el('option',{value:g.id},categoryLabel(g)+' · '+g.title)));
     const wish=el('input',{class:'input',maxlength:'160',placeholder:'Что хотите получить взамен (необязательно)'});
     const giveSelector=el('select',{class:'input','aria-label':'Подарок для подруги'},...giftOptions.map(g=>el('option',{value:g.id},categoryLabel(g)+' · '+g.title)));
     const give=giftOptions.length&&state.capabilities.giftClub?giftForm(giveSelector):null;
     const create=giftOptions.length?el('div',{class:'bok-x-add'},el('h4',null,'📣 Выставить на биржу'),
       el('p',{class:'hint'},'Подарки с отметкой «Только мастерской» здесь не показываются, но доступны во вкладке «Мастерская». Все остальные можно свободно предлагать участницам.'),
       selector,wish,
       btn('Выставить подарок',()=>action('bokXList',{giftId:selector.value,wish:wish.value},
         'Выставить этот подарок на обмен?'),'btn-primary')):null;
     const pendingView=(pending)=>el('details',{class:'bok-x-group',open:true},
       el('summary',null,'📦 Ожидают выдачи · '+pending.length),
       ...lines(pending.slice(0,3).map(g=>giftLine(g,el('span',{class:'bok-x-muted'},g.locked?'На бирже':g.onlyStudio?'🔒 Только мастерской':'Доступен'))),
           'Нет ожидающих подарков'),
       pending.length>3?el('details',{class:'bok-x-more'},el('summary',null,'Показать ещё '+(pending.length-3)),
         ...pending.slice(3).map(g=>giftLine(g))):null);
     const receivedView=(received)=>el('details',{class:'bok-x-group'},
       el('summary',null,'✅ Получены · '+received.length),
       ...lines(received.slice(0,3).map(g=>giftLine(g)),'Полученных подарков пока нет'),
       received.length>3?el('details',{class:'bok-x-more'},el('summary',null,'Показать ещё '+(received.length-3)),
         ...received.slice(3).map(g=>giftLine(g))):null);
     fill(main,el('div',{class:'bok-x-stats'},
       el('span',null,'📦 Ожидают: '+pending.length),
       el('span',null,'✅ Получены: '+received.length),
       el('span',null,'🔁 На бирже: '+myOpen.length)),
       ...['CABINET','LIVE'].map(cat=>el('section',{class:'bok-club-category'},
         el('h4',null,cat==='CABINET'?'🎡 Подарки кабинета':'🎁 Подарки эфиров'),
         pendingView(pending.filter(g=>category(g)===cat)),receivedView(received.filter(g=>category(g)===cat)))),give,create,
       el('h4',null,'Мои объявления'),
       ...lines(myOpen.map(l=>el('div',{class:'bok-x-line'},
          el('span',{class:'bok-x-item'},(gifts.find(g=>g.id===l.giftId)?.title||'Подарок')+(l.wish?' · '+l.wish:'')),
          l.status==='OPEN'?btn('Снять',()=>action('bokXCancelLot',{id:l.id})) :
          el('span',{class:'bok-x-muted'},'Предложение принято'))),'Активных лотов нет'));
   }
   function pickGifts(callback,mode,requiredCategory){
     const possible=(state.myGifts||[]).filter(g=>!g.received&&!g.locked&&(mode!=='P2P'||!g.onlyStudio)&&(!requiredCategory||category(g)===requiredCategory));
     const chosen=new Set(),out=el('div',{class:'bok-x-picker'}),summary=el('p',{class:'hint'});
     function change(){summary.textContent='Выбрано: '+chosen.size+' · максимум 8';callback(Array.from(chosen));}
     fill(out,...possible.map(g=>{
       const cb=el('input',{type:'checkbox',onchange:e=>{
         if(e.target.checked){if([...chosen].some(id=>category(possible.find(x=>x.id===id))!==category(g))){e.target.checked=false;return toast('Выбирайте подарки одной категории','bad');}if(chosen.size>=8){e.target.checked=false;return toast('Максимум 8 подарков','bad');}chosen.add(g.id);}
         else chosen.delete(g.id);change();
       }});
       return el('label',{class:'bok-x-check'},cb,el('span',null,categoryLabel(g)+' · '+g.title+' · '+currency(g.buyBc==null?g.bc:g.buyBc)+' к зачёту'));
     }));
     summary.textContent='Выбрано: 0 · максимум 8';
     return {node:el('div',null,out,summary),ids:()=>Array.from(chosen)};
   }
   function drawMarket(){
     const lots=(state.market||[]).filter(l=>!l.own);
     const list=el('div'),groups=el('div',{class:'x96-filters'}),counter=el('p',{class:'hint',role:'status'});
     const input=el('input',{type:'search',class:'input',placeholder:'Имя, подарок или пожелание',
       'aria-label':'Поиск лотов',value:search,oninput:()=>{search=input.value;render();}});
     const cache=new Map();
     function card(l){
       if(cache.has(l.id))return cache.get(l.id);
       const form=el('details',{class:'bok-x-offer'},el('summary',null,'Предложить обмен'));
       // Each gift picker is built only when that lot is opened.
       form.addEventListener('toggle',()=>{
         if(!form.open||form.childElementCount>1)return;
         const pick=pickGifts(()=>{},'P2P',l.category);
         form.append(el('p',{class:'hint'},'Выберите свои подарки той же категории. Владелица лота подтвердит предложение, затем мастерская завершит сделку.'),
           pick.node,btn('Отправить предложение',()=>action('bokXOffer',{type:'P2P',lotId:l.id,giftIds:pick.ids()},
             'Отправить предложение об обмене?'),'btn-primary'));
       });
       const node=el('div',{class:'bok-x-card'},el('b',null,l.title),
         el('p',{class:'hint'},l.ownerName+' · '+categoryLabel(l)+' · '+currency(l.bc)),
         l.wish?el('p',{class:'hint'},'В обмен хочет '+l.wish):null,form);
       cache.set(l.id,node);return node;
     }
     function render(){
       const q=search.toLowerCase().trim().replace(/ё/g,'е');
       const found=lots.filter(l=>(scope==='ALL'||category(l)===scope)&&
         [l.title,l.ownerName,l.wish].join(' ').toLowerCase().replace(/ё/g,'е').includes(q));
       counter.textContent='Открытых лотов от участников · '+found.length+' из '+lots.length;
       fill(groups,...[['ALL','Все'],['LIVE','Эфир'],['CABINET','Кабинет']].map(([key,title])=>
         btn(title+' · '+lots.filter(l=>key==='ALL'||category(l)===key).length,()=>{scope=key;render();},key===scope?'btn-primary':'btn-soft')));
       fill(list,...lines(found.map(card),lots.length?'Измените запрос или выберите «Все».':'Пока нет открытых лотов других участников.'));
     }
     render();
     const inbox=(state.incoming||[]).filter(current).length;
     fill(main,inbox?btn('Новые предложения · '+inbox,()=>{active='deals';dealTab='active';draw();},'btn-primary'):null,
       groups,input,counter,list,el('p',{class:'hint'},'Свои объявления вы найдёте в разделе «Мои подарки».'));
   }
   function drawShop(){
     const available=(state.shop||[]).filter(p=>p.enabled);
     const specials=(state.studioLots||[]);
     const choices=available.map(p=>({value:'cat:'+p.id,id:p.id,title:p.title,ask:Number(p.sellBc||p.bc),kind:'catalog'}))
       .concat(specials.map(l=>({value:'lot:'+l.id,id:l.catalogId,studioLotId:l.id,
        title:'✦ '+l.title,ask:Number(l.askBc),kind:'special',haggle:l.haggle})));
     if(!choices.length){fill(main,el('p',{class:'hint'},'Мастерская пока не выставила подарки для обмена.'));return;}
     const select=el('select',{class:'input','aria-label':'Желаемый подарок'},...choices.map(p=>
       el('option',{value:p.value},p.title+' · получить за '+currency(p.ask))));
     const quote=el('div',{class:'bok-x-quote'});
     const note=el('textarea',{class:'input',rows:'2',maxlength:'250',
       placeholder:'Почему вам интересен этот обмен? Можно предложить свой вариант.'});
     const haggle=el('input',{type:'checkbox'});
     const owned=pickGifts(()=>refreshQuote(),'SHOP');
     function selected(){return choices.find(p=>p.value===select.value)||choices[0];}
     function refreshQuote(){
       const chosen=(state.myGifts||[]).filter(g=>owned.ids().includes(g.id));
       const total=chosen.reduce((sum,g)=>sum+Number(g.buyBc==null?g.bc:g.buyBc||0),0),target=selected(),
         missing=Math.max(0,target.ask-total),unused=Math.max(0,total-target.ask);
       const special=target.kind==='special';
       haggle.disabled=special&&target.haggle===false;
       if(haggle.disabled)haggle.checked=false;
       fill(quote,el('b',null,'Ваше предложение: '+currency(total)+' / Нужно: '+currency(target.ask)),
         el('p',{class:'hint'},missing?
           'Не хватает '+currency(missing)+'. Можно отправить предложение с торгом, если он разрешён.':
           'Обмен подходит по стоимости. Неиспользованные '+currency(unused)+' после сделки не переносятся.'));
     }
     select.addEventListener('change',refreshQuote);
     const specialCards=specials.map(l=>el('div',{class:'bok-x-card bok-x-studio-special'},
       el('b',null,'✦ '+l.title+' · '+currency(l.askBc)),
       el('p',{class:'hint'},l.description||'Особое предложение мастерской'),
       el('p',{class:'hint'},'Доступно: '+l.remaining+' · '+(l.haggle?'Торг разрешён':'Без торга')+
         ' · до '+new Date(l.expiresAt).toLocaleDateString('ru-RU')),
       btn('Выбрать лот',()=>{select.value='lot:'+l.id;refreshQuote();},'btn-soft')));
     fill(main,el('h4',null,'✨ Специальные предложения мастерской'),
       ...lines(specialCards,'Специальные лоты появятся здесь, когда мастерская их опубликует.'),
       el('h4',null,'🏪 Обмен с мастерской'),
       el('p',{class:'hint'},'BC — условная стоимость подарков. Никакого кошелька нет. Можно предложить до 8 своих подарков и поторговаться: решение принимает мастерская.'),
       el('label',null,'Хочу получить'),select,
       el('label',null,'Предлагаю отдать'),owned.node,quote,
       el('label',{class:'bok-x-check'},haggle,el('span',null,'🤝 Предложить торг, даже если моих BC не хватает')),
       el('label',null,'Сообщение мастерской'),note,
       btn('Отправить предложение',()=>{
         const target=selected(),giftIds=owned.ids();
         if(!giftIds.length)return toast('Выберите хотя бы один подарок','bad');
         return action('bokXOffer',{type:'SHOP',target:target.id,
           studioLotId:target.studioLotId||'',giftIds:giftIds,haggle:haggle.checked,
           note:note.value},'Отправить заявку мастерской? До подтверждения ваши подарки не передаются. Неиспользованные BC после обмена не сохраняются.');
       },'btn-primary'));
     refreshQuote();
   }
   function drawDeals(){
     const statusText={PENDING:'Ожидает решения',COUNTERED:'Встречное предложение мастерской',
       APPROVED:'Ожидает проверки мастерской',REJECTED:'Отклонено',DONE:'Обмен завершён',
       FINALIZING:'Нужна сверка администратора',CANCELLED:'Отменено'};
     const history=(state.myOffers||[]).slice().reverse();
     const open=history.filter(current),archive=history.filter(o=>!current(o));
     const outgoing=(dealTab==='active'?open:archive).map(o=>{
       const q=o.quote||{},counter=current(o)&&o.status==='COUNTERED',pick=counter?pickGifts(()=>{},'SHOP'):null;
       const note=counter?el('textarea',{class:'input',rows:'2',maxlength:'250',placeholder:'Ответ на встречное предложение'}):null;
       const haggle=counter?el('input',{type:'checkbox',checked:true}):null;
       return el('div',{class:'bok-x-card'},
         el('b',null,o.type==='SHOP'?'🏪 Заявка мастерской':'🔁 Обмен с участницей'),
         el('p',{class:'hint'},['PENDING','COUNTERED'].includes(o.status)&&!current(o)?
           'Предложение больше не действует':statusText[o.status]||o.status),
         o.type==='SHOP'&&q.required?el('p',{class:'hint'},'Зачёт '+currency(q.given)+
           ' · запрошено '+currency(q.required)+(q.missing?' · недостаёт '+currency(q.missing):
           ' · остаток '+currency(q.unused)+' не переносится')):null,
         o.note?el('p',{class:'hint'},'Ваш комментарий: '+o.note):null,
         o.counter?el('p',{class:'bok-x-counter'},'🤝 Мастерская предлагает: '+o.counter):null,
         counter?el('div',{class:'bok-x-revise'},
           el('p',{class:'hint'},'Подберите новый состав подарков. После отправки мастерская снова рассмотрит заявку.'),
           pick.node,el('label',{class:'bok-x-check'},haggle,'Торг разрешён'),note,
           btn('Отправить встречное предложение',()=>action('bokXRevise',
             {id:o.id,giftIds:pick.ids(),haggle:haggle.checked,note:note.value},
             'Отправить обновлённый набор подарков?'),'btn-primary')):null,
         current(o)&&(o.status==='PENDING'||o.status==='COUNTERED')?btn('Отменить заявку',
           ()=>action('bokXCancelOffer',{id:o.id})):null);
     });
     const incoming=(state.incoming||[]).filter(x=>x.status==='PENDING'&&current(x)).map(o=>
       el('div',{class:'bok-x-card'},el('b',null,o.actorName+' предлагает:'),
         el('p',{class:'hint'},o.titles.join(', ')+(o.lotTitle?' за «'+o.lotTitle+'»':'')),
         el('div',{class:'bok-x-actions'},
           btn('Принять',()=>action('bokXDecision',{id:o.id,accept:true},
             'Подтвердить обмен? После подтверждения администратор завершит сделку.'),'btn-primary'),
           btn('Отклонить',()=>action('bokXDecision',{id:o.id,accept:false})))));
     fill(main,el('h4',null,'Входящие предложения · '+incoming.length),
       ...lines(incoming,'Нет новых предложений'),el('h4',null,'Мои сделки'),
       el('div',{class:'x96-filters'},...[[open,'active','Активные'],[archive,'archive','Архив']].map(([rows,key,title])=>
         btn(title+' · '+rows.length,()=>{dealTab=key;drawDeals();},key===dealTab?'btn-primary':'btn-soft'))),
       ...lines(outgoing,dealTab==='active'?'Нет активных сделок':'Архив пока пуст'));
   }
   const details=el('details',{class:'bok-x-root'},
     el('summary',null,'🎁 BOK Gift Club · Биржа подарков'),
     el('div',{class:'bok-x-layout'},tabs,el('div',{class:'x96-head'},status,btn('↻ Обновить',()=>{if(!acting)update();})),main));
   details.addEventListener('toggle',()=>{if(details.open&&!acting)update();});
   fill(host,details);
   return {refresh:update};
 }
 window.BokExchange={mount:mount};
})();
