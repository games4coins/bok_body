/* Номерок — публичная страница бронирования. */
(function () {
  'use strict';
  const { h, fill, api, nowMs, tzName, fmtDT, fmtLeft, fmtMin, timerNodes, tickTimer, clientId, store, copyText, toast, avatar, qrSvg, safeUrl, DEMO, gridQuality, bookingGridStyle } = Nomerok;

  const CLIENT = clientId();
  const POLL_PEAK_MS = 8000;
  const POLL_MIN_MS = 8000;
  const POLL_MAX_MS = 45000;
  const S = { st: null, mine: [], quiet: null, sel: new Set(), search: '', loaded: false, early: null, gridHighlight: null, gridFacesUntil: 0, gridFacesTimer: null };
  const UNCONF = ['ОЖИДАЕТ', 'ОПЛАТА ЗАЯВЛЕНА'];

  // ───── Скелет страницы (строится один раз) ─────
  const heroEl = h('header', { class: 'hero' });
  const bannerEl = h('div');
  const stepsEl = h('details', { class: 'card', style: { marginTop: '20px' } });
  const mineEl = h('div');
  const gridEl = h('div', { class: 'grid bok-public-grid bok-boutique-grid', role: 'group', 'aria-label': 'Номерки' });
  const coverEl = h('div', { class: 'soldout hidden' });          // «Все места забронированы…» поверх сетки
  const waitEl = h('div');                                         // «Идёт подтверждение…» над сеткой
  const gridWrap = h('div', { class: 'gridwrap' }, gridEl, coverEl);
  const legendEl = h('section', { class: 'bok-admin-legend bok-boutique-legend bok-public-legend', 'aria-label':'Интерактивная легенда статусов' });
  const modeEl = h('div',{class:'bok-grid-mode-strip'});
  const facesEl = h('div',{class:'bok-boutique-toolbar'});
  const actionEl = h('div', { class: 'actionbar bok-public-actionbar hidden' });
  const gridCard = h('section', { class: 'card bok-public-grid-card bok-boutique-page' },
    h('h2', null, 'Выберите свои номерки'),
    h('p', { class: 'bok-admin-grid-hint' }, 'Нажмите на свободные номерки — они подсветятся. Затем нажмите «Забронировать».'),
    modeEl, legendEl, facesEl, waitEl, gridWrap, actionEl);
  const countChip = h('span', { class: 'count-chip' }, '0');
  const searchEl = h('input', {
    class: 'input', type: 'search', placeholder: 'Найти имя или номерок', autocomplete: 'off',
    oninput: (e) => { S.search = e.target.value; renderPlayers(); }
  });
  const pendingTitle=h('summary',{style:{cursor:'pointer',fontWeight:'700',padding:'11px 12px'}});
  const pendingList=h('div',{style:{maxHeight:'32vh',overflowY:'auto',padding:'0 12px 8px'}});
  const pendingFilter=h('select',{class:'input','aria-label':'Статус брони',style:{width:'calc(100% - 24px)',margin:'0 12px 8px'},onchange:()=>renderPlayers()},
    h('option',{value:'all'},'Все без подтверждения'),
    h('option',{value:'pending'},'Ждут оплаты'),
    h('option',{value:'claimed'},'Оплата заявлена'));
  const pendingPanel=h('details',{hidden:true,style:{background:'#fff4e7',color:'#713810',borderRadius:'14px',marginBottom:'10px'}},pendingTitle,pendingFilter,pendingList);
  const plistEl = h('div', { class: 'plist' });
  const playersCard = h('aside', { class: 'card players', 'aria-label': 'Список участников' },
    h('div', { class: 'players-head' }, h('h2', null, 'Участники'), countChip), pendingPanel, searchEl, plistEl,
    h('div', { class: 'note-foot' }, h('span', { class: 'chip' }, '№'), ' подтверждено  ', h('span', { class: 'chip pend' }, '№'), ' ждёт подтверждения'));

  // ЭФИРЫ, row 4 of номерки.xlsx, indexed by event number minus one.
  const workbookDraws=[17, 7, 12, 24, 25, 10, 29, 2, 26, 4, 36, 25, 42, 7, 28, 23, 17, 8, 23, 5, 13, 33, 9, 45, 45, 3, 3, 36, 18, 21, 21, 3, 43, 36, 46, 28, 22, 7, 39, 16, 5, 42, 33, 35, 42, 26, 48, 24, 4, 13, 47, 12, 1, 48, 12, 4, 42, 27, 31, 31, 40, 26, 12, 18, 30, 40, 37, 12, 1, 2, 18, 9, 50, 22, 12, 42, 36, 25, 5, 42, 52, 48, 44, 14, 14, 54, 14, 47, 53, 7, 18, 3, 59, 7, 58, 9, 48, 1, 46, 40, 50, 40, 16, 26, 20, 39, 13, 7, 19, 50, 46, 47, 5, 43, 47, 37, 47, 28, 32, 1, 46, 3, 28, 29, 9, 42, 7, 41, 22, 35, 11, 6, 19, 1, 15, 48, 19, 12, 22, 40, 56, 54, 54, 17, 14, 34, 59, 59, 53, 3, 48, 13, 29, 63, 17, 62, 59, 54, 23, 76, 30, 22, 49, 4, 61, 41, 58, 59, 23, 66, 2, 4, 34, 9, 43, 31, 5, 41, 14, 14, 18, 65, 21, 40, 52, 43, 27, 19, 28, 26, 35, 9, 29, 50, 41, 63, 42, 17, 5, 57, 13, 9, 59, 25, 19, 8, 22, 8, 30, 43, 18, 12, 27, 12, 8, 33, 35, 58, 15, 67, 43, 17];
  function drawRanking(extra){
    const map=new Map();
    function add(event,n){
      if(!Number.isInteger(n)||n<1||n>500||!Number.isSafeInteger(event))return;
      if(!map.has(n))map.set(n,new Set());
      map.get(n).add(event);
    }
    workbookDraws.forEach((n,i)=>add(i+1,n));
    for(const [event,n] of extra)if(event>workbookDraws.length)add(event,n);
    const rows=[...map].map(([n,set])=>({n,events:[...set].sort((a,b)=>b-a),count:set.size}))
      .sort((a,b)=>b.count-a.count||a.n-b.n);
    rows.forEach((row,i)=>row.rank=i&&rows[i-1].count===row.count?rows[i-1].rank:i+1);
    return rows;
  }
  const drawCard=h('section',{id:'number-rating',class:'card draw-card','aria-label':'Рейтинг номерков'});
  let drawEvent=null,drawOpen=false,drawRequest=0;
  function renderDraws(source,pending){
    const rows=drawRanking(source?.draws||[]);
    const count=new Set(rows.flatMap(r=>r.events)).size;
    const max=rows[0].count;
    const tile=r=>{
      const size=17+Math.round(20*r.count/max);
      return h('button',{type:'button',class:'draw-tile'+(r.rank===1?' draw-leader':''),
        'aria-label':'Номерок '+r.n+', выпадений '+r.count+', показать эфиры',
        onclick:()=>openModal([h('h3',null,'Номерок №'+r.n),h('p',{class:'lead'},'Место в рейтинге — '+r.rank+' · Выпадений — '+r.count),
          h('b',null,'Эфиры с этим номерком'),h('div',{class:'chips'},r.events.map(e=>h('span',{class:'chip'},'№'+e))),
          h('button',{class:'btn btn-soft btn-block',onclick:closeModal},'Вернуться к рейтингу')])},
        h('small',null,r.rank+' место'),
        h('b',{style:{fontSize:size+'px'}},String(r.n)),
        h('span',null,r.count+' '+(r.count%10>=2&&r.count%10<=4&&!(r.count%100>=12&&r.count%100<=14)?'раза':'раз')),
        h('i',{'aria-hidden':'true'},h('em',{style:{width:(100*r.count/max)+'%'}})));
    };
    const grid=h('div',{class:'draw-rank'});
    const expand=h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>{drawOpen=!drawOpen;draw();}});
    function draw(){
      fill(grid,(drawOpen?rows:rows.slice(0,4)).map(tile));
      expand.textContent=drawOpen?'Свернуть рейтинг':'Все номерки с выигрышами · '+rows.length;
      expand.setAttribute('aria-expanded',String(drawOpen));
    }
    draw();
    fill(drawCard,h('div',{class:'draw-title'},h('h2',null,'Рейтинг номерков'),h('span',null,'Эфиров · '+count)),
      h('p',{class:'meta'},'Нажмите на номерок, чтобы увидеть его выигрыши.'),grid,expand,
      h('div',{class:'draw-note'},pending?'Загружаем результаты из базы…':source?
        (source.skipped?'Без точного номерка пропущено результатов — '+source.skipped+'. ':'')+'Частота прошлых выпадений не влияет на следующий розыгрыш.':
        ['Показаны эфиры №1–222. ',h('button',{class:'btn btn-ghost btn-sm',onclick:()=>loadDraws(true)},'Повторить загрузку')]));
  }
  async function loadDraws(force=false){
    const event=String(S.st.event.number);
    if(!force&&drawEvent===event)return;
    const id=++drawRequest;drawEvent=event;
    renderDraws(null,true);
    let response;
    try{response=await api.numberStats();}catch(e){}
    if(id===drawRequest)renderDraws(response?.ok&&Array.isArray(response.draws)?response:null,false);
  }
  const layout = h('div', { class: 'layout' }, h('div', null, mineEl, gridCard,drawCard), playersCard);
  const app = document.getElementById('app');
  fill(app, heroEl, bannerEl, stepsEl, layout,
    h('div', { class: 'footer' }, 'Время указано по часовому поясу организатора.'));
  if (DEMO) document.getElementById('demo').appendChild(h('div', { class: 'demo-flag' },
    'Демо-режим: данные не сохраняются. Админка: admin.html, пароль demo. Укажите API_URL в config.js, чтобы подключить таблицу.'));
  if (window.matchMedia('(min-width: 700px)').matches) stepsEl.open = true;

  // ───── Вспомогательное ─────
  const off = () => (S.st ? S.st.tzOffsetMin : 180);
  const tz = () => tzName(off());
  const myActive = () => S.mine.filter((b) => ['ОЖИДАЕТ', 'ОПЛАТА ЗАЯВЛЕНА', 'ПОДТВЕРЖДЕНА'].indexOf(b.status) >= 0);
  const myPendingCount = () => S.mine.filter((b) => UNCONF.indexOf(b.status) >= 0).reduce((s, b) => s + b.count, 0);
  const canBook = () => S.st && ((S.st.open && !S.st.paused) || (S.st.paused && S.early && S.early.active));
  const list = (nums) => '№' + nums.join(', №');
  function fmtHours(x) { return Number.isInteger(x) ? x + ' ч' : Math.round(x * 60) + ' мин'; }

  // ───── Модальное окно ─────
  let modal = null, orderGuard = null;
  function closeModal() {
    orderGuard?.dispose();
    orderGuard=null;
    document.removeEventListener('keydown',onEsc);
    if(modal){modal.remove();modal=null;}
  }
  function requestClose(){
    if(!orderGuard||orderGuard.allow())closeModal();
  }
  function onEsc(e){
    if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.repeat)requestClose();
  }
  function openModal(children,order) {
    closeModal();
    const sheet=h('div',{class:'sheet',role:'dialog','aria-modal':'true'},
      h('button',{class:'x',type:'button','aria-label':'Закрыть',onclick:requestClose},'✕'),children);
    modal=h('div',{class:'overlay',onclick:e=>{
      if(e.target===modal&&!orderGuard)closeModal();
    }},sheet);
    document.body.appendChild(modal);
    if(order)orderGuard=Nomerok.guardOrder(sheet,order);
    document.addEventListener('keydown',onEsc);
    return sheet;
  }

  // ───── Отрисовка ─────
  function renderHero() {
    const st = S.st;
    const total = st.counts.total, free = st.counts.free, used = total - free;
    const pct = total ? Math.round((used / total) * 100) : 0;
    document.title = 'Эфир №' + st.event.number + ' — бронирование номерков';
    const status = st.startAt?'Старт '+fmtDT(st.startAt,180)+' МСК':st.paused ? '⏸ Технический перерыв' : st.open ? '● Бронь открыта' : 'Бронь закрыта';
    fill(heroEl, 
      h('div', { class: 'hero-top' }, h('div', { class: 'hero-status' }, h('span', { class: 'pill solid' }, 'Эфир №' + st.event.number), h('span', { class: 'pill' }, status)), h('nav', { class: 'hero-actions', 'aria-label': 'Разделы сервиса' },
        h('button', { class: 'pill admin-link', type: 'button', onclick: openBalances, title: 'Накопленные номерки и пропуски участников' }, '🎟 Балансы'),
        h('button', { class: 'pill admin-link', type: 'button', onclick: () => openCabinet() }, '👤 Мой кабинет'),
        h('a', { class: 'pill admin-link', href: 'admin.html', title: 'Вход для организатора' }, store('nomerok_admin_pw') ? '⚙ Админка' : '🔐 Админ'))),
      h('h1', null, st.event.title || 'Прямой эфир'),
      st.event.date ? h('p', { class: 'sub' }, '📅 ' + st.event.date) : null,
      h('div', { class: 'hero-stats' },
        h('div', { class: 'hero-stat' }, h('b', { class: 'num' }, free), h('span', null, 'свободно')),
        h('div', { class: 'hero-stat' }, h('b', { class: 'num' }, used), h('span', null, 'занято')),
        h('div', { class: 'hero-stat' }, h('b', null, st.price), h('span', null, 'номерок'))),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: pct + '%' } })),
      h('div', { class: 'progress-cap snow-cap' }, 'Занято ' + used + ' из ' + total + ' · ' + pct + '%',window.BokSnow?.controls));
  }

  function renderBanner() {
    const st = S.st;
    if(st.startAt) fill(bannerEl,h('div',{class:'banner info'},'Приём броней откроется '+fmtDT(st.startAt,180)+' МСК.'+' До старта доступны автобронь и любимые номерки в личном кабинете.'));
    else if (st.paused) fill(bannerEl, h('div', { class: 'banner warn' }, h('span', null, '⏸'),
      h('span', null, (st.pauseMessage || 'Технический перерыв.') + ' Уже оформленные брони не сгорят: их таймеры остановлены.')));
    else if (!st.open) fill(bannerEl, h('div', { class: 'banner info' }, h('span', null, 'ℹ️'), h('span', null, 'Приём броней закрыт. Список участников доступен ниже.')));
    else fill(bannerEl);
  }

  function renderSteps() {
    const st = S.st;
    const quiet = st.quiet.on ? ' С ' + st.quiet.from + ' до ' + st.quiet.to + ' (' + tz() + ') время не идёт — ночью можно спать спокойно.' : '';
    fill(stepsEl, 
      h('summary', { style: { cursor: 'pointer', fontWeight: '800', fontSize: '17px' } }, 'Как это работает'),
      h('div', { class: 'steps' },
        step(1, 'Выберите номерки', 'Нажмите на свободные номерки в сетке.'),
        step(2, 'Оставьте ссылку на ВК', 'Имя и фото для списка участников подтянутся из вашего профиля.'),
        step(3, 'Оплатите и подтвердите комментарием', 'Оставьте номерки и скриншот оплаты в комментарии к посту. У вас ' + fmtHours(st.confirmHours) + ' на подтверждение.' + quiet)),
      h('p', { class: 'lead', style: { margin: '14px 0 0' } },
        'Пока бронь не подтверждена, можно держать не более ' + st.limits.pending + ' номерков. После подтверждения лимит обновляется.' +
        (st.limits.total ? ' Всего на одного участника — не больше ' + st.limits.total + '.' : '')));
  }
  function step(n, title, text) {
    return h('div', { class: 'step' }, h('b', { class: 'n' }, n), h('p', null, h('b', null, title), h('small', null, text)));
  }

  const STATUS = {
    'ОЖИДАЕТ': ['s-wait', 'Ждёт подтверждения'],
    'ОПЛАТА ЗАЯВЛЕНА': ['s-paid', 'Оплата заявлена — проверяем'],
    'ПОДТВЕРЖДЕНА': ['s-ok', 'Подтверждена ✓'],
    'ИСТЕКЛА': ['s-off', 'Время вышло']
  };

  function renderMine() {
    if (!S.mine.length) { fill(mineEl); return; }
    fill(mineEl, h('section', { class: 'card mine', style: { marginBottom: '20px' } },
      h('h2', null, 'Ваши брони'), S.mine.map(mineItem)));
    tickTimers();
  }

  function mineItem(b) {
    const [cls, label] = STATUS[b.status] || ['s-off', b.status];
    const timer = (b.status === 'ОЖИДАЕТ' || b.status === 'ОПЛАТА ЗАЯВЛЕНА')
      ? h('p', { class: 'meta', style: { margin: '8px 0 0' } }, timerNodes(b, S.quiet || S.st.quiet, off()))
      : null;
    const actions = [];
    if (b.status === 'ОЖИДАЕТ') {
      actions.push(h('button', { class: 'btn btn-primary btn-sm', onclick: () => openHowToPay(b) }, 'Как оплатить и подтвердить'));
      actions.push(h('button', { class: 'btn btn-soft btn-sm', onclick: () => markPaid(b) }, 'Я оставил(а) комментарий'));
      actions.push(h('button', { class: 'btn btn-danger btn-sm', onclick: () => cancelBooking(b) }, 'Отменить'));
    } else if (b.status === 'ОПЛАТА ЗАЯВЛЕНА') {
      actions.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: () => openHowToPay(b) }, 'Показать инструкцию'));
    }
    const note = b.status === 'ИСТЕКЛА'
      ? h('p', { class: 'meta', style: { margin: '8px 0 0' } }, 'Если вы уже оплатили — напишите организатору и назовите номерки, бронь можно восстановить.')
      : b.status === 'ПОДТВЕРЖДЕНА' ? h('p', { class: 'meta', style: { margin: '8px 0 0' } }, 'Номерки закреплены за вами. До встречи в эфире!')
      : b.status === 'ОПЛАТА ЗАЯВЛЕНА' ? h('p', { class: 'meta', style: { margin: '8px 0 0' } }, 'Спасибо! Организатор проверит комментарий и оплату.') : null;
    return h('div', { class: 'mine-item' },
      h('div', { class: 'mine-top' }, h('span', { class: 'status ' + cls }, label), h('span', { class: 'meta' }, b.count + ' ' + (b.count === 1 ? 'номерок' : 'номерков'))),
      h('div', { class: 'chips', style: { marginTop: '8px' } }, b.numbers.map((n) => h('span', { class: 'chip' }, '№' + n))),
      timer, note, actions.length ? h('div', { class: 'row-actions' }, actions) : null);
  }

  // Read-only visualization of already public participant and ticket information.
  // Never requests new account data; hidden participant photos stay hidden.
  const GRID_FACE_MS=6000;
  const GRID_LABELS={
    f:['Свободно','t-free'],p:['Ожидает','t-pend'],
    a:['Оплата заявлена','t-paid'],t:['Подтверждено','t-taken'],
    b:['Заблокировано','t-block']
  };
  const gridFacesActive=()=>!gridQuality.isLite()&&S.gridFacesUntil>Date.now();
  function stopGridFaces(redraw){
    clearTimeout(S.gridFacesTimer);S.gridFacesTimer=null;S.gridFacesUntil=0;
    if(redraw&&S.st)renderGrid();
  }
  function revealGridFaces(){
    if(gridQuality.isLite())return;
    clearTimeout(S.gridFacesTimer);
    S.gridFacesUntil=Date.now()+GRID_FACE_MS;
    S.gridFacesTimer=setTimeout(()=>{S.gridFacesUntil=0;S.gridFacesTimer=null;if(S.st)renderGrid();},GRID_FACE_MS);
    renderGrid();
  }
  function renderGridMode(){
    const lite=gridQuality.isLite();
    fill(modeEl,
      h('span',null,'Оформление сетки'),
      h('div',{class:'bok-grid-mode-options',role:'group','aria-label':'Качество оформления'},
        h('button',{type:'button',class:'bok-grid-mode-option'+(!lite?' is-active':''),'aria-pressed':String(!lite),
          onclick:()=>{gridQuality.set('premium');renderGrid();renderPlayers();}},'✦ Премиум'),
        h('button',{type:'button',class:'bok-grid-mode-option'+(lite?' is-active':''),'aria-pressed':String(lite),
          onclick:()=>{gridQuality.set('lite');stopGridFaces(false);renderGrid();renderPlayers();}},'◈ Упрощённый')));
  }
  function renderGrid(){
    const st=S.st;
    const lost=[];
    S.sel.forEach(n=>{if(st.tickets[n-1]!=='f'){S.sel.delete(n);lost.push(n);}});
    if(lost.length)toast('Номерок '+list(lost)+' только что заняли','bad');
    const mine=new Set();
    myActive().forEach(b=>b.numbers.forEach(n=>mine.add(n)));
    const faceMap=new Map();
    if(!gridQuality.isLite()&&gridFacesActive()){
      (st.players||[]).forEach(p=>(p.items||[]).forEach(it=>{
        const n=Number(it[0]);
        if(Number.isInteger(n))faceMap.set(n,p);
      }));
    }
    const counts={f:0,p:0,a:0,t:0,b:0};
    st.tickets.forEach(t=>{if(counts[t]!==undefined)counts[t]++;});
    const facesOn=gridFacesActive(),highlight=S.gridHighlight;
    const occupied=t=>t==='p'||t==='a'||t==='t';
    const tiles=st.tickets.map((t,i)=>{
      const n=i+1,selected=S.sel.has(n),label=GRID_LABELS[t]||['Занят','t-taken'];
      const participant=facesOn&&occupied(t)?faceMap.get(n):null;
      const isFace=!!participant;
      return h('button',{
        type:'button',
        class:'tile bok-admin-ticket '+(t==='f'&&selected?'t-sel':label[1])+
          (mine.has(n)?' t-mine':'')+
          (isFace?' bok-admin-ticket-face':'')+
          (highlight!==null&&t!==highlight?' bok-admin-ticket-dimmed':'')+
          (highlight===t?' bok-admin-ticket-spotlight':''),
        'aria-label':'Номерок '+n+', '+(selected?'выбран':label[0].toLowerCase())+
          (isFace?', '+String(participant.name||'участник'):''),
        'aria-pressed':t==='f'?String(selected):null,
        title:'№'+n+' · '+(isFace?String(participant.name||'Участник'):label[0]),
        onclick:()=>{
          if(t==='f'){toggle(n);return;}
          if(occupied(t)){
            if(gridQuality.isLite()){const owner=(st.players||[]).find(p=>(p.items||[]).some(it=>Number(it[0])===n));if(owner)openCabinet(owner.url||owner.name);return;}
            if(!gridFacesActive()){revealGridFaces();return;}
            const owner=faceMap.get(n);
            if(owner)openCabinet(owner.url||owner.name);
          }
        }
      },
        isFace?h('span',{class:'bok-admin-ticket-face-image','aria-hidden':'true'},
          avatar(participant.name||'Участник',participant.photo||'',64)):null,
        h('span',{class:'bok-admin-ticket-num'},String(n)));
    });
    gridEl.style.cssText=bookingGridStyle(st.tickets.length);
    fill(gridEl,...tiles);
    const statuses=Object.keys(GRID_LABELS);
    const showStatus=(k)=>{
      const active=highlight===k,label=GRID_LABELS[k];
      return h('button',{type:'button',
        class:'bok-admin-status bok-admin-status-'+k+(active?' is-active':'')+(highlight&&!active?' is-muted':''),
        'aria-pressed':String(active),
        'aria-label':(active?'Снять подсветку: ':'Подсветить: ')+label[0]+', '+counts[k]+' номерков',
        onclick:()=>{S.gridHighlight=active?null:k;renderGrid();}
      },
      h('span',{class:'bok-admin-status-mark '+label[1],'aria-hidden':'true'}),
      h('span',{class:'bok-admin-status-name'},({f:'Своб.',p:'Ждёт',a:'Опл.',t:'Подтв.',b:'Блок'})[k]),
      h('strong',{class:'bok-admin-status-count num'},String(counts[k])));
    };
    fill(legendEl,
      h('div',{class:'bok-admin-legend-heading'},h('h3',null,'Статусы бронирования'),
        h('span',null,'Всего '+st.tickets.length)),
      h('div',{class:'bok-admin-statuses'},statuses.map(showStatus)),
      h('p',{class:'bok-boutique-legend-note'},highlight===null?
        'Нажмите на статус для подсветки номерков.':
        'Подсвечено: '+GRID_LABELS[highlight][0]+'. Повторное нажатие отменит подсветку.'));
    fill(facesEl,
      h('span',{class:'bok-boutique-toolbar-label'},gridQuality.isLite()?'Быстрый режим без фото':
        facesOn?'Режим аватарок · 6 секунд':'Участники бронирования'),
      facesOn?h('button',{type:'button',class:'bok-boutique-face-toggle is-active',
        onclick:()=>stopGridFaces(true)},'Вернуться к номерам'):
        h('span',{class:'bok-boutique-face-description'},gridQuality.isLite()?
          'Минимум эффектов':'Нажмите на занятый номерок'));
    renderGridMode();
  }

  /** Первое предложение (или первая строка) выводится крупно, остальное — подписью. */
  function soldOutParts(text) {
    const lines = String(text).split(/\n+/).map((x) => x.trim()).filter(Boolean);
    let first = lines[0] || '', rest = lines.slice(1);
    if (lines.length === 1) {
      const m = first.match(/^(.*?[.!?…])\s+(.+)$/);
      if (m) { first = m[1]; rest = [m[2]]; }
    }
    return [h('div', { class: 'soldout-big' }, first)].concat(rest.map((r) => h('div', { class: 'soldout-sub' }, r)));
  }

  function renderOverlay() {
    const o = S.st.overlay;
    const sold = !!(o && o.kind === 'soldout');
    gridWrap.classList.toggle('is-covered', sold);
    coverEl.classList.toggle('hidden', !sold);
    fill(coverEl, sold ? h('div', { class: 'soldout-card', role: 'status' },
      h('div', { class: 'soldout-emoji', 'aria-hidden': 'true' }, '🎟️'), soldOutParts(o.text)) : null);
    fill(waitEl, o && o.kind === 'waiting'
      ? h('div', { class: 'banner info', style: { marginBottom: '14px' }, role: 'status' }, h('span', null, '⏳'), h('span', null, o.text)) : null);
  }

  function renderAction() {
    const n = S.sel.size;
    actionEl.classList.toggle('hidden', n === 0);
    if (!n) { fill(actionEl); return; }
    const nums = Array.from(S.sel).sort((a, b) => a - b);
    fill(actionEl, 
      h('div', { class: 'sel' }, h('b', null, 'Выбрано: ' + n), h('span', null, list(nums))),
      h('div', { style: { display: 'flex', gap: '8px', flex: 'none' } },
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { S.sel.clear(); renderGrid(); renderAction(); } }, 'Сбросить'),
        h('button', { class: 'btn btn-primary', disabled: !canBook(), onclick: openBooking }, 'Забронировать')));
  }

  const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');
  /** Баланс номерков и пропуски: «🎟 12 ✖✖». bal может быть числом, «10+» или null (скрыт). */
  function marks(p) {
    const nodes = [];
    if (p.bal !== null && p.bal !== undefined && p.bal !== 0 && p.bal !== '0') nodes.push(h('span', { class: 'bal', title: 'Накопленные номерки' }, '🎟 ' + p.bal));
    if (p.frozen) nodes.push(h('span', { class: 'frz snow-big', title: 'Баланс заморожен: пропуски не считаются' }, '❄'));
    if (p.miss > 0) nodes.push(h('span', { class: 'xs', title: 'Пропусков подряд: ' + p.miss, 'aria-label': 'Пропусков подряд: ' + p.miss }, '✖'.repeat(p.miss)));
    return nodes.length ? h('span', { class: 'marks' }, nodes) : null;
  }

  async function openBalances() {
    const box = h('div', null, h('p', { class: 'lead' }, 'Загружаем…'));
    openModal([h('h3', null, '🎟 Накопленные номерки'), box]);
    const r = await api.balances();
    if (!r.ok) { fill(box, h('div', { class: 'msg err' }, (r.error && r.error.message) || 'Не удалось загрузить')); return; }
    const rules = r.rules || {};
    const all = r.players || [];
    const F = { zero: false, ex: false, win: false, frozen: false, misses: new Set([2,3]) };
    const q = h('input', { class: 'input', type: 'search', placeholder: 'Поиск по имени, никнейму или ссылке VK', autocomplete: 'off' });
    const list = h('div', { class: 'btable' });
    const count = h('div', { class: 'hint' });
    const check = (key, label) => h('label', { class: 'sw fl' }, h('input', { type: 'checkbox', onchange: (e) => { F[key] = e.target.checked; draw(); } }), label);
    const num = (v, cls) => h('span', { class: 'n' + (cls ? ' ' + cls : '') }, v === null || v === undefined ? '—' : String(v));

    function draw() {
      const t = norm(q.value.trim());
      const rows = all.filter((p) => {
        if (!F.zero && p.zero) return false;                     // нулевой баланс скрыт, пока не включён фильтр
        if (!F.frozen && p.frozen) return false;
        if (F.misses.size && !F.misses.has(Number(p.miss||0))) return false;
        if (F.ex && !p.ex) return false;
        if (F.win && !(p.wins > 0)) return false;
        return !t || window.BokPlayerSearch.filter([p],q.value,1).length > 0;
      });
      count.textContent = 'Показано ' + rows.length + ' из ' + all.length;
      fill(list,
        h('div', { class: 'brow bhead' }, h('span', null, 'Участник'), h('span', { class: 'n', title: 'Накопленные номерки' }, '🎟'),
          h('span', { class: 'n', title: 'Победы' }, '🏆'), h('span', { class: 'n', title: 'Обменено номерков за всё время' }, '🔄'),
          h('span', { class: 'n', title: 'Пропуски эфиров подряд' }, '✖'),h('span',{class:'n'},'❄')),
        rows.length ? rows.map((p) => h('div', { class: 'brow' + (p.ex ? ' ready' : '') },
          h('button', { class: 'bn participant-link', type: 'button', title: 'Открыть кабинет участника', onclick: () => openCabinet(p.url || p.name) }, avatar(p.name, p.photo, 22), h('b', null, p.name), p.frozen ? h('span', { class: 'frz', title: 'Баланс заморожен' }, '❄') : null,
            p.ex ? h('span', { class: 'star', title: 'Можно обменять' + (p.worth ? ' на ' + p.worth + ' ₽' : '') }, '⭐') : null),
          num(p.bal, p.ex ? 'bal' : ''), num(p.wins || 0), num(p.exch || 0),
          h('span', { class: 'n' }, p.miss > 0 ? h('span', { class: 'xs' }, '✖'.repeat(p.miss)) : '·'), h('span',{class:'n freeze-days'},p.frozen?(p.freezeTo?Math.max(0,Math.ceil((p.freezeTo-Date.now())/86400000))+' дн.':'∞'):'—')))
          : h('div', { class: 'empty' }, all.length ? 'Никого не нашли — попробуйте изменить фильтры' : 'Пока нет данных'));
    }
    q.addEventListener('input', draw);
    draw();
    fill(box,
      rules.notice ? h('div', { class: 'banner warn', style: { margin: '0 0 12px' } }, h('span', null, '⚠️'), h('span', null, rules.notice)) : null,
      h('p', { class: 'lead' }, 'Номерки копятся, если вы участвовали в эфире и не выиграли. Победитель теряет накопленное. ',
        rules.exchangeMin ? 'От ' + rules.exchangeMin + ' номерков можно обменять на скидку' + (rules.rate ? ' (1 номерок = ' + rules.rate + ' ₽)' : '') + '. ' : '',
        h('span', { class: 'meta' }, '🎟 накоплено · 🏆 побед · 🔄 обменено · ✖ пропусков подряд')),
      q,
      h('div', { class: 'filters' }, check('zero', 'С нулевым балансом'), check('ex', 'Можно обменять ⭐'), check('win', 'Только победители')),
      h('div',{class:'filters'},h('span',null,'Пропуски:'),...[0,1,2,3].map(n=>h('label',{class:'sw fl'},h('input',{type:'checkbox',checked:n===2||n===3||n===3,onchange:e=>{if(e.target.checked)F.misses.add(n);else F.misses.delete(n);draw();}}),'❌'+n)),h('label',{class:'sw fl'},h('input',{type:'checkbox',onchange:e=>{F.frozen=e.target.checked;draw();}}),'❄ Показывать замороженных')),
      count, list,
      rules.url ? h('a', { class: 'btn btn-primary btn-block', href: safeUrl(rules.url), target: '_blank', rel: 'noopener', style: { marginTop: '12px' } }, rules.button || 'ОБМЕНЯТЬ НА СКИДКУ') : null);
  }

  // Friend booking stays inside the authenticated cabinet. The backend
  // authoritatively verifies the VK token and credits tickets to the recipient.
  // The friend action belongs to the verified account, not to the current
  // booking phase: never remove the button when an event closes or pauses.
  // GAS remains authoritative for available tickets and recipient ownership.
  // The quote comes from verified cabinet state, never from a public player
  // search, browser ID or user-entered amount. GAS rechecks everything.
  const depositMoney=n=>Number(n).toLocaleString('ru-RU')+' ₽';
  async function depositToken(){
    return window.BokVK&&window.BokVK.ensureToken?await window.BokVK.ensureToken():null;
  }
  async function showPrivateDepositReceipt(code,operationId,event){
    const sheet=openModal([h('h3',null,'🧾 Чек тестового депозита'),h('p',{class:'hint'},'Проверяем списание и номерки…')]);
    try{
      const token=await depositToken();
      if(!token)throw Error('Войдите в кабинет через VK ID');
      const r=await api.post('vkDepositReceipt',{vkAccessToken:token,code,operationId,event});
      if(!r||!r.ok)throw Error(r?.error?.message||'Чек пока недоступен');
      const receipt=window.BokDepositReceipt;
      if(!receipt)throw Error('Обновите страницу: модуль чеков не загрузился');
      const data=receipt.validate({name:r.name,photo:r.photo,payer:r.payer,forFriend:r.forFriend,
        numbers:r.numbers,amount:r.amount,balance:r.balance,event:r.event,booking:r.code,
        date:r.date,operation:r.operationId,refunded:r.refunded});
      // Keep the receipt local. The owner can choose whether to save/share it.
      const [canvas,publicCanvas]=await Promise.all([receipt.render(data),receipt.render(data,{publicCopy:true})]);
      if(!sheet.isConnected)return;
      const png=canvas.toDataURL('image/png'), publicPng=publicCanvas.toDataURL('image/png');
      const post=receipt.postUrlForReceipt(S.st,r.event,r.refunded);
      const oldEvent=String(S.st?.event?.number??'')!==String(r.event);
      openModal([h('h3',null,'🧾 Чек тестового депозита'),
        h('p',{class:'hint'},'Это подтверждение условного списания, не банковский чек.'),
        r.refunded?h('p',{class:'msg'},'↩ Бронь отменена, депозит возвращён'):null,
        h('img',{src:publicPng,class:'bok-deposit-receipt-image',alt:'Чек для ВК без остатка и кода брони '+r.event}),
        h('div',{class:'bok-deposit-receipt-actions'},
          h('a',{class:'btn btn-primary btn-block',href:publicPng,download:receipt.filename(data).replace(/\.png$/, '-VK.png')},'⬇ Сохранить чек для ВК'),
          h('p',{class:'hint'},'На iPhone удерживайте изображение и выберите «Сохранить в Фото». В этой копии остаток депозита и код брони скрыты.'),
          post?h('a',{class:'btn btn-primary btn-block',href:post,target:'_blank',rel:'noopener noreferrer'},'💬 Открыть пост бронирования'):null,
          post?h('p',{class:'hint'},'Сохраните чек, откройте пост и прикрепите PNG в комментарии. Бронь уже подтверждена.'):(!r.refunded?h('p',{class:'hint'},oldEvent?'Чек прошлого эфира: ссылка на текущий пост не показывается.':'Ссылка на пост бронирования пока не указана в настройках.'):null),
          h('details',null,h('summary',null,'🔒 Личный чек с остатком депозита'),
            h('img',{src:png,class:'bok-deposit-receipt-image',alt:'Личный чек с остатком'}),
            h('a',{class:'btn btn-soft btn-block',href:png,download:receipt.filename(data)},'⬇ Сохранить личный PNG'))),
        h('button',{class:'btn btn-soft btn-block',type:'button',onclick:()=>{closeModal();openCabinet();}},'Вернуться в кабинет')]);
    }catch(e){
      if(sheet.isConnected)openModal([h('h3',null,'🧾 Чек'),h('p',{class:'msg err'},e.message||'Чек не удалось открыть'),
        h('button',{class:'btn btn-primary btn-block',type:'button',onclick:()=>{closeModal();openCabinet();}},'Вернуться к истории')]);
    }
  }
  function depositQuoteCard(q){
    const feedback=h('p',{class:'hint',role:'status','aria-live':'polite'});
    const pay=h('button',{class:'btn btn-primary btn-block',type:'button',disabled:!q.affordable},'💳 Списать '+depositMoney(q.amount)+' и подтвердить');
    let busy=false;
    pay.addEventListener('click',async()=>{
      if(busy||!q.affordable)return;
      if(!window.confirm('Подтвердить бронь '+q.code+' · №'+q.numbers.join(', ')+'?\n'+
        (q.forFriend?'Получатель: '+q.name+'\n':'')+
        'Списать '+depositMoney(q.amount)+' с вашего тестового депозита. Остаток: '+depositMoney(q.balance-q.amount)+'.'))return;
      busy=true;pay.disabled=true;pay.textContent='⏳ Подтверждаем бронь…';feedback.textContent='';
      try{
        const token=await depositToken();
        if(!token)throw Error('Сессия VK ID истекла. Войдите повторно.');
        const r=await api.post('vkDepositPay',{vkAccessToken:token,code:q.code,created:q.created,event:q.event,expectedAmount:q.amount});
        api.clearPrivateCabinet?.();
        if(!r||!r.ok)throw Error(r?.error?.message||'Нет ответа сервера. Проверьте историю перед новой оплатой.');
        toast('Бронь подтверждена · '+depositMoney(r.amount));
        refresh(false);
        if(pay.isConnected)await showPrivateDepositReceipt(r.code,r.operationId,q.event);
      }catch(e){
        feedback.textContent=(e.message||'Не удалось подтвердить')+' Обновите кабинет, чтобы проверить статус.';
        // No stale quote retry. A fresh cabinet check shows the committed receipt
        // or the still-pending booking.
        pay.textContent='Проверить статус в кабинете';
        pay.disabled=false;
        pay.addEventListener('click',()=>{closeModal();openCabinet();},{once:true});
      }
    });
    return h('div',{class:'bok-deposit-pay-card'},
      h('b',null,(q.forFriend?'💝 За подругу: '+q.name:'🎟 Ваша бронь')+' · '+q.code),
      h('div',{class:'lead'},'№'+q.numbers.join(', №')),
      h('p',{class:'hint'},'Эфир №'+q.event+' · Сумма '+depositMoney(q.amount)+' · Ваш депозит '+depositMoney(q.balance)),
      q.affordable?pay:h('p',{class:'msg'},'Не хватает '+depositMoney(q.amount-q.balance)+'. Доступен обычный способ оплаты.'),
      feedback);
  }
  async function bodyExchange(){
    const vkAccessToken=await window.BokVK.ensureToken();
    if(!vkAccessToken)return toast('Повторите вход через VK ID','bad');
    const data=await api.post('vkBodyCatalog',{vkAccessToken});
    if(!data.ok||!data.enabled)return toast(data.error?.message||'Проверьте баланс и заморозку','bad');
    const models=data.models.items.filter(([name])=>name!=='3D печать');
    const svc='Услуги мастерской';
    if(data.pricing.groups.some(g=>g.service))models.unshift([svc,0]);
    const rub=v=>v.toLocaleString('ru-RU')+' ₽';
    const tickets=h('input',{type:'number',class:'input',min:data.min,max:data.balance,value:String(data.balance),oninput:()=>{manual=true;update();}});
    const pick=h('select',{class:'select',style:{width:'100%'},onchange:update},
      h('option',null,'Выберите тело или услуги'),models.map(([name,price])=>h('option',null,name===svc?name:name+' · '+rub(price))));
    const parts=window.BokParts(data.pricing,null,update);
    const detail=h('textarea',{class:'input',rows:2,maxlength:500,placeholder:'Размер, молд или другие пожелания'});
    const total=h('div',{class:'bp-total','aria-live':'polite'});
    const groupBox=h('div',{class:'bp-list'},parts.groups);

    const line=(name,value)=>h('div',{class:'bp-sum'},h('span',null,name+' '),h('b',null,value));
    const submit=h('button',{class:'btn btn-primary btn-block',type:'button',onclick:send},'Подтвердить обмен');
    const request=crypto.randomUUID();
    let busy=false,manual=false,last=false;
    function update(){
      const item=models[pick.selectedIndex-1],only=item?.[0]===svc,min=only?1:data.min;
      if(last!==only){parts.services(only);manual=false;last=only;tickets.value=String(data.balance);}
      const o=parts.read(),quote=(item?.[1]||0)+o.sum;
      tickets.min=min;
      if(only&&!manual)tickets.value=String(Math.max(1,Math.min(data.balance,Math.floor(quote/data.rate))));
      const n=Number(tickets.value),discount=Math.round(n*data.rate);
      const issue=!item?'Выберите тело или услуги':!o.valid?'Проверьте количество и единицы измерения':only&&!quote?'Укажите количество услуг':only&&quote<data.rate?'Цена меньше скидки за один номерок. Добавьте услуги.':!Number.isInteger(n)||n<min||n>data.balance?'Выберите от '+min+' до '+data.balance+' номерков':discount>quote?'Уменьшите число номерков. Скидка превышает стоимость.':'';
      submit.disabled=!!issue||busy;
      groupBox.hidden=!item;

      total.hidden=!item;
      fill(total,issue?h('div',{class:'bp-message'},issue):[
        line('Стоимость',rub(quote)),line('Скидка','−'+rub(discount)),line('К доплате',(o.config.custom?'от ':'')+rub(quote-discount))]);
      if(!issue)return {request,tickets:n,rate:data.rate,balance:data.balance,model:item[0],config:o.config,quote,detail:detail.value.trim(),vkAccessToken};
    }
    async function send(){
      if(busy)return;
      const b=update();if(!b||!confirm('Обменять '+b.tickets+' номерков на скидку '+rub(Math.round(b.tickets*b.rate))+'?\n'+b.model+' · '+rub(b.quote)+' · доплата '+rub(b.quote-Math.round(b.tickets*b.rate))+'\nНомерки спишутся сразу. Итог утвердит мастерская.'))return;
      busy=true;submit.disabled=true;
      try{
        const r=await api.post('vkBodyExchange',b);
        if(!r.ok)return toast(r.error?.message||'Проверьте заказы перед повтором','bad',8000);
        api.invalidateBalances();api.clearPrivateCabinet?.();closeModal();openCabinet();toast('Обмен оформлен. Заказ на согласовании.',null,6000);
      }catch(_){toast('Проверьте мои заказы перед повтором','bad');}
      finally{busy=false;update();}
    }
    openModal([h('h3',null,'Обмен на тело или услуги'),
      h('div',{class:'bp-layout'},
        h('div',{class:'bp-main'},window.BokModelMenu(pick,models,'Что заказать'),groupBox,
          h('label',{class:'bp-field'},'Пожелания',detail)),
        h('div',{class:'bp-bill'},h('h4',null,'Расчёт обмена'),
          h('div',{class:'bp-balance'},'Доступно ',h('b',null,data.balance+' ном.'),' по ',h('b',null,rub(data.rate))),
          h('label',{class:'bp-debit'},'Списать номерков',tickets),total,submit,
          h('small',null,'Номерки спишутся при подтверждении. Итоговую цену утвердит мастерская.')))],{kind:'обмен',busy:()=>busy});update();
  }
  function myOrdersPanel(token){
    const active=()=>window.BokVK?.token?.()===token;
    const date=v=>v?v.split('-').reverse().join('.'):'уточняется';
    const rub=v=>Number(v).toLocaleString('ru-RU')+' ₽';
    const list=h('div');
    const toggle=h('button',{class:'btn btn-soft btn-block',type:'button',onclick:load},'📦 Мои победы, заказы и обмены');
    function card(w,original){
      if(w.refunded)return h('p',null,date(w.won)+' · '+w.status+(w.refundPending?'':' · На баланс возвращено '+w.refunded+' ном.'));
      const closed=['Отправлен','Получен'].includes(w.status);
      const note=h('p',{role:'status',class:'hint'});
      const inputs={};
      if(['recipient','phone','address','pvz'].some(k=>w[k]&&!String(original[k]||'').trim()))
        note.textContent='Данные из прошлых заказов. Проверьте их и сохраните.';
      const fields=[['recipient','ФИО получателя',180],['phone','Телефон получателя',48],['address','Адрес доставки',500],['pvz','Предпочитаемый способ доставки',250]].map(([k,label,maxlength])=>{
        if(closed)return h('div',null,label+' · '+(w[k]||'—'));
        inputs[k]=h('input',{class:'input',type:k==='phone'?'tel':'text',maxlength,placeholder:k==='pvz'?'ОЗОН, Яндекс, СДЭК, WB, Почта РФ':'',value:w[k]||'','aria-label':label,oninput:()=>{note.textContent='Изменения не сохранены';}});
        return h('label',{class:'field',style:{display:'block',marginTop:'8px'}},label,inputs[k]);
      });
      const save=h('button',{class:'btn btn-primary btn-block',type:'button',onclick:async()=>{
        if(!active()){fill(list,'Сессия изменилась. Откройте кабинет заново.');return;}
        const data={vkAccessToken:token,id:w.id,rev:w.rev};
        for(const k in inputs)data[k]=inputs[k].value.trim();
        if(!data.recipient||!(data.pvz||data.address)||!/^\d{7,15}$/.test(data.phone.replace(/[ ()+\-]/g,''))){
          note.textContent='Укажите ФИО, телефон (7–15 цифр) и адрес или способ доставки.';return;
        }
        save.disabled=true;toggle.disabled=true;
        Object.values(inputs).forEach(i=>i.disabled=true);
        note.textContent='Сохраняем…';
        try{
          const r=await Nomerok.saveOrder(original,w,data,true,()=>active()&&save.isConnected);
          if(!active()){fill(list,'Сессия изменилась. Откройте кабинет заново.');return;}
          if(!r.ok){note.textContent=r.error?.message||'Не удалось сохранить данные';return;}
          for(const k in inputs)original[k]=w[k]=inputs[k].value=data[k];
          original.rev=w.rev=r.rev;note.textContent='Данные доставки сохранены';
        }catch(e){note.textContent='Ошибка связи. Обновите список и проверьте данные.';}
        finally{save.disabled=false;toggle.disabled=false;Object.values(inputs).forEach(i=>i.disabled=false);}
      }},'Сохранить доставку');
      return h('details',{style:{borderTop:'1px solid #dfd6ce',padding:'12px 0',overflowWrap:'anywhere'}},
        h('summary',{style:{cursor:'pointer'}},h('strong',null,w.kind+(w.event?' · эфир №'+w.event:'')+' · '+date(w.won)),
          h('div',null,w.pending?'На согласовании':(w.model||'Модель уточняется')+' · '+w.status),w.kind==='ОБМЕН'?h('div',null,w.tickets+' номерков · '+(w.discount!=null?rub(w.discount):'скидка уточняется')):null,
          h('b',null,'План отправки · '+date(w.ship))),
        w.pending?h('p',{class:'hint'},'После утверждения здесь появятся комплектация и стоимость.'):null,!w.pending?[w.kind==='ОБМЕН'?h('p',null,(w.pastExchange?'Номерков в старом обмене · ':'Списано номерков · ')+w.tickets+(w.discount!=null?' · Скидка '+rub(w.discount):'')):null,
        h('p',null,'Стоимость · '+(w.cost!==''&&w.cost!=null?rub(w.cost):'уточняется')),
        w.due!==''&&w.due!=null?h('p',{style:{fontWeight:700,color:w.paidOn?'#126442':'#8c4515'}},
          (w.kind==='ЗАКАЗ'?'Оплата':'Доплата')+' · '+(Number(w.due)?rub(w.due)+(w.paidOn?' · Оплачено '+date(w.paidOn):' · Не оплачено'):'не требуется')):null,
        h('div',null,'Модификации · '+(w.mods||'—')),h('div',null,'Опции · '+(w.options||'—')),
        h('div',null,'Подарки в посылке · '+(w.gifts.join(', ')||'—'))]:null,
        h('h4',null,'Доставка'),
        w.freightPaid==null?null:h('p',null,w.freight==='0'?'Бесплатно':(w.freight?rub(Number(w.freight)):'Стоимость уточняется')+' · '+(w.freightPaid?'Оплачена':'Не оплачена')),
        fields,closed?h('p',{class:'hint'},'После отправки данные доступны только для просмотра.'): [note,save]);
    }
    async function load(){
      if(!active()){fill(list,'Сессия изменилась. Откройте кабинет заново.');return;}
      toggle.disabled=true;fill(list,'Загружаем заказы…');
      try{
        const r=await api.post('vkMyOrders',{vkAccessToken:token});
        if(!active()){fill(list,'Откройте кабинет заново.');return;}
        if(!r.ok){fill(list,r.error?.message||'Не удалось загрузить заказы');return;}
        toggle.textContent='Обновить мои заказы и обмены';
        fill(list,r.orders.length?r.orders.map(w=>card({...Nomerok.deliveryDraft(w,r.orders,true)},{...w})):'Побед и обменов пока нет.');
      }catch(e){fill(list,'Ошибка связи. Попробуйте ещё раз.');}
      finally{toggle.disabled=false;}
    }
    return h('section',{class:'bok-cab-panel'},toggle,list);
  }

  function cabinetOrders(state){
    if(!Array.isArray(state?.bookings))return null;
    const d=state.deposit,orders=state.bookings.slice().sort((a,b)=>
      Number(b.status==='ОЖИДАЕТ')-Number(a.status==='ОЖИДАЕТ')||b.created-a.created);
    return h('section',{class:'bok-cab-panel'},
      h('h4',null,'Мои брони текущего эфира'),
      !orders.length?h('p',{class:'hint'},'Активных броней нет. Если за вас бронировали, уточните у организатора, какой профиль ВК указан.'):null,
      orders.map(b=>{
        const pending=b.status==='ОЖИДАЕТ';
        const q=pending&&d?.enabled&&d.pending?.find(x=>x.code===b.code&&x.created===b.created&&x.event===b.event);
        return h('div',{class:'mine-item'},
          h('strong',null,(STATUS[b.status]||['',b.status])[1]),
          q?depositQuoteCard(q):h('p',{class:'lead'},(b.forFriend?'За подругу · '+b.name:'Ваша бронь')+' · №'+b.numbers.join(', №')),
          pending&&d?.enabled&&!q?h('p',{class:'msg'},'Сумму с депозита рассчитать не удалось. Уточните цену и номерки у организатора.'):null,
          pending&&!d?.enabled?h('p',{class:'hint'},'Оплата депозитом отключена.'):null,
          pending?h('button',{class:'btn btn-soft btn-block',type:'button',onclick:()=>openHowToPay(b,true)},'Оплатить переводом и сообщить об оплате'):null);
      }),
      h('button',{class:'btn btn-ghost btn-block',type:'button',onclick:()=>{closeModal();openCabinet();}},'Обновить брони'));
  }
  function depositPaymentBox(b){
    // Public/guest flow stays unchanged; only verified VK state reveals quotes.
    if(!window.BokVK||!window.BokVK.profile?.()&&!window.BokVK.token?.())return null;
    const box=h('div',{class:'bok-deposit-payment-option'});
    (async()=>{
      try{
        const token=await depositToken();if(!token)throw Error();
        api.clearPrivateCabinet?.();
        const state=await api.post('vkCabinetState',{vkAccessToken:token});
        if(!state?.ok||!state.verified)throw Error();
        if(state.deposit?.enabled!==true){box.textContent='Оплата депозитом отключена.';return;}
        const q=(state.deposit.pending||[]).find(x=>String(x.code)===String(b.code)&&Math.abs(Number(x.created)-Number(b.created))<1000&&x.numbers.join()===b.numbers.join());
        if(q&&box.isConnected){
          fill(box,h('h4',null,'💳 Оплата из вашего тестового депозита'),depositQuoteCard(q),
            h('p',{class:'hint'},'Или воспользуйтесь обычным способом оплаты ниже. Не оплачивайте одну бронь дважды.'));
        }
        else box.textContent='Нет доступной оплаты депозитом для этой брони. Проверьте статус и профиль в «Мой кабинет».';
      }catch(_){box.textContent='Не удалось проверить депозит. Войдите в кабинет через VK ID повторно.';}
    })();
    return box;
  }

  function friendBookingPanel(players,actor){
    const toggle=h('button',{type:'button',class:'bok-friend-action','aria-expanded':'false'},
      h('span',{class:'bok-friend-action-symbol','aria-hidden':'true'},'💌'),
      h('span',{class:'bok-friend-action-copy'},
        h('strong',null,'Бронь за подругу'),
        h('small',null,'Выбрать участницу и номерки, не выходя из кабинета')),
      h('span',{class:'bok-friend-action-arrow','aria-hidden':'true'},'⌄'));
    const body=h('div',{class:'bok-friend-form hidden'});
    let checked=false,recipient=null,busy=false,loading=false;
    const chosen=new Set();
    const search=h('input',{class:'input bok-friend-search',type:'search',
      placeholder:'Имя подруги или ссылка на VK',autocomplete:'off','aria-label':'Поиск подруги'});
    const results=h('div',{class:'bok-friend-results'});
    const selection=h('div',{class:'bok-friend-recipient'},
      '👤 Выберите участницу из базы или вставьте ссылку ВК');
    const slots=h('div',{class:'bok-friend-slots',role:'group','aria-label':'Номерки для подруги'});
    const count=h('div',{class:'bok-friend-count',role:'status','aria-live':'polite'});
    const error=h('p',{class:'msg err bok-friend-error',role:'alert'});
    const send=h('button',{type:'button',class:'btn btn-primary btn-block bok-friend-submit',disabled:true},
      'Забронировать за подругу');
    const subtitle=h('p',{class:'bok-friend-hint'},
      'Номерки зачисляются подруге, а подтверждённая бронь учитывается для вашей ачивки.');
    const status=h('div',{class:'bok-friend-status'});
    const legend=h('div',{class:'bok-friend-legend'},
      h('span',null,h('i',{class:'bok-friend-dot bok-friend-dot-free'}),'Свободно'),
      h('span',null,h('i',{class:'bok-friend-dot bok-friend-dot-selected'}),'Выбрано'),
      h('span',null,h('i',{class:'bok-friend-dot bok-friend-dot-taken'}),'Занято'));
    const totalTitle=h('h4',{class:'bok-friend-grid-title'},'🎟 Выберите номерки');
    const normalizeUrl=x=>{let v=String(x||'').trim().toLowerCase();if(v.startsWith('https://'))v=v.slice(8);if(v.startsWith('http://'))v=v.slice(7);if(v.startsWith('www.'))v=v.slice(4);return v.endsWith('/')?v.slice(0,-1):v;};
    const actorUrl=normalizeUrl(actor.url);
    const isBookable=()=>!!(S.st&&S.st.open&&!S.st.paused);
    const ticketList=()=>S.st&&Array.isArray(S.st.tickets)?S.st.tickets:[];
    const maxAllowed=()=>{
      const lim=S.st&&S.st.limits;
      const n=Number(lim&&lim.pending);
      return Number.isInteger(n)&&n>0?n:Infinity;
    };
    function redraw(){
      const states=ticketList(),ready=isBookable();
      chosen.forEach(n=>{if(!ready||states[n-1]!=='f')chosen.delete(n);});
      const remaining=states.filter(x=>x==='f').length;
      const total=states.length;
      const cap=maxAllowed();
      fill(slots,...states.map((t,i)=>{
        const n=i+1,sel=chosen.has(n),free=t==='f',clickable=free&&ready&&!busy;
        const klass=sel?'is-selected':free?'is-free':'is-taken';
        return h('button',{
          type:'button',class:'bok-friend-number '+klass,
          disabled:!clickable,
          'aria-label':'Номерок '+n+' — '+(sel?'выбран':free?'свободен':'занят'),
          'aria-pressed':String(sel),
          title:'Номерок №'+n+(sel?' · выбран':free?' · свободен':' · занят'),
          onclick:()=>{
            if(!isBookable())return;
            if(sel)chosen.delete(n);
            else if(chosen.size>=cap){
              toast('Лимит номерков на одну бронь: '+cap,'bad');return;
            }else chosen.add(n);
            redraw();
          }
        },h('span',null,String(n)),sel?h('span',{class:'bok-friend-selected-mark','aria-hidden':'true'},'✓'):null);
      }));
      const amount=chosen.size;
      count.textContent=amount?'Выбрано: '+amount+' · №'+Array.from(chosen).sort((a,b)=>a-b).join(', '):
        'Выбрано: 0 · доступно '+remaining+' из '+total;
      send.disabled=busy||!ready||!amount||!recipient;
      if(!ready){
        status.textContent=S.st&&S.st.paused?'⏸ Сейчас технический перерыв. Бронь за подругу появится после возобновления.':
          '🔒 Бронирование закрыто. Кнопка останется в кабинете до следующего открытия.';
        slots.classList.add('is-unavailable');
      }else{
        status.textContent='● Бронирование открыто · '+remaining+' свободных номерков';
        slots.classList.remove('is-unavailable');
      }
      totalTitle.textContent='🎟 Номерки · '+total+' мест';
    }
    function choose(p){
      const url=String(p.url||'').trim();
      if(!url){error.textContent='Нет ссылки ВК. Выберите другую участницу или вставьте ссылку.';return;}
      if(normalizeUrl(url)===actorUrl){error.textContent='Для себя используйте обычную бронь.';return;}
      recipient={vkUrl:url,name:p.name};
      search.value=p.name;error.textContent='';
      fill(results);
      selection.textContent='💝 Номерки получит '+p.name;
      redraw();
    }
    search.addEventListener('input',()=>{
      recipient=null;send.disabled=true;error.textContent='';
      const value=search.value.trim();
      selection.textContent='👤 Выберите участницу из списка или укажите ссылку VK';
      const matched=value.length>=2&&window.BokPlayerSearch
        ?window.BokPlayerSearch.filter(players,value,12).filter(p=>p.url&&normalizeUrl(p.url)!==actorUrl):[];
      fill(results,...matched.map(p=>h('button',{type:'button',class:'bok-friend-search-result',
        onclick:()=>choose(p)},h('strong',null,String(p.name||'Участница')),
        h('small',null,String(p.url||'')))));
      const host=normalizeUrl(value);
      if(host.startsWith('vk.com/')||host.startsWith('vk.ru/')){
        if(host===actorUrl){error.textContent='Для себя используйте обычную бронь.';return;}
        recipient={vkUrl:value,name:'По ссылке ВК'};
        selection.textContent='💝 Получатель по ссылке: '+value;
        redraw();
      }
    });
    send.addEventListener('click',async()=>{
      if(busy||!recipient||!chosen.size||!isBookable())return;
      const nums=Array.from(chosen).sort((a,b)=>a-b);
      if(!window.confirm('Оформить '+nums.length+' номерков за '+recipient.name+'? Номерки и накопления будут принадлежать подруге.'))return;
      busy=true;redraw();error.textContent='';
      send.textContent='⏳ Создаём бронь…';
      try{
        const token=await window.BokVK.ensureToken();
        if(!token){error.textContent='Сессия VK ID истекла. Войдите повторно.';return;}
        if(!isBookable()){error.textContent='Приём броней уже закрыт. Обновите кабинет.';return;}
        const r=await api.post('book',{clientId:CLIENT,vkAccessToken:token,
          friendBooking:true,numbers:nums,vkUrl:recipient.vkUrl});
        if(!r||!r.ok){
          error.textContent=(r&&r.error&&r.error.message)||'Не удалось получить подтверждение. Проверьте бронь перед повтором.';
          return;
        }
        chosen.clear();
        const b=r.booking;
        fill(body,h('div',{class:'bok-friend-success'},h('h4',null,'✅ Бронь за подругу создана'),
          h('p',{class:'lead'},'Бронь '+b.code+' · №'+b.numbers.join(', №')),
          h('p',{class:'hint'},'Подарок и накопления закреплены за подругой. Ачивка засчитывается после подтверждения оплаты и закрытия эфира.'),
          depositPaymentBox(b),payBlock(b.numbers),commentBlock(b.numbers),
          h('button',{type:'button',class:'btn btn-primary btn-block',onclick:async()=>{
            const x=await api.post('markPaid',{clientId:CLIENT,code:b.code});
            if(x&&x.ok){toast('Заявка об оплате отправлена администратору');refresh(false);}
            else toast(x&&x.error&&x.error.message||'Не удалось отправить подтверждение','bad');
          }},'Я оставил(а) комментарий со скриншотом'),
          h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>{
            body.classList.add('hidden');toggle.setAttribute('aria-expanded','false');
          }},'Вернуться в кабинет')));
        refresh(false);
      }catch(e){
        error.textContent='Связь с сервером прервалась. Проверьте, не появилась ли бронь, прежде чем повторять запрос.';
      }finally{busy=false;send.textContent='Забронировать за подругу';if(!body.querySelector('.bok-friend-success'))redraw();}
    });
    toggle.addEventListener('click',async()=>{
      const opening=body.classList.contains('hidden');
      body.classList.toggle('hidden',!opening);
      toggle.setAttribute('aria-expanded',String(opening));
      if(!opening||checked||loading)return;
      // When booking is closed, show status immediately without a slow GAS call.
      if(!isBookable()){
        fill(body,subtitle,status,h('p',{class:'bok-friend-hint'},
          'Кнопка остаётся в кабинете. Выбор номерков появится после открытия бронирования.'));
        redraw();
        return;
      }
      loading=true;
      fill(body,h('p',{class:'bok-friend-hint'},'Проверяем доступность брони за подругу…'));
      try{
        const x=await api.post('friendBookingCapability',{});
        if(!x||!x.ok||x.enabled!==true){
          fill(body,h('p',{class:'msg err'},'Сервер не поддерживает эту функцию. Проверьте обновление GAS.'));
          return;
        }
        checked=true;
        fill(body,subtitle,status,h('label',{class:'bok-friend-search-label'},'Кому бронируем?'),
          search,results,selection,totalTitle,legend,slots,count,error,send);
        redraw();
      }catch(e){
        fill(body,h('p',{class:'msg err'},'Не удалось связаться с сервером. Закройте и снова откройте этот раздел.'));
      }finally{loading=false;}
    });
    return h('section',{class:'bok-cab-panel bok-friend-panel'},toggle,body);
  }

  // Публичный кабинет БЕЗ авторизации: только те сведения, которые уже видны всем в списке балансов.
  // Нельзя выдавать его за подтверждение владения аккаунтом или давать операции с балансом.
  async function openCabinet(target, publicMode=false) {
    const identity=window.BokVK&&window.BokVK.profile();
    // Show an actionable screen immediately even when VK CDN/refresh is slow.
    // A saved display profile never grants access to private controls.
    const recovering=!!(identity&&!publicMode&&window.BokVK&&!window.BokVK.token());
    const recoverySheet=recovering?openModal([
      h('h3',null,'🔐 Проверяем сессию VK ID'),
      h('p',{class:'lead'},'Восстанавливаем вход…'),
      h('button',{class:'btn btn-soft btn-block',type:'button',onclick:()=>{closeModal();openCabinet(target,true);}},'👤 Открыть публичный кабинет')
    ]):null;
    let verifiedToken='';
    if(identity&&!publicMode&&window.BokVK&&window.BokVK.ensureToken){
      verifiedToken=await Promise.race([
        Promise.resolve().then(()=>window.BokVK.ensureToken()).catch(()=>''),
        new Promise(resolve=>setTimeout(()=>resolve(''),16500))
      ]);
    }
    // Do not reopen a modal that the visitor explicitly dismissed.
    if(recoverySheet&&!recoverySheet.isConnected)return;
    if((!identity||!verifiedToken) && !publicMode) {
      const content=h('div',null,
        h('p',{class:'lead'},'Выберите способ входа в кабинет.'),
        ...(window.BokVK&&window.BokVK.lastError&&window.BokVK.lastError()
         ?[h('p',{class:'msg err'},'Предыдущая попытка восстановления: '+window.BokVK.lastError())]:[]),
        h('button',{class:'btn btn-primary btn-block bok-vk-login-start',type:'button'},'🔐 Войти через VK ID'),
        h('button',{class:'btn btn-soft btn-block',type:'button',onclick:()=>{closeModal();openCabinet(target,true);}},'👤 Войти без авторизации'),
        h('div',{class:'cab-vk-login'}),
        h('p',{class:'hint'},'Сессия VK ID сохраняется на этом устройстве и автоматически продлевается, пока VK разрешает обновление токена.'),
        h('p',{class:'hint'},'Без авторизации доступен просмотр публичных данных. Депозит, заморозка и вращения требуют VK ID.'));
      openModal([h('h3',null,'🔐 Кабинет ВОК · Войти через VK ID или без авторизации'),content]);
      const error=h('p',{class:'msg err',role:'alert'});content.appendChild(error);
      if(!window.BokVK){error.textContent='Модуль VK ID недоступен';return;}
      const start=content.querySelector('.bok-vk-login-start');
      start.addEventListener('click',()=>{
        start.disabled=true;start.textContent='Подключаем VK ID…';
        window.BokVK.mount(content.querySelector('.cab-vk-login'),()=>{closeModal();openCabinet();},
          e=>{error.textContent='Ошибка входа VK ID: '+(e&&e.message||'повторите вход');
            start.disabled=false;start.textContent='🔐 Повторить вход через VK ID';});
      });
      return;
    }
    const box=h('div',{class:'bok-cab-body'},h('p',{class:'lead'},'Загружаем публичные данные…'));
    const cabinetSheet=openModal([h('h3',null,identity?'👤 Личный кабинет · VK ID':'👤 Кабинет участника (без авторизации)'),box]);
    cabinetSheet.classList.add('bok-cabinet-sheet');
    // Independent requests in parallel: the VK check no longer waits for the
    // whole public players list. Never cache a verified VK identity.
    const tokenAtOpen=verifiedToken;
    if(tokenAtOpen)api.clearPrivateCabinet?.();
    const [r,verifiedSession]=await Promise.all([
      api.balances(),
      tokenAtOpen?api.post('vkCabinetState',{vkAccessToken:tokenAtOpen}):Promise.resolve(null)
    ]);
    if(!r.ok){
      fill(box,h('p',{class:'msg err'},'Публичные данные временно недоступны. Проверьте подключение и повторите открытие кабинета.'));
      return;
    }
    const players=r.players||[],rules=r.rules||{};
    if(tokenAtOpen&&(!verifiedSession||!verifiedSession.ok)){
      const message=verifiedSession?.error?.message||'VK ID не подтвердил вход. Повторите попытку.';
      box.appendChild(h('p',{class:'msg err bok-vk-status',role:'alert'},
        '🔐 '+message+' Это не ошибка пароля: если у вас короткая ссылка VK (никнейм), администратор должен привязать её к числовому VK ID.'));
    }
    const q=h('input',{class:'input',type:'search',placeholder:'Имя или ссылка ВК',value:store('nomerok_cabinet')||store('nomerok_vk')||'',autocomplete:'off'});
    const matches=h('div');
    const select=async p=>{
      store('nomerok_cabinet',p.url||p.name);
      const left=p.freezeTo?Math.max(0,Math.ceil((p.freezeTo-Date.now())/86400000)):null;
      // VK profile links may be vk.com / vk.ru, have www, or a trailing slash.
      // Only the server-verified account may unlock private controls.
      const verifiedUrl=verifiedSession&&verifiedSession.player&&verifiedSession.player.url;
      const authenticated=!!(verifiedSession&&verifiedSession.ok&&verifiedSession.verified&&
        (p===verifiedSession.player||verifiedUrl&&p.url&&vkSlug(verifiedUrl)===vkSlug(p.url)));
      const token=window.BokVK&&window.BokVK.token&&window.BokVK.token();
      const privateData=authenticated&&token?verifiedSession:null;
      const verified=!!(privateData&&privateData.ok&&privateData.verified);
      const privatePlayer=verified?privateData.player:null;
      // Prefer current authenticated state over a briefly cached public snapshot.
      if(authenticated&&privatePlayer&&typeof privatePlayer.frozen==='boolean')
        p=Object.assign({},p,{frozen:privatePlayer.frozen});
      const privateDeposit=verified?privateData.deposit:null;
      // Заморозка доступна только при накопительном балансе от 10 номерков.
      // У уже замороженного игрока управление разморозкой остаётся доступным.
      const freezeBalance=Number(privatePlayer&&privatePlayer.balance!=null?privatePlayer.balance:
        privatePlayer&&privatePlayer.bal!=null?privatePlayer.bal:p.bal);
      const showFreeze=authenticated&&verified&&(
        !!privatePlayer.frozen||(Number.isFinite(freezeBalance)&&freezeBalance>=10));
      // Compact premium account action; all state changes remain server-authenticated.
      const freezeUI=showFreeze?h('details',{class:'bok-cab-account-action bok-cab-freeze-action'},
        h('summary',{class:'bok-cab-account-summary'},
          h('span',{class:'bok-cab-account-symbol','aria-hidden':'true'},privatePlayer.frozen?'🌤️':'❄️'),
          h('span',{class:'bok-cab-account-label'},
            h('strong',null,privatePlayer.frozen?'Разморозить накопления':'Заморозка накоплений'),
            h('small',null,privatePlayer.frozen?(privatePlayer.freezeTo?'Досрочная разморозка · −1 номерок':'Без штрафа'):
              'Защита баланса на выбранный срок')),
          h('span',{class:'bok-cab-account-chevron','aria-hidden':'true'},'⌄')),
        h('div',{class:'bok-cab-account-content'},
          privatePlayer.frozen?
            h('button',{class:'btn bok-cab-account-confirm',onclick:async()=>{
              if(!window.confirm(privatePlayer.freezeTo?'Досрочно разморозить баланс со списанием 1 накопленного номерка?':'Снять бессрочную заморозку без штрафа?'))return;
              const result=await api.post('vkCabinetFreeze',{vkAccessToken:window.BokVK.token(),frozen:false,confirmPenalty:true});
              if(result.ok){api.invalidateBalances();toast('Баланс разморожен');closeModal();openCabinet();}
              else toast((result.error&&result.error.message)||'Ошибка разморозки','bad');
            }},privatePlayer.freezeTo?'🌤️ Разморозить · −1 номерок':'Разморозить без штрафа'):
          h('div',null,
            h('p',{class:'hint'},'Срок: '+privateData.rules.freezeMinDays+'–'+privateData.rules.freezeMaxDays+' дней.'),
            h('div',{class:'bok-cab-freeze-controls'},
              h('label',{class:'bok-cab-days-label'},'Дней',
                h('input',{class:'input bok-cab-days-input',type:'number',
                  min:privateData.rules.freezeMinDays,max:privateData.rules.freezeMaxDays,
                  value:'14',id:'bok-freeze-days'})),
              h('button',{class:'btn bok-cab-account-confirm',onclick:async()=>{
                const days=Number(document.getElementById('bok-freeze-days').value);
                if(!Number.isInteger(days)||days<privateData.rules.freezeMinDays||days>privateData.rules.freezeMaxDays)return toast('Недопустимый срок','bad');
                if(!window.confirm('Заморозить накопительный баланс на '+days+' дней?'))return;
                const result=await api.post('vkCabinetFreeze',{vkAccessToken:window.BokVK.token(),frozen:true,days:days});
                if(result.ok){api.invalidateBalances();toast('Баланс заморожен');closeModal();openCabinet();}
                else toast((result.error&&result.error.message)||'Ошибка заморозки','bad');
              }},'❄️ Заморозить'))))):null;
      const exchangeMin=Number(rules.exchangeMin)||0;
      const exchangeBalance=Number(privatePlayer&&privatePlayer.balance!=null?privatePlayer.balance:
        privatePlayer&&privatePlayer.bal!=null?privatePlayer.bal:p.bal);
      const exchangeUrl=safeUrl(rules.url);
      const exchangeUI=authenticated&&exchangeMin>0&&Number.isFinite(exchangeBalance)&&exchangeBalance>=exchangeMin&&exchangeUrl?
        h('a',{class:'bok-cab-account-action bok-cab-exchange-action',href:exchangeUrl,target:'_blank',rel:'noopener noreferrer'},
          h('span',{class:'bok-cab-account-symbol','aria-hidden':'true'},'🎟️'),
          h('span',{class:'bok-cab-account-label'},
            h('strong',null,'Обсудить обмен в ВК'),
            h('small',null,'Скидка за накопленные номерки')),
          h('span',{class:'bok-cab-account-chevron','aria-hidden':'true'},'↗')):null;
      // BOK 6.7.16: Xbox-style progress cards. Never guess missing historic
      // progress: old GAS returns award flags, not quantitative metrics.
      const achBox=h('section',{class:'cab-achievements bok-achievements'});
      const achDetails=h('details',{class:'bok-ach-details'});
      const achCount=h('span',{class:'bok-ach-count'},'открыть');
      const achHeading=h('span',{class:'bok-ach-heading'},
        h('span',{class:'bok-ach-trophy','aria-hidden':'true'},'🏆'),
        h('span',null,'Достижения · ',achCount));
      const achToggle=h('span',{class:'bok-ach-toggle','aria-hidden':'true'},'Развернуть ⌄');
      const achSummary=h('summary',{class:'bok-ach-summary'},achHeading,achToggle);
      const achBody=h('div',{class:'bok-ach-body'},
        h('p',{class:'hint'},'Загружаем достижения…'));
      achDetails.appendChild(achSummary);
      achDetails.appendChild(achBody);
      achBox.appendChild(achDetails);
      achDetails.addEventListener('toggle',()=>{
        achToggle.textContent=achDetails.open?'Свернуть ⌃':'Развернуть ⌄';
        if(achDetails.open)loadAchievements();
      });
      const achIconMap={
        streak5:'🧵',streak10:'🧶',streak15:'👑',streakEvery5:'💎',
        visits10:'👧',visits20:'🎀',visits30:'🏰',
        tickets5:'🎟️',tickets10:'🧳',tickets15:'🚂',
        friend10:'💝',miss3:'😴',
        freeze1:'❄️',thaw1:'🧊',
        exchange30:'🏅',exchange60:'🎁',exchange90:'🗝️'
      };
      // 4×4 illustrated icon atlas, matching the approved BOK mock-up.
      const achArtIndex={
        streak5:0,streak10:1,streak15:2,visits10:3,visits20:4,visits30:5,
        tickets5:6,tickets10:7,tickets15:8,friend10:9,miss3:10,
        freeze1:11,thaw1:12,exchange30:13,exchange60:14,exchange90:15
      };
      const achCard=a=>{
        const repeat=!!a.repeatable;
        const earned=!!a.earned,ready=!!a.ready&&(!earned||repeat),target=Math.max(1,Number(a.target)||1);
        const hasProgress=a.progress!==null&&a.progress!==undefined&&
          a.progress!==''&&Number.isFinite(Number(a.progress));
        const progress=repeat?(hasProgress?Math.min(target,Math.max(0,Number(a.progress))):null):earned?target:hasProgress?Math.min(target,Math.max(0,Number(a.progress))):null;
        const pct=progress===null?0:Math.min(100,Math.round(progress/target*100));
        const progressLabel=progress===null?'Прогресс не рассчитан':
          (Math.round(progress*100)/100)+'/'+target+' · '+pct+'%';
        const tone=earned?' bok-ach-earned':ready?' bok-ach-ready':' bok-ach-locked';
        const icon=achIconMap[String(a.id)]||String(a.emoji||'🏆');
        const artIndex=achArtIndex[String(a.id)];
        const artPosition=artIndex===undefined?null:{
          backgroundPositionX:((artIndex%4)*100/3)+'%',
          backgroundPositionY:(Math.floor(artIndex/4)*100/3)+'%'
        };
        return h('article',{class:'bok-ach-card'+tone,title:String(a.title||'Достижение')},
          h('div',{class:'bok-ach-illustration','aria-hidden':'true'},
            h('span',{class:'bok-ach-art'},icon),
            artPosition?h('span',{class:'bok-ach-sprite-art',style:artPosition}):null),
          h('div',{class:'bok-ach-copy'},
            h('div',{class:'bok-ach-title'},String(a.title||'Достижение')),
            repeat?h('div',{class:'bok-ach-repeat-count'},'💎 Получено наград: '+Number(a.earnedCount||0)) :null,
            h('div',{class:'bok-ach-description'},String(a.description||'')+
              (Number(a.target)>0?' · '+a.target:'')),
            h('div',{class:'bok-ach-progress-label'},ready?'✓ Новая пятёрка · начисление ожидается':progressLabel),
            h('div',{class:'bok-ach-track',role:'progressbar',
              'aria-label':'Прогресс: '+String(a.title||''),
              'aria-valuemin':'0','aria-valuemax':String(target),
              'aria-valuenow':String(progress===null?0:progress)},
              h('span',{class:'bok-ach-progress-fill',style:{width:pct+'%'}}))),
          h('span',{class:'bok-ach-status','aria-label':earned?'Получено':ready?'Условие выполнено, ожидает записи награды':'Условие пока не выполнено'},
            earned?'✓':ready?'✓':'🔒'));
      };
      const showAchievementData=data=>{
        if(!data||!data.ok||!Array.isArray(data.achievements))
          throw Error('Некорректный ответ достижений');
        const achievements=data.achievements;
        const earned=achievements.filter(x=>x.earned).length;
        achCount.textContent=earned+' из '+achievements.length;
        const grid=h('div',{class:'bok-ach-grid'},...achievements.map(achCard));
        fill(achBody,grid);
      };
      // Lazy, per-cabinet request: only load achievements if opened.
      let achievementsRequested=false;
      const loadAchievements=()=>{
        if(achievementsRequested)return;
        achievementsRequested=true;
        achCount.textContent='Загружаем…';
        const cacheKey='bok_ach_public_v6746_'+String(p.url||'');
        const quietCache=!!(S.st&&S.st.paused&&S.lastKnownSpins===0);
        const cached=(()=>{
          try{const v=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
            return v&&Date.now()-v.at<(quietCache?5*60000:30000)?v.data:null;
          }catch(_){return null;}
        })();
        if(cached){showAchievementData(cached);return;}
        api.post('achRich',{url:p.url}).then(data=>{
          if(data&&data.ok&&Array.isArray(data.achievements))return data;
          return api.post('achPublic',{url:p.url});
        }).then(data=>{try{sessionStorage.setItem(cacheKey,JSON.stringify({at:Date.now(),data}));}catch(_){}showAchievementData(data);}).catch(()=>{
          fill(achBody,h('p',{class:'hint'},'Не удалось загрузить. Закройте и откройте раздел ещё раз.'));
          achCount.textContent='—';
          achievementsRequested=false;
        });
      };

      // Vector-based prize medallions. Source of truth remains GAS title/id.
      // Emoji stored in older rows are only fallback hints for the artwork.
      const bokPrizeVisual=p=>{
        const title=String(p&&p.title||'').trim(), t=title.toLowerCase();
        const emoji=String(p&&p.emoji||p&&p.icon||'').trim();
        if(/^ничего[!.\s]*$/i.test(title)||/^(пусто|без приза)$/i.test(title))return 'clover';
        if(/секретн|тайн(?:ый|ая|ое|ые)\s+приз/.test(t))return 'secret';
        if(/разблок|ачив|достижен|награда/.test(t))return 'medal';
        if(/сброс|пропуск|штраф/.test(t))return 'reset';
        if(/вращени|крутить|дополнительн.*ход/.test(t))return 'dice';
        if(/скид|сертификат|промокод|купон/.test(t))return 'ticket';
        if(/снеж|зимн|мороз/.test(t))return 'snow';
        if(/крем|космет|уход|баночк/.test(t))return 'care';
        if(/достав|отправ|пересыл/.test(t))return 'parcel';
        if(/кист|ладон|жестов/.test(t))return 'hand';
        if(/стоп|обув|туфл/.test(t))return 'shoe';
        if(/номер|билет|эфир/.test(t))return 'calendar';
        if(/кукл|тел|bjd|подар/.test(t))return 'gift';
        if(/монет|баланс|бонус|рубл|денеж/.test(t))return 'coins';
        if(/любим|серд|лайк|симпат/.test(t))return 'heart';
        if(/шанс|удач|джекпот/.test(t))return 'trophy';
        if(/🎲|🎰/.test(emoji))return 'dice';
        if(/🍀|☘/.test(emoji))return 'clover';
        if(/❄|⛄/.test(emoji))return 'snow';
        if(/🏆|🥇/.test(emoji))return 'trophy';
        if(/❤️|💖|💕|💗|♥/.test(emoji))return 'heart';
        if(/❌|✖|🔄|🔁/.test(emoji))return 'reset';
        if(/✅|✔/.test(emoji))return 'check';
        if(/💸|💰|🪙|💵|💲/.test(emoji))return 'coins';
        if(/🎟|🗓|📅/.test(emoji))return 'calendar';
        if(/🧴|🫙/.test(emoji))return 'care';
        if(/🎁|🎀/.test(emoji))return 'gift';
        return 'gift';
      };
      const bokPrizeIcon=p=>{
        const v=bokPrizeVisual(p);
        return ({clover:'🍀',secret:'❔',medal:'🏅',reset:'🔄',dice:'🎲',
          ticket:'🎟️',snow:'❄️',care:'🧴',parcel:'📦',hand:'🖐️',
          shoe:'👠',calendar:'📅',gift:'🎁',coins:'🪙',
          heart:'💗',trophy:'🏆',check:'✅'})[v]||'🎁';
      };
      const bokWheelSvg=(tag,attrs,txt)=>{
        const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
        Object.entries(attrs||{}).forEach(([k,v])=>node.setAttribute(k,String(v)));
        if(txt!==undefined)node.textContent=String(txt);
        return node;
      };
      const bokWheelGlyph=prize=>{
        const visual=bokPrizeVisual(prize);
        const art=bokWheelSvg('svg',{viewBox:'0 0 64 64',width:64,height:64,
          'aria-hidden':'true',focusable:'false'});
        const item=(tag,attrs,txt)=>art.appendChild(bokWheelSvg(tag,attrs,txt));
        const path=(d,fill='none',stroke='#a66b43',sw=3)=>item('path',{
          d,fill,stroke,'stroke-width':sw,'stroke-linecap':'round','stroke-linejoin':'round'});
        const circle=(cx,cy,r,fill,stroke='#b77e42',sw=2)=>item('circle',{
          cx,cy,r,fill,stroke,'stroke-width':sw});
        const rect=(x,y,width,height,rx,fill,stroke='#b77e42',sw=2)=>item('rect',{
          x,y,width,height,rx,fill,stroke,'stroke-width':sw});
        switch(visual){
          case 'clover':
            [[24,22],[40,22],[24,38],[40,38]].forEach(([x,y])=>
              circle(x,y,9,'#69b995','#3d9469',1.4));
            path('M32 36 C33 44 29 50 25 53','none','#408b64',3.8);
            circle(28,27,2.5,'#d3ffe7','none',0);
            break;
          case 'secret':
            circle(32,32,21,'#f6c4d4','#cc9a5b',2);
            path('M23 24 C23 11 43 11 43 25 C43 34 32 34 32 42',
              'none','#a86179',5);
            circle(32,49,3,'#a86179','none',0);
            break;
          case 'medal':
            path('M19 9 L29 25 L21 32 L11 15 Z','#eab1c9','#c47b90',2);
            path('M45 9 L35 25 L43 32 L53 15 Z','#d1b6ec','#9e83b9',2);
            circle(32,35,18,'#e8af57','#ab7134',2.5);
            circle(32,35,13,'#ffe2a1','#d5a158',1);
            path('M32 24 L35 31 L43 32 L37 38 L39 46 L32 42 L25 46 L27 38 L21 32 L29 31 Z',
              '#cb8a49','#b07532',1);
            break;
          case 'reset':
            path('M47 23 A19 19 0 1 0 51 34','none','#c47d76',5);
            path('M46 12 L48 25 L36 23','none','#c47d76',5);
            path('M22 31 L29 38 L42 25','none','#66aa81',4.5);
            break;
          case 'dice':
            rect(14,15,36,35,7,'#fff7e9','#bf8a62',2.5);
            [[23,24],[41,24],[32,33],[23,42],[41,42]].forEach(([x,y])=>
              circle(x,y,3.3,'#ca8a9d','none',0));
            break;
          case 'ticket':
            path('M13 20 H51 V29 Q44 32 51 39 V45 H13 V39 Q20 32 13 29 Z',
              '#f6d89b','#c28d4e',2.7);
            path('M33 21 V45','none','#cf9a5c',2);
            item('text',{x:23,y:38,'font-size':15,'text-anchor':'middle',fill:'#ac7440',
              'font-weight':800},'%');
            break;
          case 'snow':
            [0,60,120].forEach(deg=>{
              const g=bokWheelSvg('g',{transform:'rotate('+deg+' 32 32)'});
              g.appendChild(bokWheelSvg('path',{
                d:'M32 10 V54 M25 17 L32 23 L39 17 M25 47 L32 41 L39 47',
                fill:'none',stroke:'#75b6d2','stroke-width':3.6,'stroke-linecap':'round',
                'stroke-linejoin':'round'}));
              art.appendChild(g);
            });
            break;
          case 'care':
            rect(17,24,30,27,7,'#fff3e8','#c89b76',2);
            rect(19,16,26,10,3,'#d5a56e','#a67549',2);
            path('M22 36 Q32 29 42 36','none','#d1a3af',3);
            path('M32 32 V43','none','#d1a3af',3);
            break;
          case 'parcel':
            path('M13 24 L32 15 L51 24 L51 46 L32 55 L13 46 Z','#edbc95','#b78a67',2.5);
            path('M13 24 L32 33 L51 24 M32 33 V55','none','#fff0d4',2.5);
            path('M22 20 L41 29','none','#c88c7e',4);
            break;
          case 'hand':
            path('M21 49 L17 34 Q17 29 21 29 L25 36 V17 Q25 13 29 15 L31 31 V11 Q31 8 35 11 L36 31 V16 Q36 12 40 16 L40 32 V22 Q40 18 44 22 L45 40 Q41 52 31 53 Z',
              '#ffe1c2','#c38c78',2.5);
            break;
          case 'shoe':
            path('M13 39 Q23 40 28 20 L39 24 Q38 37 53 39 L53 47 Q35 52 13 47 Z',
              '#de9aa5','#af6d78',2.5);
            path('M25 32 L35 36','none','#fff3dd',2.5);
            break;
          case 'calendar':
            rect(12,17,40,36,5,'#fff4e5','#be8b63',2.5);
            path('M12 27 H52 M23 12 V23 M41 12 V23','none','#c18b6c',4);
            path('M22 39 L30 46 L43 32','none','#76b88a',4);
            break;
          case 'coins':
            [[42,37],[33,31],[24,25]].forEach(([x,y])=>{
              item('ellipse',{cx:x,cy:y+9,rx:12,ry:5,fill:'#c0873e',stroke:'#ac7134','stroke-width':2});
              rect(x-12,y,24,9,4,'#e8b567','#b37b38',2);
              item('ellipse',{cx:x,cy:y,rx:12,ry:5,fill:'#ffe3a0',stroke:'#be8947','stroke-width':2});
            });
            break;
          case 'heart':
            path('M32 52 C19 42 11 33 11 24 C11 12 25 11 32 21 C39 11 53 12 53 24 C53 33 45 42 32 52 Z',
              '#e995a9','#b96a81',2.5);
            path('M18 24 Q19 18 25 19','none','#ffe9ef',3);
            break;
          case 'trophy':
            path('M19 15 H45 V30 Q44 40 34 42 V49 H44 V53 H20 V49 H30 V42 Q20 40 19 30 Z',
              '#efbf72','#b98545',2.5);
            path('M19 19 H12 V25 Q12 36 23 36 M45 19 H52 V25 Q52 36 41 36',
              'none','#c89453',3);
            break;
          case 'check':
            rect(13,13,38,38,9,'#b1d6b8','#7aa884',2.5);
            path('M22 33 L29 40 L43 24','none','#fffef1',5);
            break;
          case 'gift':
          default:
            rect(15,26,34,26,5,'#efc3cf','#c78e96',2.4);
            rect(12,20,40,13,5,'#f9dedc','#c78e96',2.4);
            path('M32 21 V52 M14 31 H50','none','#bb738a',3);
            path('M32 21 C19 23 17 8 25 9 C30 9 32 16 32 21 C32 16 34 9 39 9 C47 8 45 23 32 21',
              '#ffe3d6','#b87e91',2);
        }
        return art;
      };
      const bokWheelToken=(prize,n)=>{
        const kind=bokPrizeVisual(prize);
        const node=h('span',{class:'bok-wheel-token bok-wheel-token--'+kind,
          'aria-hidden':'true',title:String(prize&&prize.title||'Приз')});
        const inner=h('span',{class:'bok-wheel-token-inner'});
        inner.appendChild(bokWheelGlyph(prize));
        node.appendChild(inner);
        return node;
      };
      // BOK 6.7.21. Premium animated wheel: every sector still comes from
      // the actual GAS catalogue, so the stop angle always matches the prize.
      const bokWheelArt=data=>{
        const catalog=Array.isArray(data.prizes)?data.prizes:null;
        const sectors=catalog?catalog.filter(p=>p&&p.active!==false&&Number(p.weight)>0&&
          (p.stock==null||Number(p.stock)>0)):[];
        const stage=h('div',{class:'bok-wheel-stage bok-wheel-luxe',role:'group',
          'aria-label':'Барабан удачи BOK Body'});
        const halo=h('div',{class:'bok-wheel-halo','aria-hidden':'true'});
        const disc=h('div',{class:'bok-wheel-disc bok-wheel-luxe-disc',role:'img',
          'aria-label':'Призовые сектора: '+sectors.map(p=>String(p.title||'')).join(', ')});
        const ns='http://www.w3.org/2000/svg';
        const svg=(tag,attrs,txt)=>{
          const el=document.createElementNS(ns,tag);
          for(const [k,v] of Object.entries(attrs||{}))el.setAttribute(k,String(v));
          if(txt!==undefined)el.textContent=String(txt);
          return el;
        };
        const graphic=svg('svg',{viewBox:'0 0 300 300',width:'100%',height:'100%',
          preserveAspectRatio:'xMidYMid meet','aria-hidden':'true'});
        const defs=svg('defs');
        const gradient=(id,stops,radial)=>{
          const g=svg(radial?'radialGradient':'linearGradient',
            radial?{id,cx:'40%',cy:'28%',r:'80%'}:{id,x1:'0%',y1:'0%',x2:'70%',y2:'100%'});
          stops.forEach(([offset,color])=>g.appendChild(svg('stop',{offset,'stop-color':color})));
          defs.appendChild(g);
        };
        gradient('bok-metal',[['0%','#fff9d7'],['18%','#d99a51'],['42%','#ffe6a2'],
          ['65%','#a66634'],['86%','#f2bf72'],['100%','#8f4b2d']]);
        gradient('bok-rose',[['0%','#fff1ec'],['53%','#f5bfd0'],['100%','#d989aa']]);
        gradient('bok-peach',[['0%','#fff7de'],['53%','#ffd9c4'],['100%','#f2a4a9']]);
        gradient('bok-lilac',[['0%','#fdf0ff'],['55%','#e8c5ec'],['100%','#cc9dd8']]);
        gradient('bok-ivory',[['0%','#fffaf1'],['65%','#ffeada'],['100%','#f9b9bb']]);
        gradient('bok-center',[['0%','#fffefa'],['35%','#ffe1ca'],['100%','#e5a47b']],true);
        gradient('bok-bulb',[['0%','#ffffff'],['35%','#fff0b1'],['100%','#ffbd4a']],true);
        graphic.appendChild(defs);
        // Three golden metal rings, illustrated lights and real prize sectors.
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:148,fill:'url(#bok-metal)',
          stroke:'#fff4ce','stroke-width':2}));
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:141,fill:'#b77949',
          stroke:'#fff6d2','stroke-width':1.4}));
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:128,fill:'#f6d2c6'}));
        const tokenOverlays=[];
        if(sectors.length){
          const n=sectors.length,R=127,iconR=n>13?103:n>9?100:101;
          const palette=['bok-rose','bok-peach','bok-lilac','bok-ivory'];
          sectors.forEach((p,i)=>{
            const t0=-Math.PI/2+i*2*Math.PI/n,t1=-Math.PI/2+(i+1)*2*Math.PI/n;
            const point=t=>[150+R*Math.cos(t),150+R*Math.sin(t)];
            const a=point(t0),b=point(t1);
            const shape=n===1
              ?'M150 23 A127 127 0 1 1 149.99 23 Z'
              :'M150 150 L'+a[0].toFixed(3)+' '+a[1].toFixed(3)+
                ' A127 127 0 '+(2*Math.PI/n>Math.PI?1:0)+' 1 '+
                b[0].toFixed(3)+' '+b[1].toFixed(3)+' Z';
            const group=svg('g');
            group.appendChild(svg('path',{d:shape,
              fill:'url(#'+palette[i%palette.length]+')',
              stroke:'#da9d6c','stroke-width':1.4,'stroke-linejoin':'round'}));
            group.appendChild(svg('title',{},String(p.title||'Приз')));
            const t=(t0+t1)/2,x=150+iconR*Math.cos(t),y=150+iconR*Math.sin(t);
            tokenOverlays.push({x,y,prize:p,n});
            graphic.appendChild(group);
          });
        }else{
          graphic.appendChild(svg('circle',{cx:150,cy:150,r:124,fill:'url(#bok-ivory)'}));
          graphic.appendChild(svg('text',{x:150,y:120,'font-size':42,'text-anchor':'middle'},'🎁'));
          graphic.appendChild(svg('text',{x:150,y:148,'font-size':12,'text-anchor':'middle',fill:'#8e6649'},
            catalog?'Нет доступных призов':'Загружаем призы'));
        }
        // The same 300px SVG spins as the sectors: no stale decorative sectors
        // and no mismatch between a drawn prize and server-side selection.
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:128,fill:'none',
          stroke:'#fff9e0','stroke-width':2.4}));
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:135,fill:'none',
          stroke:'#9a5d33','stroke-width':3.8}));
        for(let i=0;i<32;i++){
          const angle=i*2*Math.PI/32-Math.PI/2;
          const x=150+139*Math.cos(angle),y=150+139*Math.sin(angle);
          graphic.appendChild(svg('circle',{cx:x.toFixed(2),cy:y.toFixed(2),
            r:i%4===0?4.4:2.3,fill:i%4===0?'url(#bok-bulb)':'#ffedbd',
            stroke:'#c78d4f','stroke-width':i%4===0?.7:.35,
            class:i%4===0?'bok-wheel-bulb':'bok-wheel-rivet',
            style:'--lamp-phase:'+((i%8)*.13)+'s'}));
        }
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:37,fill:'url(#bok-metal)',
          stroke:'#fff5d7','stroke-width':2.1}));
        graphic.appendChild(svg('circle',{cx:150,cy:150,r:31,fill:'url(#bok-center)',
          stroke:'#bb8450','stroke-width':1.6}));
        graphic.appendChild(svg('text',{x:150,y:145,'font-size':21,fill:'#a16b3d',
          'font-family':'Georgia,serif','text-anchor':'middle'},'BOK'));
        graphic.appendChild(svg('text',{x:150,y:161,'font-size':16,fill:'#a16b3d',
          'font-family':'Georgia,serif','text-anchor':'middle'},'Body'));
        graphic.appendChild(svg('text',{x:150,y:176,'font-size':11,
          'text-anchor':'middle'},'🎀'));
        disc.appendChild(graphic);
        tokenOverlays.forEach(item=>{
          const token=bokWheelToken(item.prize,item.n);
          const size=item.n>14?30:item.n>10?38:item.n>8?46:51;
          token.style.left=(item.x/3)+'%';
          token.style.top=(item.y/3)+'%';
          token.style.width=size+'px';
          token.style.height=size+'px';
          disc.appendChild(token);
        });
        stage.appendChild(halo);
        stage.appendChild(disc);
        const pointer=h('span',{class:'bok-wheel-jewel-pointer','aria-hidden':'true'},'◆');
        stage.appendChild(pointer);
        if(!catalog)return h('div',null,stage,
          h('p',{class:'hint',style:{textAlign:'center'}},
            'Каталог призов недоступен. Обновите сервер и кабинет.'));
        return stage;
      };
      // Sound synthesis runs only inside the participant's click gesture.
      // No audio files or network requests, and a local mute preference.
      const bokWheelSound=(enabled,count)=>{
        const Ctx=window.AudioContext||window.webkitAudioContext;
        if(!enabled||!Ctx)return {tick:()=>{},finish:()=>{},close:()=>{}};
        let ctx=null,lastSector=null,lastClick=0,closed=false;
        try{ctx=new Ctx();if(ctx.state==='suspended')ctx.resume().catch(()=>{});}
        catch(_){return {tick:()=>{},finish:()=>{},close:()=>{}};}
        const tone=(hz,duration,gainAmount,type='sine')=>{
          if(closed||!ctx)return;
          try{
            const at=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
            osc.type=type;
            osc.frequency.setValueAtTime(hz,at);
            gain.gain.setValueAtTime(.0001,at);
            gain.gain.exponentialRampToValueAtTime(Math.max(.0002,gainAmount),at+.008);
            gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
            osc.connect(gain);gain.connect(ctx.destination);
            osc.start(at);osc.stop(at+duration+.01);
          }catch(_){}
        };
        return {
          tick:(angle,now)=>{
            if(count<2)return;
            const sector=Math.floor((((angle%360)+360)%360)/(360/count));
            if(lastSector===null){lastSector=sector;return;}
            if(sector!==lastSector&&now-lastClick>70){
              lastSector=sector;lastClick=now;
              tone(710,.042,.014,'triangle');
            }
          },
          finish:(success)=>{
            if(success){tone(880,.18,.025);tone(1175,.24,.017);}
          },
          close:()=>{
            if(!ctx)return;
            setTimeout(()=>{closed=true;try{ctx.close();}catch(_){}} ,380);
          }
        };
      };
      const bokWheelSoundKey='bok-wheel-sound-enabled-v1';
      const bokWheelSoundEnabled=()=>{
        try{return localStorage.getItem(bokWheelSoundKey)!=='false';}
        catch(_){return true;}
      };
      // The API request begins before this animation. Keep the wheel moving
      // until the server result arrives, then decelerate ONCE to that exact
      // prize. No intermediate stop, rewind, fake landing or client-side draw.
      function bokStartWheelAnimation(wheel,catalog,enableSound){
        if(!wheel)return {choose:()=>{},done:Promise.resolve(),matched:()=>false};
        const eligible=Array.isArray(catalog)?catalog.filter(p=>p&&p.active!==false&&
          Number(p.weight)>0&&(p.stock==null||Number(p.stock)>0)):[];
        const reduced=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        // Nominal duration ~5.8 seconds: 4s accelerating/cruising + 1.8s brake.
        // Slow GAS replies extend the cruise; they never cause a false stop.
        const earliestBrakeMs=reduced?120:4000;
        const accelerationMs=reduced?90:900;
        const brakeMs=reduced?220:1800;
        const angularSpeed=reduced?440:390; // degrees/second at cruising speed
        const sound=bokWheelSound(!reduced&&enableSound,eligible.length);
        wheel.style.transition='none';
        wheel.classList.add('is-spinning','is-whirling');
        let start=null,angle=0,selected=null,decided=false,matched=false;
        let braking=null,stopped=false,resolveDone;
        const done=new Promise(resolve=>{resolveDone=resolve;});
        const mod=n=>((n%360)+360)%360;
        // Continuous acceleration: position and speed join cruise smoothly.
        // Integral of a smoothstep velocity curve: 0 speed at the start,
        // exactly angularSpeed at the end of the acceleration phase.
        const accelerate=t=>angularSpeed*accelerationMs/1000*
          (t*t*t-.5*t*t*t*t);
        const accelerationAngle=angularSpeed*accelerationMs/2000;
        const finish=()=>{
          if(stopped)return;
          stopped=true;
          wheel.classList.remove('is-spinning','is-whirling','is-waiting-server');
          if(matched){
            const token=wheel.querySelector('.bok-wheel-token[data-bok-winner="true"]');
            if(token)token.classList.add('bok-wheel-token-winner');
          }
          sound.finish(matched);
          sound.close();
          resolveDone();
        };
        const beginBrake=(now)=>{
          const index=selected?eligible.findIndex(p=>String(p.id)===String(selected.id)):-1;
          const fallback=index<0&&selected?
            eligible.findIndex(p=>String(p.title)===String(selected.title)):-1;
          const selectedIndex=index>=0?index:fallback;
          matched=selectedIndex>=0;
          if(matched){
            wheel.querySelectorAll('.bok-wheel-token').forEach((token,i)=>{
              if(i===selectedIndex)token.dataset.bokWinner='true';
            });
          }
          const desired=matched?-(selectedIndex+.5)*360/eligible.length:mod(angle);
          const correction=mod(desired-mod(angle));
          // Minimum forward travel keeps the deceleration monotonic even if
          // the requested sector is only a few degrees ahead of the pointer.
          const velocityDistance=angularSpeed*brakeMs/1000;
          const minDistance=velocityDistance/3+20;
          let distance=correction;
          while(distance<minDistance)distance+=360;
          braking={start:now,from:angle,to:angle+distance,
            duration:brakeMs,tangent:velocityDistance};
          wheel.classList.remove('is-waiting-server');
        };
        function frame(now){
          if(stopped)return;
          if(start===null)start=now;
          const elapsed=now-start;
          if(!braking&&decided&&elapsed>=earliestBrakeMs)beginBrake(now);
          if(braking){
            const t=Math.min(1,(now-braking.start)/braking.duration);
            const t2=t*t,t3=t2*t;
            // Hermite interpolation preserves the incoming wheel velocity,
            // then slows to zero on the exact GAS-selected sector.
            angle=(2*t3-3*t2+1)*braking.from+
              (t3-2*t2+t)*braking.tangent+
              (-2*t3+3*t2)*braking.to;
            wheel.style.transform='rotate('+angle.toFixed(3)+'deg)';
            sound.tick(angle,now);
            if(t>=1){finish();return;}
          }else{
            const ramp=Math.min(1,elapsed/accelerationMs);
            angle=elapsed<accelerationMs
              ?accelerate(ramp)
              :accelerationAngle+angularSpeed*(elapsed-accelerationMs)/1000;
            wheel.style.transform='rotate('+angle.toFixed(3)+'deg)';
            sound.tick(angle,now);
          }
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
        return{
          choose:prize=>{selected=prize;decided=true;},
          done,matched:()=>matched
        };
      }

      function bokPrizeReveal(prize,onClose,outcome){
        const isNothing=/^ничего[!.\\s]*$/i.test(String(prize&&prize.title||'').trim());
        const isBonus=!!(isNothing&&outcome&&outcome.nothingMilestone);
        const isFavorite=String(prize&&prize.id)==='bok-favorite-number-v1';
        const progress=outcome&&Number.isFinite(Number(outcome.nothingProgress))?
          Number(outcome.nothingProgress):null;
        const extra=outcome&&Number(outcome.bonusSpinsApplied)>0?
          Number(outcome.bonusSpinsApplied):0;
        const prior=document.querySelector('.bok-prize-reveal');if(prior)prior.remove();
        const overlay=h('div',{class:'bok-prize-reveal',role:'dialog','aria-modal':'true','aria-label':'Ваш приз'});
        const closeButton=h('button',{type:'button',class:'btn btn-primary btn-block'},'🎉 Отлично!');
        const sparks=h('div',{class:'bok-prize-sparks','aria-hidden':'true'},...Array.from({length:12},(_,i)=>
          h('span',{style:{'--i':i}},i%3===0?'✧':'✦')));
        overlay.appendChild(h('div',{class:'bok-prize-card'},sparks,
          h('div',{class:'bok-prize-kicker'},'✨ БАРАБАН BOK BODY ✨'),
          h('div',{class:'bok-prize-icon bok-prize-medallion','aria-hidden':'true'},bokWheelToken(prize,7)),
          h('h3',null,isBonus?'✨ Бонусное вращение!':isNothing?'Ещё один шаг к бонусу':'Вам выпал приз!'),
          h('div',{class:'bok-prize-name'},isBonus?
            '3 раза «Ничего» = +1 вращение':isNothing?
              '🍀 Шаг к удаче':String(prize&&prize.title||'Сюрприз')),
          h('p',{class:'bok-prize-note'},isBonus?
            'Все три «Ничего» отмечены выданными · вращение начислено автоматически':
            isNothing&&progress!==null?
              '«Ничего»: '+progress+'/3 · каждые 3 дают дополнительное вращение':
              isFavorite?'Выберите любимые номера в кабинете и используйте приз, когда удобно. Оплата отдельно.':
              outcome&&outcome.rewardMessage||'Выигрыш сохранён · ожидает выдачи'),
          extra>0&&!isBonus?h('p',{class:'bok-wheel-bonus-note'},
            '🎀 Дополнительно начислено вращений: '+extra):null,
          isFavorite?h('button',{type:'button',class:'btn btn-primary btn-block',onclick:()=>{
            close();favoritePanel.scrollIntoView({behavior:'smooth',block:'center'});favoriteInput.focus();
          }},'💖 Забронировать любимый номерок'):null,
          closeButton));
        const onKey=e=>{if(e.key==='Escape')close();};
        let closed=false;
        const close=()=>{
          if(closed)return;
          closed=true;document.removeEventListener('keydown',onKey);overlay.remove();
          if(typeof onClose==='function')onClose();
        };
        closeButton.addEventListener('click',close);
        overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
        document.body.appendChild(overlay);
        document.addEventListener('keydown',onKey);
        closeButton.focus();
      }
      const wheelBox=h('div',{class:'bok-cab-wheel-lazy'});
      const wheelDetails=authenticated?h('details',{class:'bok-cab-wheel-details bok-cab-panel'},
        h('summary',{class:'bok-cab-wheel-summary'},
          h('span',{class:'bok-cab-account-symbol','aria-hidden':'true'},'🎡'),
          h('span',{class:'bok-cab-account-label'},
            h('strong',null,'Барабан удачи BOK Body'),
            h('small',null,'Вращения, каталог и история призов')),
          h('span',{class:'bok-cab-account-chevron','aria-hidden':'true'},'⌄')),
        wheelBox):null;
      if(authenticated){
        const loadWheel=()=>api.post('achPrivate',{vkAccessToken:window.BokVK.token()}).then(data=>{
          if(!data||!data.ok){fill(wheelBox,h('p',{class:'hint'},'Барабан станет доступен после обновления сервера.'));return;}
          S.lastKnownSpins=Number(data.spins);
          if(api.setQuietCabinet)api.setQuietCabinet(S.lastKnownSpins===0);
          const catalogReady=Array.isArray(data.prizes)&&data.prizes.some(p=>p&&p.active!==false&&Number(p.weight)>0&&(p.stock==null||Number(p.stock)>0));
          // An unfinished server transaction MUST be retriable using the same
          // requestId even when the last available spin has been debited.
          const pendingReplay=(()=>{try{return !!localStorage.getItem('bok-wheel-pending-v1');}catch(_){return false;}})();
          const button=h('button',{class:'btn btn-primary btn-block',
            disabled:!pendingReplay&&(Number(data.spins)<1||(Array.isArray(data.prizes)&&!catalogReady)),
            onclick:async()=>{
            button.disabled=true;button.textContent='🎡 Барабан вращается…';
            const wheel=wheelBox.querySelector('.bok-wheel-disc');
            const waitingLabel=wheelBox.querySelector('.bok-wheel-server-wait');
            const pendingKey='bok-wheel-pending-v1';
            let requestId=localStorage.getItem(pendingKey);
            if(!requestId){
              requestId=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+'_'+
                Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2));
              localStorage.setItem(pendingKey,requestId);
            }
            // Start GAS first, on the original click, before starting animation.
            // Keep this same requestId when the network fails: the server owns the result.
            const spinRequest=api.post('achSpin',{
              vkAccessToken:window.BokVK.token(),requestId
            }).catch(()=>({
              ok:false,error:{code:'NETWORK',message:'Связь прервалась. Повторите попытку с тем же запросом.'}
            }));
            const animation=bokStartWheelAnimation(wheel,data.prizes,bokWheelSoundEnabled());
            // If GAS is slow, keep the wheel cruising and show an explanation.
            // It must not visibly stop until the authoritative prize is known.
            let serverAnswered=false;
            const pendingMessage=setTimeout(()=>{
              if(waitingLabel&&!serverAnswered){
                waitingLabel.hidden=false;
                button.textContent='🎡 Барабан вращается · ждём GAS…';
              }
            },2600);
            const outcome=await spinRequest;
            serverAnswered=true;
            // A rejected request with NO_SPINS/NO_PRIZES has not created a win
            // for this requestId; do not leave a permanently pending button.
            if(outcome&&(outcome.ok||
                (outcome.error&&['NO_SPINS','NO_PRIZES'].includes(outcome.error.code)))){
              try{localStorage.removeItem(pendingKey);}catch(_){}
            }
            clearTimeout(pendingMessage);
            animation.choose(outcome&&outcome.ok?outcome.prize:null);
            if(waitingLabel)waitingLabel.hidden=true;
            await animation.done;
            if(outcome&&outcome.ok){
              S.lastKnownSpins=Number(outcome.spins);
              if(api.setQuietCabinet)api.setQuietCabinet(S.lastKnownSpins===0);
              try{sessionStorage.removeItem('bok_ach_public_v6724_'+String(p.url||''));}catch(_){}
              api.invalidateBalances();
              const real=(Array.isArray(data.prizes)?data.prizes:[]).find(p=>
                String(p.id)===String(outcome.prize&&outcome.prize.id));
              const shown=Object.assign({},real||{},outcome.prize||{});
              // Keep the final, correct sector visible behind the result popup.
              // Refresh the cabinet only when the participant dismisses it.
              bokPrizeReveal(shown,()=>{loadWheel();reloadBonuses();},outcome);
              if(!animation.matched())toast('Приз получен. Каталог колеса изменился — обновите кабинет.',null,5000);
            }else{
              toast((outcome&&outcome.error&&outcome.error.message)||'Не удалось выполнить вращение','bad');
              loadWheel();
            }
          }},pendingReplay?'↻ Восстановить вращение':'🎡 Крутить барабан');
          const mute=h('button',{type:'button',class:'bok-wheel-sound-toggle',
            'aria-label':'Включить или выключить звук барабана',
            'aria-pressed':String(bokWheelSoundEnabled()),
            onclick:()=>{
              const enabled=!bokWheelSoundEnabled();
              try{localStorage.setItem(bokWheelSoundKey,String(enabled));}catch(_){}
              mute.setAttribute('aria-pressed',String(enabled));
              mute.textContent=enabled?'🔊 Звук включён':'🔇 Без звука';
            }},bokWheelSoundEnabled()?'🔊 Звук включён':'🔇 Без звука');
          const counter=h('div',{class:'bok-wheel-spins-counter'},
            h('span',{class:'bok-wheel-spins-icon','aria-hidden':'true'},'🎟️'),
            h('span',null,'Доступно вращений: '),
            h('b',null,String(data.spins)));
          // Exchange exactly three server-approved unissued wheel prizes.
          // A stable request ID survives network errors and prevents double credit.
          const permitted=new Set((data.recycleEligibleIds||[]).map(String));
          const candidates=(data.wins||[]).filter(w=>permitted.has(String(w.id)));
          const chosen=new Set();
          const pickedLabel=h('p',{class:'bok-wheel-recycle-count'},'Выбрано 0 из 3');
          const recycleButton=h('button',{class:'btn btn-primary btn-block',type:'button',
            disabled:true,onclick:async()=>{
              const ids=[...chosen];
              if(ids.length!==3)return toast('Выберите ровно три приза','bad');
              if(!confirm('Обменять выбранные 3 приза барабана на 1 вращение? Подарки будут отмечены выданными. Отменить обмен нельзя.'))return;
              const storage='bok-wheel-recycle-pending-v1';
              let pending=null;
              try{pending=JSON.parse(localStorage.getItem(storage)||'null');}catch(_){}
              if(!pending){
                pending={requestId:crypto.randomUUID?crypto.randomUUID():
                  String(Date.now())+'_'+Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2),
                  ids:ids};
                try{localStorage.setItem(storage,JSON.stringify(pending));}catch(_){}
              }
              recycleButton.disabled=true;recycleButton.textContent='⏳ Выполняем обмен…';
              try{
                const result=await api.post('bokWheelRecycle',{
                  vkAccessToken:window.BokVK.token(),requestId:pending.requestId,ids:pending.ids});
                if(!result||!result.ok){
                  const msg=result?.error?.message||'Не удалось подтвердить обмен';
                  if(result?.error&&['GIFT','INPUT','REQUEST_CONFLICT','NOT_LINKED'].includes(result.error.code))
                    try{localStorage.removeItem(storage);}catch(_){}
                  toast(msg,'bad',9000);loadWheel();return;
                }
                try{localStorage.removeItem(storage);}catch(_){}
                toast('🎡 Три приза обменяны на одно вращение!',null,7000);
                S.lastKnownSpins=Number(result.spins);loadWheel();
              }catch(_){
                toast('Связь прервалась. Обмен сохранён для безопасного повтора.', 'bad',9000);
                loadWheel();
              }
            }},'🎡 Обменять 3 приза на 1 вращение');
          const updateRecycle=()=>{
            pickedLabel.textContent='Выбрано '+chosen.size+' из 3';
            recycleButton.disabled=chosen.size!==3;
          };
          const recycleCards=candidates.map(w=>{
            const cb=h('input',{type:'checkbox',onchange:()=>{
              if(cb.checked&&chosen.size>=3){cb.checked=false;return;}
              if(cb.checked)chosen.add(String(w.id));else chosen.delete(String(w.id));
              updateRecycle();
            }});
            return h('label',{class:'bok-wheel-recycle-item'},cb,
              h('span',null,'🎁 '+String(w.title||'Подарок')));
          });
          let replay=null;
          try{replay=JSON.parse(localStorage.getItem('bok-wheel-recycle-pending-v1')||'null');}catch(_){}
          const recycleBox=h('details',{class:'bok-wheel-recycle bok-cab-gift-group'},
            h('summary',null,'🔁 Обменять 3 ненужных приза на 1 вращение'),
            h('p',{class:'hint'},'Выберите три невыданных приза барабана. После обмена они станут выданными и будут списаны из доступных подарков. Можно обменять старые неиспользованные призы, включая уменьшение пропусков. Начисленные бонусы, «Ничего», права бронирования и запрещённые администратором призы не участвуют.'),
            replay?h('button',{class:'btn btn-soft btn-block',type:'button',
              onclick:async()=>{
                try{
                  const res=await api.post('bokWheelRecycle',{vkAccessToken:window.BokVK.token(),
                    requestId:replay.requestId,ids:replay.ids});
                  if(res?.ok){localStorage.removeItem('bok-wheel-recycle-pending-v1');toast('Обмен подтверждён: +1 вращение');}
                  else toast(res?.error?.message||'Проверка обмена не удалась','bad');
                }catch(_){toast('Нет связи с сервером','bad');}
                loadWheel();
              }},'↻ Проверить незавершённый обмен'):null,
            candidates.length>=3?h('div',{class:'bok-wheel-recycle-list'},...recycleCards):
              h('p',{class:'hint'},'Для обмена нужно не меньше 3 подходящих невыданных призов. Сейчас доступно: '+candidates.length+'.'),
            candidates.length>=3?pickedLabel:null,
            candidates.length>=3?recycleButton:null);
          const nothingProgress=Number(data.nothingProgress);
          const nothingHint=Number.isInteger(nothingProgress)&&nothingProgress>=0&&nothingProgress<3?
            h('p',{class:'bok-wheel-nothing-progress'},'🍀 Три «Ничего» = одно бонусное вращение · ',
              h('b',null,nothingProgress+'/3')):null;
          const catalogue=h('details',{class:'bok-wheel-catalog'},
            h('summary',null,'🎁 Посмотреть призы барабана'),
            h('div',{class:'bok-wheel-catalog-grid'},...(data.prizes||[]).map((p,i)=>
              h('div',{class:'bok-wheel-catalog-item'},
                h('span',{class:'bok-wheel-catalog-icon'},bokPrizeIcon(p)),
                h('span',null,/^ничего[!.\\s]*$/i.test(String(p.title||'').trim())?
                  'Шаг к удаче · 3 = вращение':String(p.title||'Секретный приз'))))));
          fill(wheelBox,
            h('h4',{class:'bok-wheel-title'},'👑 Барабан удачи BOK Body'),
            h('p',{class:'bok-wheel-subtitle'},'Розовое золото, счастливые сюрпризы и настоящие призы'),
            bokWheelArt(data),counter,nothingHint,button,
            h('p',{class:'bok-wheel-server-wait',role:'status',hidden:true},
              'Определяем выигрыш на сервере. Колесо остановится сразу на настоящем призе.'),
            mute,catalogue,recycleBox,
            h('h4',{class:'bok-wheel-history-heading'},'📦 Подарки личного кабинета'),
            ...['ОЖИДАЮТ','ВЫДАНЫ','ОБМЕНЯНЫ'].map((kind)=>{
              const all=(data.wins||[]).slice().reverse().filter(w=>
                kind==='ВЫДАНЫ'?w.status==='ВЫДАН':kind==='ОБМЕНЯНЫ'?w.status==='ОБМЕНЯН':w.status!=='ВЫДАН'&&w.status!=='ОБМЕНЯН');
              const historyRow=w=>{
                const prize=(data.prizes||[]).find(p=>String(p.title)===String(w.title));
                return h('div',{class:'gift-item bok-wheel-history-row'},
                  h('span',{class:'bok-wheel-history-icon','aria-hidden':'true'},prize?bokPrizeIcon(prize):bokPrizeIcon(w)),
                  h('span',{class:'bok-wheel-history-title'},(String(w.id).startsWith('gamePose_')?'🏆 Мастерская поз · ':String(w.id).startsWith('gameArk_')?'🏆 Арканоид · ':'')+String(w.title||'Приз')+(w.receivedByExchange?' · получен по обмену':'')),
                  h('span',{class:'bok-wheel-history-status'+(w.status==='ВЫДАН'?' is-issued':' is-pending')},
                    w.status==='БОНУС'?'Мои бонусы':String(w.status||'ОЖИДАЕТ')));
              };
              return h('details',{class:'bok-cab-gift-group',open:kind==='ОЖИДАЮТ'},
                h('summary',null,(kind==='ВЫДАНЫ'?'✅ Выданы':kind==='ОБМЕНЯНЫ'?'🔁 Обменяны':'📦 Ожидают выдачи')+' · '+all.length),
                ...(all.length?all.slice(0,3).map(historyRow):[h('p',{class:'hint'},'Нет подарков')]),
                all.length>3?h('details',{class:'bok-cab-gift-more'},
                  h('summary',null,'Показать ещё '+(all.length-3)),
                  ...all.slice(3).map(historyRow)):null);
            }));
        }).catch(()=>{wheelRequested=false;fill(wheelBox,h('p',{class:'hint'},'Барабан временно недоступен. Закройте и откройте раздел для повторной попытки.'));});
        let wheelRequested=false;
        wheelDetails.addEventListener('toggle',()=>{
          if(wheelDetails.open&&!wheelRequested){
            wheelRequested=true;
            loadWheel().catch(()=>{wheelRequested=false;});
          }
        });
      }
      const depositBalance=verified&&privateDeposit?Number(privateDeposit.balance):0;
      const depositHistory=verified&&privateDeposit&&Array.isArray(privateDeposit.history)
        ?privateDeposit.history:[];
      const depositHasBalance=Number.isFinite(depositBalance)&&depositBalance!==0;
      const depositUI=authenticated&&verified&&(depositHasBalance||depositHistory.length>0)?
        h('section',{class:'cab-deposit bok-cab-panel'},
          h('h4',null,'💳 Тестовый баланс для бронирования'),
          h('p',{class:'lead'},'Доступно: '+depositMoney(depositBalance)),
          privateDeposit.enabled===true?h('p',{class:'hint'},'Подтверждайте ожидающие брони из своего тестового депозита. Для брони за подругу списывается только ваш депозит. Уже заявленную оплату проверяет администратор.'):null,
          !Array.isArray(privateData.bookings)&&privateDeposit.enabled===true&&Array.isArray(privateDeposit.pending)&&privateDeposit.pending.length?
            h('div',{class:'bok-deposit-pending'},h('h4',null,'Ожидают вашей оплаты'),
              ...privateDeposit.pending.map(depositQuoteCard)):null,
          depositHistory.length?h('details',{class:'bok-deposit-history'},
            h('summary',null,'📜 История движения средств ('+depositHistory.length+')'),
            ...depositHistory.map(op=>h('div',{class:'gift-item'},
              h('b',null,(Number(op.amount)>0?'+':'')+op.amount+' ₽ · '+op.type),
              h('div',{class:'meta'},String(op.date||'').slice(0,10)+' · Эфир №'+
                (op.event||'—')+' · '+(op.numbers||'')+' · '+(op.note||'')),
              privateDeposit.enabled===true&&op.type==='СПИСАНИЕ'&&op.booking?
                h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>showPrivateDepositReceipt(op.booking,op.id,op.event)},'🧾 Посмотреть чек / сохранить PNG'):null))):null):null;
      const cabStat=(symbol,label,value,tone='')=>h('div',{class:'bok-cab-stat'+(tone?' bok-cab-stat--'+tone:'')},
        h('span',{class:'bok-cab-stat-icon','aria-hidden':'true'},symbol),
        h('span',{class:'bok-cab-stat-copy'},
          h('span',{class:'bok-cab-stat-label'},label),
          h('b',{class:'bok-cab-stat-value'},String(value))));
      const stats=h('div',{class:'cab-stats'},
        cabStat('🎟️','Баланс',privatePlayer&&privatePlayer.bal!=null?privatePlayer.bal:(p.bal==null?'Скрыт':p.bal),'balance'),
        cabStat('❌','Пропуски',p.miss,'misses'),
        cabStat('🏆','Победы',p.wins||0,'wins'),
        cabStat(p.frozen?'❄️':'🌷','Статус',p.frozen?'Заморожен':'Активен',p.frozen?'frozen':'active'));
      // A server-side preference list, private to the VK ID account.
      const favoriteInput=h('input',{class:'input',type:'text',placeholder:'7, 13, 28, 50, 62',
        maxlength:40,autocomplete:'off','aria-label':'Любимые номерки через запятую'});
      const favoriteStatus=h('p',{class:'hint',role:'status','aria-live':'polite'},'Загрузка…');
      const favoriteActions=h('div',null);
      const favoritePanel=h('section',{class:'bok-cab-panel',id:'bok-favorite-number'},
        h('h4',null,'💖 Любимый номерок'),
        h('p',{class:'hint'},'Укажите до 5 разных номерков по порядку предпочтения. Приз барабана резервирует первый свободный, даже на паузе. Оплата и подтверждение — как обычно.'),
        h('label',null,'Мои любимые номерки',favoriteInput),
        h('button',{class:'btn btn-soft btn-block',type:'button',onclick:()=>favoriteSave()},'Сохранить номерки'),
        favoriteStatus,favoriteActions);
      let favoriteBusy=false,favoriteSaved=null,favoriteSeq=0;
      function favoriteRender(data,updateInput){
        favoriteSaved=(data.numbers||[]).join(', ');
        if(updateInput)favoriteInput.value=favoriteSaved;
        const wins=Array.isArray(data.wins)?data.wins:[];
        favoriteStatus.textContent='Доступно попыток: '+wins.length+(data.paused?' · эфир на паузе':'');
        const bookButton=h('button',{class:'btn btn-primary btn-block',type:'button',
          disabled:!wins.length||!data.canBook,onclick:async()=>{
            if(favoriteBusy)return;
            if(favoriteInput.value.trim()!==favoriteSaved.trim()){
              favoriteStatus.textContent='Сначала сохраните изменённый список номерков.';return;
            }
            if(!favoriteSaved){favoriteStatus.textContent='Сначала добавьте и сохраните любимые номерки.';favoriteInput.focus();return;}
            if(!confirm('Использовать один приз? Будет забронирован первый свободный номерок из списка '+favoriteSaved+'. Оплата отдельно.'))return;
            favoriteBusy=true;bookButton.disabled=true;bookButton.textContent='⏳ Резервируем номерок…';
            try{
              const vk=await window.BokVK.ensureToken();
              if(!vk)throw new Error('Войдите повторно через VK ID');
              const res=await api.post('book',{clientId:CLIENT,vkAccessToken:vk,favoriteWinId:wins[0]});
              if(res?.ok){closeModal();showSuccess(res);refresh(false);return;}
              favoriteStatus.textContent=res?.error?.message||'Бронь не создана. Проверьте и повторите.';
            }catch(_){favoriteStatus.textContent='Связь прервалась. Повторите нажатие: повторная бронь не создастся.';}
            finally{favoriteBusy=false;bookButton.disabled=false;bookButton.textContent='💖 Забронировать любимый номерок';}
          }},'💖 Забронировать любимый номерок');
        fill(favoriteActions,wins.length?bookButton:null,
          wins.length&&!data.canBook?h('p',{class:'hint'},'Приз сохранён. Используйте его при открытом эфире или на паузе.'):null,
          !wins.length?h('p',{class:'hint'},'Приз можно выиграть на барабане удачи.'):null);
      }
      async function favoriteSave(){
        if(favoriteBusy)return;
        favoriteBusy=true;++favoriteSeq;
        try{
          const vk=await window.BokVK.ensureToken();
          const data=await api.post('favoriteNumberSave',{vkAccessToken:vk,numbers:favoriteInput.value});
          if(data?.ok){favoriteRender(data,true);toast('💖 Любимые номерки сохранены');}
          else favoriteStatus.textContent=data?.error?.message||'Не удалось сохранить номерки.';
        }catch(_){favoriteStatus.textContent='Не удалось сохранить список. Повторите.';}
        finally{favoriteBusy=false;}
      }
      const bonusBox=h('section',{class:'bok-cab-panel'},'Загружаем бонусы…');
      let bonusBusy=false,bonusSeq=0;
      async function reloadBonuses(){
        if(!verified)return;
        const seq=++bonusSeq;
        try{
          const data=await api.post('vkBonuses',{account:privatePlayer.key,vkAccessToken:await window.BokVK.ensureToken()});
          if(seq!==bonusSeq)return;
          if(!data?.ok)throw Error();
          showBonuses(data);
          favoriteRender(data,favoriteSaved===null||favoriteInput.value===favoriteSaved);
        }catch(_){
          if(seq!==bonusSeq)return;
          fill(bonusBox,'Не удалось загрузить бонусы.',h('button',{class:'btn btn-soft',onclick:reloadBonuses},'Повторить'));
          favoriteStatus.textContent='Обновите бонусы, чтобы увидеть попытки.';
        }
      }
      function showBonuses(data){
        const by=k=>data.items.filter(x=>x.kind===k),thaws=by('thaw'),resets=by('reset'),rush=by('rush');
        const date=v=>v.split('-').reverse().join('.');
        const hint=t=>h('div',{class:'hint',style:{margin:'5px 0'}},t);
        const button=(title,fn)=>h('button',{type:'button',class:'btn btn-primary btn-block',onclick:fn},title);
        const card=(label,count,...kids)=>h('div',{style:{padding:'12px 0',borderTop:'1px solid #e7dacf'}},
          h('strong',{style:{display:'flex',justifyContent:'space-between',gap:'8px',fontSize:'16px'}},label,
          h('span',{style:{color:'#77350f',whiteSpace:'nowrap'}},String(count))),...kids);
        async function spend(item,question,order){
          if(bonusBusy||!confirm(question))return;
          bonusBusy=true;
          const msg=h('p',{role:'status'},'Применяем бонус…');bonusBox.prepend(msg);
          try{
            const res=await api.post('vkUseBonus',{account:privatePlayer.key,vkAccessToken:await window.BokVK.ensureToken(),
              kind:item.kind,id:item.id,until:data.until,misses:data.misses,order:order?.id,ship:order?.ship,
              left:item.left,rev:order?.rev,today:data.today});
            if(!res?.ok){toast(res?.error?.message||'Проверьте остаток бонусов','bad');await reloadBonuses();return;}
            api.clearPrivateCabinet?.();api.invalidateBalances();closeModal();openCabinet();toast(res.message,null,7000);
          }catch(_){toast('Связь прервалась. Сверяем остаток бонусов…','bad');await reloadBonuses();}
          finally{msg.remove();bonusBusy=false;}
        }
        const shipping=h('div');
        if(rush.length&&data.orders.length){
          const choice=h('select',{class:'input','aria-label':'Выберите заказ'},...data.orders.map((w,i)=>
            h('option',{value:String(i)},(i+1)+'. '+w.label+' · '+date(w.ship))));
          const options=h('div');
          function update(){
            const w=data.orders[choice.selectedIndex];
            fill(options,...[...new Set(rush.map(t=>t.left))].sort((a,b)=>a-b).map(n=>{
              const count=rush.filter(t=>t.left===n).length,days=Math.min(n,w.limit);
              const next=date(new Date(Date.parse(w.ship)-days*86400000).toISOString().slice(0,10));
              const summary=date(w.ship)+' → '+next+(n>days?' · останется '+(n-days)+' дн.':'');
              return h('div',null,hint('Бонус на '+n+' дн. × '+count+' · '+summary),
                button('Отправить раньше на '+days+' дн.',()=>spend(rush.find(t=>t.left===n),'Изменить плановую дату отправки?\n'+w.label+'\n'+summary,w)));
            }));
          }
          shipping.append(hint('Заказ и плановая дата отправки'),choice,options);choice.onchange=update;update();
        }else if(rush.length)fill(shipping,hint('Бонусы по дням — '+rush.map(t=>t.left).join(', ')+'. Сохранятся до появления заказа с будущей датой отправки.'));
        const early=data.availableGrants;
        const activate=()=>{
          if(!S.st?.paused){refresh();return toast('Обновляем статус эфира. Повторите выбор.');}
          S.early={active:true,url:privatePlayer.url,grant:data.grant,event:data.event};S.sel.clear();
          closeModal();renderGrid();renderAction();document.querySelector('.gridwrap')?.scrollIntoView({behavior:'smooth',block:'center'});
          toast('Выберите один свободный номерок');
        };
        fill(bonusBox,h('h4',null,'🎁 Мои бонусы'),
          card('🌤 Бесплатные разморозки',thaws.length,thaws.length?(data.until?
            button('Разморозить без штрафа',()=>spend(thaws[0],'Потратить одну бесплатную разморозку? Все накопленные номерки сохранятся.')):
            hint('При досрочной разморозке вы сохраните все номерки.')):null),
          card('🔄 Сбросы пропусков',resets.length,hint('Пропусков подряд — '+data.misses),
            resets.length&&data.misses?button('Обнулить пропуски',()=>spend(resets[0],'Использовать один бонус? Пропуски подряд изменятся с '+data.misses+' до 0.')):null),
          card('🚀 Ускорение отправки',rush.reduce((s,t)=>s+t.left,0)+' дн.',shipping),
          card('🔑 Автобронь',early,early?(data.paused&&data.earlyEnabled&&data.event?
            button('Выбрать номерок до старта',activate):hint(data.earlyEnabled?'Доступна на паузе до старта.':'Ранняя бронь временно отключена. Попытки сохранены.')):null),
          card('💖 Любимый номерок',data.wins.length,data.wins.length?button('Перейти к любимым номеркам',()=>favoritePanel.scrollIntoView({behavior:'smooth',block:'center'})):null),
          hint('Одна успешная бронь расходует одну попытку. Оплата отдельно.'),
          h('button',{class:'btn btn-soft btn-block',onclick:reloadBonuses},'Обновить бонусы'));
        if(privatePlayer.frozen&&freezeUI){
          freezeUI.hidden=!!(thaws.length&&data.until);
          freezeUI.style.display=freezeUI.hidden?'none':'';
        }
      }
      if(verified)reloadBonuses();
      const myGifts=Nomerok.sortedGifts(p.gifts||[]);
      const liveGifts=myGifts.filter(g=>g.category!=='CABINET');
      const cabinetGifts=myGifts.filter(g=>g.category==='CABINET');
      const pendingGifts=liveGifts.filter(g=>!g.received);
      const deliveredGifts=liveGifts.filter(g=>g.received);
      const giftLine=(g)=>h('div',{class:'bok-cab-gift-row'+(g.received?' gift-received':'')},
        h('span',{class:'bok-cab-gift-emoji','aria-hidden':'true'},g.received?'✅':'🎁'),
        h('div',{class:'bok-cab-gift-copy'},
          h('b',null,String(g.title||'Подарок')),
          h('span',{class:'bok-cab-gift-sub'},(g.event==='BOK Exchange'?
            '🔁 BOK Exchange · '+(g.wonAt||'дата не указана')+' · от мастерской':
            'Эфир №'+(g.event||'—'))+' · '+
            (g.received?('Получен '+Nomerok.giftDate(g.receivedAt)).trim():'Ожидает выдачи'))));
      const giftGroup=(title,items,expanded)=>h('details',{class:'bok-cab-gift-group',open:expanded},
        h('summary',null,title+' · '+items.length),
        ...items.slice(0,3).map(giftLine),
        items.length>3?h('details',{class:'bok-cab-gift-more'},
          h('summary',null,'Показать ещё '+(items.length-3)),
          ...items.slice(3).map(giftLine)):null);
      const gifts=h('section',{class:'bok-cab-panel bok-cab-gifts'},
        h('h4',null,'🎁 Подарки эфиров'),
        h('div',{class:'bok-cab-gift-counts'},
          h('span',null,'📦 Ожидают: '+pendingGifts.length),
          h('span',null,'✅ Получены: '+deliveredGifts.length)),
        liveGifts.length?
          h('div',null,giftGroup('📦 Ожидают выдачи',pendingGifts,true),
            giftGroup('✅ Получены',deliveredGifts,false)):
          h('p',{class:'hint'},'Подарков эфиров пока нет'),
        cabinetGifts.length?h('div',{class:'bok-club-cabinet-gifts'},h('h4',null,'🎡 Подарки кабинета'),
          giftGroup('📦 Ожидают выдачи',cabinetGifts.filter(g=>!g.received),true),
          giftGroup('✅ Получены',cabinetGifts.filter(g=>g.received),false)):null);
      const exchangeHost=h('section',{class:'bok-cab-panel bok-cab-exchange'});
      if(authenticated&&window.BokExchange){
        window.BokExchange.mount(exchangeHost,{api,players,actorUrl:p.url,getToken:()=>window.BokVK.ensureToken()});
      }
      fill(box,
        h('button',{class:'btn btn-ghost btn-sm bok-cab-change',onclick:()=>{
          if(identity && !confirm('Сменить пользователя? Вход VK ID на этом устройстве будет завершён.'))return;
          if(identity&&window.BokVK)window.BokVK.logout();
          if(api.clearPrivateCabinet)api.clearPrivateCabinet();
          S.lastKnownSpins=null;
          if(api.setQuietCabinet)api.setQuietCabinet(false);
          closeModal();openCabinet(null,!identity);
        }},'← Сменить пользователя'),
        h('div',{class:'cab-profile'},
          h('div',{class:'bok-cab-avatar'},avatar(p.name,p.photo,112)),
          h('div',{class:'bok-cab-profile-copy'},
            h('h3',{class:p.frozen?'frozen-name':''},p.name),
            h('p',{class:'meta bok-cab-auth-meta'},authenticated?
              (identity.restored?'VK ID · вход сохранён на устройстве':'VK ID · вход выполнен'):
              'Публичная карточка · без авторизации'))),
        stats,
        verified?myOrdersPanel(token):null,
        verified?cabinetOrders(privateData):null,
        h('a',{href:'play.html?v=6.7.96',class:'bok-play-entry'},
          h('span',{class:'bok-play-entry-gem','aria-hidden':'true'},'🔮'),
          h('span',{class:'bok-play-entry-info'},
            h('strong',null,'BOK PLAY · Выбрать игру'),
            h('small',null,'Новинка · Ёлка для Варежки · 4 игры')),
          h('span',{class:'bok-play-entry-arrow','aria-hidden':'true'},'→')),
        authenticated&&privatePlayer?friendBookingPanel(players,privatePlayer):null,
        p.frozen?h('p',{class:'msg bok-cab-freeze-note'},left===null?
          '❄ Бессрочная заморозка по старым правилам':
          '❄ До автоматической разморозки осталось '+left+' дн.'):null,
        verified&&exchangeMin>0&&exchangeBalance>=exchangeMin&&!privatePlayer.frozen?h('button',{class:'btn btn-primary btn-block',type:'button',onclick:bodyExchange},'Обменять баланс на тело или услуги'):null,
        verified?bonusBox:null,
        (authenticated&&freezeUI&&exchangeUI)?
          h('div',{class:'bok-cab-actions-row'},freezeUI,exchangeUI):
          (authenticated?freezeUI:null),(!authenticated||!freezeUI)?exchangeUI:null,
        authenticated?favoritePanel:null,depositUI,achBox,authenticated?wheelDetails:null,gifts,authenticated?exchangeHost:null,
        h('p',{class:'hint bok-cab-footer-note'},authenticated?
          'Действия с балансом подтверждены VK ID.':
          'Публичная карточка. Накопления и статус доступны для просмотра, но тестовый депозит, обмен и управление заморозкой требуют VK ID.'));
    };
    let searchSeq=0;
    const vkSlug=value=>{
      let x=String(value||'').trim().toLowerCase().split('\\').join('/').replace(/^@/,'');
      if(x.startsWith('https://'))x=x.slice(8);
      if(x.startsWith('http://'))x=x.slice(7);
      if(x.startsWith('www.'))x=x.slice(4);
      if(x.startsWith('m.vk.com/'))x=x.slice(2);
      if(x.startsWith('vk.com/')||x.startsWith('vk.ru/'))x=x.slice(x.indexOf('/')+1);
      return x.split('?')[0].split('/')[0];
    };
    const draw=()=>{
      const seq=++searchSeq,raw=q.value.trim(),t=vkSlug(raw);
      const arr=t.length>=2?window.BokPlayerSearch.filter(players,raw,20):[];
      fill(matches,arr.length?arr.map(p=>h('button',{class:'btn btn-soft btn-block',style:{marginTop:'6px'},onclick:()=>select(p)},p.name+' · 🎟 '+(p.bal==null?'—':p.bal))):h('p',{class:'hint'},t.length>=2?'Проверяем профиль…':'Начните вводить имя или ссылку ВК.'));
      if(arr.length||t.length<2)return;
      const looksVk=raw.includes('vk.')||raw.startsWith('@')||t.startsWith('id')||(/^[a-z0-9_.]{2,64}$/.test(t)&&!raw.includes(' '));
      if(!looksVk){fill(matches,h('p',{class:'hint'},'Участник не найден.'));return;}
      api.post('resolveCabinetVk',{vkUrl:raw}).then(r=>{
        if(seq!==searchSeq)return;
        if(!r||!r.ok){const msg=r&&r.error&&(r.error.message||r.error)||'';fill(matches,h('p',{class:'hint'},String(msg).includes('Неизвестное действие')?'Сервер не поддерживает поиск VK ID. Обновите развёртывание Apps Script.':msg||'Не удалось определить профиль ВК.'));return;}
        const id='id'+r.vkId,found=players.filter(p=>vkSlug(p.url||'')===id||(r.linkedUrl&&vkSlug(p.url||'')===vkSlug(r.linkedUrl)));
        fill(matches,found.length?found.map(p=>h('button',{class:'btn btn-soft btn-block',style:{marginTop:'6px'},onclick:()=>select(p)},p.name+' · 🎟 '+(p.bal==null?'—':p.bal))):h('div',{class:'msg'},
          h('b',null,'✅ Профиль ВК найден: '+(r.name||id)),
          h('p',{class:'hint'},'Участник ещё не бронировал номерки. Карточка с нулевым балансом создастся автоматически при первой успешной брони. Вход в чужой личный кабинет не требуется.'),
          h('button',{class:'btn btn-soft btn-block',onclick:()=>{closeModal();document.querySelector('.ticket.free,.ticket,.tnum')?.scrollIntoView({behavior:'smooth',block:'center'});}},'Выбрать номерки для бронирования')));
      }).catch(()=>{if(seq===searchSeq)fill(matches,h('p',{class:'hint'},'Ошибка проверки ВК'));});
    };
    const showSearch=(reset=false)=>{if(reset)q.value='';fill(box,h('p',{class:'lead'},'Публичные сведения. Вы можете просматривать карточки других участников.'),q,matches);draw();q.focus();};
    q.addEventListener('input',draw);
    const known=players.find(p=>verifiedSession&&verifiedSession.ok&&verifiedSession.player&&verifiedSession.player.url&&vkSlug(verifiedSession.player.url)===vkSlug(p.url))||players.find(p=>{
      const url=String(p.url||'').toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/^vk\.(?:com|ru)\//,'').replace(/\/$/,'');
      return identity&&url==='id'+identity.id;
    });
    const targetPlayer=target?players.find(p=>p.url===target||p.name===target):null;
    if(targetPlayer)select(targetPlayer);
    else if(verifiedSession?.verified&&verifiedSession.player)select(known&&known.url&&vkSlug(known.url)===vkSlug(verifiedSession.player.url||'')?known:verifiedSession.player);
    else if(known)select(known);
    else showSearch(false);


  }

  function renderPlayers() {
    const st = S.st;
    countChip.textContent = String(st.players.length);
    const waiting=st.players.filter(p=>p.unpaid?.length||p.claimed?.length);
    pendingPanel.hidden=!waiting.length;
    pendingTitle.textContent='Без подтверждения · '+waiting.length;
    const groups=[['pending','Ждут оплаты','unpaid'],['claimed','Оплата заявлена','claimed']];
    const sections=[];
    for(const [type,label,key] of groups){
      if(pendingFilter.value && pendingFilter.value!=='all' && pendingFilter.value!==type)continue;
      const people=waiting.filter(p=>p[key]?.length);
      if(!people.length)continue;
      sections.push(h('b',{style:{display:'block',margin:'8px 0'}},label+' · '+people.length),
        people.map(p=>h('div',{style:{display:'flex',gap:'8px',justifyContent:'space-between',padding:'6px 0',borderTop:'1px solid #efdcc9',overflowWrap:'anywhere'}},
          h('span',null,p.name),h('b',{style:{textAlign:'right',minWidth:'4em'}},'№ '+p[key].join(', ')))));
    }
    fill(pendingList,sections.length?sections:'Нет броней по этому фильтру');
    const q = norm(S.search.trim());
    const players = st.players.slice().sort((a, b) => norm(a.name) < norm(b.name) ? -1 : norm(a.name) > norm(b.name) ? 1 : 0)
      .filter((p) => !q || norm(p.name).indexOf(q) >= 0 || p.items.some((it) => String(it[0]) === q));
    if (!players.length) {
      fill(plistEl, h('div', { class: 'empty' }, st.players.length ? 'Никого не нашли' : 'Пока никто не забронировал. Станьте первым! ✨'));
      return;
    }
    const out = [];
    let letter = '';
    players.forEach((p) => {
      const l = norm(p.name).charAt(0).toUpperCase();
      if (l !== letter) { letter = l; out.push(h('div', { class: 'letter' }, l)); }
      out.push(h('button', { class: 'prow participant-row', type: 'button', onclick: () => openCabinet(p.url || p.name), title: 'Открыть кабинет участника' },
        avatar(p.name, gridQuality.isLite()?'':p.photo),
        h('div', { class: 'pname' }, h('b', null, p.name),
          h('div', { class: 'chips' }, p.items.map((it) => h('span', { class: 'chip' + (it[1] ? '' : ' pend') }, '№' + it[0])), marks(p)))));
    });
    fill(plistEl, ...out);
  }

  function renderAll() {
    renderHero(); renderBanner(); renderSteps(); renderMine(); renderGrid(); renderOverlay(); renderAction(); renderPlayers();
    boardSnapshot=boardKey(S.st);
  }

  function tickTimers() {
    document.querySelectorAll('[data-act]').forEach(tickTimer);
  }

  // ───── Действия ─────
  function toggle(n) {
    if (S.sel.has(n)) { S.sel.delete(n); }
    else {
      if (!canBook()) { toast(S.st.startAt?'До старта выберите бонус в личном кабинете':S.st.paused ? (S.st.pauseMessage || 'Технический перерыв') : 'Приём броней закрыт', 'bad'); return; }
      const allowed = S.st.limits.pending - myPendingCount();
      if (allowed <= 0) { toast('У вас уже есть неподтверждённые номерки — дождитесь подтверждения, тогда можно будет взять ещё.', 'bad', 6500); return; }
      const effectiveLimit=S.st.paused&&S.early?Math.min(1,allowed):allowed;
      if (S.sel.size >= effectiveLimit) { toast('Сейчас можно выбрать не больше ' + effectiveLimit + ' ' + (effectiveLimit === 1 ? 'номерка' : 'номерков') + '.', 'bad'); return; }
      S.sel.add(n);
    }
    renderGrid(); renderAction();
  }

  // Single in-flight refresh prevents a slow GAS response from stacking
  // multiple identical requests during the booking rush.
  let refreshFlight=null,mineFlight=null,startupFailures=0;
  let boardSnapshot='',mineSnapshot='';
  // Compare only rendered data. A skipped refresh while typing must still paint on blur.
  function boardKey(st){
    const {now,...state}=st;
    return JSON.stringify([state,S.early,gridQuality.isLite()]);
  }
  // Do not remount focused fields while mobile keyboards are open.
  const userEditingField=()=>{
    const el=document.activeElement;
    return !!(el&&app.contains(el)&&
      el.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select'));
  };
  // Do not let a slow /mine request block the public booking board or VK login.
  // Limit in-flight requests so mobile reconnects do not overload GAS.
  function refreshMineLater(){
    if(mineFlight)return mineFlight;
    mineFlight=api.mine(CLIENT).then(mine=>{
      if(mine&&mine.ok&&S.loaded){
        S.mine=mine.bookings||[];S.quiet=mine.quiet||null;
        const key=JSON.stringify([S.mine,S.quiet]);
        if(!userEditingField()&&key!==mineSnapshot){
          renderMine();renderAction();renderGrid();mineSnapshot=key;
        }
      }
    }).catch(()=>{}).finally(()=>{mineFlight=null;});
    return mineFlight;
  }
  async function refresh(showErr,background=false) {
    if(refreshFlight)return refreshFlight;
    refreshFlight=(async()=>{
      // Start with the only essential request. The identity widget and
      // tickets must not be held hostage by slower per-browser history.
      let st;
      try{st=await api.state();}catch(e){st={ok:false,error:{message:'Не удалось получить ответ от сервера'}};}
      if(st&&st.ok){
        startupFailures=0;
        S.st=st;
        if(S.early&&(!st.paused||String(st.event.number)!==String(S.early.event))){S.early=null;S.sel.clear();}
        if(api.setPausedCache)api.setPausedCache(st.paused);
        S.loaded=true;
        const key=boardKey(st);
        if(!background||boardSnapshot!==key){
          if(!background||!userEditingField())renderAll();
        }
        refreshMineLater();
        loadDraws();
      }else if(!S.loaded){
        startupFailures++;
        fill(app,h('section',{class:'card',style:{marginTop:'32px',textAlign:'center'}},
          h('h2',null,'Не удалось загрузить данные эфира'),
          h('p',{class:'lead'},(st&&st.error&&st.error.message)||'Сервер временно не отвечает.'),
          h('p',{class:'meta'},'Это задержка Google Apps Script, а не ошибка входа VK ID. Переподключение выполняется автоматически; историю бронирований не изменяем.'),
          h('button',{class:'btn btn-primary',type:'button',onclick:()=>{
            fill(app,h('div',{class:'card',style:{textAlign:'center'}},'Повторяем подключение…'));
            refresh(true);
          }},'Повторить подключение'),
          h('p',{class:'meta',style:{marginTop:'12px'}},'Можно оставить страницу открытой — данные обновятся, когда сервер ответит.'),
          h('a',{href:'play.html?v=6.7.96',style:{display:'inline-block',marginTop:'10px'}},'Открыть BOK PLAY')));
      }else if(showErr){
        toast('Ответ GAS задерживается. Текущие данные могут устареть; бронирование повторно проверяется сервером.','bad');
      }
    })().finally(()=>{refreshFlight=null;});
    return refreshFlight;
  }

  async function markPaid(b) {
    const r = await api.post('markPaid', { clientId: CLIENT, code: b.code });
    if (r.ok) toast('Спасибо! Организатор проверит оплату и подтвердит бронь.'); else toast(r.error.message, 'bad', 7000);
    closeModal(); refresh();
  }

  async function cancelBooking(b) {
    if (!window.confirm('Отменить бронь ' + b.code + '? Номерки освободятся.')) return;
    const r = await api.post('cancelMine', { clientId: CLIENT, code: b.code });
    if (!r.ok) toast(r.error.message, 'bad'); else toast('Бронь отменена');
    refresh();
  }

  function totalText(count) {
    const m = String(S.st.price || '').match(/(\d[\d\s]*)/);
    const unit = m ? parseInt(m[1].replace(/\s/g, ''), 10) : 0;
    if (!unit) return '';
    const cur = /₽|руб/i.test(S.st.price) ? ' ₽' : '';
    return 'К оплате: ' + (unit * count).toLocaleString('ru-RU') + cur + ' (' + count + ' × ' + unit + cur + ')';
  }

  function copyBtn(text, label) {
    return h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: async (e) => {
      const ok = await copyText(text);
      e.target.textContent = ok ? 'Скопировано ✓' : 'Не удалось';
      setTimeout(() => { e.target.textContent = label || 'Копировать'; }, 2500);
    } }, label || 'Копировать');
  }

  /** Блок оплаты: ссылка-кнопка и QR-код. */
  function payBlock(nums) {
    const info = S.st.info, url = safeUrl(info.payUrl);
    const out = [];
    if (url) {
      const qr = qrSvg(url, 168);
      const total = totalText(nums.length);
      out.push(h('div', { class: 'paybox' },
        h('div', { class: 'paybox-main' },
          h('b', null, '1. Оплатите'),
          total ? h('div', { class: 'meta' }, total) : null,
          h('a', { class: 'btn btn-primary', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Оплатить по ссылке'),
          qr ? h('div', { class: 'meta' }, 'или наведите камеру телефона на QR-код') : null),
        qr ? h('div', { class: 'qr' }, qr) : null));
    }
    // Оплата без комиссии: от N номерков. QR и ссылка выше остаются.
    const bulk = info.bulk, bulkUrl = bulk ? safeUrl(bulk.url) : '';
    if (bulk && bulkUrl && nums.length >= bulk.min) {
      out.push(h('div', { class: 'bulkbox' },
        bulk.text ? h('p', { class: 'bulk-text' }, '💸 ' + bulk.text) : null,
        h('a', { class: 'btn btn-soft bulk-btn', href: bulkUrl, target: '_blank', rel: 'noopener noreferrer' }, bulk.button || 'Запросить реквизиты')));
    }
    if (info.payment) out.push(h('div', { class: 'pre' }, info.payment));
    return out;
  }

  /** Блок комментария: номерки через запятую с копированием и ссылка на пост. */
  function commentBlock(nums) {
    const text = nums.join(', '), post = safeUrl(S.st.info.postUrl);
    return h('div', { class: 'cbox' },
      h('b', null, '2. Оставьте комментарий под постом'),
      h('p', { class: 'meta', style: { margin: '4px 0 10px' } }, 'Напишите номерки через запятую и прикрепите скриншот оплаты.'),
      h('div', { class: 'copyline' }, h('span', { class: 'copynums num' }, text), copyBtn(text, 'Копировать номерки')),
      post ? h('a', { class: 'btn btn-ghost btn-block', style: { marginTop: '10px' }, href: post, target: '_blank', rel: 'noopener noreferrer' }, 'Открыть пост для комментария')
        : h('p', { class: 'meta', style: { margin: '10px 0 0' } }, 'Пост для комментария укажет организатор.'));
  }

  function openHowToPay(b,transferOnly=false) {
    openModal([
      h('h3', null, 'Как подтвердить бронь'),
      h('p', { class: 'lead' }, 'Ваши номерки: ' + b.numbers.join(', ')),
      !transferOnly&&b.status==='ОЖИДАЕТ'?depositPaymentBox(b):null,
      payBlock(b.numbers), commentBlock(b.numbers),
      h('div', { class: 'cbox' }, h('b', null, '3. Нажмите кнопку'), h('p', { class: 'meta', style: { margin: '4px 0 0' } }, 'Организатор получит сигнал и проверит комментарий.')),
      b.status === 'ОЖИДАЕТ' ? h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '12px' }, onclick: () => markPaid(b) }, 'Я оставил(а) комментарий со скриншотом') : null
    ]);
  }

  async function openBooking() {
    const nums = Array.from(S.sel).sort((a, b) => a - b);
    if (!nums.length) return;
    if(S.st&&S.st.paused&&S.early&&S.early.active){
      if(nums.length!==1)return toast('Автобронь действует только на один номерок','bad');
      const early=S.early,url=early.url;
      const token=window.BokVK&&window.BokVK.ensureToken?await window.BokVK.ensureToken():'';
      if(!token)return toast('Сессия VK ID истекла. Откройте кабинет и обновите вход.','bad');
      if(!confirm('Использовать одно право ранней брони для номерка №'+nums[0]+'?'))return;
      api.post('book',{clientId:CLIENT,vkUrl:url,vkAccessToken:token,numbers:nums,earlyGrantId:early.grant,earlyEvent:early.event}).then(r=>{
        if(r&&r.ok){S.early=null;S.sel.clear();showSuccess(r);refresh();}
        else toast((r&&r.error&&r.error.message)||'Автобронь не выполнена','bad');
      }).catch(()=>toast('Сбой связи. Проверьте историю броней перед повтором','bad'));
      return;
    }
    const vkInput = h('input', {
      class: 'input', type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      placeholder: 'vk.com/id12345 или vk.com/ваш_ник', value: store('nomerok_vk') || ''
    });
    const nameInput = h('input', { class: 'input', type: 'text', autocomplete: 'name', maxlength: '40', placeholder: 'Как вас называть', value: store('nomerok_name') || '' });
    const nameField = h('div', { class: 'field hidden' }, h('label', null, 'Ваше имя'), nameInput,
      h('div', { class: 'hint' }, 'Определить имя по ссылке автоматически не получилось — введите его вручную. В списке будет только имя, без фото.'));
    const preview = h('div', { class: 'msg' });
    const errBox = h('div', { class: 'msg err', role: 'alert' });
    const submit = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, 'Забронировать ' + list(nums));
    let seq = 0, chosen = null;

    // Выбор из списка игроков (кто уже участвовал): поиск по имени
    const pickEl = h('div', null);
    const pickBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: togglePicker }, '👥 Я уже участвовал(а) — выбрать из списка');
    async function togglePicker() {
      if (pickEl.children.length) { fill(pickEl); return; }
      fill(pickEl, h('div', { class: 'hint' }, 'Загружаем список…'));
      const r = await api.players();
      if (!r.ok) { fill(pickEl, h('div', { class: 'msg err' }, (r.error && r.error.message) || 'Не удалось загрузить список')); return; }
      const q = h('input', { class: 'input', type: 'search', placeholder: 'Начните вводить имя', autocomplete: 'off' });
      const box = h('div', { class: 'blist', style: { maxHeight: '30vh' } });
      const draw = () => {
        const t = norm(q.value.trim());
        const rows = window.BokPlayerSearch.filter(r.players,q.value,60);
        fill(box, rows.length ? rows.map((x) => h('div', { class: 'prow', style: { cursor: 'pointer' }, onclick: () => choose(x) },
          avatar(x.name, x.photo, 32), h('div', { class: 'pname' }, h('b', null, x.name))))
          : h('div', { class: 'empty' }, r.players.length ? 'Никого не нашли — вставьте ссылку на профиль' : 'Список пока пуст — вставьте ссылку на профиль'));
      };
      q.addEventListener('input', draw);
      draw();
      fill(pickEl, q, box, h('div', { class: 'hint' }, 'Не нашли себя? Закройте список и вставьте ссылку на профиль ВК.'));
      q.focus();
    }
    function choose(x) {
      chosen = x; seq++;
      vkInput.value = '';
      errBox.textContent = '';
      nameField.classList.add('hidden');
      fill(pickEl);
      preview.className = 'msg';
      fill(preview, h('div', { class: 'profile-card' }, avatar(x.name, x.photo, 44),
        h('div', null, h('b', null, x.name), h('div', { class: 'meta' }, 'Выбрано из списка. Это не вы? Выберите другого или вставьте ссылку.'))));
    }

    async function resolve() {
      chosen = null;
      const v = vkInput.value.trim(), my = ++seq;
      errBox.textContent = '';
      fill(preview);
      if (!v) return;
      preview.className = 'msg'; preview.textContent = 'Проверяем профиль…';
      const r = await api.post('resolveVk', { clientId: CLIENT, vkUrl: v });
      if (my !== seq) return;           // ссылку уже изменили
      fill(preview);
      if (r.ok) {
        preview.className = 'msg';
        nameField.classList.add('hidden');
        fill(preview, h('div', { class: 'profile-card' }, avatar(r.display, r.photo, 44),
          h('div', null, h('b', null, r.display), h('div', { class: 'meta' }, 'Так вы будете в списке участников. Это не вы? Проверьте ссылку.'))));
      } else if (r.error.needName) {
        nameField.classList.remove('hidden');
      } else {
        preview.className = 'msg err'; preview.textContent = r.error.message;
      }
    }
    const suggestions=h('div',{class:'live-suggestions'});let directory=[];
    api.players().then(r=>{if(r.ok)directory=r.players||[];});
    const suggest=()=>{const t=norm(vkInput.value.trim());if(t.length<2){fill(suggestions);return;}
      const rows=window.BokPlayerSearch.filter(directory,vkInput.value,8);
      fill(suggestions,rows.map(p=>h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>{choose(p);fill(suggestions);}},avatar(p.name,p.photo,28),' ',p.name)));
    };
    vkInput.addEventListener('input',suggest);
    vkInput.addEventListener('change', resolve);
    vkInput.addEventListener('input', () => { chosen = null; });

    submit.addEventListener('click', async () => {
      errBox.textContent = '';
      if (!chosen && !vkInput.value.trim()) { errBox.textContent = 'Вставьте ссылку на ваш профиль ВКонтакте или выберите себя из списка'; vkInput.focus(); return; }
      submit.disabled = true; submit.textContent = 'Бронируем…';
      const r = await api.post('book', { clientId: CLIENT, vkUrl: chosen ? '' : vkInput.value.trim(), playerKey: chosen ? chosen.id : '', name: nameInput.value.trim(), numbers: nums });
      submit.disabled = false; submit.textContent = 'Забронировать ' + list(nums);
      if (r.ok) {
        if (!chosen) store('nomerok_vk', vkInput.value.trim());
        if (nameInput.value.trim()) store('nomerok_name', nameInput.value.trim());
        S.sel.clear();
        showSuccess(r);
        refresh();
        return;
      }
      const e = r.error;
      if (e.needName) { nameField.classList.remove('hidden'); nameInput.focus(); }
      errBox.textContent = e.message;
      if (e.code === 'TAKEN' || e.code === 'PAUSED' || e.code === 'CLOSED') refresh();
    });

    openModal([
      h('h3', null, 'Бронь номерков'),
      h('p', { class: 'lead' }, list(nums) + ' · ' + nums.length + ' шт. · ' + S.st.price + ' за номерок'),
      h('div', { class: 'field' },
        h('label', null, 'Ссылка на ваш профиль ВКонтакте'), vkInput, suggestions, h('div', { style: { margin: '8px 0' } }, pickBtn), pickEl,
        h('div', { class: 'hint' }, 'Нужна, чтобы мы вас узнали. В списке участников будут видны имя и фото из вашего профиля.'), preview),
      nameField, errBox, submit
    ]);
    if (vkInput.value) resolve(); else vkInput.focus();
  }

  function showSuccess(r) {
    const b = r.booking;
    const deadline = h('p', { style: { textAlign: 'center', margin: '0 0 12px' } }, timerNodes(b, r.quiet || S.quiet || S.st.quiet, off()));
    openModal([
      h('div', { style: { textAlign: 'center' } }, h('div', { class: 'big-ok' }, '✓'),
        h('h3', null, 'Подтвердите бронирование номерков'),
        h('p', { class: 'lead' }, 'Номерки закреплены за вами на время подтверждения.')),
      h('div', { class: 'codebox' }, h('div', null, h('div', { class: 'meta' }, 'Ваши номерки'), h('div', { class: 'code num' }, b.numbers.join(', '))),
        copyBtn(b.numbers.join(', '), 'Копировать')),
      deadline,
      b.status==='ОЖИДАЕТ'?depositPaymentBox(b):null,
      payBlock(b.numbers), commentBlock(b.numbers),
      h('div', { class: 'cbox' }, h('b', null, '3. Нажмите кнопку'), h('p', { class: 'meta', style: { margin: '4px 0 0' } }, 'Организатор получит сигнал и проверит комментарий.')),
      h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '12px' }, onclick: () => markPaid(b) }, 'Я оставил(а) комментарий со скриншотом'),
      h('button', { class: 'btn btn-ghost btn-block', style: { marginTop: '8px' }, onclick: closeModal }, 'Закрыть, сделаю позже')
    ]);
    tickTimers();
  }

  // ───── Адаптивное обновление бронирований ─────
  // Peak booking period: 8 seconds. As free numbers disappear, reduce
  // background traffic. When paused/closed: 45 seconds. No stale booking
  // decisions: each reservation still goes through the authoritative GAS lock.
  function pollDelay(){
    const st=S.st;
    if(!S.loaded)return Math.min(30000,5000*Math.pow(2,Math.min(startupFailures,2)));
    if(!st||!st.open||st.paused)return POLL_MAX_MS;
    const counts=st.counts||{},total=Number(counts.total)||0;
    const free=Number(counts.free);
    if(!total||!Number.isFinite(free))return POLL_PEAK_MS;
    const ratio=free/total;
    // While payment confirmations are still pending, released numbers can
    // reappear at any moment: keep peak polling even if free=0.
    if(st.overlay&&st.overlay.kind==='waiting')return POLL_PEAK_MS;
    if(ratio<=0)return 30000;
    if(ratio<=.10)return 20000;
    if(ratio<=.40)return 12000;
    return POLL_PEAK_MS;
  }
  let refreshTimer=null,visibilityRefreshAt=0;
  const scheduleRefresh=()=>{
    if(refreshTimer!==null)clearTimeout(refreshTimer);
    if(document.hidden)return;
    const jitter=Math.floor(Math.random()*900); // spread concurrent browsers
    refreshTimer=setTimeout(async()=>{
      refreshTimer=null;
      if(document.hidden)return;
      await refresh(false,true);
      scheduleRefresh();
    },Math.min(Math.max(POLL_MIN_MS,pollDelay())+jitter,S.st?.startAt?Math.max(1500,S.st.startAt-nowMs()+150+jitter):Infinity));
  };
  refresh().finally(scheduleRefresh);
  setInterval(()=>{if(!document.hidden)tickTimers();},1000);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      if(refreshTimer!==null)clearTimeout(refreshTimer);
      refreshTimer=null;
      return;
    }
    const now=Date.now();
    if(now-visibilityRefreshAt>3000){
      visibilityRefreshAt=now;
      refresh(false,true).finally(scheduleRefresh);
    }else scheduleRefresh();
    tickTimers();
  });
})();
