/* Номерок — админка. Работает с телефона. */
(function () {
  'use strict';
  const { h, fill, api, avatar, nowMs, tzName, fmtDT, fmtLeft, fmtMin, timerNodes, tickTimer, clientId, store, copyText, toast, beep, unlockAudio, DEMO, gridQuality, bookingGridStyle } = Nomerok;

  const POLL_MS = 10000;
  const root = document.getElementById('app');
  const A = {
    pw: '', st: null, tab: 'queue', filter: 'attention', q: '', sel: new Set(), unlock: new Map(),
    players: null, rules: null, pq: '', known: null, draft: {}, sound: store('nomerok_sound') !== '0', poll: null,
    depositBalances: null, depositFetchedAt: 0, depositFlight: null,
    gridHighlight: null, gridFacesUntil: 0, gridFacesTimer: null
  };
  const EXPECTED_VERSION = 6;
  const NEEDS_CHECK = ['ОПЛАТА ЗАЯВЛЕНА', 'ОЖИДАЕТ'];
  const STATUS = {
    'ОЖИДАЕТ': ['s-wait', 'Ожидает'],
    'ОПЛАТА ЗАЯВЛЕНА': ['s-paid', 'Оплата заявлена'],
    'ПОДТВЕРЖДЕНА': ['s-ok', 'Подтверждена'],
    'ИСТЕКЛА': ['s-off', 'Истекла'],
    'ОТМЕНЕНА': ['s-off', 'Отменена']
  };

  const off = () => (A.st ? A.st.tzOffsetMin : 180);
  const tz = () => tzName(off());
  const list = (nums) => '№' + nums.join(', №');
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');

  // ───── Запросы ─────
  async function act(action, extra, okText) {
    const r = await api.post(action, Object.assign({ password: A.pw }, extra));
    if (!r.ok) {
      if (r.error.code === 'AUTH') { logout(); }
      toast(r.error.message, 'bad', 7000);
      return null;
    }
    if (r.tickets) { setState(r); }
    if (okText) toast(okText);
    return r;
  }

  function setState(st) {
    detectNew(st);
    if(A.st?.event?.number!==st.event?.number){ A.sel.clear(); A.unlock.clear(); }
    const previous=A.st;
    A.st = st;
    const headerKey=x=>JSON.stringify([x.event.number,x.startAt,x.paused,x.version,x.warnings,
      x.bookings.filter(b=>NEEDS_CHECK.includes(b.status)).length]);
    if(!previous||headerKey(previous)!==headerKey(st))renderTop();
    // Polling must never unmount a field while the user is entering text.
    // It is especially disruptive on iPhone: the caret jumps and the keyboard
    // dismisses. The next poll after editing ends refreshes the screen.
    if (!adminInputInProgress() && A.tab !== 'settings' && A.tab !== 'players' &&
        A.tab !== 'winner' && A.tab !== 'workload' && A.tab !== 'congrats' && A.tab !== 'orders' && A.tab !== 'games' && A.tab !== 'gifts' &&
        A.tab !== 'deposits' && A.tab !== 'achievements') {
      // Do not recreate hundreds of identical grid buttons on every server tick.
      const snapshot=A.tab==='grid'?JSON.stringify([st.event,st.tickets,st.paused,st.startAt,st.open,st.counts,st.bookings,A.gridHighlight,[...A.sel],[...A.unlock],gridQuality.isLite()]):'';
      if(!snapshot||paintedGrid!==snapshot)renderTab();
      paintedGrid=snapshot;
    }
    const n = st.bookings.filter((b) => NEEDS_CHECK.indexOf(b.status) >= 0).length;
    document.title = (n ? '(' + n + ') ' : '') + 'Номерок — админка';
  }

  /** Сравнивает с прошлым состоянием: новые брони и заявленная оплата → всплывашка и звук. */
  function detectNew(st) {
    const cur = {};
    st.bookings.forEach((b) => { cur[b.code] = b.status; });
    if (A.known) {
      st.bookings.forEach((b) => {
        const prev = A.known[b.code];
        if (prev === undefined && b.source !== 'админ') alertNew('🆕 Новая бронь ' + b.code + ': ' + b.name + ' — ' + list(b.numbers));
        else if (prev !== undefined && prev !== 'ОПЛАТА ЗАЯВЛЕНА' && b.status === 'ОПЛАТА ЗАЯВЛЕНА') alertNew('💰 Оплата заявлена ' + b.code + ': ' + b.name + ' — ' + list(b.numbers));
      });
    }
    A.known = cur;
  }
  function alertNew(text) {
    toast(text, null, 12000);
    if (A.sound) beep();
    if (navigator.vibrate) { try { navigator.vibrate([120, 60, 120]); } catch (e) { /* ignore */ } }
  }

  // ───── Вход ─────
  function savedPw() { return store('nomerok_admin_pw') || ''; }
  function logout() {
    paintedGrid='';
    A.debits=null; A.depositFetchedAt=0; A.depositBalances=null;
    A.pw = ''; A.known = null; A.st = null;
    store('nomerok_admin_pw', null);
    try { sessionStorage.removeItem('nomerok_admin_pw'); } catch (e) { /* ignore */ }
    clearTimeout(A.poll);
    clearTimeout(A.gridFacesTimer);
    A.gridFacesTimer=null;A.gridFacesUntil=0;A.gridHighlight=null;
    A.poll=null;
    renderLogin();
  }

  function renderLogin(msg) {
    const pw = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: 'Пароль админа' });
    const remember = h('input', { type: 'checkbox', checked: true });
    const err = h('div', { class: 'msg err' }, msg || '');
    const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Войти');
    const form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      unlockAudio();
      btn.disabled = true; btn.textContent = 'Проверяем…'; err.textContent = '';
      const ok = await tryLogin(pw.value, remember.checked);
      btn.disabled = false; btn.textContent = 'Войти';
      if (!ok) { err.textContent = 'Неверный пароль или нет связи с сервером'; pw.select(); }
    } },
      h('h2', null, '🎙 Номерок · Админка'), h('p', { class: 'lead' }, 'Введите пароль, заданный в свойствах скрипта.'),
      h('div', { class: 'field' }, pw), h('label', { class: 'sw', style: { marginBottom: '14px' } }, remember, 'Запомнить на этом устройстве'), btn, err);
    fill(root, h('div', { class: 'login' }, form,
      h('p', { style: { textAlign: 'center', marginTop: '16px' } }, h('a', { href: 'index.html', style: { color: 'var(--accent-2)', fontWeight: '700' } }, '← К бронированию'))));
    pw.focus();
  }

  async function tryLogin(password, remember) {
    const r = await api.post('adminState', { password });
    if (!r.ok) return false;
    A.pw = password;
    if (remember) store('nomerok_admin_pw', password);
    else { try { sessionStorage.setItem('nomerok_admin_pw', password); } catch (e) { /* ignore */ } }
    A.known = null;
    buildShell();
    setState(r);
    renderTab();
    clearTimeout(A.poll);
    scheduleAdminPoll();
    return true;
  }

  // No stacked adminState requests during slow GAS executions.
  // Keep 10s in an active booking period; reduce background work when closed.
  let adminPollFlight=null,paintedGrid='';
  function adminPollDelay(){
    const st=A.st;
    if(st&&st.paused)return 30000;
    if(st&&st.open===false)return 30000;
    return POLL_MS;
  }
  function scheduleAdminPoll(){
    clearTimeout(A.poll);
    if(!A.pw||document.hidden)return;
    A.poll=setTimeout(async()=>{
      A.poll=null;
      await pollOnce();
      if(A.pw)scheduleAdminPoll();
    },adminPollDelay()+Math.floor(Math.random()*800));
  }
  async function pollOnce() {
    if(!A.pw||adminPollFlight)return adminPollFlight;
    adminPollFlight=(async()=>{
      const r = await api.post('adminState', { password: A.pw });
      if (r.ok&&A.pw)setState(r);
      else if (r.error && r.error.code === 'AUTH') logout();
    })().finally(()=>{adminPollFlight=null;});
    return adminPollFlight;
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearTimeout(A.poll);A.poll=null;return;}
    if(!A.pw)return;
    pollOnce().finally(()=>{if(A.pw)scheduleAdminPoll();});
  });

  // ───── Каркас ─────
  let topEl, pauseEl, warnEl, contentEl;
  function adminInputInProgress(){
    const el=document.activeElement;
    return !!(el&&contentEl&&contentEl.contains(el)&&
      el.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select'));
  }
  function buildShell() {
    topEl = h('div', { class: 'adm-top' });
    pauseEl = h('div');
    warnEl = h('div', { class: 'adm-warn' });
    contentEl = h('main', { class: 'adm-wrap' });
    fill(root, topEl, pauseEl, warnEl, contentEl);
    if (DEMO) document.getElementById('demo').replaceChildren(h('div', { class: 'demo-flag' }, 'Демо-режим: данные не сохраняются. Пароль: demo.'));
  }

  function renderTop() {
    const st = A.st;
    const attention = st.bookings.filter((b) => NEEDS_CHECK.indexOf(b.status) >= 0).length;
    const oldTabs=topEl.querySelector?.('.tabs');
    const tab = (id, label, badge) => h('button', { class: 'tab' + (A.tab === id ? ' on' : ''), onclick: () => { A.tab = id; renderTop(); renderTab(); } },
      label, badge ? h('span', { class: 'badge' }, badge) : null);
    fill(topEl,
      h('a', { class: 'tab', href: 'index.html', title: 'Страница бронирования для участников' }, '← К бронированию'),
      h('span', { class: 'brand' }, 'Эфир №' + st.event.number + (st.startAt?' · Старт '+fmtDT(st.startAt,180)+' МСК':'')),
      h('div', { class: 'tabs' }, tab('queue', 'Брони', attention || ''), tab('grid', 'Сетка'), tab('players', 'Игроки'), tab('gifts', '🎁 Подарки'), tab('deposits', '💳 Балансы'), tab('achievements', '🏆 Ачивки'), tab('winner', 'Реестр'), tab('orders','📦 Заказы'), tab('workload','Загрузка'), tab('congrats','🎉 Поздравление'), tab('games','🏅 Игры'), tab('settings', 'Настройки')),
      h('span', { class: 'grow' }),
      st.startAt?null:h('button', { class: 'tab', title: 'Заморозить / возобновить бронирование', onclick: () => setPause(!st.paused) }, st.paused ? '▶ Возобновить' : '⏸ Перерыв'),
      h('button', { class: 'tab', title: 'Звуковой сигнал', onclick: toggleSound }, A.sound ? '🔔 Звук' : '🔕 Звук'),
      h('button', {class:'tab bok-grid-mode-top', type:'button',onclick:()=>{gridQuality.set(gridQuality.isLite()?'premium':'lite');stopGridFaces(false);renderTop();if(A.tab==='grid')renderTab();}},gridQuality.isLite()?'◈ Упрощённый':'✦ Премиум'),
      h('button', { class: 'tab', onclick: logout }, 'Выйти'));
    const tabs=topEl.querySelector?.('.tabs');
    if(tabs){
      tabs.scrollLeft=oldTabs?.scrollLeft||0;
      if(!oldTabs||oldTabs.querySelector('.on')?.textContent!==tabs.querySelector('.on')?.textContent){
        const active=tabs.querySelector('.on');
        if(active)tabs.scrollLeft+=active.getBoundingClientRect().left-tabs.getBoundingClientRect().left-(tabs.clientWidth-active.offsetWidth)/2;
      }
    }
    const warns = (st.warnings || []).slice();
    if (st.version !== EXPECTED_VERSION) warns.unshift('Версия сервера (Apps Script) ' + (st.version || 'старая') + ', а сайт рассчитан на ' + EXPECTED_VERSION + '. Вставьте свежие Code.gs, TimeLogic.gs и Players.gs, запустите init и создайте НОВУЮ версию развёртывания — иначе часть функций работает неверно.');
    fill(warnEl, warns.length
      ? h('div', { class: 'banner warn', style: { margin: '12px 14px 0', flexDirection: 'column', gap: '6px' }, role: 'alert' },
        h('b', null, '⚠ Проверьте настройки'), warns.map((w) => h('div', null, w)))
      : null);
    fill(pauseEl, st.startAt?h('div',{class:'pause-on'},'До старта доступны автобронь и любимые номерки. Таймеры оплаты на паузе.'):st.paused
      ? h('div', { class: 'pause-on' }, '⏸ Бронирование заморожено, таймеры стоят. ',
        h('button', { class: 'btn btn-sm btn-primary', style: { marginLeft: '8px' }, onclick: () => setPause(false) }, 'Возобновить'))
      : null);
  }

  function toggleSound() {
    A.sound = !A.sound;
    store('nomerok_sound', A.sound ? '1' : '0');
    unlockAudio();
    if (A.sound) beep();
    renderTop();
  }

  async function setPause(on) {
    if (on && !window.confirm('Заморозить бронирование? Новые брони закроются, таймеры остановятся.')) return;
    await act('adminSettings', { updates: { paused: on ? 'ДА' : 'НЕТ' } }, on ? 'Бронирование заморожено' : 'Бронирование возобновлено');
  }

  function renderTab() {
    if (!A.st) return;
    if (A.tab === 'queue') {
      fill(contentEl, queueView());
      // Only one background admin query; avoid re-fetching on each booking poll.
      if(!A.depositFlight && Date.now()-A.depositFetchedAt>60000){
        A.depositFetchedAt=Date.now();
        A.depositFlight=act('adminDepositList').then(r=>{
          if(r){
            A.debits=new Map();
            for(const player of r.players||[])for(const op of player.history||[]){
              if(op.type!=='СПИСАНИЕ'||!op.booking||!(Number(op.amount)<0))continue;
              const key=JSON.stringify([String(op.event),String(op.booking)]);
              if(!A.debits.has(key))A.debits.set(key,-Number(op.amount));
            }
            A.depositBalances=new Map((r.players||[]).filter(p=>Number(p.balance)>0)
              .map(p=>[String(p.key),Number(p.balance)]));
            // Async deposit refresh must not steal focus from a search or
            // other input currently being edited in the queue.
            if(A.tab==='queue'&&A.st&&!adminInputInProgress())fill(contentEl,queueView());
          }
        }).finally(()=>{A.depositFlight=null;});
      }
    }
    else if (A.tab === 'grid') fill(contentEl, gridView());
    else if (A.tab === 'players') fill(contentEl, playersView());
    else if (A.tab === 'orders') fill(contentEl,winnerRegistry(true));
    else if (A.tab === 'games') fill(contentEl,gameHistory(),bokPlayAdminPanel());
    else if (A.tab === 'winner'||A.tab==='workload') fill(contentEl, winnerRegistry());
    else if (A.tab==='congrats') fill(contentEl,winnerView());
    else if (A.tab === 'gifts') fill(contentEl, giftsView());
    else if (A.tab === 'deposits') fill(contentEl, depositsView());
    else if (A.tab === 'achievements') achievementsView().catch(e=>{
      console.error('BOK achievements render error',e);
      fill(contentEl,h('section',{class:'card'},
        h('h2',null,'🏆 Ачивки и барабан BOK'),
        h('p',{class:'msg err'},'Ошибка загрузки раздела. '+(e&&e.message||'Обновите страницу.')),
        h('button',{class:'btn btn-soft',onclick:renderTab},'Повторить')));
    });
    else fill(contentEl, settingsView());
    tickTimers();
  }

  function tickTimers() {
    document.querySelectorAll('[data-act]').forEach(tickTimer);
  }

  // Единый идентификатор: ищем по локальной базе, а VK-ник разрешаем через GAS.
  // В операции передаётся только внутренний ключ существующей карточки.
  // Существующие ключи (включая исторические) не меняем: к ним привязаны балансы.
  async function adminFindPlayerByQuery(raw) {
    const query=String(raw||'').trim();
    if(!query){toast('Укажите участника','bad');return null;}
    if(!A.players){
      const data=await act('adminPlayers');if(!data)return null;
      A.players=data.players||[];A.rules=data.rules;
    }
    const slug=window.BokPlayerSearch.slug(query);
    const normalized=window.BokPlayerSearch.normalize(query);
    const exact=A.players.filter(p=>String(p.key)===query ||
      (p.url&&window.BokPlayerSearch.slug(p.url)===slug) ||
      window.BokPlayerSearch.normalize(p.name)===normalized);
    if(exact.length===1)return exact[0];
    if(exact.length>1){toast('Есть несколько карточек с этим именем. Выберите конкретную из подсказок.','bad');return null;}
    // Единый серверный обработчик сопоставляет VK ID также со старыми привязками.
    const remote=await api.post('adminPlayerResolve',{password:A.pw,query});
    if(remote&&remote.ok){
      if(!remote.exists){toast('VK ID '+remote.vkId+' определён, но карточки нет. Добавьте игрока через раздел «Игроки».','bad');return null;}
      const candidate=A.players.find(p=>String(p.key)===String(remote.key));
      if(candidate)return candidate;
      // Данные админки могли устареть после новой регистрации.
      const refreshed=await act('adminPlayers');
      if(refreshed){A.players=refreshed.players||[];A.rules=refreshed.rules;}
      const match=(A.players||[]).find(p=>String(p.key)===String(remote.key));
      if(match)return match;
      toast('Участник найден сервером, но список не обновился. Перезагрузите админку.','bad');return null;
    }
    // Совместимость до установки нового GAS.
    if(remote&&remote.error&&remote.error.code!=='BAD_ACTION'){
      toast(remote.error.message||'Не удалось найти игрока','bad');return null;
    }
    const matches=window.BokPlayerSearch.filter(A.players,query,30);
    if(matches.length===1)return matches[0];
    toast(matches.length?'Найдено несколько игроков. Выберите из подсказок.':'Новый обработчик поиска ещё не опубликован в GAS.','bad');
    return null;
  }

  function adminPlayerLookup(placeholder,order=false) {
    const input=h('input',{class:'input',type:'search',placeholder:placeholder||'Имя, @ник, VK ссылка или ID',autocomplete:'off'});
    const suggestions=h('div',{class:'live-suggestions'});
    const selected=h('div',{class:'hint'});
    let chosen=null, seq=0, debounce=null;
    const pick=p=>{
      chosen=p;
      const slug=window.BokPlayerSearch.slug(p.url);
      const id=p.vkId||(/^id\d+$/.test(slug)?slug.slice(2):(/^\d+$/.test(String(p.key))?p.key:''));
      input.value=p.name+(id?' · VK ID '+id:' · ключ '+p.key);
      selected.textContent='✅ Выбран: '+p.name+' · ключ карточки: '+p.key;
      fill(suggestions);
    };
    const draw=async()=>{
      const ownSeq=++seq,raw=input.value.trim();
      chosen=null;selected.textContent='';
      if(raw.length<2){fill(suggestions);return;}
      if(!A.players){
        const res=await act('adminPlayers');if(ownSeq!==seq)return;
        if(!res)return;
        A.players=res.players||[];A.rules=res.rules;
      }
      const hits=window.BokPlayerSearch.filter(A.players,raw,10);
      fill(suggestions,...hits.map(p=>h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>pick(p)},
        p.name+' · '+(p.url||('ключ '+p.key)))));
      if(!hits.length&&(/^(?:@|https?:\/\/|(?:www\.)?(?:m\.)?vk\.(?:com|ru)\/|id\d+$|\d{3,15}$)/i.test(raw) || /^[a-z][a-z0-9_.]{2,63}$/i.test(raw))){
        clearTimeout(debounce);
        debounce=setTimeout(async()=>{
          const url=/^\d{3,15}$/.test(raw)?'id'+raw:raw;
          const r=await api.post(order?'adminOrderProfile':'adminPlayerResolve',{password:A.pw,query:raw,orderVk:raw});
          if(ownSeq!==seq||chosen)return;
          if(r&&r.ok){
            if(order){
              fill(suggestions,h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>pick({...r,orderVk:raw})},r.name+' · VK ID '+r.vkId+(r.exists?'':' · Создать при сохранении')));
              return;
            }
            const id=String(r.vkId||'');
            const p=A.players.find(x=>String(x.key)===String(r.key));
            fill(suggestions,p?
              h('button',{type:'button',class:'btn btn-soft btn-block',onclick:()=>pick(p)},p.name+(id?' · VK ID '+id:'')):
              h('p',{class:'hint'},r.exists?'Карточка найдена, обновите список игроков.':'VK ID '+id+' найден, но карточки в базе нет. Добавьте игрока в разделе «Игроки».'));
          }else if(r&&r.error&&r.error.code!=='BAD_ACTION'){
            fill(suggestions,h('p',{class:'hint'},r.error.message||'Не удалось проверить VK-профиль'));
          }
        },400);
      }
    };
    input.addEventListener('input',draw);
    return {input,container:h('div',null,input,selected,suggestions),
      async get(){
        if(chosen)return chosen;
        const raw=input.value.replace(/\s+·\s+VK ID\s+\d+$/,'').trim();
        if(order&&/^(?:@|https?:\/\/|(?:www\.)?(?:m\.)?vk\.(?:com|ru)\/|id\d+$|\d+$|[a-z][a-z0-9_.]{2,63}$)/i.test(raw)){
          const r=await act('adminOrderProfile',{orderVk:raw});
          return r?{...r,orderVk:raw}:null;
        }
        return await adminFindPlayerByQuery(raw);
      }};
  }


  // Список и пакетная корректировка доступных вращений BOK.
  async function openSpinBatchManager() {
    const host=h('div',null,h('h3',null,'👥 Вращения участников'),
      h('p',{class:'hint'},'Загружаем балансы из журнала «BOK Вращения»…'));
    openModal([host]);
    const roster=await act('adminSpinRoster');
    if(!host.isConnected)return;
    if(!roster){fill(host,h('h3',null,'👥 Вращения участников'),
      h('p',{class:'msg err'},'Не удалось получить список. Проверьте развёртывание GAS.'),
      h('button',{class:'btn btn-soft',onclick:openSpinBatchManager},'Повторить'));return;}
    const players=(roster.players||[]).slice();
    const chosen=new Set();
    const search=h('input',{class:'input',type:'search',placeholder:'Имя, @ник, ссылка VK или ID',autocomplete:'off'});
    const onlyPositive=h('input',{type:'checkbox'});
    const positiveLabel=h('label',{class:'sw'},onlyPositive,' Только с вращениями');
    const summary=h('div',{class:'hint'});
    const rosterList=h('div',{class:'blist',style:{maxHeight:'38vh',overflowY:'auto'}});
    const amount=h('input',{class:'input',type:'number',min:'1',max:'100',step:'1',value:'1'});
    const reason=h('input',{class:'input',type:'text',maxLength:'100',placeholder:'Причина (например: бонус за эфир)'});
    const addBtn=h('button',{type:'button',class:'btn btn-primary'},'＋ Начислить выбранным');
    const resetBtn=h('button',{type:'button',class:'btn btn-soft'},'Обнулить выбранным');
    const footer=h('p',{class:'hint'},'Сброс обнуляет только доступные вращения. История начислений и выигрышей сохраняется.');
    const filtered=()=>{
      const raw=search.value.trim();
      const found=raw?window.BokPlayerSearch.filter(players,raw,players.length||1):players.slice();
      return found.filter(p=>!onlyPositive.checked||Number(p.spins)>0);
    };
    const draw=()=>{
      const visible=filtered();
      summary.textContent='Всего: '+players.length+' · с вращениями: '+roster.positive+
        ' · доступно всего: '+roster.totalSpins+' · выбрано: '+chosen.size;
      fill(rosterList,...(visible.length?visible.map(p=>{
        const check=h('input',{type:'checkbox',checked:chosen.has(String(p.key))});
        check.addEventListener('change',()=>{check.checked?chosen.add(String(p.key)):chosen.delete(String(p.key));draw();});
        return h('label',{class:'prow',style:{display:'flex',alignItems:'center',gap:'10px',cursor:'pointer',padding:'10px 6px'}},
          check,avatar(p.name,null,31),
          h('span',{style:{flex:'1',minWidth:'0'}},h('b',null,p.name),
            h('div',{class:'meta'},p.url||('Ключ '+p.key))),
          h('b',{class:'bal',style:{whiteSpace:'nowrap'}},'🎡 '+p.spins));
      }):[h('p',{class:'hint'},'Участники не найдены')]));
    };
    async function runBatch(mode){
      const keys=[...chosen].sort();
      if(!keys.length){toast('Отметьте хотя бы одного участника','bad');return;}
      if(keys.length>500){toast('За раз можно выбрать не более 500 участников','bad');return;}
      const n=mode==='add'?Number(amount.value):0;
      if(mode==='add'&&(!Number.isInteger(n)||n<1||n>100)){
        toast('Укажите от 1 до 100 вращений на участника','bad');return;
      }
      addBtn.disabled=true;resetBtn.disabled=true;
      try{
        const body={mode:mode,keys:keys,amount:n,reason:reason.value.trim()};
        const preview=await act('adminSpinBatch',Object.assign({},body,{dryRun:true}));
        if(!preview)return;
        const changeCount=Number(preview.changed)||0;
        if(!changeCount){toast('Нет изменений: у выбранных участников баланс уже 0');return;}
        const total=preview.changes.reduce((sum,x)=>sum+Number(x.delta||0),0);
        const prompt=mode==='add'
          ?'Начислить '+n+' вращений каждому из '+keys.length+' участников? Итого +'+total+' вращений.'
          :'ОБНУЛИТЬ доступные вращения у '+keys.length+' участников? Будет списано '+(-total)+' вращений. История сохранится.';
        if(!window.confirm(prompt+'\n\nОперация будет записана в журнал.'))return;
        // Preserve the same requestId after uncertain network failures.
        const pendingKey='bok-spin-batch-pending-v1';
        const signature=JSON.stringify({mode:mode,amount:n,keys:keys});
        let pending=null;
        try{pending=JSON.parse(localStorage.getItem(pendingKey)||'null');}catch(_e){}
        const requestId=pending&&pending.signature===signature?pending.requestId:
          (window.crypto&&window.crypto.randomUUID?window.crypto.randomUUID():
            String(Date.now())+'_'+Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2));
        try{localStorage.setItem(pendingKey,JSON.stringify({signature:signature,requestId:requestId}));}catch(_e){}
        const applied=await act('adminSpinBatch',Object.assign({},body,{requestId:requestId}));
        if(!applied){toast('Если связь прервалась, повторите те же параметры — двойного начисления не будет.','bad');return;}
        try{localStorage.removeItem(pendingKey);}catch(_e){}
        toast('Готово: обработано '+applied.selected+', изменено '+applied.changed+
          ', повторных записей: '+applied.replayed);
        const refreshed=await act('adminSpinRoster');
        if(refreshed){
          const balances=new Map((refreshed.players||[]).map(p=>[String(p.key),Number(p.spins)]));
          players.forEach(p=>{if(balances.has(String(p.key)))p.spins=balances.get(String(p.key));});
          roster.positive=refreshed.positive;roster.totalSpins=refreshed.totalSpins;
        }
        chosen.clear();draw();
      }finally{addBtn.disabled=false;resetBtn.disabled=false;}
    }
    search.addEventListener('input',draw);
    onlyPositive.addEventListener('change',draw);
    addBtn.addEventListener('click',()=>runBatch('add').catch(e=>{console.error(e);toast('Ошибка пакетного начисления','bad');addBtn.disabled=false;resetBtn.disabled=false;}));
    resetBtn.addEventListener('click',()=>runBatch('reset').catch(e=>{console.error(e);toast('Ошибка пакетного сброса','bad');addBtn.disabled=false;resetBtn.disabled=false;}));
    const selectButtons=h('div',{style:{display:'flex',flexWrap:'wrap',gap:'6px'}},
      h('button',{type:'button',class:'btn btn-soft btn-sm',onclick:()=>{filtered().forEach(p=>chosen.add(String(p.key)));draw();}},'Выбрать найденных'),
      h('button',{type:'button',class:'btn btn-soft btn-sm',onclick:()=>{players.forEach(p=>chosen.add(String(p.key)));draw();}},'Выбрать всех'),
      h('button',{type:'button',class:'btn btn-ghost btn-sm',onclick:()=>{chosen.clear();draw();}},'Снять выделение'));
    fill(host,h('h3',null,'👥 Участники и доступные вращения'),
      h('p',{class:'hint'},'Выбирайте участников для пакетного начисления или сброса. Список основан на журнале вращений.'),
      search,positiveLabel,summary,selectButtons,rosterList,
      h('p',{class:'hint'},'Количество вращений каждому участнику'),amount,reason,
      h('div',{style:{display:'flex',gap:'8px',flexWrap:'wrap'}},addBtn,resetBtn),footer);
    draw();
    search.focus();
  }

  // ───── Достижения и барабан ─────
  // BOK 6.7.20: client-only viewing of the last 300 prize wins.
  // Filtering/sorting never modifies Google Sheets or participant balances.
  function bokWinJournal(wins,playerNames,onIssued){
    const rows=Array.isArray(wins)?wins.slice():[];
    const state={search:'',status:'all',prize:'all',sort:'recent',issuedDay:'',hideIssued:false,page:0,pageSize:25};
    const chosen=new Set();
    let saving=false;
    const idOf=w=>String(w.id||'');
    const pending=w=>String(w.status||'').toUpperCase()==='ОЖИДАЕТ';
    const nameOf=w=>String(playerNames.get(String(w.key))||('VK ID '+w.key));
    const statusOf=w=>String(w.status||'Не указан');
    const isIssued=w=>statusOf(w).toUpperCase()==='ВЫДАН';
    const dateOf=w=>{
      const value=w.date||w.createdAt||w.ts||w.time||'';
      if(!value)return '';
      if(typeof value==='number'){
        const d=new Date(value<1e12?value*1000:value);
        return Number.isNaN(d.getTime())?'':d.toLocaleString('ru-RU');
      }
      return String(value);
    };
    const issueMs=w=>{const v=w.issuedAt;if(!v)return NaN;return typeof v==='number'?(v<1e12?v*1000:v):Date.parse(v);};
    const mskDay=ms=>Number.isFinite(ms)?new Date(ms+10800000).toISOString().slice(0,10):'';
    const issueLabel=w=>Number.isFinite(issueMs(w))?new Date(issueMs(w)).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}):'не записана';
    const today=()=>mskDay(Date.now());
    const search=h('input',{class:'input',type:'search',placeholder:'Участник, VK ID, приз, номер записи…',
      'aria-label':'Поиск по журналу',oninput:e=>{state.search=norm(e.target.value.trim());state.page=0;chosen.clear();draw();}});
    const statusOptions=[...new Set(['ВЫДАН','ОЖИДАЕТ',...rows.map(statusOf)])].sort((a,b)=>a.localeCompare(b,'ru'));
    const status=h('select',{class:'input','aria-label':'Статус выигрыша',onchange:e=>{
      state.status=e.target.value;if(state.status!=='ВЫДАН'){state.issuedDay='';issueDay.value='';}
      if(state.status==='ВЫДАН'){state.hideIssued=false;hideIssued.checked=false;}state.page=0;chosen.clear();draw();
    }},h('option',{value:'all'},'Все статусы'),...statusOptions.map(v=>h('option',{value:v},v)));
    const prizeOptions=[...new Set(rows.map(w=>String(w.title||'Приз без названия')))].sort((a,b)=>a.localeCompare(b,'ru'));
    const prize=h('select',{class:'input','aria-label':'Название приза',onchange:e=>{
      state.prize=e.target.value;state.page=0;chosen.clear();draw();
    }},h('option',{value:'all'},'Все призы'),...prizeOptions.map(v=>h('option',{value:v},v)));
    const sort=h('select',{class:'input','aria-label':'Сортировка выигрышей',onchange:e=>{
      state.sort=e.target.value;state.page=0;chosen.clear();draw();
    }},...[
      ['recent','По выигрышу: новые'],['old','По выигрышу: старые'],['issuedNew','По выдаче: новые'],['issuedOld','По выдаче: старые'],['nameAsc','Участники А–Я'],
      ['nameDesc','Участники Я–А'],['prizeAsc','По названию приза'],['statusAsc','По статусу']
    ].map(([v,label])=>h('option',{value:v},label)));
    const pageSize=h('select',{class:'input','aria-label':'Количество записей на странице',onchange:e=>{
      state.pageSize=Number(e.target.value)||25;state.page=0;chosen.clear();draw();
    }},...[10,25,50,100].map(n=>h('option',{value:String(n),selected:n===25},n+' записей')));
    const hideIssued=h('input',{type:'checkbox',onchange:e=>{
      state.hideIssued=e.target.checked;if(state.hideIssued){state.issuedDay='';issueDay.value='';}if(state.hideIssued&&state.status==='ВЫДАН')state.status=status.value='all';state.page=0;chosen.clear();draw();
    }});
    const issueDay=h('input',{class:'input',type:'date','aria-label':'Дата выдачи по Москве',onchange:e=>{state.issuedDay=e.target.value;if(state.issuedDay){state.status=status.value='ВЫДАН';state.hideIssued=hideIssued.checked=false;}state.page=0;chosen.clear();draw();}});
    const todayButton=h('button',{class:'btn btn-sm',style:{background:'#963747',color:'#fff',minHeight:'44px'},onclick:()=>{
      if(saving)return;state.issuedDay=issueDay.value=today();state.status=status.value='ВЫДАН';state.hideIssued=hideIssued.checked=false;state.prize=prize.value='all';state.search=search.value='';state.sort=sort.value='issuedNew';state.page=0;chosen.clear();draw();
    }},'↶ Найти выданные сегодня (МСК)');
    const resetDay=h('button',{class:'btn btn-soft btn-sm',onclick:()=>{state.issuedDay=issueDay.value='';state.page=0;chosen.clear();draw();}},'Сбросить дату');
    const heading=h('h3',null,'📦 Журнал выигрышей');
    const caption=h('p',{class:'hint'},'Фильтрация и сортировка загруженных последних 300 записей. Скрытие выданных влияет только на отображение. Для отмены ошибочной выдачи нажмите «Найти выданные сегодня», проверьте список и выберите записи. Записи сохраняются.');
    const controls=h('div',{class:'bok-win-controls'},
      search,status,prize,sort,pageSize,h('label',{class:'field'},'Дата выдачи (МСК)',issueDay),resetDay,
      h('label',{class:'bok-win-hide-label'},hideIssued,h('span',null,'Скрывать выданные')));
    const meta=h('div',{class:'bok-win-meta','aria-live':'polite'});
    const list=h('div',{class:'bok-win-list'});
    const pages=h('div',{class:'bok-win-pagination'});
    const selectionInfo=h('span',{class:'bok-win-selected-count','aria-live':'polite'},'Выбрано: 0');
    const batchMessage=h('p',{class:'hint bok-win-batch-message','aria-live':'polite'},
      'Выберите подарки одного статуса. Автоматические бонусы учитываются в кабинете.');
    const eligible=w=>!!idOf(w)&&!w.blocked&&(pending(w)||isIssued(w));
    const selected=()=>rows.filter(w=>eligible(w)&&chosen.has(idOf(w)));
    const selectPage=h('button',{class:'btn btn-soft btn-sm',onclick:()=>{
      if(saving)return;
      const undo=selected().length?isIssued(selected()[0]):state.status==='ВЫДАН';
      for(const w of pageRows)if(eligible(w)&&isIssued(w)===undo&&chosen.size<100)chosen.add(idOf(w));
      draw();
    }});
    const clearSelection=h('button',{class:'btn btn-soft btn-sm',onclick:()=>{
      if(saving)return;chosen.clear();draw();
    }},'Снять выделение');
    const styleFor=undo=>({background:undo?'#963747':'#17644e',color:'#fff',whiteSpace:'normal',minHeight:'40px'});
    let pageRows=[];
    async function change(targets,undo){
      if(saving||!targets.length||targets.length>100||!targets.every(w=>eligible(w)&&isIssued(w)===undo))return;
      const summary=targets.slice(0,5).map(w=>nameOf(w)+' — '+w.title).join('\n');
      if(!window.confirm((undo?'Отменить выдачу':'Отметить выданными')+' · '+targets.length+'?\n'+summary+
        (targets.length>5?'\nЕщё '+(targets.length-5):'')+(undo?'\nПодарки вернутся в «ОЖИДАЕТ». Дата выдачи будет очищена.':'')))return;
      saving=true;draw();batchMessage.textContent='Сохраняем изменения…';
      try{
        const r=await api.post(undo?'adminAchWinUndo':'adminAchWinBatch',{
          password:A.pw,ids:targets.map(idOf),expected:targets.map(w=>({id:idOf(w),key:String(w.key),issuedAt:w.issuedAt}))});
        if(!r?.ok)throw Error(r?.error?.message||'Проверьте соединение и обновите журнал.');
        const success=new Set(r.updatedIds);
        for(const w of targets){
          chosen.delete(idOf(w));
          if(success.has(idOf(w))){w.status=undo?'ОЖИДАЕТ':'ВЫДАН';w.issuedAt=r.issuedAt;}
        }
        const skipped=targets.length-success.size;
        batchMessage.textContent=(undo?'Выдача отменена · ':'Выдано · ')+success.size+
          (skipped?' · Пропущено '+skipped+'. '+(r.reason||'Обновите журнал.'):'');
      }catch(e){batchMessage.textContent='Статусы не подтверждены. '+e.message;}
      finally{saving=false;draw();}
    }
    const applyBatch=h('button',{class:'btn btn-sm',style:styleFor(false),onclick:()=>change(selected(),false)},'✓ Отметить выданными');
    const undoBatch=h('button',{class:'btn btn-sm',style:styleFor(true),onclick:()=>change(selected(),true)},'↶ Отменить выдачу выбранных');
    let filteredRows=[];
    const selectIssued=h('button',{class:'btn btn-sm',style:styleFor(true),onclick:()=>{
      if(saving)return;chosen.clear();for(const w of filteredRows)if(isIssued(w)&&eligible(w)&&chosen.size<100)chosen.add(idOf(w));draw();
    }},'Выбрать выданные по фильтру (до 100)');
    const batchBar=h('div',{class:'bok-win-batchbar'},selectionInfo,selectPage,selectIssued,clearSelection,applyBatch,undoBatch);
    const compare=(a,b)=>String(a).localeCompare(String(b),'ru',{numeric:true,sensitivity:'base'});
    const draw=()=>{
      const q=state.search;
      const filtered=rows.map((w,i)=>({w,i})).filter(({w})=>
        (!state.hideIssued||!isIssued(w))&&
        (!state.issuedDay||(isIssued(w)&&mskDay(issueMs(w))===state.issuedDay))&&
        (state.status==='all'||statusOf(w)===state.status)&&
        (state.prize==='all'||String(w.title||'Приз без названия')===state.prize)&&
        (!q||norm([nameOf(w),w.key,w.title,w.id,statusOf(w),dateOf(w)].join(' ')).includes(q)));
      filtered.sort((a,b)=>{
        if(state.sort==='issuedNew'||state.sort==='issuedOld'){
          const x=issueMs(a.w),y=issueMs(b.w);if(!Number.isFinite(x)||!Number.isFinite(y))return Number.isFinite(x)?-1:Number.isFinite(y)?1:b.i-a.i;
          return (state.sort==='issuedNew'?y-x:x-y)||b.i-a.i;
        }
        if(state.sort==='old')return a.i-b.i;
        if(state.sort==='nameAsc')return compare(nameOf(a.w),nameOf(b.w))||a.i-b.i;
        if(state.sort==='nameDesc')return compare(nameOf(b.w),nameOf(a.w))||a.i-b.i;
        if(state.sort==='prizeAsc')return compare(a.w.title,b.w.title)||a.i-b.i;
        if(state.sort==='statusAsc')return compare(statusOf(a.w),statusOf(b.w))||a.i-b.i;
        return b.i-a.i;
      });
      filteredRows=filtered.map(o=>o.w);
      const totalPages=Math.max(1,Math.ceil(filtered.length/state.pageSize));
      state.page=Math.min(state.page,totalPages-1);
      meta.textContent='Показано '+filtered.length+' из '+rows.length+
        ' · Ожидают '+rows.filter(pending).length+
        ' · Выданы '+rows.filter(isIssued).length;
      const undo=chosen.size?isIssued(selected()[0]):state.status==='ВЫДАН';
      selectionInfo.textContent='Выбрано · '+chosen.size+' / 100';
      selectPage.textContent=undo?'Выбрать выданные на странице':'Выбрать ожидающие на странице';
      applyBatch.style.display=undo?'none':'';
      undoBatch.style.display='';
      selectIssued.disabled=saving||!filteredRows.some(w=>isIssued(w)&&eligible(w));
      applyBatch.disabled=saving||!chosen.size||undo;
      undoBatch.disabled=saving||!chosen.size||!undo;
      selectPage.disabled=saving||chosen.size>=100;
      clearSelection.disabled=saving||chosen.size===0;
      const visible=filtered.slice(state.page*state.pageSize,(state.page+1)*state.pageSize);
      pageRows=visible.map(o=>o.w);
      fill(list,visible.length?visible.map(({w})=>
        h('article',{class:'bok-win-row'},
          eligible(w)?h('input',{type:'checkbox',class:'bok-win-check',
            'data-bok-win-id':idOf(w),'aria-label':'Выбрать приз '+String(w.title||'')+' для '+nameOf(w),
            checked:chosen.has(idOf(w)),disabled:saving||!!(chosen.size&&isIssued(w)!==undo)||chosen.size>=100&&!chosen.has(idOf(w)),
            onchange:e=>{if(e.target.checked)chosen.add(idOf(w));else chosen.delete(idOf(w));draw();}
          }):null,
          h('div',{class:'bok-win-row-main'},
            h('div',{class:'bok-win-row-name'},nameOf(w)),
            h('div',{class:'bok-win-row-prize'},String(w.title||'Приз без названия')),
            h('div',{class:'bok-win-row-meta'},
              h('span',{class:'bok-win-pill'+(isIssued(w)?' is-issued':' is-pending')},statusOf(w)),
              dateOf(w)?h('span',null,'Выигрыш: '+dateOf(w)):null,
              isIssued(w)?h('span',{style:{fontWeight:'700'}},'Выдан: '+issueLabel(w)+' (МСК)'):null,
              w.id!=null?h('span',null,'№ '+w.id):null)),
          eligible(w)?h('button',{class:'btn btn-sm',style:styleFor(isIssued(w)),disabled:saving,
            onclick:()=>change([w],isIssued(w))},isIssued(w)?'↶ Отменить выдачу':'✓ Отметить выданным'):
            h('small',{class:'hint'},w.blocked||'')
        )):h('p',{class:'hint'},'По выбранным фильтрам ничего не найдено.'));
      fill(pages,
        h('button',{class:'btn btn-soft btn-sm',disabled:state.page===0,onclick:()=>{
          state.page--;draw();
        }},'← Назад'),
        h('span',null,'Страница '+(state.page+1)+' из '+totalPages),
        h('button',{class:'btn btn-soft btn-sm',disabled:state.page>=totalPages-1,onclick:()=>{
          state.page++;draw();
        }},'Вперёд →'));
    };
    const box=h('section',{class:'bok-win-journal'},heading,caption,todayButton,controls,meta,batchBar,batchMessage,list,pages);
    draw();return box;
  }

  let achViewSeq=0;
  async function achievementsView(){
    const requestSeq=++achViewSeq;
    const host=h('div',{class:'card'},h('h2',null,'🏆 Ачивки и барабан BOK'),h('p',{class:'hint'},'Загружаем каталог и журнал…'));
    fill(contentEl,host);
    const data=await act('adminAchState');
    if(requestSeq!==achViewSeq || A.tab!=='achievements')return;
    if(!A.players){
      const roster=await act('adminPlayers');
      if(requestSeq!==achViewSeq || A.tab!=='achievements')return;
      if(roster){A.players=roster.players||[];A.rules=roster.rules;}
    }
    const playerNames=new Map((A.players||[]).map(p=>[String(p.key),p.name]));
    // Если тестовый/старый выигрыш не связан с карточкой, пробуем публичное имя VK.
    const missing=[...new Set((data&&data.wins||[]).map(w=>String(w.key))
      .filter(id=>!playerNames.has(id)&&/^\d{3,15}$/.test(id)))].slice(0,6);
    if(missing.length){
      await Promise.all(missing.map(async id=>{
        try{
          const p=await api.post('adminPlayerResolve',{password:A.pw,query:'id'+id});
          if(p&&p.ok&&p.name)playerNames.set(id,p.name);
        }catch(_e){}
      }));
      if(requestSeq!==achViewSeq || A.tab!=='achievements')return;
    }
    if(!data){fill(host,h('h2',null,'🏆 Ачивки и барабан BOK'),h('p',null,'Не удалось загрузить данные. Проверьте подключение GAS.'),h('button',{class:'btn btn-soft',onclick:achievementsView},'Повторить'));return;}
    // Legacy GAS may not yet expose rewards during staged installation.
    const rewardRules=await api.post('adminRewardRules',{password:A.pw}).catch(()=>null);
    const rewardReady=!!(rewardRules&&rewardRules.ok);
    const rewardMap=new Map((rewardReady?rewardRules.items||[]:[]).map(r=>[String(r.prizeId),r]));
    const earlyActive=!!(rewardRules&&rewardRules.earlyBookingEnabled);
    const earlyControls=h('div',{class:'bok-early-admin-controls'},
      h('h3',null,'🔑 Ранняя бронь до старта'),
      h('p',{class:'hint'},'Разрешается только владельцам неизрасходованного права, в режиме паузы. Обычные лимиты и проверка VK ID сохраняются.'),
      h('button',{class:'btn btn-soft',onclick:async()=>{
        if(!confirm((earlyActive?'Выключить':'Включить')+' раннюю бронь в этом GAS?'))return;
        const x=await act('adminEarlyBookingSettings',{enabled:!earlyActive});
        if(x)achievementsView();
      }},earlyActive?'🟢 Ранняя бронь включена — выключить':'⚪ Ранняя бронь выключена — включить'),
      h('button',{class:'btn btn-soft',onclick:async()=>{
        const p=await act('adminEarlyBackfill',{apply:false});
        if(!p)return;
        if(!p.count){toast('Старых невыданных прав не обнаружено');return;}
        const names=(p.items||[]).slice(0,10).map(x=>x.key+' · '+x.title).join('\n');
        if(!confirm('Будут выданы '+p.count+' исторических прав автоброни.\n'+names+'\nПродолжить?'))return;
        const applied=await act('adminEarlyBackfill',{apply:true,confirm:'ACTIVATE_EARLY_BACKFILL'});
        if(applied)toast('Перенесено прав: '+applied.count);
      }},'🔍 Проверить и перенести старые автоброни'));
    const unlockBackfillButton=h('button',{class:'btn btn-soft',onclick:async()=>{
      const p=await act('adminUnlockBackfill',{apply:false});
      if(!p)return;
      if(p.review&&p.review.length)alert('Требуют ручной проверки: '+p.review.length+'\n'+p.review.slice(0,10).map(x=>x.key+' · '+x.reason).join('\n'));
      if(!p.count){toast('Исторических ачивок для переноса не найдено');return;}
      const names=(p.items||[]).slice(0,15).map(x=>x.key+' · '+x.title+' → '+(x.achievement||'Дополнительное вращение')).join('\n');
      if(!confirm('Будут обработаны '+p.count+' исторических выигрышей с действием «Разблокировка ачивки».\n'+names+'\nПеренести сейчас?'))return;
      const result=await act('adminUnlockBackfill',{apply:true,confirm:'ACTIVATE_UNLOCK_BACKFILL'});
      if(result){api.invalidateBalances();toast('Обработано выигрышей: '+result.count);achievementsView();}
    }},'🏅 Проверить и перенести старые разблокировки ачивок');
    const friendActorLookup=adminPlayerLookup('Кто оформлял бронь · имя или VK');
    const friendRecipientLookup=adminPlayerLookup('За кого оформлял · имя или VK');
    const friendEvent=h('input',{class:'input',placeholder:'Номер старого эфира',value:String(A.st.event.number||'')});
    const friendCode=h('input',{class:'input',placeholder:'Код подтверждённой брони (например Б-1234)'});
    const friendDelta=h('input',{class:'input',type:'number',min:'-10',max:'10',value:'1'});
    const friendReason=h('input',{class:'input',placeholder:'Причина и подтверждение оплаты'});
    const friendConfirmed=h('input',{type:'checkbox'});
    const friendAudit=h('details',{class:'bok-friend-admin'},
      h('summary',null,'💌 Учёт старых броней за подруг'),
      h('p',{class:'hint'},'Только подтверждённые и оплаченные брони. Корректировка учитывается отдельно в листе «BOK Брони за подруг», исходные брони и балансы не изменяются.'),
      h('label',null,'Кто бронировал'),friendActorLookup.container,
      h('label',null,'Кому достались номерки'),friendRecipientLookup.container,
      h('div',{class:'bok-friend-audit-fields'},friendEvent,friendCode,friendDelta,friendReason),
      h('label',{class:'sw'},friendConfirmed,' Подтверждаю, что бронь была оплачена и подтверждена'),
      h('button',{class:'btn btn-primary btn-block',onclick:async()=>{
        const actor=await friendActorLookup.get();if(!actor)return;
        const recipient=await friendRecipientLookup.get();if(!recipient)return;
        if(String(actor.key)===String(recipient.key))return toast('Выберите двух разных участников','bad');
        if(!friendConfirmed.checked)return toast('Подтвердите факт оплаты','bad');
        const delta=Number(friendDelta.value);
        if(!Number.isInteger(delta)||delta===0||Math.abs(delta)>10)return toast('Допустима корректировка от -10 до 10, кроме нуля','bad');
        if(!confirm('Учесть '+delta+' подтверждённых броней за подругу для '+actor.name+'? Подруга: '+recipient.name+'. Операция попадёт в журнал.'))return;
        const r=await act('adminFriendAdjust',{actorKey:actor.key,recipientKey:recipient.key,
          event:friendEvent.value.trim(),booking:friendCode.value.trim(),
          delta,reason:friendReason.value.trim(),confirmed:true});
        if(r){toast('Корректировка учтена. Счётчик: '+r.friendCount);friendCode.value='';friendReason.value='';friendConfirmed.checked=false;}
      }},'Записать подтверждённую бронь'));
    // Compact, metric-specific audited corrections: never conflate current
    // misses with historical maxMiss (the miss3 badge uses maxMiss).
    const counterLookup=adminPlayerLookup('Участник · имя, VK ID или ссылка');
    const counterTypes=[
      ['friend','💌 Брони за подругу','Количество подтверждённых броней за подруг в закрытых эфирах.'],
      ['miss','😴 Пропуски сейчас','Текущая серия пропусков. Сброс не удаляет прошлый рекорд.'],
      ['maxMiss','🏅 Рекорд пропусков','Максимальное число пропусков подряд за историю. Именно этот показатель открывает ачивку «Паолка ушла в спячку» при 3.'],
      ['visits','🧸 Посещённые эфиры','Общее число эфиров с подтверждённым участием.'],
      ['streak','🧵 Серия посещений','Текущая серия участий подряд.'],
      ['maxStreak','👑 Рекорд посещений','Самая длинная серия посещений подряд.'],
      ['tickets','🎟 Максимум номерков','Максимальное количество номерков в одном эфире.']
    ];
    const counterType=h('select',{class:'input'},...counterTypes.map(x=>h('option',{value:x[0]},x[1])));
    const counterValue=h('input',{class:'input bok-counter-value',type:'number',inputMode:'numeric',min:'0',max:'100000',step:'1','aria-label':'Новое значение'});
    const counterReason=h('input',{class:'input bok-counter-reason',maxlength:'200',
      placeholder:'Почему изменяем?', 'aria-label':'Причина изменения'});
    const counterPreview=h('div',{class:'bok-counter-preview'},'Выберите участника и загрузите его показатели.');
    const counterHelp=h('p',{class:'bok-counter-help'});
    const counterHistory=h('div',{class:'bok-counter-history'});
    const counterCurrent=h('strong',{class:'bok-counter-current'},'—');
    const counterDelta=h('span',{class:'bok-counter-delta'});
    const counterSave=h('button',{class:'btn btn-primary btn-block bok-counter-save',disabled:true},'💾 Сохранить корректировку');
    let counterState=null,counterBusy=false;
    const renderHistory=()=>{
      const entries=counterState&&counterState.history||[];
      fill(counterHistory,...(entries.length?entries.slice(0,12).map(x=>
        h('div',{class:'bok-counter-history-row'},
          h('span',{class:'bok-counter-history-date'},new Date(x.date).toLocaleString('ru-RU')),
          h('strong',null,(counterTypes.find(t=>t[0]===x.metric)||[x.metric,x.metric])[1]),
          h('span',null,x.before+' → '+x.after),
          h('small',null,x.reason))):
        [h('p',{class:'hint'},'Изменений пока не было.')]));
    };
    const updateDelta=()=>{
      const prev=Number(counterState&&counterState.values[counterType.value])||0;
      const raw=counterValue.value.trim(),next=Number(raw);
      const valid=!!counterState&&raw!==''&&Number.isInteger(next)&&next>=0&&next<=100000;
      counterDelta.textContent=valid&&next!==prev?(next>prev?'+'+String(next-prev):String(next-prev)):'';
      counterSave.disabled=!valid||next===prev||counterReason.value.trim().length<5||counterBusy;
    };
    const counterRender=()=>{
      const metric=counterType.value,selected=counterTypes.find(t=>t[0]===metric);
      counterHelp.textContent=selected?selected[2]:'';
      if(!counterState){
        counterCurrent.textContent='—';counterPreview.textContent='Сначала загрузите показатели участника.';
        counterValue.value='';counterSave.disabled=true;return;
      }
      const old=Number(counterState.values[metric])||0;
      counterCurrent.textContent=String(old);
      counterValue.value=String(old);
      if(metric==='friend'){
        counterPreview.textContent='Уже учтено: '+old+'. Подтверждённых броней за подругу в текущем эфире, ещё не вошедших в архив: '+
          (Number(counterState.currentConfirmedFriends)||0)+'.';
      }else if(metric==='miss'){
        counterPreview.textContent='Текущая серия: '+old+' · исторический максимум: '+
          (Number(counterState.values.maxMiss)||0)+'. Сброс серии не отменяет уже полученную ачивку.';
      }else if(metric==='maxMiss'){
        counterPreview.textContent='Исторический максимум: '+old+' · для ачивки «Паолка ушла в спячку» требуется 3 пропуска подряд.';
      }else counterPreview.textContent='Текущее рассчитанное значение: '+old+'.';
      updateDelta();renderHistory();
    };
    counterType.addEventListener('change',counterRender);
    counterValue.addEventListener('input',updateDelta);
    counterReason.addEventListener('input',updateDelta);
    const loadCounter=h('button',{class:'btn btn-soft btn-block',onclick:async()=>{
      if(counterBusy)return;
      const player=await counterLookup.get();if(!player)return;
      counterBusy=true;loadCounter.disabled=true;
      try{
        const r=await act('adminAchCounterState',{key:player.key});
        if(!r){counterState=null;counterRender();return;}
        counterState=r;counterRender();
      }finally{counterBusy=false;loadCounter.disabled=false;updateDelta();}
    }},'🔎 Загрузить показатели');
    counterSave.addEventListener('click',async()=>{
      if(counterBusy)return;
      const player=await counterLookup.get();if(!player)return;
      if(!counterState||String(counterState.key)!==String(player.key))
        return toast('Загрузите показатели выбранного участника','bad');
      const raw=counterValue.value.trim(),next=Number(raw);
      const metric=counterType.value,previous=Number(counterState.values[metric])||0;
      const reason=counterReason.value.trim();
      if(raw===''||!Number.isInteger(next)||next<0||next>100000)return toast('Введите целое число от 0 до 100000','bad');
      if(reason.length<5)return toast('Укажите причину изменения','bad');
      if(next===previous)return toast('Значение не изменилось','bad');
      const label=(counterTypes.find(t=>t[0]===metric)||[])[1]||metric;
      if(!confirm('Изменить счётчик для '+player.name+'?\n'+label+': '+previous+' → '+next+'\nПричина: '+reason))return;
      counterBusy=true;updateDelta();
      try{
        const requestId='ach'+Date.now()+'_'+Math.random().toString(36).slice(2,14);
        const r=await act('adminAchCounterAdjust',{key:player.key,metric,value:next,
          expected:previous,reason,requestId});
        if(!r)return;
        toast('Показатель исправлен: '+previous+' → '+next+(r.awardGranted?' · Ачивка открыта':''));
        counterReason.value='';
        const fresh=await act('adminAchCounterState',{key:player.key});
        if(fresh){counterState=fresh;counterRender();}
        try{sessionStorage.removeItem('bok_ach_public_v6746_'+String(player.url||''));}catch(_){}
      }finally{counterBusy=false;updateDelta();}
    });
    const counterPanel=h('details',{class:'bok-friend-admin bok-ach-counter-panel'},
      h('summary',null,'🛠 Корректировка счётчиков ачивок'),
      h('div',{class:'bok-counter-editor'},
        h('p',{class:'bok-counter-intro'},'Только прогресс достижений — без изменений номерков, реальных штрафов и вращений. Все правки сохраняются в журнале.'),
        counterLookup.container,loadCounter,
        h('label',{class:'bok-counter-label'},'Какой показатель исправить?',counterType),
        h('div',{class:'bok-counter-compact-stats'},
          h('span',null,'Сейчас',counterCurrent),
          h('span',null,'Изменение',counterDelta)),
        counterPreview,
        counterHelp,
        h('div',{class:'bok-counter-edit-fields'},
          h('label',{class:'bok-counter-label'},'Новое значение',counterValue),
          h('label',{class:'bok-counter-label'},'Причина корректировки',counterReason)),
        counterSave,
        h('details',{class:'bok-counter-history-details'},
          h('summary',null,'🗂 История корректировок'),counterHistory)));
    const spinLookup=adminPlayerLookup('Имя, @ник, VK ссылка или ID');
    const awardLookup=adminPlayerLookup('Имя, @ник, VK ссылка или ID');
    const awardType=h('select',{class:'input'},...[
      ['streak5','🧵 5 подряд'],['streak10','🪡 10 подряд'],['streak15','👑 15 подряд'],
      ['visits10','🧸 10 посещений'],['visits20','🎀 20 посещений'],['visits30','🏰 30 посещений'],
      ['tickets5','🛍️ 5 номерков'],['tickets10','🧳 10 номерков'],['tickets15','🚂 15 номерков'],
      ['friend10','💌 10 подтверждённых броней за подруг'],['miss3','😴 3 пропуска']
    ].map(([id,title])=>h('option',{value:id},title)));
    const amount=h('input',{class:'input',type:'number',value:'1',min:'-100',max:'100'});
    const reason=h('input',{class:'input',placeholder:'Причина начисления или списания'});
    const prizeId=h('input',{class:'input',placeholder:'ID приза (пусто для нового)'});
    const prizeTitle=h('input',{class:'input',placeholder:'Название приза'});
    const prizeEmoji=h('input',{class:'input',value:'🎁',placeholder:'Эмодзи'});
    const prizeWeight=h('input',{class:'input',type:'number',min:'0',value:'10',placeholder:'Вес'});
    const prizeStock=h('input',{class:'input',type:'number',min:'0',placeholder:'Остаток (пусто = без лимита)'});
    const active=h('input',{type:'checkbox',checked:true});
    const recycleEnabled=h('input',{type:'checkbox',checked:true});
    const rewardAction=h('select',{class:'input'},...[
      ['none','Без автоматического действия'],['early_booking','🔑 Автобронь до старта'],
      ['unlock_achievement','🏅 Разблокировать следующую ачивку'],
      ['reset_misses','🔄 Бонус на сброс пропусков'],['free_thaw','🌤 Бесплатная разморозка'],['favorite_number','💖 Любимый номерок'],['add_spins','🎡 Начислить вращения'],
      ['grant_gift','🎁 Выдать подарок каталога']
    ].map(([value,label])=>h('option',{value},label)));
    const rewardParam=h('input',{class:'input',placeholder:'Параметр: вращения 1–20 или ID подарка'});
    const syncBtn=h('button',{class:'btn btn-soft',onclick:async()=>{
      const x=await act('adminAchSync',{dryRun:true});
      if(x)toast('Проверка: '+x.newAwards+' ачивок, '+x.newSpins+' вращений; восстановлений: '+x.repairedSpins);
    }},'🔎 Проверить расчёт (без записи)');
    fill(host,h('h2',null,'🏆 Достижения и барабан'),
      h('p',{class:'hint'},'Исторические начисления выполняются отдельно после проверки. Кнопка ниже ничего не начисляет.'),h('button',{class:'btn btn-soft',onclick:achievementsView},'↻ Обновить каталог и выигрыши'),h('button',{class:'btn btn-primary',onclick:openSpinBatchManager},'👥 Участники и вращения'),syncBtn,
      rewardReady?earlyControls:null,
      rewardReady?unlockBackfillButton:null,
      friendAudit,counterPanel,
      h('h3',null,'🏅 Выдать достижение вручную'),awardLookup.container,awardType,
      h('button',{class:'btn btn-soft',onclick:async()=>{
        const participant=await awardLookup.get();
        if(!participant)return;
        if(!confirm('Выдать достижение '+awardType.options[awardType.selectedIndex].text+' участнику '+participant.name+' ('+participant.key+')? Повторная выдача блокируется сервером.'))return;
        const x=await act('adminAchAward',{key:participant.key,id:awardType.value});
        if(x){toast('Достижение выдано');achievementsView();}
      }},'Выдать достижение'),
      h('h3',null,'🎡 Ручная корректировка вращений'),
      spinLookup.container,amount,reason,
      h('button',{class:'btn btn-primary',onclick:async()=>{
        if(!Number.isInteger(Number(amount.value))||Number(amount.value)===0)return toast('Укажите корректное количество вращений','bad');
        const participant=await spinLookup.get();
        if(!participant)return;
        if(!confirm('Изменить баланс вращений на '+amount.value+' для '+participant.name+' ('+participant.key+')?'))return;
        const x=await act('adminAchSpin',{key:participant.key,amount:Number(amount.value),reason:reason.value});
        if(x)toast('Новый баланс вращений: '+x.balance);
      }},'Применить изменение'),
      h('h3',null,'🎁 Каталог призов · вес выпадения'),
      h('p',{class:'hint'},'Шанс приза пропорционален его весу среди активных призов с остатком. Вес 0 отключает выпадение.'),
      ...(data.prizes||[]).map(p=>h('div',{class:'gift-item'},p.emoji+' '+p.title+' · вес '+p.weight+' · остаток '+(p.stock===null?'∞':p.stock)+(p.active?'':' · отключён')+(p.recycleEnabled===false?' · обмен 3→1 запрещён':' · обмен 3→1 по правилам'),
        h('button',{class:'btn btn-soft btn-sm',onclick:()=>{prizeId.value=p.id;prizeTitle.value=p.title;prizeEmoji.value=p.emoji;prizeWeight.value=p.weight;prizeStock.value=p.stock===null?'':p.stock;active.checked=p.active;recycleEnabled.checked=p.recycleEnabled!==false;
          const r=rewardMap.get(String(p.id));rewardAction.value=r?r.action:'none';rewardParam.value=r?r.parameter||'':'';
        }},'Изменить'))),
      h('h4',null,'Добавить / изменить приз'),prizeId,prizeTitle,prizeEmoji,prizeWeight,prizeStock,
      h('label',null,active,' Активен'),
      h('label',null,recycleEnabled,' Разрешить обмен 3 призов на 1 вращение'),
      h('p',{class:'hint'},'Разрешение действует только для неиспользованных наград. Уже начисленные действия, «Ничего», вращения и права бронирования защищены независимо от галочки.'),
      rewardReady?h('h4',null,'⚙️ Автоматическое действие приза'):null,
      rewardReady?h('p',{class:'hint'},'Работает после подтверждённого вращения. Действие применяется однократно по ID выигрыша. Для новой записи сначала сохраните приз, затем назначьте действие по его ID.'):null,
      rewardReady?rewardAction:null,rewardReady?rewardParam:null,
      rewardReady?h('button',{class:'btn btn-soft',onclick:async()=>{
        const id=prizeId.value.trim();if(!id)return toast('Сначала выберите сохранённый приз','bad');
        if(id==='bok-favorite-number-v1')return toast('У любимого номерка встроенное бронирование. Можно изменить вес и активность.','bad');
        if(!confirm('Назначить действие '+rewardAction.value+' для приза '+id+'?'))return;
        // Show the actual server error code to distinguish an obsolete
        // deployment (BAD_ACTION) from an unsupported rule (BAD_RULE).
        const r=await api.post('adminRewardRule',{
          password:A.pw,prizeId:id,rewardAction:rewardAction.value,parameter:rewardParam.value
        });
        if(r&&r.ok){
          toast('Действие сохранено. Исторические выигрыши не меняются.');
          achievementsView();
        }else{
          const e=r&&r.error||{};
          const code=String(e.code||'UNKNOWN');
          const help=code==='BAD_ACTION'
            ?' — сервер не распознал команду adminRewardRule; проверьте маршрут и адрес API.'
            :code==='BAD_RULE'
              ?' — проверьте BOK_RewardActions.gs и список BOK_REWARD_ALLOWED.'
              :'';
          toast('Ошибка '+code+': '+String(e.message||'Не удалось сохранить')+help,'bad',11000);
        }
      }},'Сохранить действие приза'):null,
      h('div',{class:'bok-secret-presets'},
        ...[['rose','❔','Секретный приз №1'],['gold','❓','Секретный приз №2']].map(([variant,icon,title])=>
          h('button',{class:'btn btn-soft btn-sm',onclick:()=>{
            // The presets are images, not actual prizes until explicitly saved.
            prizeId.value='';prizeTitle.value=title;prizeEmoji.value=icon;
            prizeWeight.value='0';prizeStock.value='';active.checked=false;
            toast('Шаблон заполнен. Укажите вес и нажмите «Сохранить приз», когда приз будет готов.');
          }},h('img',{src:'assets/bok-wheel-secret-'+variant+'.svg',alt:'?'}),title))),
      h('button',{class:'btn btn-primary',onclick:async()=>{
        if(!prizeTitle.value.trim())return toast('Введите название','bad');
        const x=await act('adminAchPrize',{id:prizeId.value.trim()||undefined,title:prizeTitle.value,emoji:prizeEmoji.value,weight:Number(prizeWeight.value),stock:prizeStock.value,active:active.checked,recycleEnabled:recycleEnabled.checked});
        if(x){toast('Приз сохранён');achievementsView();}
      }},'Сохранить приз'),
      bokWinJournal(data.wins||[],playerNames,achievementsView));
  }

  // ───── Очередь броней ─────
  const FILTERS = [
    ['attention', 'Проверить', (b) => NEEDS_CHECK.indexOf(b.status) >= 0],
    ['ok', 'Подтверждённые', (b) => b.status === 'ПОДТВЕРЖДЕНА'],
    ['closed', 'Закрытые', (b) => b.status === 'ИСТЕКЛА' || b.status === 'ОТМЕНЕНА'],
    ['all', 'Все', () => true]
  ];

  // Only confirmed bookings of the live grid. Never load archive sheets.
  const giftPrefix='[Подарок]';
  function bookingMoney(st, ledger) {
    const match=String(st.event.priceText||'').trim().match(/^(\d[\d\s]*)\s*(?:₽|р\.?|руб\.?|рублей)?$/i);
    const unit=match?Number(match[1].replace(/\s/g,'')):0;
    const price=Number.isSafeInteger(unit)&&unit>0?unit:null;
    const groups=['Депозит','Донаты','Подарочные'].map(title=>({title,items:[],places:0,sum:0}));
    const total={places:0,count:0,sum:0,groups,price};
    for(const b of st.bookings){
      if(b.status!=='ПОДТВЕРЖДЕНА')continue;
      const note=String(b.note||''),n=b.numbers.length;
      const paid=note.match(/ОПЛАЧЕНО ИЗ ДЕПОЗИТА\s*([\d\s]+)\s*₽/i);
      const debit=ledger?.get(JSON.stringify([String(b.event||st.event.number),String(b.code)]));
      const deposit=debit>0||/ОПЛАЧЕНО ИЗ ДЕПОЗИТА|^Тестовый баланс:/i.test(note);
      const gift=!deposit&&b.source==='админ'&&note.startsWith(giftPrefix);
      const group=groups[deposit?0:gift?2:1];
      const amount=gift?0:deposit?(debit>0?debit:paid?Number(paid[1].replace(/\s/g,'')):null):price===null?null:price*n;
      group.items.push({b,amount});
      group.places+=n;total.places+=n;total.count++;
      for(const row of [group,total])row.sum=row.sum===null||!Number.isSafeInteger(amount)?null:row.sum+amount;
    }
    total.incomplete=Number.isInteger(st.counts?.taken)&&st.counts.taken!==total.places;
    return total;
  }

  function bookingMoneyView(st){
    const data=bookingMoney(st,A.debits);
    const rub=value=>value===null?'—':value.toLocaleString('ru-RU')+' ₽';
    const stats=(count,n)=>'Брони '+count+' · Номерки '+n;
    const more=group=>openModal([
      h('h3',null,group.title+' · '+rub(group.sum)),
      h('p',{class:'meta'},'Эфир №'+st.event.number+' · '+stats(group.items.length,group.places)),
      ...group.items.map(({b,amount})=>h('div',{class:'cash-detail'},
        h('div',null,h('strong',null,b.name),h('div',{class:'meta'},b.code+' · '+list(b.numbers))),
        h('b',null,rub(amount))))]);
    if(data.incomplete)return h('section',{class:'card cash-box'},'Сводка недоступна. Загружены не все подтверждённые брони.');
    const body=h('div',null,
      h('div',{class:'cash-grid'},data.groups.map((group,i)=>h('button',{
        class:'cash-item cash-'+i,type:'button',disabled:!group.items.length,onclick:()=>more(group)},
        h('span',null,group.title),h('strong',null,rub(group.sum)),
        h('small',null,stats(group.items.length,group.places))))),
      data.sum===null?h('div',{class:'hint'},data.groups[1].sum===null?'Уточните цену номерка в настройках.':'Сумма списания не подтверждена журналом депозитов.'):null);
    body.hidden=!!A.moneyFold;
    const toggle=h('button',{class:'cash-head',type:'button','aria-expanded':String(!body.hidden),
      onclick:()=>{A.moneyFold=body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));}},
      h('span',null,h('b',null,'Финансы эфира №'+st.event.number),
        h('small',null,stats(data.count,data.places))),
      h('span',null,h('strong',null,rub(data.sum)),h('small',null,'Итого оплачено')));
    return h('section',{class:'card cash-box'},toggle,body);
  }

  function reminderRows(rows,mode){
    return rows.map(row=>({...row,numbers:row.numbers.filter(n=>
      mode==='all'||(mode==='claimed')===row.claimed.includes(n))})).filter(row=>row.numbers.length);
  }

  function reminderText(rows,event,mode) {
    const tags=[],missing=[],seen=new Set();
    for(const row of rows){
      const id=String(row.vkId||'');
      const name=String(row.name||'').replace(/[^а-яёa-z0-9 .’'-]/gi,' ').replace(/\s+/g,' ').trim().slice(0,55)||'Участник';
      if(!/^[1-9]\d{0,14}$/.test(id)){missing.push(row);continue;}
      if(!seen.has(id))tags.push('[id'+id+'|'+name+']');
      seen.add(id);
    }
    const list=tags.join(', ');
    const title=event?'Эфир №'+event+' · ':'';
    const message=mode==='claimed'?'Оплата отмечена, но ещё не подтверждена. Проверьте, пожалуйста, что в комментарии к посту бронирования есть номерки и скриншот оплаты.':
      'Пожалуйста, проверьте свои номерки. Если уже оплатили, отметьте оплату на странице бронирования и оставьте номерки со скриншотом в комментарии к посту бронирования.';
    return {missing,list,post:list?title+'Напоминание о брони 💛\n\n'+list+'\n\n'+message+' Спасибо!':''};
  }

  async function showReminders(mode='all'){
    const body=h('div',null,'Проверяем брони…');
    openModal([h('h2',null,'Напоминание для ВК'),body]);
    const dialog=modal;
    const retry=h('button',{class:'btn btn-ghost btn-sm',onclick:()=>showReminders(mode)},'Обновить список');
    const r=await api.post('adminReminders',{password:A.pw}).catch(()=>null);
    if(modal!==dialog||!A.pw)return;
    if(!r?.ok||!Array.isArray(r.rows)){
      fill(body,h('p',null,'Не удалось проверить брони. Попробуйте ещё раз.'),retry);return;
    }
    const result=h('div');
    const filter=h('select',{class:'input','aria-label':'Статус брони',onchange:()=>{mode=filter.value;draw();}},
      h('option',{value:'all'},'Все без подтверждения'),
      h('option',{value:'pending'},'Ждут оплаты'),
      h('option',{value:'claimed'},'Оплата заявлена'));
    filter.value=mode;
    fill(body,filter,result);
    draw();
    function draw(){
      const rows=reminderRows(r.rows,mode);
      const {list,post,missing}=reminderText(rows,r.event,mode);
      const preview=h('textarea',{class:'input',readonly:true,rows:6,'aria-label':'Текст для ВК',
        style:{width:'100%',height:'auto',fontSize:'16px',lineHeight:'1.45',resize:'vertical',userSelect:'text',webkitUserSelect:'text'}});
      preview.value=post;
      const copy=async value=>{
        preview.value=value;
        if(await copyText(value).catch(()=>false))toast('Скопировано для ВК');
        else {preview.focus();preview.select();toast('Текст выделен. Скопируйте его вручную.');}
      };
      fill(result,h('p',{class:'hint'},(r.event?'Эфир №'+r.event+' · ':'')+(rows.length?
        'участников '+rows.length+' · номерков '+rows.reduce((n,x)=>n+x.numbers.length,0):'Нет броней по этому фильтру')),
        list?[preview,h('div',{style:{display:'flex',flexWrap:'wrap',gap:'8px',margin:'12px 0'}},
          h('button',{class:'btn btn-primary',onclick:()=>copy(list)},'Копировать теги ВК'),
          h('button',{class:'btn btn-ghost',onclick:()=>copy(post)},'Копировать пост'))]:null,
        missing.length?h('div',{class:'card',style:{marginBottom:'12px'}},
          h('b',null,'Без подтверждённого VK ID · '+missing.length),
          h('p',{class:'hint'},'В текст для ВК не включены.'),
          missing.map(x=>h('div',null,x.name+' · № '+x.numbers.join(', ')))):null,
        retry,h('p',{class:'hint'},'Перед копированием обновите список, если статус брони мог измениться.'));
    }
  }

  function queueView() {
    const st = A.st;
    // Keep the input mounted while users type. Rebuilding renderTab() on each
    // character used to move the cursor (notably on iOS Safari).
    const results=h('div',{class:'bok-queue-search-results'});
    const filterItems=()=>{
      const q=norm(A.q.trim());
      const match=(b)=>!q||norm(b.name).indexOf(q)>=0||
        norm(b.code).indexOf(q)>=0||b.numbers.some(n=>String(n)===q);
      const f=FILTERS.find(x=>x[0]===A.filter)||FILTERS[0];
      let items=st.bookings.filter(f[2]).filter(match);
      if(A.filter==='attention'){
        items=items.slice().sort((a,b)=>{
          const pa=a.status==='ОПЛАТА ЗАЯВЛЕНА'?0:1,pb=b.status==='ОПЛАТА ЗАЯВЛЕНА'?0:1;
          return pa-pb||(a.deadline||9e15)-(b.deadline||9e15);
        });
      }
      return items;
    };
    const drawResults=()=>{
      const items=filterItems();
      fill(results,items.length?items.map(bookingCard):
        h('div',{class:'card empty'},A.filter==='attention'?
          'Всё проверено 👌 Новых броней нет.':'Ничего не найдено'));
    };
    const chips=h('div',{class:'chips-row'},FILTERS.map(x=>{
      const count=st.bookings.filter(x[2]).length;
      return h('button',{class:'fchip'+(A.filter===x[0]?' on':''),
        onclick:()=>{A.filter=x[0];renderTab();}},x[1]+' · '+count);
    }));
    const search=h('input',{class:'input',type:'search',
      placeholder:'Поиск: имя, код, номерок',
      value:A.q,style:{marginBottom:'12px'},
      oninput:e=>{A.q=e.target.value;drawResults();}});
    drawResults();
    return h('div',null,
      h('div',{class:'card',style:{marginBottom:'14px'}},
        h('b',null,'Свободно '+st.counts.free+' · ждут '+st.counts.pending+
        ' · оплата заявлена '+st.counts.paid+' · подтверждено '+st.counts.taken+
        (st.counts.blocked?' · блок '+st.counts.blocked:''))),
      bookingMoneyView(st),
      h('button',{class:'btn btn-ghost btn-block',style:{marginBottom:'12px'},onclick:()=>showReminders()},'Без подтверждения · список для ВК'),
      chips,search,results);
  }

  function timerLine(b) {
    if (b.status !== 'ОЖИДАЕТ' && b.status !== 'ОПЛАТА ЗАЯВЛЕНА') return null;
    if (b.deadline == null && b.leftMin == null) return null;
    return h('div', { class: 'meta' }, timerNodes(b, A.st.quiet, off()));
  }


  // One receipt renderer for all administrator test-deposit booking paths.
  // Use committed ledger data, never the preliminary price displayed before booking.
  // Historical receipt is rebuilt from the actual debit ledger row.
  // Never use today's account balance or today's event for an old booking.
  async function showDepositReceipt(opts) {
    try {
      const receipt=window.BokDepositReceipt;
      if(!receipt)throw new Error('Модуль чеков не загрузился. Обновите админку.');
      let account=Array.isArray(opts.players)&&opts.players.find(p=>String(p.key)===String(opts.key));
      if(!account){
        const res=await api.post('adminDepositList',{password:A.pw});
        if(!res.ok)throw new Error(res.error&&res.error.message||'Не удалось получить историю депозита');
        account=(res.players||[]).find(p=>String(p.key)===String(opts.key));
      }
      if(!account)throw new Error('История депозита участника не найдена');
      const ledger=(account.history||[]).find(op=>String(op.type)==='СПИСАНИЕ'&&
        (opts.operationId?String(op.id)===String(opts.operationId):
        String(op.booking)===String(opts.booking)));
      if(!ledger)throw new Error('Нет подтверждённой операции списания по этой брони');
      const book=(A.st&&A.st.bookings||[]).find(b=>String(b.code)===String(ledger.booking));
      let photo=opts.photo||(book&&book.photo)||'';
      const known=(A.players||[]).find(p=>String(p.key)===String(opts.key));
      if(!photo)photo=known&&known.photo||'';
      if(!photo){
        try {
          const profile=await api.post('adminPlayers',{password:A.pw});
          if(profile.ok){
            const p=(profile.players||[]).find(x=>String(x.key)===String(opts.key));
            if(p)photo=p.photo||'';
          }
        }catch(_){}
      }
      // Never use the ledger cell for ticket IDs: Sheets can autocast it.
      // Resolve the booking directly from GAS and require a matching owner.
      const source=await api.post('adminDepositReceipt',{
        password:A.pw,code:ledger.booking,operationId:ledger.id,event:ledger.event
      });
      if(!source.ok)throw new Error((source.error&&source.error.message)||
        'Не удалось сверить номера исходной брони с сервером');
      if(String(source.key)!==String(account.key)||String(source.code)!==String(ledger.booking)||
         String(source.operationId)!==String(ledger.id))
        throw new Error('Проверка источника чека не пройдена: код или владелец отличаются');
      const data=receipt.fromLedger(account,ledger,
        {name:source.name||opts.name||account.name,photo:source.photo||photo},
        {code:source.code,key:source.key,numbers:source.numbers,event:source.event,payer:source.payer,forFriend:source.forFriend,refunded:source.refunded});
      // The PNG and text are local to this browser; no VK token or money is transmitted.
      const canvas=await receipt.render(data);
      const png=canvas.toDataURL('image/png');
      let saveUrl=png;
      // Blob download is more reliable on Android and desktop than data URLs.
      try{
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(blob&&URL.createObjectURL)saveUrl=URL.createObjectURL(blob);
      }catch(_){}
      const preview=h('img',{src:png,alt:'Проверенный PNG-чек депозитной брони',
        class:'bok-deposit-receipt-image'});
      const download=h('a',{class:'btn btn-primary',href:saveUrl,
        download:receipt.filename(data)},'⬇ Сохранить PNG');
      const open=h('a',{class:'btn btn-soft',href:saveUrl,target:'_blank',
        rel:'noopener noreferrer'},'🖼 Открыть изображение');
      const copy=h('button',{class:'btn btn-soft',type:'button',onclick:async()=>{
        const ok=await copyText(receipt.textForPost(data));
        toast(ok?'Текст комментария скопирован':'Не удалось скопировать текст',ok?null:'bad');
      }},'📋 Скопировать текст');
      // postUrl is configured by the administrator in the SAME app settings.
      const postUrl=A.st&&Array.isArray(A.st.form)?
        String((A.st.form.find(f=>f.key==='postUrl')||{}).value||'').trim():'';
      const validPost=/^https:\/\/(?:vk\.ru|vk\.com|m\.vk\.com)\/wall-?\d+_\d+(?:[?#].*)?$/i.test(postUrl);
      const comment=validPost?
        h('a',{class:'btn btn-primary',href:postUrl,target:'_blank',
          rel:'noopener noreferrer',onclick:()=>{
            copyText(receipt.textForPost(data)).then(ok=>{
              if(ok)toast('Текст скопирован. Открылся нужный пост — прикрепите сохранённый PNG к комментарию.');
            }).catch(()=>{});
          }},'💬 Открыть комментарии ВК'):
        h('span',{class:'hint'},'Для перехода в комментарии укажите ссылку на пост в настройке «Ссылка на пост для комментария».');
      const mismatch=data.ledgerMismatch?h('div',{class:'msg err'},
        '⚠ Обнаружено расхождение в старой записи журнала: сохранено «'+
        (ledger.numbers||'—')+'», в подтверждённой брони — '+
        data.numbers.map(n=>'№'+n).join(', ')+
        '. PNG сформирован по исходной брони. Журнал и баланс не изменены.'):null;
      openModal([h('h3',null,'✨ Проверенный чек · Мастерская ВОК'),
        h('p',{class:'hint'},'Номерки сверены с исходной бронью на сервере. Сумма и остаток взяты из журнала списаний. Это условный тестовый баланс, не банковский чек.'),
        mismatch,
        data.refunded?h('p',{class:'msg'},'↩ Бронь позднее отменена, средства возвращены.'):null,
        preview,h('div',{class:'bok-deposit-receipt-actions'},download,open,copy,comment),
        h('p',{class:'hint'},'Сохранение на Android обычно открывает загрузку PNG. На iPhone откройте изображение, удерживайте палец и выберите «Сохранить в Фото». Кнопка комментариев откроет пост из настроек, а текст будет скопирован. Изображение нужно прикрепить вручную; без дополнительных прав VK API автоматическая публикация недоступна.')]);
    }catch(e){
      console.error('BOK deposit receipt:',e);
      toast('Чек не создан: '+(e&&e.message||'ошибка изображения'),'bad',10000);
    }
  }

  function bookingCard(b) {
    const [cls, label] = STATUS[b.status] || ['s-off', b.status];
    const buttons = [];
    if (b.status === 'ОЖИДАЕТ' || b.status === 'ОПЛАТА ЗАЯВЛЕНА') {
      buttons.push(h('button', { class: 'btn btn-ok btn-sm', onclick: () => act('adminConfirm', { code: b.code }, 'Подтверждена: ' + b.code) }, '✅ Подтвердить'));
      const depositAvailable=A.depositBalances&&A.depositBalances.get(String(b.key))||0;
      if(depositAvailable>0 && !/ОПЛАЧЕНО ИЗ ДЕПОЗИТА/i.test(String(b.note||''))){
        const priceMatch=String(A.st&&A.st.event&&A.st.event.priceText||'').match(/(\d[\d\s]*)/);
        const expectedPrice=priceMatch?Number(priceMatch[1].replace(/\s/g,''))*b.numbers.length:0;
        if(expectedPrice>0 && depositAvailable>=expectedPrice)
          buttons.push(h('button',{class:'btn btn-soft btn-sm',onclick:async()=>{
            if(!confirm('Подтвердить бронь '+b.code+' за счёт депозита?\nСписать '+expectedPrice+' ₽ с баланса '+depositAvailable+' ₽?'))return;
            const r=await act('adminDepositConfirm',{code:b.code});
            if(r){A.depositFetchedAt=0;A.depositBalances=null;
              toast('Бронь оплачена из депозита: '+r.amount+' ₽');
              if(r.state)setState(r.state);else pollOnce();
              await showDepositReceipt({key:b.key,name:b.name,photo:b.photo,
                numbers:b.numbers,booking:b.code,amount:r.amount,
                event:b.event||A.st&&A.st.event&&A.st.event.number});
            }
          }},'💳 Подтвердить за счёт депозита'));
      }
      buttons.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: () => act('adminExtend', { code: b.code, hours: 1 }, '+1 час') }, '+1 ч'));
      buttons.push(h('button', { class: 'btn btn-danger btn-sm', onclick: () => confirmThen('Отменить бронь ' + b.code + '?', () => act('adminCancel', { code: b.code }, 'Отменена')) }, 'Отменить'));
    } else if (b.status === 'ИСТЕКЛА' || b.status === 'ОТМЕНЕНА') {
      buttons.push(h('button', { class: 'btn btn-soft btn-sm', onclick: () => act('adminRestore', { code: b.code }, 'Восстановлена с новым таймером') }, '♻ Восстановить'));
      buttons.push(h('button', { class: 'btn btn-ok btn-sm', onclick: () => act('adminConfirm', { code: b.code }, 'Подтверждена: ' + b.code) }, '✅ Подтвердить сразу'));
    } else if (b.status === 'ПОДТВЕРЖДЕНА') {
      if(/ОПЛАЧЕНО ИЗ ДЕПОЗИТА/i.test(String(b.note||''))) {
        buttons.push(h('button',{class:'btn btn-danger btn-sm',onclick:()=>confirmThen(
          'Отменить бронь '+b.code+' и вернуть списанные средства на депозит плательщика?',
          async()=>{const r=await act('adminDepositCancel',{code:b.code});
            if(r){A.depositFetchedAt=0;A.depositBalances=null;toast('Возврат: '+r.refunded+' ₽');
              if(r.state)setState(r.state);else pollOnce();}}
        )},'↩ Отменить и вернуть депозит'));
      }else{
        buttons.push(h('button', { class: 'btn btn-danger btn-sm', onclick: () => confirmThen('Отменить подтверждённую бронь ' + b.code + '?', () => act('adminCancel', { code: b.code }, 'Отменена')) }, 'Отменить бронь'));
      }
    }
    if(b.key&&/САМОСТОЯТЕЛЬНО/i.test(String(b.note||''))&&String(b.source||'').startsWith('friend:')){
      buttons.push(h('button',{class:'btn btn-soft btn-sm',onclick:()=>showDepositReceipt({
        key:String(b.source).slice(7),booking:b.code,name:b.name,photo:b.photo
      })},'🧾 Чек PNG'));
    }else if(b.key&&(/ОПЛАЧЕНО ИЗ ДЕПОЗИТА|Тестовый баланс:/i.test(String(b.note||'')))){
      buttons.push(h('button',{class:'btn btn-soft btn-sm',onclick:()=>showDepositReceipt({
        key:b.key,booking:b.code,name:b.name,photo:b.photo
      })},'🧾 Чек PNG'));
    }
    buttons.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: async (e) => { const ok = await copyText(b.code); e.target.textContent = ok ? 'Скопировано ✓' : 'Ошибка'; } }, '📋 Код'));
    const whoName = b.vkUrl ? h('a', { href: b.vkUrl, target: '_blank', rel: 'noopener noreferrer' }, b.name) : h('span', null, b.name);
    const who = h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '10px' } }, avatar(b.name, b.photo, 36), whoName);
    return h('section', { class: 'card bk' + (b.status === 'ОПЛАТА ЗАЯВЛЕНА' ? ' attn' : '') },
      h('div', { class: 'mine-top' }, h('span', { class: 'code' }, b.code), h('span', { class: 'status ' + cls }, label),
        h('span', { class: 'meta' }, fmtDT(b.created, off()) + ' · ' + (b.source || ''))),
      h('div', { class: 'who' }, who),
      h('div', { class: 'chips' }, b.numbers.map((n) => h('span', { class: 'chip' }, '№' + n))),
      timerLine(b), b.note ? h('div', { class: 'meta' }, '📝 ' + b.note) : null,
      h('div', { class: 'row-actions' }, buttons));
  }

  function confirmThen(text, fn) { if (window.confirm(text)) fn(); }

  // ───── Сетка и ручные операции ─────
  // UI-only state: neither filtering nor face reveal mutates any reservation.
  const GRID_FACE_MS = 6000;
  const GRID_STATUSES = {
    f: { label: 'Свободно', tile: 't-free' },
    p: { label: 'Ожидает', tile: 't-pend' },
    a: { label: 'Оплата заявлена', tile: 't-paid' },
    t: { label: 'Подтверждено', tile: 't-taken' },
    b: { label: 'Заблокировано', tile: 't-block' }
  };
  function gridFacesActive() { return !gridQuality.isLite() && A.gridFacesUntil > Date.now(); }
  function stopGridFaces(render) {
    clearTimeout(A.gridFacesTimer);
    A.gridFacesTimer = null;
    A.gridFacesUntil = 0;
    if (render && A.tab === 'grid' && A.st) renderTab();
  }
  function revealGridFaces() {
    clearTimeout(A.gridFacesTimer);
    A.gridFacesUntil = Date.now() + GRID_FACE_MS;
    A.gridFacesTimer = setTimeout(() => {
      A.gridFacesTimer = null;
      A.gridFacesUntil = 0;
      if (A.tab === 'grid' && A.st) renderTab();
    }, GRID_FACE_MS);
    renderTab();
  }
  function unlockBar(st) {
    const numbers = [...A.unlock.keys()].sort((a,b)=>a-b);
    const payload = {numbers,event:String(st.event.number),codes:Object.fromEntries(A.unlock)};
    return h('div',{class:'actionbar bok-admin-actionbar',role:'region','aria-label':'Разблокировка'},
      h('div',{class:'bok-admin-selection'},h('strong',null,'Выбрано: '+numbers.length),
        h('span',{class:'bok-admin-selection-numbers'},list(numbers))),
      h('div',{class:'bok-unlock-buttons'},
        h('button',{class:'btn btn-ghost btn-sm',onclick:()=>{A.unlock.clear();renderTab();}},'Сбросить'),
        h('button',{class:'btn btn-primary btn-sm',onclick:()=>{
          openModal([h('h3',null,'Разблокировать номерки?'),
            h('p',{class:'lead'},'Эфир №'+payload.event+' · Всего: '+numbers.length),
            h('p',null,list(numbers)),
            h('button',{class:'btn btn-primary btn-block',onclick:async e=>{
              const btn=e.currentTarget;
              btn.disabled=true;
              try {
                const r=await act('adminUnblock',payload,'Разблокировано: '+numbers.length);
                if(r){A.unlock.clear();closeModal();renderTab();}
              } finally {btn.disabled=false;}
            }},'Разблокировать выбранные'),
            h('button',{class:'btn btn-ghost btn-block',onclick:closeModal},'Отмена')]);
        }},'Разблокировать')));
  }

  function gridView() {
    const st = A.st;
    const current=new Map(st.tickets.map(t=>[t.n,t]));
    for(const [n,code] of A.unlock) if(current.get(n)?.s!=='b'||current.get(n).code!==code) A.unlock.delete(n);
    for(const n of A.sel) if(current.get(n)?.s!=='f') A.sel.delete(n);
    const counts = { f: 0, p: 0, a: 0, t: 0, b: 0 };
    const bookings = new Map(st.bookings.map(b => [String(b.code), b]));
    st.tickets.forEach(t => { if (Object.prototype.hasOwnProperty.call(counts, t.s)) counts[t.s]++; });
    const facesOn = gridFacesActive();
    const highlight = A.gridHighlight;
    const occupied = state => state === 'p' || state === 'a' || state === 't';
    const tiles = st.tickets.map(t => {
      const on = t.s==='b'?A.unlock.has(t.n):A.sel.has(t.n), isFree = t.s === 'f';
      const booked = occupied(t.s) && bookings.get(String(t.code));
      const showFace = !gridQuality.isLite() && facesOn && !!booked;
      const filtered = highlight !== null && t.s !== highlight;
      const label = GRID_STATUSES[t.s] ? GRID_STATUSES[t.s].label.toLowerCase() : 'неизвестен';
      const attrs = {
        type: 'button',
        class: 'tile bok-admin-ticket ' + (on ? 't-sel' : GRID_STATUSES[t.s] ? GRID_STATUSES[t.s].tile : '') +
          (showFace ? ' bok-admin-ticket-face' : '') +
          (filtered ? ' bok-admin-ticket-dimmed' : '') +
          (highlight === t.s ? ' bok-admin-ticket-spotlight' : ''),
        'aria-label': 'Номерок ' + t.n + ' — ' + (on ? 'выбран' : label) +
          (showFace ? ', ' + String(booked.name || 'участник') + '. Нажмите снова, чтобы открыть бронь' : ''),
        'aria-pressed': isFree || t.s==='b' ? String(on) : null,
        title: '№' + t.n + ' · ' + (showFace ? String(booked.name || 'Участник') : label),
        onclick: () => {
          if ((isFree && A.unlock.size)||(t.s==='b' && A.sel.size)) return toast('Сначала сбросьте текущий выбор');
          if(t.s==='b'){
            if(on) A.unlock.delete(t.n); else A.unlock.set(t.n,t.code);
            renderTab();
            return;
          }
          if (isFree) {
            if (on) A.sel.delete(t.n); else A.sel.add(t.n);
            renderTab();
          } else if (occupied(t.s) && !gridQuality.isLite() && !gridFacesActive()) {
            // First tap briefly reveals occupants; next tap opens original booking.
            revealGridFaces();
          } else openTicket(t);
        }
      };
      return h('button', attrs,
        showFace ? h('span', { class: 'bok-admin-ticket-face-image', 'aria-hidden': 'true' },
          avatar(booked.name || 'Участник', booked.photo || '', 64)) : null,
        h('span', { class: 'bok-admin-ticket-num' }, String(t.n)));
    });
    const nums = Array.from(A.sel).sort((a, b) => a - b);
    const all = st.tickets.length;
    const legendItems = Object.keys(GRID_STATUSES).map(state => {
      const item = GRID_STATUSES[state], active = highlight === state;
      return h('button', {
        type: 'button',
        class: 'bok-admin-status bok-admin-status-' + state +
          (active ? ' is-active' : '') + (highlight && !active ? ' is-muted' : ''),
        'aria-pressed': String(active),
        'aria-label': (active ? 'Снять подсветку: ' : 'Подсветить: ') + item.label + ', ' + counts[state] + ' номерков',
        onclick: () => { A.gridHighlight = active ? null : state; renderTab(); }
      },
        h('span', { class: 'bok-admin-status-mark ' + item.tile, 'aria-hidden': 'true' }),
        h('span', { class: 'bok-admin-status-name' }, item.label),
        h('strong', { class: 'bok-admin-status-count num' }, String(counts[state])));
    });
    const controls = A.unlock.size ? unlockBar(st) : nums.length ? h('div', {
      class: 'actionbar bok-admin-actionbar', role: 'region',
      'aria-label': 'Действия с выбранными номерками'
    },
      h('div', { class: 'bok-admin-selection' },
        h('span', { class: 'bok-admin-selection-caption' }, 'Выбрано номерков'),
        h('strong', { class: 'num' }, String(nums.length)),
        h('span', { class: 'bok-admin-selection-numbers' }, list(nums))),
      h('div', { class: 'bok-admin-action-buttons' },
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm bok-admin-reset',
          onclick: () => { A.sel.clear(); renderTab(); } }, 'Сбросить'),
        h('button', { type: 'button', class: 'btn btn-soft btn-sm bok-admin-block', onclick: blockSelected }, 'Заблокировать'),
        h('button', { type: 'button', class: 'btn btn-primary btn-sm bok-admin-manual', onclick: openManual }, 'Назначить вручную'),
        h('button', { type: 'button', class: 'btn btn-soft btn-sm bok-admin-deposit', onclick: openDepositFromGrid }, '💳 Из депозита'))) : null;
    return h('div', { class: 'bok-admin-grid-page bok-boutique-page' },
      h('section', { class: 'card bok-admin-grid-card' },
        h('header', { class: 'bok-admin-grid-heading' },
          h('div', null,
            h('span', { class: 'bok-admin-grid-eyebrow' }, 'BOK BODY · ЭФИР №' + st.event.number),
            h('h2', null, 'Сетка номерков')),
          h('div', { class: 'bok-admin-grid-total' },
            h('b', { class: 'num' }, String(all)),
            h('small', null, 'номерков'))),
        h('p', { class: 'bok-admin-grid-hint' },
          'Для разблокировки отметьте один или несколько заблокированных номерков. ', gridQuality.isLite()?'Выберите свободные номерки. Нажмите на занятый, чтобы открыть бронь.':'Выберите свободные номерки. Нажмите на занятый, чтобы на 6 секунд показать аватарки; повторный тап откроет бронь.'),
        h('section', { class: 'bok-admin-legend bok-boutique-legend', 'aria-label': 'Интерактивная легенда статусов' },
          h('div', { class: 'bok-admin-legend-heading' },
            h('h3', null, 'Статусы бронирования'),
            h('span', null, 'Всего ' + all)),
          h('div', { class: 'bok-admin-statuses' }, legendItems),
          h('p', { class: 'bok-boutique-legend-note' },
            highlight === null ? 'Нажмите на статус, чтобы подсветить соответствующие номерки.' :
            'Подсвечено: ' + GRID_STATUSES[highlight].label + '. Повторное нажатие снимет выделение.')),
        h('div', { class: 'bok-grid-mode-strip' },
          h('span', null, 'Оформление сетки'),
          h('div', { class:'bok-grid-mode-options', role:'group', 'aria-label':'Качество оформления' },
            h('button',{type:'button',class:'bok-grid-mode-option'+(!gridQuality.isLite()?' is-active':''),'aria-pressed':String(!gridQuality.isLite()),
              onclick:()=>{gridQuality.set('premium');renderTop();renderTab();}},'✦ Премиум'),
            h('button',{type:'button',class:'bok-grid-mode-option'+(gridQuality.isLite()?' is-active':''),'aria-pressed':String(gridQuality.isLite()),
              onclick:()=>{gridQuality.set('lite');stopGridFaces(false);renderTop();renderTab();}},'◈ Упрощённый'))),
        h('div', { class: 'bok-boutique-toolbar' },
          h('span', { class: 'bok-boutique-toolbar-label' }, gridQuality.isLite() ? 'Быстрый режим без аватарок' : facesOn ? 'Режим аватарок · 6 секунд' : 'Участники бронирования'),
          facesOn
            ? h('button', { type: 'button', class: 'bok-boutique-face-toggle is-active', onclick: () => stopGridFaces(true) },
              'Вернуться к номерам')
            : h('span', { class: 'bok-boutique-face-description' }, gridQuality.isLite()?'Нажмите для открытия брони':'Нажмите на занятую ячейку')),
        h('div', { class: 'grid bok-admin-grid bok-boutique-grid' + (facesOn ? ' is-faces' : ''),
          style: bookingGridStyle(st.tickets.length), role: 'group', 'aria-label': 'Номерки эфира' }, tiles),
        controls));
  }
  async function openDepositFromGrid() {
    const nums=Array.from(A.sel).sort((a,b)=>a-b);
    if(!nums.length)return toast('Выберите свободные номерки','bad');
    const balances=await act('adminDepositList');
    if(!balances)return;
    const funded=(balances.players||[]).filter(p=>Number(p.balance)>0)
      .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ru'));
    const accounts=new Map(funded.map(p=>[String(p.key),p]));
    const picker=h('select',{class:'input'},h('option',{value:''},'— Выберите участника с депозитом —'),
      ...funded.map(p=>h('option',{value:String(p.key)},String(p.name)+' · '+Number(p.balance)+' ₽')));
    const fundedList=h('div',{class:'msg',style:{marginTop:'12px'}},
      h('b',null,'Участники с ненулевым депозитом ('+funded.length+')'),
      ...(funded.length?funded.map(p=>h('div',{class:'meta',style:{padding:'4px 0'}},String(p.name)+' — '+Number(p.balance)+' ₽')):[h('p',{class:'hint'},'Положительных депозитов пока нет')]));
    const info=h('div',{class:'msg'},'Выберите участника для проверки баланса');
    const priceText=String(A.st.event.priceText||A.st.price||'');
    const matched=priceText.trim().match(/^(\d[\d\s]*)\s*(?:₽|руб\.?|рублей)?$/i);
    const price=matched?Number(matched[1].replace(/\s/g,'')):0;
    const update=()=>{
      const account=accounts.get(picker.value),balance=account?Number(account.balance):0,cost=price*nums.length;
      fill(info,h('b',null,'Баланс: '+balance+' ₽ · Списание: '+cost+' ₽'),
        h('div',{class:'meta'},!price?'Не удалось определить цену из настроек эфира':balance>=cost?'Средств достаточно':'Недостаточно средств для выбранных номерков'));
      submit.disabled=!picker.value||!price||balance<cost;
    };
    const submit=h('button',{class:'btn btn-primary btn-block',disabled:true,onclick:async()=>{
      const account=accounts.get(picker.value),cost=price*nums.length;
      if(!account||Number(account.balance)<cost)return toast('Недостаточно средств','bad');
      if(!confirm('Назначить '+list(nums)+' участнику '+account.name+' и списать '+cost+' ₽ с депозита?'))return;
      submit.disabled=true;
      const requestId='grid-'+Date.now()+'-'+Math.random().toString(36).slice(2);
      const r=await act('adminDepositBook',{key:picker.value,numbers:nums,requestId:requestId,note:'Назначено из сетки админки'});
      if(r){
        A.depositFetchedAt=0;A.sel.clear();closeModal();toast('Бронь оплачена из депозита');pollOnce();
        await showDepositReceipt({key:picker.value,name:account.name,photo:account.photo,
          numbers:nums,booking:r.booking,players:r.players});
      }else submit.disabled=false;
    }},'Назначить и списать с баланса');
    picker.addEventListener('change',update);
    openModal([h('h3',null,'💳 Бронирование из сетки'),
      h('p',{class:'lead'},list(nums)+' · '+nums.length+' шт.'),
      h('p',{class:'hint'},'Списание условных средств. Только для администратора.'),picker,info,submit,fundedList]);
  }

  function legend(bg, text) { return h('span', null, h('i', { style: { background: bg } }), text); }

  async function blockSelected() {
    const nums = Array.from(A.sel);
    const r = await act('adminBlock', { numbers: nums }, 'Заблокировано: ' + list(nums.sort((a, b) => a - b)));
    if (r) { A.sel.clear(); renderTab(); }
  }

  // ───── Модалка ─────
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
    if(order)document.addEventListener('keydown',onEsc);
    return sheet;
  }

  function openTicket(t) {
    const b = A.st.bookings.find((x) => x.code === t.code);
    if (t.s === 'b') {
      openModal([h('h3', null, 'Номерок №' + t.n), h('p', { class: 'lead' }, 'Заблокирован: участники не могут его занять.'),
        h('button', { class: 'btn btn-primary btn-block', onclick: async () => { const r = await act('adminUnblock', { numbers: [t.n] }, 'Разблокирован'); if (r) closeModal(); } }, 'Разблокировать')]);
      return;
    }
    if (!b) { openModal([h('h3', null, 'Номерок №' + t.n), h('p', { class: 'lead' }, 'Бронь не найдена (обновите страницу).')]); return; }
    openModal([h('h3', null, 'Номерок №' + t.n), bookingCard(b)]);
  }

  function openManual() {
    const nums = Array.from(A.sel).sort((a, b) => a - b);
    const name = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Имя (если пусто — возьмём из профиля ВК)', value: '' });
    const vk = h('input', { class: 'input', type: 'text', placeholder: 'vk.com/id… или vk.com/ник', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
    const preview = h('div', { class: 'msg' });
    const note = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Заметка (необязательно)' });
    const mode = h('select', { class: 'select' },
      h('option', { value: 'timer' }, 'Ожидает оплаты · с таймером'),
      h('option', { value: 'confirmed' }, 'Донат · сразу подтвердить'),
      h('option', { value: 'gift' }, 'Подарочный · 0 ₽'));
    mode.addEventListener('change',()=>{
      note.maxLength=mode.value==='gift'?40-giftPrefix.length-1:40;
      note.placeholder=mode.value==='gift'?'Например, за репост':'Заметка (необязательно)';
    });
    const err = h('div', { class: 'msg err' });
    let seq = 0, chosen = null;

    // Выбор из базы игроков (как список участников справа от сетки): поиск по имени
    const pickEl = h('div', null);
    const pickBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: togglePicker }, '👥 Выбрать из базы игроков');
    async function togglePicker() {
      if (pickEl.children.length) { fill(pickEl); return; }
      if (!A.players) {
        fill(pickEl, h('div', { class: 'hint' }, 'Загружаем игроков…'));
        const r = await act('adminPlayers');
        if (!r) { fill(pickEl); return; }
        A.players = r.players; A.rules = r.rules;
      }
      const q = h('input', { class: 'input', type: 'search', placeholder: 'Поиск по имени', autocomplete: 'off' });
      const box = h('div', { class: 'blist', style: { maxHeight: '32vh' } });
      const draw = () => {
        const t = norm(q.value.trim());
        const rows = window.BokPlayerSearch.filter(A.players,q.value,80);
        fill(box, rows.length ? rows.map((x) => h('div', { class: 'prow', style: { cursor: 'pointer' }, onclick: () => choose(x) },
          avatar(x.name, x.photo, 32),
          h('div', { class: 'pname' }, h('b', null, x.name),
            h('div', { class: 'chips' }, x.balance ? h('span', { class: 'bal' }, '🎟 ' + x.balance) : null, crosses(x.misses), x.frozen ? h('span', { class: 'frz' }, '❄') : null))))
          : h('div', { class: 'empty' }, A.players.length ? 'Никого не нашли' : 'В базе пока нет игроков'));
      };
      q.addEventListener('input', draw);
      draw();
      fill(pickEl, q, box);
      q.focus();
    }
    function choose(x) {
      chosen = x;
      seq++; resolved = { ok: true };
      vk.value = x.url || '';
      name.value = x.name;
      fill(pickEl);
      err.textContent = '';
      preview.className = 'msg';
      fill(preview, h('div', { class: 'profile-card' }, avatar(x.name, x.photo, 40),
        h('div', null, h('b', null, x.name), h('div', { class: 'meta' }, 'Игрок из базы' + (x.balance ? ' · 🎟 ' + x.balance : '') + (x.misses ? ' · пропусков: ' + x.misses : '')))));
    }

    // Как у участников: по ссылке определяем имя и фото профиля
    let resolved = null, pending = null, timer = null;
    async function resolve() {
      const v = vk.value.trim(), my = ++seq;
      err.textContent = ''; resolved = null;
      fill(preview);
      if (!v) return;
      preview.className = 'msg'; preview.textContent = 'Проверяем профиль…';
      const job = api.post('adminResolveVk', { password: A.pw, vkUrl: v });
      pending = job;
      const r = await job;
      if (my !== seq) return;
      pending = null;
      fill(preview);
      if (r.ok) {
        resolved = r;
        preview.className = 'msg';
        fill(preview, h('div', { class: 'profile-card' }, avatar(r.display, r.photo, 40),
          h('div', null, h('b', null, r.display), h('div', { class: 'meta' }, 'Имя и фото возьмём из профиля'))));
        if (!name.value.trim()) name.placeholder = 'Имя из профиля: ' + r.name;
      } else if (r.error && r.error.code === 'BAD_ACTION') {
        preview.className = 'msg err'; preview.textContent = 'Сервер (Apps Script) устарел: обновите Code.gs и создайте новую версию развёртывания.';
      } else if (r.error && r.error.needName) {
        preview.className = 'msg'; preview.textContent = 'Имя по ссылке определить не удалось — введите его вручную (или повторите проверку позже).';
      } else {
        preview.className = 'msg err'; preview.textContent = (r.error && r.error.message) || 'Ошибка проверки';
      }
    }
    const schedule = () => { chosen = null; clearTimeout(timer); timer = setTimeout(resolve, 600); };
    vk.addEventListener('change', () => { if (!chosen) resolve(); });
    const live=h('div',{class:'live-suggestions'});
    vk.addEventListener('input',async()=>{if(!A.players){const r=await act('adminPlayers');if(r){A.players=r.players;A.rules=r.rules;}}const t=norm(vk.value.trim());fill(live,t.length<2?null:window.BokPlayerSearch.filter(A.players||[],vk.value,8).map(p=>h('button',{class:'btn btn-soft btn-block',onclick:()=>{choose(p);fill(live);}},p.name)));});
    vk.addEventListener('input', schedule);
    vk.addEventListener('paste', schedule);

    const btn = h('button', { class: 'btn btn-primary btn-block', onclick: async () => {
      err.textContent = ''; btn.disabled = true;
      clearTimeout(timer);
      if (pending) await pending;   // дожидаемся определения имени по ссылке
      if(mode.value==='timer'&&!chosen&&!vk.value.trim()&&!window.confirm('По одному имени бронь не появится в кабинете VK ID. Создать её без привязки?')){btn.disabled=false;return;}
      const gift=mode.value==='gift';
      if(note.value.trim().startsWith(giftPrefix)||note.value.length>note.maxLength){
        btn.disabled=false;err.textContent='Уберите метку подарка из заметки или сократите её до '+note.maxLength+' символов.';return;
      }
      const r = await api.post('adminBook', { password: A.pw, name: name.value, vkUrl: vk.value, playerKey: chosen ? chosen.key : '', numbers: nums, mode: gift?'confirmed':mode.value, note: gift?giftPrefix+' '+note.value:note.value });
      btn.disabled = false;
      if (!r.ok) { err.textContent = r.error.message; return; }
      setState(r); A.sel.clear(); closeModal(); renderTab(); toast('Забронировано: ' + list(nums));
    } }, 'Забронировать ' + list(nums));
    openModal([h('h3', null, 'Ручная бронь'),
      h('div', { class: 'field' }, h('label', null, 'Ссылка на профиль ВК'), vk, live, h('div', { style: { margin: '8px 0' } }, pickBtn), pickEl, preview,
        h('div', { class: 'hint' }, 'Для оплаты в кабинете выберите игрока из базы или укажите его привязанный профиль ВК. По одному имени кабинет определить нельзя.')),
      h('div', { class: 'field' }, h('label', null, 'Имя'), name),
      h('div', { class: 'field' }, h('label', null, 'Режим'), mode),
      h('div', { class: 'field' }, h('label', null, 'Заметка'), note), err, btn]);
    vk.focus();
  }

  // ───── Поздравление победителя (не изменяет итоги эфира) ─────
  // Открытка: предпросмотр и экспорт используют один и тот же canvas.
  function shipmentInfo(status,ship,ms=nowMs()){
    const badge=(text,background,color)=>({text,style:{background,color,borderRadius:'8px',padding:'5px 7px',fontWeight:'700',fontSize:'13px',lineHeight:'1.35'}});
    if(status==='Получен')return badge(status,'#d6f5e1','#105932');
    if(status==='Отправлен')return badge(status,'#dfeeff','#174c8d');
    const days=Math.floor(Date.parse(ship)/86400000)-Math.floor((ms+10800000)/86400000);
    if(!Number.isFinite(days))return badge('Нет даты','#eef0f3','#505560');
    if(days<0)return badge('Просрочка '+(-days)+' дн.','#ffe0df','#982124');
    if(!days)return badge('Сегодня','#ffe6c3','#873900');
    const word=days%100>=11&&days%100<=14?'дней':days%10===1?'день':[2,3,4].includes(days%10)?'дня':'дней';
    return badge(days+' '+word,...(days<=3?['#fff0c4','#775000']:['#e3f4f1','#145c58']));
  }
  function winnerRegistry(shop=false){
    const root=h('section',{class:'card',style:{minWidth:'0',overflowWrap:'anywhere'}});
    const title=h('h2',null,shop?'Заказы мастерской':A.tab==='workload'?'Загрузка мастерской':'Реестр · выигрыши, обмены и заказы');
    const btn=(text,onclick,primary=false)=>h('button',{type:'button',class:'btn btn-block '+(primary?'btn-primary':'btn-soft'),onclick},text);
    const field=(title,input)=>h('label',{class:'field',style:{display:'block',minWidth:'0'}},title,input);
    const choice=(name,items)=>h('select',{class:'select','aria-label':name,onchange:draw,style:{width:'100%'}},
      items.map(x=>h('option',{value:x},x)));
    const date=v=>v?v.split('-').reverse().join('.'):'не назначена';
    const list=h('div',{style:{maxHeight:'55vh',overflowY:'auto',overscrollBehavior:'contain',padding:'4px'}});
    const count=h('p',{class:'hint','aria-live':'polite'});
    const search=h('input',{class:'input',type:'search',placeholder:shop?'Имя, заказ или модель':'Имя, эфир или конфигурация','aria-label':'Поиск победителей',oninput:draw});
    const visibility=choice('Видимость',['Открытые','Скрытые','Все записи']);
    const sort=choice('Сортировка',['Сначала новые','Сначала старые','Ближайшая отгрузка','По имени','По номеру эфира','По этапу']);
    const kind=choice('Вид заказа',['Показать все','ПОБЕДА','ОБМЕН','ЗАКАЗ']);
    const today=()=>new Date(nowMs()+10800000).toISOString().slice(0,10);
    const payments=choice('Оплата',['Все','Не оплачено','Оплачено','Не требуется','Не указано']);
    const payment=w=>w.paidOn?2:Number(w.due)>0?1:w.due==='0'?3:4;
    let pricing,people,deadlineFilter,all=[],lastStage=0;
    const overview=h('details',{open:A.tab==='workload',style:{margin:'6px 0'}});
    const money=n=>Number(n).toLocaleString('ru-RU')+' ₽';
    const short=v=>String(v||'').replace(/Дополнительные /gi,'+').replace(/ в цвет тела/g,'').replace(/Анатомический модуль живота[^;]*/g,'Живот 18+').replace(/Адаптация шеи и шарнира под голову/g,'Шея').replace(/Замена стоп · /g,'').replace(/Верх бёдер · пара · Замена на /g,'Бедро ').replace(/Удлинить голени на 10 мм · пара/g,'Голени +10 мм').replace(/Изменить форму и полноту голеней · пара/g,'Форма голеней').replace(/Изменить размер штатных стоп · пара/g,'Размер стоп').replace(/ вместо плоской/g,'').replace(/Индивидуальное моделирование/g,'Моделирование').replace(/Комплект Paola Reina из трёх шарниров/g,'Шея PR ×3').replace(/ · пара/g,'').replace(/; /g,' • ');
    function inPeriod(w,n){
      if(!n)return true;
      if(['Отправлен','Получен'].includes(w.status))return false;
      const days=(Date.parse(w.ship)-Date.parse(today()))/86400000;
      return n===1?days<0:n===2?days>=0&&days<7:!w.ship;
    }
    function dashboard(){
      const pool=items.filter(w=>!w.hidden);
      const total=xs=>xs.reduce((a,w)=>a+(w.qty??1),0);
      function tile(label,xs,phase,range){
        return h('button',{class:'btn btn-soft',type:'button',style:{display:'block',fontSize:'14px',padding:'8px',lineHeight:1.3,whiteSpace:'normal'},onclick:()=>{
          search.value='';[people,visibility,kind,payments].forEach(e=>e.selectedIndex=0);
          deadlineFilter.selectedIndex=range;filter.selectedIndex=phase;sort.selectedIndex=2;draw();count.scrollIntoView?.({block:'center'});
        }},h('b',{style:{display:'block',fontSize:'20px'}},total(xs)+' тел'),label,h('small',{style:{display:'block'}},'Записей · '+xs.length));
      }
      fill(overview,h('summary',{style:{fontWeight:700,cursor:'pointer',padding:'6px 0'}},'Загрузка · до отправки '+total(pool.filter(w=>!['Отправлен','Получен'].includes(w.status)))+' тел · просрочено '+pool.filter(w=>inPeriod(w,1)).length),
        h('div',{class:'hint'},'Открытые записи без скрытых. Нажмите на этап для отбора.'),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(128px,1fr))',gap:'5px'}},
          stages.map((s,i)=>tile(s==='Отправлен'?'В пути':s,pool.filter(w=>w.status===s),i+1,0)),
          ['Просрочено','Ближайшие 7 дней','Без даты'].map((s,i)=>tile(s,pool.filter(w=>inPeriod(w,i+1)),0,i+1))));
    }
    function prices(){
      if(!pricing)return null;
      const inputs=[];
      const box=h('details',{class:'bm-prices'},h('summary',null,'Цены услуг и опций'),
        h('p',null,'Выберите категорию и измените цену в рублях. Новые цены применятся при следующем расчёте. Сохранённые заказы останутся без изменений.'),
        pricing.groups.map(g=>h('details',null,h('summary',null,g.name),g.items.map(t=>(t.choices||[t]).filter(a=>a.value!=='base').map(a=>{
          const input=h('input',{class:'input',type:'number',min:0,max:999999,value:String(a.price),style:{width:'108px'}});
          inputs.push([t.id+'_'+(a.value||'item'),input]);
          return h('label',{class:'bp-price-edit'},h('span',null,t.label+(a.name?' · '+a.name:''),h('small',null,'₽'+(t.unit?' / '+t.unit:''))),input);
        })))),
        btn('Сохранить цены услуг и опций',async()=>{
          if(inputs.some(([,e])=>!/^\d{1,6}$/.test(e.value)))return toast('Проверьте цены','bad');
          const r=await act('adminOptionPrices',{rev:pricing.rev,prices:Object.fromEntries(inputs.map(([k,e])=>[k,+e.value]))});
          if(r){pricing=r.pricing;box.open=false;toast('Прайс обновлён');}
        }));
      return box;
    }
    function mergeDialog(base){
      const picks=items.filter(a=>a.key===base.key&&a.mergeable&&a.id!==base.id).map(a=>({a,box:h('input',{type:'checkbox',onchange:recount})}));
      const note=h('p',{class:'msg'}),selected=()=>[base,...picks.filter(p=>p.box.checked).map(p=>p.a)];
      const total=k=>selected().reduce((s,a)=>s+a[k],0);
      const info=a=>date(a.won)+' · '+a.tickets+' ном. · '+money(a.discount)+' · '+(a.model||'без модели');
      const proceed=btn('Собрать один заказ',()=>{
        if(selected().length<2)return;
        const chosen=selected(),discount=total('discount');
        const next={...base,id:'shop:'+crypto.randomUUID(),create:true,rev:0,event:'',mergeable:false,
          merge:chosen.map(({id,rev,discount,tickets})=>({id,rev,discount,tickets})),tickets:total('tickets'),discount,
          due:base.cost?String(Math.max(0,+base.cost-discount)):'',status:'Согласование конфигурации',
          spec:{config:base.spec?.config,detail:base.spec?.detail,approved:false},qty:1};
        edit(next);
      },true);
      function recount(){proceed.disabled=selected().length<2;note.textContent=total('tickets')+' номерков · '+money(total('discount'));}
      openModal([h('h3',null,'Объединить обмены · '+base.name),h('strong',null,info(base)),
        h('p',{class:'hint'},'За основу берём открытый заказ, включая доставку. Остальные записи дадут только скидку. Проверьте, что скидки ещё не использованы.'),
        picks.map(({a,box})=>h('label',{class:'sw',style:{padding:'8px 0',display:'flex'}},box,info(a))),
        note,proceed],{kind:'обмен'});recount();
    }
    let historyRate;
    function createOrder(archive=false,past=false){
      const tickets=h('input',{class:'input',inputmode:'numeric',maxlength:6,placeholder:'Например, 30'});
      const discount=h('input',{class:'input',inputmode:'numeric',maxlength:9,placeholder:'Сумма в рублях'});
      let manual=false;
      discount.addEventListener('input',()=>{manual=!!discount.value.trim();});
      tickets.addEventListener('input',()=>{
        if(!manual)discount.value=tickets.value&&Number.isFinite(historyRate)?String(Math.round(Number(tickets.value)*historyRate)):'';
      });
      const event=h('input',{class:'input',inputmode:'numeric',placeholder:'Номер эфира'});
      const lookup=adminPlayerLookup('Имя или ссылка ВК нового клиента',true),name=h('input',{class:'input',maxlength:180,placeholder:'Имя заказчика'});
      const proceed=btn('К оформлению',async()=>{
        if(lookup.input.value.trim()&&name.value.trim())return toast('Выберите один способ указать клиента','bad');
        const p=lookup.input.value.trim()?await lookup.get():null;
        if(!proceed.isConnected)return;
        if(!p&&!name.value.trim())return toast('Выберите клиента или введите имя','bad');
        if(past&&(!/^[1-9]\d{0,5}$/.test(tickets.value.trim())||!/^\d{1,9}$/.test(discount.value.trim())))return toast('Проверьте номерки и скидку','bad');
        if(archive&&!/^\d{1,8}$/.test(event.value.trim()))return toast('Укажите номер эфира','bad');
        edit({create:true,orderVk:p?.orderVk,vkId:p?.vkId,id:'shop:'+crypto.randomUUID(),rev:0,key:p?String(p.key):'',name:p?p.name:name.value.trim(),
          ...(past?{pastExchange:true,tickets:Number(tickets.value),discount:Number(discount.value)}:{}),
          kind:past?'ОБМЕН':archive?'ПОБЕДА':'ЗАКАЗ',event:archive?event.value.trim():'',archive:archive?event.value.trim():undefined,won:archive||past?'':today(),ship:'',notes:'',status:archive||past?'Получен':'Новый заказ',parcel:[],hidden:false});
      },true);
      openModal([h('h3',null,past?'Старый обмен':archive?'Старый выигрыш без начислений':'Новый заказ мастерской'),archive?event:null,
        past?[h('p',{class:'hint'},'Баланс не изменится. Проверьте сумму скидки по курсу на дату обмена.'),
          h('div',{class:'bp-admin-pair'},field('Номерков',tickets),field('Скидка, ₽',discount))]:null,h('b',null,'Клиент по имени или ссылке ВК'),lookup.container,
        h('p',{class:'hint'},'Вставьте ссылку ВК. Если клиента ещё нет, его кабинет будет создан при сохранении заказа.'),
        field('Или заказ без привязки к VK',name),proceed],{kind:past?'обмен':archive?'выигрыш':'заказ'});
    }
    let models;
    function catalog(){
      const box=h('details',{style:{margin:'12px 0'}}),rows=h('div',{style:{maxHeight:'42vh',overflowY:'auto'}});
      const draft=[];
      function add(name='',price=''){
        const title=h('input',{class:'input',maxlength:120,value:name,placeholder:'Название модели','aria-label':'Название модели'});
        const cost=h('input',{class:'input',inputmode:'numeric',maxlength:9,value:String(price),placeholder:'Цена, ₽','aria-label':'Цена, ₽'});
        const pair={title,cost};
        const row=h('div',{style:{display:'grid',gridTemplateColumns:'minmax(0,1fr) 90px 44px',gap:'6px',margin:'5px 0'}},
          title,cost,h('button',{type:'button',class:'btn btn-soft','aria-label':'Удалить модель '+name,onclick:()=>{draft.splice(draft.indexOf(pair),1);row.remove();}},'×'));
        draft.push(pair);rows.append(row);return title;
      }
      function reset(){fill(rows);draft.length=0;models.items.forEach(([n,p])=>{if(n!=='3D печать')add(n,p);});}
      const save=btn('Сохранить каталог',async()=>{
        const items=draft.map(x=>[x.title.value.trim(),x.cost.value.trim()]);
        if(items.some(([n])=>['3D печать','Услуги мастерской'].includes(n)))return toast('Измените цену услуги в прайсе услуг и опций','bad');
        if(items.some(([n,p])=>!n||!/^\d{1,9}$/.test(p)))return toast('Введите название и цену в рублях','bad');
        save.disabled=true;
        try{
          const r=await act('adminModelsSave',{rev:models.rev,items:models.items.filter(([n])=>n==='3D печать').concat(items.map(([n,p])=>[n,Number(p)]))});
          if(r){models=r.models;reset();box.open=false;toast('Каталог сохранён');}
        }finally{save.disabled=false;}
      },true);
      reset();
      fill(box,h('summary',{style:{cursor:'pointer',fontWeight:'700'}},'Каталог моделей и цен'),
        h('p',{class:'hint'},'Изменения действуют при выборе модели. Цены в оформленных заказах останутся прежними.'),
        rows,btn('+ Добавить модель',()=>add().focus()),save,btn('Отменить изменения',reset));
      return box;
    }
    let historyRows=[],items=[],stages=[],filter,available={};
    function draw(){
      const term=norm(search.value.trim().replace(/^№/,''));
      const rows=items.filter(w=>(!people.selectedIndex||people.value===(w.key||w.name))&&inPeriod(w,deadlineFilter.selectedIndex)&&(!payments.selectedIndex||payment(w)===payments.selectedIndex)&&(!kind.selectedIndex||w.kind===kind.value)&&(visibility.selectedIndex===2||w.hidden===(visibility.selectedIndex===1))&&
        (!filter.selectedIndex||w.status===filter.value)&&norm([w.id,w.kind,w.pastExchange?'старый обмен':'',w.key,w.vkId,w.tickets,w.discount,w.recipient,w.name,w.event,w.notes,w.model,w.mods,w.options,...(w.parcel||[]).map(g=>g.title)].join(' ')).includes(term));
      rows.sort((a,b)=>{
        const recent=b.won.localeCompare(a.won)||b.event.localeCompare(a.event,'ru',{numeric:true});
        switch(sort.selectedIndex){
          case 1:return -recent;
          case 2:return (a.ship||'9999').localeCompare(b.ship||'9999')||recent;
          case 3:return a.name.localeCompare(b.name,'ru')||recent;
          case 4:return a.event.localeCompare(b.event,'ru',{numeric:true})||recent;
          case 5:return stages.indexOf(a.status)-stages.indexOf(b.status)||recent;
          default:return recent;
        }
      });
      count.textContent='Показано '+rows.length+' из '+items.length+' · скрыто '+items.filter(w=>w.hidden).length;
      const grid='80px 1.25fr 1fr 1fr 75px 1.6fr .8fr 83px 1fr 85px 100px';
      const labels=[shop?'Заказ':'Тип / №',shop?'Клиент':'Участник','Тело / услуги','Модификации','Стоимость','Опции','Подарки','Даты','Этап','До отправки','Оплата'];
      const cell=(v,i)=>h('span',{class:'wrCell',title:v||'—',style:i===8?{
        color:({'Готов к отгрузке':'#70470a','Отправлен':'#174c8d','Получен':'#105932'})[v]||'#52466f',
        background:({'Готов к отгрузке':'#fff0c4','Отправлен':'#dfeeff','Получен':'#d6f5e1'})[v]||'#f1edf9',
        borderRadius:'8px',padding:'5px',fontWeight:'600',display:'block'}:null},h('small',{class:'wrLabel'},labels[i]),v||'—');
      const deadline=w=>{
        const info=shipmentInfo(w.status,w.ship);
        return h('span',{style:info.style},h('small',{class:'wrLabel'},['Отправлен','Получен'].includes(w.status)?'Доставка':'До отправки'),info.text);
      };
      const giftText=w=>(w.parcel||[]).map(g=>g.title).join(', ');
      fill(list,h('style',null,`
        .adm-wrap:has(.wrLine){max-width:1380px}.wrLine{display:grid;grid-template-columns:${grid};min-width:940px;gap:5px;align-items:center;padding:5px 4px;text-align:left;width:100%;border:0;border-bottom:1px solid #dfd6ce;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:1.22;cursor:pointer}
        .wrLine:nth-child(even){background:#98724509}.wrLine:hover,.wrLine:focus-visible{background:#e8c79336}
        .wrLine.wrHead{position:sticky;top:0;background:#f4ede5;color:#47382d;font-weight:700;cursor:default;z-index:1}
        .wrCell{min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
        .wrCell:nth-child(2),.wrCell:nth-child(5){font-weight:700}.wrLabel{display:none}.wrCell:nth-child(1){white-space:pre-line;font-weight:700;color:#713d91;display:block}.wrCell:nth-child(4),.wrCell:nth-child(6){display:block;font-size:13px}.wrLine:hover{background:#fff3e5}
        @media(max-width:950px){.wrLine.wrHead{display:none}.wrLine{min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:6px;padding:10px 3px}.wrCell:nth-child(2),.wrCell:nth-child(9){grid-column:span 2}.wrCell:nth-child(6){grid-column:span 2}.wrLabel{display:block;opacity:.72;font-size:12px}.wrCell{-webkit-line-clamp:3}}
      `),rows.length?[h('div',{class:'wrLine wrHead'},labels.map(x=>h('span',null,x))),
        rows.map(w=>h('button',{type:'button',class:'wrLine',onclick:()=>edit(w),'aria-label':'Изменить карточку '+w.name+' №'+w.event},
          [w.kind==='ОБМЕН'?(w.pastExchange?'Старый обмен\n':'Обмен\n')+w.tickets+' ном.':w.kind==='ЗАКАЗ'?'Заказ\n'+w.id.slice(-6):'Эфир №'+w.event,w.name+(w.hidden?' · скрыт':''),(w.qty>1?w.qty+' × ':'')+(w.model||''),short(w.mods),w.cost?money(w.cost):'',short(w.options),
           giftText(w)||((available[w.key]||[]).length?'К выбору: '+available[w.key].length:''),
           date(w.won)+' → '+(w.ship?date(w.ship):'—'),w.refunded?w.status:w.spec?.approved===false?'На согласовании':w.status==='Отправлен'?'В пути':w.status].map(cell),deadline(w),
          h('span',{style:{fontWeight:600,color:w.paidOn?'#126442':Number(w.due)>0?'#ab3218':'#63594f'}},
            h('small',{class:'wrLabel'},shop?'Оплата':'Доплата'),
            Number(w.due)>0?Number(w.due).toLocaleString('ru-RU')+' ₽':'',
            h('div',null,w.refunded?(w.refundPending?'Сверить журнал':'Возврат '+w.refunded+' ном.'):w.paidOn?'✓ Оплачено '+date(w.paidOn):Number(w.due)>0?'Не оплачено':w.due==='0'?'Не требуется':'Не указано'),
            w.refunded?null:h('div',{style:{fontSize:'12px',color:w.freightPaid?'#126442':'#85461d'}},'Доставка · '+(w.freight==='0'?'бесплатно':(w.freight?money(Number(w.freight))+' · ':'')+(w.freightPaid?'оплачена':'не оплачена'))))))]:
        h('p',{class:'hint'},'Нет записей по выбранным условиям.'));
    }
    function edit(w){
      const orderBase={...w};
      w={...Nomerok.deliveryDraft(w,historyRows)};
      if(w.refunded)return openModal([h('h3',null,w.name),h('p',null,w.status+' · '+w.refunded+' ном.'),h('p',null,w.model+' · '+w.options)]);
      const svc='Услуги мастерской';
      const choices=models.items.filter(([n])=>n!=='3D печать');
      if(pricing?.groups.some(g=>g.service))choices.unshift([svc,0]);
      const cancel=btn('Отменить обмен и вернуть '+w.tickets+' ном.',async()=>{
        if(!confirm(w.name+' · Вернуть на накопительный баланс '+w.tickets+' номерков и отменить '+(w.spec?.sources?'весь объединённый заказ':'обмен')+'? Убедитесь, что скидка не использована.'))return;
        cancel.disabled=true;
        try{
          const r=await act('adminExchangeRefund',{id:w.id,rev:w.rev,tickets:w.tickets});
          if(!r)return;
          A.players=null;api.invalidateBalances?.();api.clearPrivateCabinet?.();
          closeModal();toast('Возвращено '+r.refunded+' ном. · Баланс '+r.balance);await load();
        }finally{cancel.disabled=false;}
      });
      cancel.style.color='#922d22';cancel.style.background='#ffe3da';
      const shop=w.kind==='ЗАКАЗ';
      const input=(key,n,placeholder)=>h('input',{class:'input',type:'text',value:w[key]||'',maxlength:n,placeholder});
      const model=input('model',120,'Например, Полина'),cost=input('cost',9,'В рублях');
      cost.setAttribute('inputmode','numeric');
      const amount=input('due',9,'Сумма в рублях');
      amount.setAttribute('inputmode','numeric');
      const paid=h('select',{class:'select','aria-label':'Статус оплаты'},h('option',{value:'no'},'Не оплачено'),h('option',{value:'yes'},'Оплачено'));
      paid.value=w.paidOn?'yes':'no';
      const paidOn=h('input',{class:'input',type:'date',max:today(),value:w.paidOn||'','aria-label':'Дата оплаты'});
      const paymentBox=h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:'8px'}},
        field('Статус оплаты',paid),field('Дата оплаты',paidOn));
      function syncPayment(){
        paymentBox.style.display=Number(amount.value)>0?'grid':'none';
        paidOn.disabled=paid.value!=='yes';
        if(paidOn.disabled)paidOn.value='';
        if(!paidOn.disabled&&!paidOn.value)paidOn.value=today();
      }
      function calculate(){
        if(!cost.value.trim()||!/^\d{1,9}$/.test(cost.value.trim()))return;
        amount.value=String(Math.max(0,Number(cost.value)-(Number(w.discount)||0)));syncPayment();
      }
      const canCalculate=shop||w.kind==='ОБМЕН'&&w.discount!=null;
      if(canCalculate&&!amount.value)calculate();
      amount.addEventListener('input',syncPayment);paid.addEventListener('change',syncPayment);
      cost.addEventListener('input',()=>{if(canCalculate&&paid.value!=='yes')calculate();});syncPayment();
      const recipient=input('recipient',180,'ФИО получателя');
      const pick=h('select',{class:'select','aria-label':'Модель тела',style:{width:'100%'},onchange:()=>{
        const row=choices[pick.selectedIndex-1];
        if(row){
          const only=row[0]===svc;
          if(only)qty.value='0';else if(model.value===svc)qty.value='1';
          model.value=row[0];cost.value=String(row[1]);
          if(only)optionPanel.open=true;
          if(parts)applyQuote();if(canCalculate&&paid.value!=='yes')calculate();pick.selectedIndex=0;}
      }},h('option',null,'Модель или услуги'),choices.map(([n,p])=>h('option',null,n===svc?n:n+' · '+p.toLocaleString('ru-RU')+' ₽')));
      const options=h('textarea',{class:'input',rows:3,maxlength:800,placeholder:'Дополнительные детали'},w.options||'');options.value=w.options||'';
      const qty=h('input',{type:'number',class:'input',min:0,max:999,value:String(w.qty??1)});
      const approved=h('input',{type:'checkbox',checked:w.spec?.approved===true,'aria-label':'Утверждено мастерской'});
      const approval=w.spec?.approved!=null||w.merge;
      const quoteNote=h('div',{class:'hint'});
      let recalculated=false;
      const parts=pricing?window.BokParts(pricing,w.spec?.config||{},applyQuote):null;
      parts?.services(model.value===svc);
      const preset=w.spec?.config&&parts?parts.read().text:'';
      const saved=w.options||'';
      const remainder=preset&&saved===preset?'':preset&&saved.startsWith(preset+'; ')?saved.slice(preset.length+2):saved;
      const manualOptions=h('input',{class:'input',maxlength:800,placeholder:'Дополнительные пожелания',value:remainder});
      function quote(){
        const base=choices.find(([n])=>n===model.value.trim());
        parts?.services(model.value.trim()===svc);
        const o=parts?.read();
        if(!base||!o?.valid||base[0]===svc&&!o.sum)return null;
        return {...o,total:base[1]+o.sum};
      }
      function applyQuote(){
        if(!model.value.trim()&&pricing?.groups.some(g=>g.service&&g.items.some(t=>parts.read().config[t.id]))){
          model.value=svc;qty.value='0';model.dispatchEvent(new Event('change'));
        }
        const q=quote();recalculated=true;
        if(!q){quoteNote.textContent='Выберите модель или укажите количество услуг.';return;}
        cost.value=String(q.total);
        options.value=[q.text,manualOptions.value.trim()].filter(Boolean).join('; ');
        quoteNote.textContent='По прайсу · '+money(q.total)+' · итог можно изменить вручную.';
        if(canCalculate&&paid.value!=='yes')calculate();
      }
      const optionPanel=parts?h('details',{class:'bp-editor',open:!!w.spec?.config},
        h('summary',{style:{fontWeight:700,cursor:'pointer'}},'Услуги и опции с расчётом цены'),
        h('p',{class:'hint'},'Укажите количество услуг. К телу можно добавить услуги и опции. Итог за несколько тел укажите вручную.'),
        parts.groups,manualOptions,btn('Пересчитать по прайсу',applyQuote),quoteNote):null;
      manualOptions.addEventListener('input',()=>{
        options.value=[recalculated?parts.read().text:preset,manualOptions.value.trim()].filter(Boolean).join('; ');
      });
      const variants=['Удлинённые голени','Пухлые голени','Грудь №1','Грудь №2','Грудь №3','Шарнирная стопа','Обычная стопа','Пирожок 18+','Шарнирное бедро','Поворотное бедро','Цельное бедро','Набор для самостоятельной сборки'];
      const key=v=>v.trim().toLowerCase().replace(/ё/g,'е').replace(/№\s+/g,'№');
      const original=(w.mods||'').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);
      const extra=h('input',{class:'input',maxlength:600,placeholder:'Другие модификации',value:original.filter(x=>!variants.some(v=>key(v)===key(x))).join(', ')});
      const heading=h('summary',{style:{cursor:'pointer',padding:'10px',fontWeight:'600',overflowWrap:'anywhere'}});
      const chosenMods=()=>boxes.filter(b=>b.box.checked).map(b=>b.name);
      const updateMods=()=>{
        const names=chosenMods().concat(extra.value.trim()||[]);
        heading.textContent='Без доплаты · '+(names.length?names.join(', '):'Выбрать модификации');
      };
      extra.setAttribute('aria-label','Другие модификации без доплаты');
      extra.addEventListener('input',updateMods);
      const boxes=variants.map(name=>{
        const box=h('input',{type:'checkbox','aria-label':name,onchange:updateMods,style:{width:'19px',height:'19px',flexShrink:'0'}});
        box.checked=original.some(x=>key(x)===key(name));return {name,box};
      });
      updateMods();
      const menu=h('details',{class:'free-mods',style:{border:'1px solid #a8cfc0',background:'#f1faf6',color:'#195d47',borderRadius:'12px',margin:'10px 0'}},heading,
        h('div',{style:{padding:'0 10px 10px'}},
          h('p',{class:'hint'},'Выбор здесь не меняет цену. Если модификация уже выбрана в платных опциях, сначала снимите её там.'),
          h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:'4px',marginBottom:'8px'}},
            boxes.map(({name,box})=>h('label',{style:{display:'flex',gap:'9px',padding:'8px',minHeight:'44px',background:'#fff',borderRadius:'9px',alignItems:'center',cursor:'pointer',lineHeight:'1.3'}},box,name))),
          extra));
      const originalSelection=chosenMods().join(', '),originalExtra=extra.value;
      const contact=/^[1-9]\d{0,14}$/.test(w.vkId)?h('a',{class:'btn btn-soft btn-block',target:'_blank',rel:'noopener noreferrer',
        href:'https://vk.ru/gim227093583/convo/'+w.vkId+'?entrypoint=list_all'},shop?'Связаться с клиентом в ВК':'Связаться с победителем в ВК'):h('p',{class:'hint'},'Для связи проверьте привязку VK ID участника.');
      const address=input('address',500,'Город, улица, дом'),pvz=input('pvz',250,'ОЗОН, Яндекс, СДЭК, WB, Почта РФ'),phone=input('phone',48,'+7');
      phone.setAttribute('type','tel');
      const deliveryInputs={recipient,phone,address,pvz};
      const inherited=Object.keys(deliveryInputs).some(k=>w[k]&&!String(orderBase[k]||'').trim());
      const deliveryHint=h('p',{class:'hint',role:'status'},inherited?'Подставлены данные из истории клиента. Проверьте их перед сохранением.':!w.key?'Для поиска доставки выберите клиента из базы при создании заказа.':'');
      const fillDelivery=btn('Заполнить из истории',()=>{
        const current={...w};
        for(const [k,el] of Object.entries(deliveryInputs))current[k]=el.value.trim();
        const draft=Nomerok.deliveryDraft(current,historyRows,false,true);
        let count=0;
        for(const [k,el] of Object.entries(deliveryInputs)){
          if(!current[k]&&draft[k]){el.value=draft[k];count++;}
        }
        deliveryHint.textContent=count?'Заполнено полей · '+count+'. Проверьте данные и нажмите «Сохранить».':
          Object.keys(deliveryInputs).every(k=>current[k])?'Все поля уже заполнены.':'В истории клиента нет подходящих данных для пустых полей.';
      });
      const copyField=(label,el)=>h('div',{style:{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto',alignItems:'end',gap:'6px',marginBottom:'8px'}},
        field(label,el),h('button',{class:'btn btn-soft btn-sm',type:'button','aria-label':'Копировать · '+label,onclick:async()=>{
          if(!el.value.trim())return toast('Поле не заполнено','bad');
          try{if(await copyText(el.value.trim()))return toast('Скопировано');}catch(_){}
          el.focus();el.select();toast('Текст выделен. Выберите «Копировать».');
        }},'Копировать'));
      const gifts=[...(w.parcel||[]),...(available[w.key]||[])].map(g=>{
        const box=h('input',{type:'checkbox'});box.checked=(w.parcel||[]).some(x=>x.id===g.id);
        return {g,box};
      });
      const packing=h('fieldset',{style:{minWidth:'0',border:'1px solid #d6c6b8',borderRadius:'12px'}},
        h('legend',null,'Подарки в посылке'),
        gifts.length?h('p',{class:'hint'},'Выбранные подарки резервируются после сохранения. Получение отмечайте отдельно. Снимите отметку, чтобы освободить подарок.'):h('p',null,'Нет доступных изделий из каталога'),
        gifts.map(({g,box})=>h('label',{style:{display:'flex',gap:'8px',alignItems:'center',padding:'6px 0'}},box,g.title+' · '+(/^\d+$/.test(g.event)?'эфир №':'')+(g.event||'без номера')+' · '+g.id.slice(-5))));
      const status=choice('Этап',stages);status.value=w.status;status.removeEventListener('change',draw);
      const won=h('input',{class:'input',type:'date',value:w.won});
      if(w.pastExchange)won.max=today();
      const freight=input('freight',9,'Не указана');
      freight.setAttribute('inputmode','numeric');
      const auto=h('option',{value:'auto'},'Авто');
      const freightPay=h('select',{class:'select','aria-label':'Оплата доставки'},auto,
        h('option',{value:'yes'},'Оплачена'),h('option',{value:'no'},'Не оплачена'));
      freightPay.value=w.freightPay||'auto';
      const ship=h('input',{class:'input',type:'date',value:w.ship});
      const notes=h('textarea',{class:'input',rows:5,maxlength:3000,style:{height:'auto',width:'100%'}},w.notes);
      const hidden=h('input',{type:'checkbox',checked:w.hidden});
      const error=h('p',{class:'msg err',role:'alert'});
      const save=btn('Сохранить',async()=>{
        if(!/^\d{0,9}$/.test(freight.value.trim())){error.textContent='Укажите стоимость доставки целым числом в рублях.';return;}
        if(w.pastExchange&&won.value>today()){error.textContent='Дата обмена не может быть в будущем.';return;}
        if(!won.value||ship.value&&ship.value<won.value){error.textContent='Укажите дату заказа и проверьте дату отгрузки.';return;}
        if(!/^\d{0,9}$/.test(cost.value.trim())){error.textContent='Укажите стоимость целым числом в рублях.';return;}
        const mods=originalSelection===chosenMods().join(', ')&&extra.value===originalExtra?(w.mods||''):chosenMods().concat(extra.value.trim()||[]).join(', ');
        if(mods.length>600){error.textContent='Сократите модификации до 600 символов.';return;}
        const due=amount.value.trim(),paymentDate=Number(due)>0&&paid.value==='yes'?paidOn.value:'';
        if(!/^\d{0,9}$/.test(due)||Number(due)>0&&paid.value==='yes'&&(!paymentDate||paymentDate>today())){
          error.textContent='Проверьте сумму и дату оплаты.';return;
        }
        const q=quote();
        if((recalculated||model.value===svc)&&!q){error.textContent='Выберите модель из каталога и проверьте опции.';return;}
        if(w.merge&&!confirm('Объединить '+w.merge.length+' обмена в один заказ? Скидка '+money(w.discount)+'. Повторное списание не требуется.'))return;
        const changes={deliveryReviewed:true,freight:freight.value.trim(),freightPay:freightPay.value,qty:Number(qty.value),archive:w.archive,merge:w.merge,
          ...(approval?{approved:approved.checked}:{}),
          ...(recalculated?{config:q.config,quote:q.total}:{}),
          id:w.id,rev:w.rev,due:due?String(Number(due)):'',paidOn:paymentDate,
          ...(w.create?{create:true,key:w.key,name:w.name,orderVk:w.orderVk}:{}),recipient:recipient.value.trim(),address:address.value.trim(),phone:phone.value.trim(),pvz:pvz.value.trim(),model:model.value.trim(),mods,cost:cost.value.trim(),options:options.value.trim(),giftIds:gifts.filter(x=>x.box.checked).map(x=>x.g.id),status:status.value,won:won.value,ship:ship.value,notes:notes.value,hidden:hidden.checked};
        save.disabled=true;
        const sheet=save.closest('.sheet'),payload={...changes,password:A.pw};
        if(w.create&&w.pastExchange)payload.pastExchange={tickets:w.tickets,discount:w.discount};
        sheet.inert=true;error.textContent='Сохраняем…';
        try{
          const r=await Nomerok.saveOrder(orderBase,w,payload,false,()=>save.isConnected&&A.pw===payload.password);
          if(!r.ok){
            if(r.error?.code==='AUTH')logout();
            error.textContent=r.error?.message||'Не удалось сохранить заказ';return;
          }
          for(const k of ['recipient','phone','pvz','address'])changes[k]=payload[k];
          if(w.orderVk)A.players=null;
          Object.assign(w,changes,{rev:r.rev,notes:r.notes,parcel:r.parcel});
          available[w.key]=gifts.filter(x=>!changes.giftIds.includes(x.g.id)&&!(w.parcel||[]).some(y=>y.id===x.g.id)).map(x=>x.g);
          if(save.isConnected)closeModal();
          draw();toast('Карточка сохранена');if(r.accelerated)toast('Проверены бонусы ускорения. Обновляем даты.');await load();
        }catch(e){error.textContent='Не удалось подтвердить сохранение. Проверьте соединение и заказ.';}
        finally{sheet.inert=false;save.disabled=false;}
      },true);
      const due=h('p',{'aria-live':'polite'});
      const updateDue=()=>{
        auto.textContent=['Отправлен','Получен'].includes(status.value)?'Авто · оплачена':'Авто · не оплачена';
        const info=shipmentInfo(status.value,ship.value);
        Object.assign(due.style,info.style);
        due.textContent=(['Отправлен','Получен'].includes(status.value)?'Статус · ':'До отправки · ')+info.text;
      };
      status.addEventListener('change',updateDue);ship.addEventListener('input',updateDue);updateDue();
      openModal([h('h3',null,w.name+(w.event?' · эфир №'+w.event:'')),w.kind==='ОБМЕН'?h('p',null,'ОБМЕН · '+w.tickets+' номерков'+(w.discount!=null?' · скидка '+w.discount+' ₽':'')):null,
        w.orderVk?h('p',{class:'hint'},'Проверьте профиль · VK ID '+w.vkId):null,
        w.pastExchange?h('p',{class:'hint'},'Старый обмен · без списания и возврата номерков. Проверьте дату и этап заказа.'):w.refundable?cancel:w.kind==='ОБМЕН'&&!w.merge?h('p',{class:'hint'},'Перед возвратом проверьте привязку, оплату и вложения. Отправленные заказы закрыты.'):null,
        w.mergeable&&items.some(a=>a.key===w.key&&a.mergeable&&a.id!==w.id)?btn('Объединить обмены',()=>{if(orderGuard.allow())mergeDialog(w);}):null,
        w.spec?.sources?.map(a=>h('div',{class:'hint'},date(a.won)+' · '+a.tickets+' ном. · '+money(a.discount))),
        w.spec?.detail?h('p',null,'Пожелания · '+w.spec.detail):null,
        contact,h('div',{class:'bp-admin-pair'},field('Этап',status),field('Тел в заказе · 0 для услуг',qty)),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,185px),1fr))',gap:'8px'}},field(shop?'Дата заказа':w.kind==='ОБМЕН'?'Дата обмена':'Дата выигрыша',won),field('Планируемая отгрузка',ship)),due,window.BokModelMenu?window.BokModelMenu(pick,choices,'Модель тела или услуги',model):field('Модель тела или услуги',pick),menu,optionPanel,
        h('div',{class:'bp-admin-pair'},field('Тело или услуги',model),field('Стоимость, ₽',cost)),
        field(shop?'Сумма к оплате, ₽':'Доплата, ₽',amount),
        canCalculate?btn(shop?'Подставить стоимость заказа':'Рассчитать доплату с учётом скидки',calculate):null,
        h('p',{class:'hint'},'Укажите 0, если оплата не требуется. Пустое поле означает, что сумма пока неизвестна.'),
        paymentBox,field('Опции',options),h('h4',null,'Доставка'),
        h('div',{class:'bp-admin-pair'},field('Стоимость доставки, ₽',freight),field('Оплата доставки',freightPay)),
        h('p',{class:'hint'},'В режиме «Авто» доставка считается оплаченной на этапах «Отправлен» и «Получен». Укажите 0 для бесплатной доставки.'),
        w.key?fillDelivery:null,deliveryHint,
        copyField('ФИО получателя',recipient),copyField('Адрес доставки',address),copyField('Предпочитаемый способ доставки',pvz),copyField('Телефон получателя',phone),
        packing,field('Примечания',notes),
        approval?h('label',{class:'sw'},approved,'Утвердить итоговую комплектацию и цену для клиента'):null,
        h('label',{class:'sw'},hidden,'Скрыть из основного списка'),error,save],
        {kind:w.kind==='ОБМЕН'?'обмен':w.kind==='ПОБЕДА'?'выигрыш':'заказ',started:!!(w.create||w.merge)});
    }
    async function load(){
      fill(root,title,h('p',{class:'hint'},'Загружаем заказы…'));
      const r=await act('adminWinnerList');
      if(!r){fill(root,title,btn('Повторить загрузку',load));return;}
      if(!r.available){fill(root,title,h('p',null,'Обновите сервер до версии 6.7.76'),btn('Обновить',load));return;}
      models=r.models||{rev:0,items:[]};available=r.available;historyRows=r.items;items=historyRows.filter(w=>!shop||w.kind==='ЗАКАЗ');stages=r.stages;
      const prev=filter?.selectedIndex||0,person=people?.value,period=deadlineFilter?.selectedIndex||0;
      filter=choice('Этап',['Все этапы',...stages]);filter.selectedIndex=prev;
      deadlineFilter=choice('Отгрузка',['Любой срок','Просрочено','Ближайшие 7 дней','Без даты']);deadlineFilter.selectedIndex=period;
      people=h('select',{class:'select','aria-label':'Участник',onchange:draw},h('option',{value:''},'Все участники'),
        Array.from(new Map(items.map(w=>[w.key||w.name,w.name])).entries()).sort((a,b)=>a[1].localeCompare(b[1],'ru')).map(([k,n])=>h('option',{value:k,selected:k===person},n+(k!==n?' · '+k:''))));
      historyRate=r.exchangeRate;pricing=r.pricing;dashboard();
      fill(root,title,overview,
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))',gap:'6px',margin:'8px 0'}},btn('+ Новый заказ',()=>createOrder(false),true),shop?null:btn('+ Старый выигрыш',()=>createOrder(true)),shop?null:btn('+ Старый обмен',()=>createOrder(false,true))),
        prices(),search,h('div',{style:{display:'grid',gap:'5px',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,140px),1fr))'}},
        field('Участник',people),shop?null:field('Вид заказа',kind),field('Оплата',payments),field('Показать',visibility),field('Этап',filter),field('Отгрузка',deadlineFilter),field('Сортировка',sort)),
        h('details',null,h('summary',{style:{cursor:'pointer'}},'Модели и цены'),catalog()),count,list,btn('Обновить список',load));
      draw();
    }
    let day=Math.floor((nowMs()+10800000)/86400000);
    const clock=setInterval(()=>{
      if(!root.isConnected){clearInterval(clock);return;}
      const next=Math.floor((nowMs()+10800000)/86400000);
      if(next!==day&&filter){day=next;draw();}
    },30000);
    load();return root;
  }

  function winnerView() {
    const number=h('input',{class:'input',type:'number',min:'1',max:String(A.st.ticketCount),placeholder:'Номерок победителя'});
    const preset=(A.st.form.find(x=>x.key==='winnerText')||{}).value||'Поздравляем с победой!';
    const message=h('textarea',{class:'input',rows:'2'});message.value=preset;
    const prize=h('input',{class:'input',type:'number',min:'0',step:'100',value:'12000'});
    const canvas=h('canvas',{class:'winner-premium-canvas',width:'1122',height:'1402'});
    const copyPreview=h('div',{class:'winner-copy-preview'});let current=null,revision=0;
    const bg=new Image();bg.src='/bok_body/assets/winner-premium-bg.png';bg.onload=()=>draw();
    const postText=()=>{if(!current)return '';
      const link=String(current.vkUrl||'').trim(),name=current.name||'Победитель';
      const tagged=/^https:\/\/(?:www\.)?(?:vk\.com|vk\.ru)\/[a-zA-Z0-9_.-]+\/?$/.test(link)?'['+link+'|'+name+']':name;
      return '💥Сегодня в '+A.st.event.number+'-м эфире '+tagged+' с номерком №'+current.n+' забирает шарнирное тело стоимостью до '+Number(prize.value||0).toLocaleString('ru-RU')+' руб. включительно, либо может доплатить разницу до более дорогого тела или комплектации.';
    };
    const loadPhoto=url=>new Promise(resolve=>{if(!/^https:\/\//.test(url||''))return resolve(null);const img=new Image();img.crossOrigin='anonymous';
      const timeout=setTimeout(()=>resolve(null),4500);img.onload=()=>{clearTimeout(timeout);resolve(img);};img.onerror=()=>{clearTimeout(timeout);resolve(null);};img.src=url;});
    const draw=async()=>{
      const rev=++revision,n=Number(number.value),matches=A.st.bookings.filter(b=>b.status==='ПОДТВЕРЖДЕНА'&&b.numbers.map(Number).includes(n));
      current=Number.isInteger(n)&&matches.length===1?{...matches[0],n}:null;
      const ctx=canvas.getContext('2d'),W=1122,H=1402;ctx.clearRect(0,0,W,H);
      if(bg.complete&&bg.naturalWidth)ctx.drawImage(bg,0,0,W,H);else{ctx.fillStyle='#390c23';ctx.fillRect(0,0,W,H);}
      const label=(t,x,y,font,color,max=950)=>{ctx.font=font;ctx.fillStyle=color;ctx.textAlign='center';ctx.shadowColor='rgba(35,5,18,.55)';ctx.shadowBlur=8;ctx.fillText(String(t),x,y,max);ctx.shadowBlur=0;};
      label('В О К',561,125,'66px Georgia, serif','#ffdda4');label('МАСТЕРСКАЯ ШАРНИРНЫХ ТЕЛ',561,171,'22px sans-serif','#f9ddb4');
      label('ПОЗДРАВЛЯЕМ',561,248,'82px Georgia, serif','#ffe6b4');label('победителя!',561,313,'italic 66px Georgia, serif','#ffe0a5');
      if(!current){label('Введите номерок подтверждённой брони',561,1065,'30px sans-serif','#fff0d6');fill(copyPreview);return;}
      const photo=await loadPhoto(current.photo);if(rev!==revision)return;
      ctx.save();ctx.beginPath();ctx.arc(306,628,232,0,Math.PI*2);ctx.clip();
      if(photo){const z=Math.max(464/photo.width,464/photo.height),w=photo.width*z,h=photo.height*z;ctx.drawImage(photo,306-w/2,628-h/2,w,h);}else{ctx.fillStyle='#6d2d48';ctx.fillRect(74,396,464,464);label((current.name||'?').slice(0,1),306,700,'bold 230px Georgia, serif','#f9d9a4');}ctx.restore();
      label('ЭФИР № '+A.st.event.number,822,490,'bold 34px sans-serif','#ffdb9c',405);
      const parts=String(current.name||'Победитель').trim().split(/\s+/);
      if(parts.length>1){label(parts[0],823,570,'italic 66px Georgia, serif','#fff1d5',425);label(parts.slice(1).join(' '),823,650,'italic 64px Georgia, serif','#fff1d5',425);}else label(parts[0],823,610,'italic 69px Georgia, serif','#fff1d5',425);
      label('№ '+current.n,818,825,'bold 124px Georgia, serif','#55132d',450);
      label('ШАРНИРНОЕ ТЕЛО',561,1035,'bold 39px Georgia, serif','#ffe5af');
      label('СТОИМОСТЬЮ ДО '+Number(prize.value||0).toLocaleString('ru-RU')+' ₽',561,1090,'bold 31px sans-serif','#fff2d5');
      const msg=message.value.replace(/\{name\}/g,current.name).replace(/\{number\}/g,String(n)).replace(/\{event\}/g,String(A.st.event.number));
      ctx.font='27px sans-serif';let lines=[],line='';for(const word of msg.split(/\s+/)){const t=line?line+' '+word:word;if(ctx.measureText(t).width>890&&line){lines.push(line);line=word;}else line=t;}if(line)lines.push(line);
      lines.slice(0,4).forEach((t,i)=>label(t,561,1215+i*38,'27px sans-serif','#fff1dc',930));
      fill(copyPreview,h('p',{class:'hint'},postText()));
    };
    number.addEventListener('input',draw);message.addEventListener('input',draw);prize.addEventListener('input',draw);draw();
    return h('section',{class:'card'},h('h2',null,'🎉 Премиальное поздравление победителя'),h('p',{class:'hint'},'Изображение — художественный фон, имя и номерок накладываются автоматически. Предпросмотр и PNG совпадают.'),
      h('div',{class:'field'},h('label',null,'Номерок победителя'),number),h('div',{class:'field'},h('label',null,'Стоимость подарка, ₽'),prize),h('div',{class:'field'},h('label',null,'Текст на открытке'),message),canvas,
      h('button',{class:'btn btn-primary btn-block',onclick:()=>{if(!current)return toast('Выберите подтверждённый номерок','bad');try{const a=document.createElement('a');a.download='BOK_победитель_'+A.st.event.number+'_'+current.n+'.png';a.href=canvas.toDataURL('image/png');a.click();}catch(e){toast('Не удалось сохранить фото: ограничение загрузки изображения ВК','bad');}}},'Сохранить открытку PNG 1122×1402'),
      h('h3',null,'Текст для поста ВК'),copyPreview,h('button',{class:'btn btn-soft btn-block',onclick:()=>{if(!current)return toast('Выберите номерок','bad');copyText(postText());toast('Текст скопирован');}},'📋 Скопировать поздравление'));
  }

  // Release diagnostics are read-only: never call prize/booking mutations.
  function systemDiagnosticsView() {
    const EXPECTED='6.7.94';
    const REQUIRED=['vkCabinetState','achSpin','adminRewardRule',
      'adminUnlockBackfill','adminDepositConfirm','adminDepositCancel','adminDepositAdjust'];
    const result=h('div',{class:'meta',role:'status'},'Проверка ещё не запускалась.');
    const check=h('button',{class:'btn btn-soft',type:'button',onclick:async()=>{
      check.disabled=true;
      fill(result,h('p',{class:'hint'},'Сверяем опубликованный GAS…'));
      const start=performance.now();
      const res=await api.version();
      const duration=Math.round(performance.now()-start);
      check.disabled=false;
      if(!res||!res.ok){
        fill(result,h('div',{class:'msg err'},
          'Не удалось получить версию опубликованного GAS · '+duration+' мс. ',
          String(res&&res.error&&res.error.message||'Проверьте соединение.')));
        return;
      }
      const missing=REQUIRED.filter(k=>!Array.isArray(res.features)||!res.features.includes(k));
      const current=String(res.apiVersion||'не указана');
      const versionOk=current===EXPECTED&&missing.length===0;
      fill(result,
        h('p',null,'Админка: ',h('b',null,'6.7.94'),' · Опубликованный GAS: ',h('b',null,current)),
        h('p',null,'Ответ сервера: ',h('b',null,duration+' мс'),' · Отметка релиза: ',String(res.release||'нет')),
        h('div',{class:versionOk?'msg':'msg err'},versionOk?
          '✅ Заявленные серверные функции соответствуют релизу. Это проверка маршрутов по метаданным, а не тест операций.':
          '⚠ Несовпадение версии или перечня функций. Проверьте публикацию существующего /exec.'),
        missing.length?h('p',{class:'meta'},'Отсутствуют в списке функций: '+missing.join(', ')):null);
    }},'🔍 Проверить опубликованный GAS');
    return h('section',{class:'card',style:{marginBottom:'20px'}},
      h('h2',null,'🩺 Диагностика BOK Body'),
      h('p',{class:'lead'},'Безопасная проверка: версия GAS, заявленные функции и время ответа. Не изменяет номерки, депозиты, ачивки или выигрыши.'),
      check,result,
      h('p',{class:'hint'},'Отметка версии сообщает, какой код отвечает на /exec; не подтверждает фактическую работу отдельных операций или права VK.'));
  }

  function mskInput(ms) {
    return new Date(ms+10800000).toISOString().slice(0,16);
  }
  function mskMillis(value) {
    const ms=Date.parse(value+':00+03:00');
    return Number.isFinite(ms)&&mskInput(ms)===value?ms:-1;
  }
  function eventStart(text) {
    const raw=text.toLowerCase().trim();
    const clock=raw.match(/(?:^|[^0-9])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
    if(!clock||raw.match(/\d{1,2}:\d{2}/g)?.length!==1)return '';
    const today=mskInput(nowMs()).slice(0,10);
    const pad=n=>String(n).padStart(2,'0');
    const iso=raw.match(/\d{4}-\d\d-\d\d/);
    const ru=raw.match(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2}))?\b/);
    const months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
    const named=raw.replace(/\d{1,2}:\d{2}/,'').match(/\b(\d{1,2})\s+([а-яё]+)(?:\s+(\d{4}))?/);
    let date=today;
    if(iso)date=iso[0];
    else if(ru||named){
      const [,day,month,year]=ru||named;
      date=(year?year.padStart(4,'20'):today.slice(0,4))+'-'+pad(ru?month:months.indexOf(month)+1)+'-'+pad(day);
    }else if(!/^(?:в\s*)?\d{1,2}:\d\d(?:\s*мск)?$/.test(raw))return '';
    const value=date+'T'+pad(clock[1])+':'+clock[2];
    return mskMillis(value)>0?value:'';
  }

  function startPicker(source,initial=0,changed=()=>{}) {
    const enabled=h('input',{type:'checkbox',checked:!!initial});
    const time=h('input',{type:'datetime-local',class:'input','aria-label':'Начало бронирования по Москве'});
    let custom=!!initial && mskInput(initial)!==eventStart(source.value);
    const sync=()=>{custom=false;time.value=eventStart(source.value);changed();};
    time.value=initial?mskInput(initial):eventStart(source.value);
    source.addEventListener('input',()=>{if(!custom)sync();});
    time.addEventListener('input',()=>{custom=true;changed();});
    const details=h('div',null,time,
      h('button',{type:'button',class:'btn btn-soft btn-sm',onclick:sync},'Из даты эфира'),
      h('div',{class:'hint'},'До старта общая бронь закрыта. В указанное время бронь откроется, пауза снимется автоматически.'));
    details.hidden=!enabled.checked;
    enabled.addEventListener('change',()=>{details.hidden=!enabled.checked;changed();});
    return {node:h('div',{class:'bok-start'},h('label',{class:'sw'},enabled,'Автостарт брони · МСК'),details),
      value:()=>enabled.checked?mskMillis(time.value):0,enabled};
  }

  function settingsView() {
    const byKey = {};
    A.st.form.forEach((f) => { byKey[f.key] = f; });
    A.draft = {};
    const fields=A.st.form.map(f=>control(f));
    const field=key=>fields[A.st.form.findIndex(f=>f.key===key)].querySelector('input');
    const initial=A.st.startAt||0, startEvent=String(A.st.event.number);
    const manual=field('bookingOpen');
    const plan=startPicker(field('eventDate'),initial);
    plan.enabled.addEventListener('change',()=>{
      if(plan.enabled.checked){manual.checked=false;delete A.draft.bookingOpen;}
      else {manual.checked=byKey.bookingOpen.value.trim().toUpperCase()==='ДА';delete A.draft.bookingOpen;}
    });
    manual.addEventListener('change',()=>{
      if(manual.checked&&plan.enabled.checked){
        plan.enabled.checked=false;
        plan.enabled.dispatchEvent(new Event('change'));
        manual.checked=true;A.draft.bookingOpen='ДА';
      }
    });
    fields.splice(A.st.form.findIndex(f=>f.key==='eventDate')+1,0,plan.node);
    const saveBtn = h('button', { class: 'btn btn-primary btn-block', onclick: async () => {
      const startAt=plan.value();
      const schedule=startAt!==initial || (startAt&&A.draft.eventNumber!==undefined);
      if(schedule&&startAt&&startAt<=nowMs())return toast('Укажите будущие дату и время по Москве');
      if(!schedule && !Object.keys(A.draft).length) { toast('Нет изменений'); return; }
      saveBtn.disabled = true;
      const r = await act('adminSettings', { updates: A.draft, ...(schedule?{startAt,startEvent,previousStart:initial}:{}) }, 'Настройки сохранены');
      saveBtn.disabled = false;
      if (r) renderTab();
    } }, 'Сохранить настройки');
    return h('div', null, systemDiagnosticsView(), h('section', { class: 'card' },
      h('div', { class: 'set-group' }, h('h3', null, 'Параметры эфира и бронирования'), fields),
      saveBtn,
      h('p', { class: 'note-foot' }, 'Время тихих часов и дедлайны считаются в часовом поясе организатора. Изменения часов на подтверждение действуют на новые брони.')),
      h('section', { class: 'card', style: { marginTop: '20px' } },
        h('h2', null, 'Завершение эфира'),
        h('p', { class: 'lead' }, 'Когда эфир прошёл: все брони уйдут во вкладку-архив в таблице, сетка очистится и начнётся следующий эфир.'),
        h('button', { class: 'btn btn-danger btn-block', onclick: openArchive }, '🏁 Завершить эфир и начать новый'),
        A.st.undo ? h('div', { style: { marginTop: '14px' } },
          h('p', { class: 'lead' }, 'Последнее закрытие: эфир №' + A.st.undo.event + (A.st.undo.archive ? ' (архив «' + A.st.undo.archive + '»)' : '') + '.'),
          A.st.undo.possible ? h('button', { class: 'btn btn-soft btn-block', onclick: undoClose }, '↩ Откатить закрытие эфира')
            : h('div', { class: 'msg' }, 'Откат недоступен: ' + A.st.undo.reason)) : null));
  }

  async function undoClose() {
    if (!window.confirm('Откатить закрытие эфира №' + A.st.undo.event + '? Брони и балансы вернутся к состоянию до закрытия.')) return;
    const r = await act('adminUndoClose', {}, 'Закрытие эфира отменено');
    if (r) { A.players = null; renderTab(); }
  }

  /** Участники эфира с подтверждёнными номерками (кандидаты в победители). */
  function participants() {
    const m = {}, order = [];
    A.st.bookings.forEach((b) => {
      if (b.status !== 'ПОДТВЕРЖДЕНА' || !b.key || b.key.indexOf('adm:') === 0 || b.key === 'block') return;
      if (!m[b.key]) { m[b.key] = { key: b.key, name: b.name, photo: b.photo, tickets: 0 }; order.push(b.key); }
      m[b.key].tickets += b.numbers.length;
    });
    return order.map((k) => m[k]).sort((x, y) => norm(x.name) < norm(y.name) ? -1 : 1);
  }

  function openArchive() {
    const st = A.st, cur = st.event.number;
    const nextNum = /^\d+$/.test(cur) ? String(Number(cur) + 1) : '';
    const open = st.bookings.filter((b) => NEEDS_CHECK.indexOf(b.status) >= 0).length;
    const people = participants();
    // Confirmed ticket numbers are used for winner search, but the actual
    // archive still receives the original participant keys.
    const ticketsByKey=new Map();
    st.bookings.forEach(b=>{
      if(b.status!=='ПОДТВЕРЖДЕНА'||!b.key)return;
      if(!ticketsByKey.has(b.key))ticketsByKey.set(b.key,[]);
      (Array.isArray(b.numbers)?b.numbers:[]).forEach(n=>ticketsByKey.get(b.key).push(String(n)));
    });
    const win = new Set(), winning=new Map();
    let noWinner = false;
    const numInput = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Номер следующего эфира', value: nextNum });
    const dateInput = h('input', { class: 'input', type: 'text', maxlength: '100', placeholder: 'Например: в 20:00 1 декабря (можно задать позже)' });
    const force = h('input', { type: 'checkbox' });
    const err = h('div', { class: 'msg err' });
    const previewEl = h('div', null);
    const btn = h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '6px' } }, 'Проверить итоги');
    let achBusy = false, achPreview = null;
    const achInfo = h('div',{class:'bok-ach-close-preflight','aria-live':'polite'});
    const achCheck = h('button',{class:'btn btn-soft btn-block',type:'button'},'🔎 Проверить старые начисления ачивок');
    const achApply = h('button',{class:'btn btn-primary btn-block hidden',type:'button'},'🏅 Начислить проверенные ачивки');
    const achCount = x => Number(x.newAwards||0)+Number(x.repairedSpins||0);
    function showAch(x) {
      const n=Number(x.newAwards||0),spins=Number(x.newSpins||0),repair=Number(x.repairedSpins||0);
      achApply.classList.toggle('hidden',n+repair===0);
      fill(achInfo,h('b',null,n+repair?'⚠ Есть исторические начисления':'✅ Исторические начисления в порядке'),
        h('p',{class:'hint'},'Новых ачивок: '+n+' · вращений за них: '+spins+
          ' · восстановить вращений: '+repair),
        n+repair?h('p',{class:'hint'},'Начисления относятся к старым архивам. Текущий эфир не будет завершён автоматически.'):null,
        n?h('div',{class:'bok-ach-close-items'},(x.awards||[]).slice(0,8).map(a=>
          h('div',{class:'bok-ach-close-item'},String(a.key||'—')+' · '+String(a.id||'—')+' · архив №'+String(a.event||'—'))),
          n>8?h('div',{class:'hint'},'Показаны первые 8 из '+n):null):null);
    }
    async function checkAch() {
      if(achBusy)return;
      achBusy=true;achCheck.disabled=true;achApply.disabled=true;
      fill(achInfo,h('p',{class:'hint'},'Проверяем старые архивы без записи…'));
      try {
        const x=await api.post('adminAchSync',{password:A.pw,dryRun:true});
        if(!x||!x.ok)throw Error(x&&x.error&&x.error.message||'GAS не ответил');
        achPreview=x;showAch(x);
      }catch(e){
        achPreview=null;achApply.classList.add('hidden');
        fill(achInfo,h('p',{class:'msg err'},'Проверка не удалась: '+String(e.message||e)));
      }finally{achBusy=false;achCheck.disabled=false;achApply.disabled=false;}
    }
    achCheck.addEventListener('click',checkAch);
    achApply.addEventListener('click',async()=>{
      if(achBusy||!achPreview||!achCount(achPreview))return;
      const old=achPreview;
      if(!window.confirm('Начислить достижения из СТАРЫХ архивов?\\nНовых ачивок: '+old.newAwards+
        '\\nВращений за них: '+old.newSpins+'\\nВосстановить вращений: '+old.repairedSpins+
        '\\n\\nТекущий эфир останется открытым.'))return;
      achBusy=true;achCheck.disabled=true;achApply.disabled=true;btn.disabled=true;
      fill(achInfo,h('p',{class:'hint'},'Проверяем и синхронизируем старые начисления…'));
      try{
        // Fresh preflight, then authorized idempotent reconciliation under GAS lock.
        const verified=await api.post('adminAchSync',{password:A.pw,dryRun:true});
        if(!verified||!verified.ok)throw Error(verified&&verified.error&&verified.error.message||'Проверка GAS не удалась');
        if(verified.newAwards!==old.newAwards||verified.newSpins!==old.newSpins||verified.repairedSpins!==old.repairedSpins){
          achPreview=verified;showAch(verified);
          toast('Начисления изменились. Проверьте и подтвердите новый список.','bad',8000);
          return;
        }
        const applied=await api.post('adminAchSync',{password:A.pw,dryRun:false});
        if(!applied||!applied.ok)throw Error(applied&&applied.error&&applied.error.message||'Нет результата GAS');
        api.invalidateBalances();
        achPreview=null;reset();
        const after=await api.post('adminAchSync',{password:A.pw,dryRun:true});
        if(!after||!after.ok)throw Error('Не удалось проверить оставшиеся начисления');
        achPreview=after;showAch(after);
        toast('Исторические ачивки обработаны. Заново проверьте итоги эфира.');
      }catch(e){
        achPreview=null;achApply.classList.add('hidden');
        fill(achInfo,h('p',{class:'msg err'},'Результат начисления не подтверждён: '+String(e.message||e)+
          '. Сначала повторите проверку; повторная выдача защищена сервером.'));
      }finally{achBusy=false;achCheck.disabled=false;achApply.disabled=false;refreshBtn();}
    });
    let checked = false;

    const nextStart=startPicker(dateInput,0,()=>reset());
    const body = () => ({ password: A.pw, newStartAt:nextStart.value(), drawEvent:cur,
      winningNumbers:Object.fromEntries([...win].map(k=>[k,Number(winning.get(k).value)])), winners: noWinner ? [] : Array.from(win), newNumber: numInput.value, newDate: dateInput.value, force: force.checked });
    const reset = () => { checked = false; btn.textContent = 'Проверить итоги'; btn.className = 'btn btn-primary btn-block'; fill(previewEl); err.textContent = ''; };
    const ready = () => (noWinner || win.size > 0) && (open === 0 || force.checked);
    const refreshBtn = () => { btn.disabled = !ready(); };
    force.addEventListener('change', () => { reset(); refreshBtn(); });
    [numInput, dateInput].forEach((i) => i.addEventListener('input', reset));

    const noBox = h('input', { type: 'checkbox', onchange: (e) => { noWinner = e.target.checked; if (noWinner) { win.clear(); boxes.forEach((x) => { x.checked = false; }); } reset(); refreshBtn();if(typeof filterWinnerRows==='function')filterWinnerRows(); } });
    const boxes = [];
    const rows = people.map((pp) => {
      const cb = h('input', { type: 'checkbox', onchange: (e) => {
        if (e.target.checked) { win.add(pp.key); noWinner = false; noBox.checked = false; } else win.delete(pp.key);
        reset(); refreshBtn();if(typeof filterWinnerRows==='function')filterWinnerRows();
      } });
      boxes.push(cb);
      const opts=ticketsByKey.get(pp.key)||[];
      const select=h('select',{class:'select','aria-label':'Номерок победителя · '+pp.name,onchange:reset},
        opts.length>1?h('option',{value:''},'Номерок неизвестен'):null,
        opts.map(n=>h('option',{value:n},'Выпал №'+n)));
      winning.set(pp.key,select);
      return h('div',null,h('label', { class: 'prow', style: { cursor: 'pointer' } }, cb, avatar(pp.name, pp.photo, 32),
        h('div', { class: 'pname' }, h('b', null, pp.name),
          h('div', { class: 'meta' }, pp.tickets + ' номерк. · '+
            opts.map(n=>'№'+n).join(', ')))),
        h('div',{hidden:true,class:'draw-choice'},h('b',null,'Выигравший номерок'),select));
    });
    const winnerSearch=h('input',{class:'input bok-winner-search',type:'search',
      placeholder:'🔎 Поиск по фамилии или номерку (например, 27)',
      'aria-label':'Найти победителя по фамилии или номерку',
      oninput:()=>filterWinnerRows()});
    const winnerCount=h('div',{class:'hint bok-winner-count','aria-live':'polite'});
    const winnerList=h('div',{class:'blist bok-winner-list',style:{maxHeight:'28vh'}},rows);
    function filterWinnerRows(){
      const input=norm(winnerSearch.value.trim()).replace(/^№\\s*/,'').trim();
      const isTicket=/^\\d+$/.test(input);
      let visible=0;
      people.forEach((pp,i)=>{
        const match=!input||norm(pp.name).includes(input)||
          norm(String(pp.key)).includes(input)||
          (ticketsByKey.get(pp.key)||[]).some(n=>isTicket?n===input:norm('№'+n).includes(input));
        rows[i].hidden=!match;
        rows[i].lastElementChild.hidden=!win.has(pp.key);
        if(match)visible++;
      });
      winnerCount.textContent='Найдено: '+visible+' из '+people.length+
        ' · Выбрано победителей: '+win.size;
    }
    filterWinnerRows();

    function drawPreview(r) {
      const sm = r.summary;
      fill(previewEl,
        h('div', { class: 'banner', style: { margin: '10px 0' } }, h('span', null, '📋'), h('span', null,
          'Участников: ' + sm.participants + ' · начислено номерков: ' + sm.credited + ' · победителей: ' + sm.winners +
          ' · пропусков: ' + sm.missed + ' · обнулено: ' + sm.burned + (sm.skipped ? ' · без ВК (не в зачёт): ' + sm.skipped : '') +
          (sm.unconfirmedClosed ? ' · закроются неподтверждённых: ' + sm.unconfirmedClosed : ''))),
        h('div', { class: 'blist', style: { maxHeight: '30vh' } }, r.changes.map((c) => h('div', { class: 'prow' },
          h('div', { class: 'pname' }, h('b', null, c.name + (c.isNew ? ' (новый)' : '')),
            h('div', { class: 'meta' }, c.type + ': ' + c.before.balance + ' → ' + c.after.balance + ' · пропусков ' + c.before.misses + ' → ' + c.after.misses + (c.comment ? ' · ' + c.comment : '')))))));
    }

    btn.addEventListener('click', async () => {
      err.textContent = ''; btn.disabled = true;
      if(!checked&&[...win].some(k=>!winning.get(k).value)&&
          !confirm('Выигравший номерок не указан. Пропустить этот результат в рейтинге?')){refreshBtn();return;}
      if (!checked) {
        const r = await api.post('adminArchive', Object.assign(body(), { dryRun: true }));
        if (!r.ok) { err.textContent = r.error.message; refreshBtn(); return; }
        drawPreview(r);
        checked = true; btn.textContent = '🏁 Подтвердить: завершить эфир №' + cur; btn.className = 'btn btn-danger btn-block';
        btn.disabled = false;
        return;
      }
      // A slow close may succeed on GAS after the browser loses its response.
      // Do not allow an unsafe second "close" without verifying the event.
      btn.textContent='⏳ Сохраняем архив, балансы и ачивки…';
      err.textContent='Завершение может занять несколько минут. Не закрывайте вкладку и не нажимайте кнопку повторно.';
      const r = await api.post('adminArchive', body());
      if (!r.ok) {
        const uncertain=r.error&&['TIMEOUT','NETWORK'].includes(r.error.code);
        if(uncertain){
          err.textContent='Ответ не получен. Проверяем фактическое состояние эфира №'+cur+'…';
          const status=await api.post('adminState',{password:A.pw});
          if(status&&status.ok&&String(status.event&&status.event.number)!==String(cur)){
            A.players=null;
            setState(status);closeModal();renderTab();
            toast('✅ Эфир №'+cur+' завершён. Новый эфир №'+String(status.event.number)+'. Ответ о закрытии задержался.','',14000);
            return;
          }
          err.textContent='Не удалось подтвердить результат закрытия. Не нажимайте завершение повторно, пока не проверите архив №'+cur+' и номер текущего эфира. Обновите админку после завершения операции.';
          btn.textContent='⚠ Проверьте статус перед повторным закрытием';
          btn.disabled=true;
          return;
        }
        err.textContent = r.error.message;
        if(r.error&&r.error.code==='ACH_BACKLOG'){
          reset(); await checkAch();
          err.textContent='Есть начисления по прошлым архивам. Проверьте их ниже, затем заново проверьте итоги эфира.';
        }
        refreshBtn();return;
      }
      A.players = null;
      setState(r); closeModal(); renderTab();
      const a = r.archive;
      toast(a.rows ? 'Эфир №' + a.oldNumber + ' в архиве: «' + a.sheet + '», броней: ' + a.rows + '. Начат эфир ' + (a.newNumber ? '№' + a.newNumber : '(укажите номер в настройках)') + '.'
        : 'Начат эфир ' + (a.newNumber ? '№' + a.newNumber : '(укажите номер в настройках)') + '.', null, 12000);
    });
    refreshBtn();

    openModal([
      h('h3', null, 'Завершить эфир №' + cur + '?'),
      h('p', { class: 'lead' }, 'Брони уйдут во вкладку «Архив №' + cur + '», сетка очистится. Участникам, не выигравшим, номерки этого эфира накопятся на балансе; победитель теряет накопленное.'),
      open > 0 ? h('div', { class: 'banner warn', style: { margin: '0 0 12px' } }, h('span', null, '⚠️'), h('span', null,
        'Неподтверждённых броней: ' + open + '. ', h('label', { class: 'sw', style: { marginTop: '8px' } }, force, 'Закрыть их вместе с эфиром (в архиве — со статусом «ИСТЕКЛА»)'))) : null,
      h('div', { class: 'field bok-winner-field' }, h('label', null, 'Кто победил? (отметьте одного или нескольких)'),
        people.length?[winnerSearch,winnerCount,winnerList]:
          h('div', { class: 'hint' }, 'Нет подтверждённых участников со ссылкой ВК.'),
        h('label', { class: 'sw', style: { marginTop: '8px' } }, noBox, 'Без победителя')),
      h('div', { class: 'field' }, h('label', null, 'Номер следующего эфира'), numInput),
      h('div', { class: 'field' }, h('label', null, 'Дата и время следующего эфира'), dateInput),
      nextStart.node, achCheck, achInfo, achApply, previewEl, err, btn]);
  }

  // ───── Игроки ─────
  async function loadPlayers() {
    const r = await act('adminPlayers');
    A.pl = false;
    if (r) { A.players = r.players; A.rules = r.rules; }
    if (A.tab === 'players') renderTab();
  }
  const adoptPlayers = (r) => { A.players = r.players; A.rules = r.rules; };
  const crosses = (n) => (n > 0 ? h('span', { class: 'xs', title: 'Пропусков подряд: ' + n }, '✖'.repeat(n)) : null);

  function depositsView() {
    const body=h('div'),search=h('input',{class:'input',type:'search',placeholder:'Поиск участника'});
    const positive=h('input',{type:'checkbox',checked:true});
    let accounts=[],selected=null,playerDirectory=[],pendingAdjust=null,receiptLimit=25;
    const receiptSearch=h('input',{class:'input',type:'search',placeholder:'Поиск чека: участник, номер брони, эфира или номерок'});
    const receiptList=h('div',{class:'bok-deposit-receipt-history'});
    const receiptCount=h('p',{class:'hint'});
    const receiptMore=h('button',{class:'btn btn-soft btn-block',type:'button',onclick:()=>{
      receiptLimit+=25;renderReceipts();
    }},'Показать ещё 25 чеков');
    function renderReceipts(){
      const filter=norm(receiptSearch.value).trim();
      const all=[];
      accounts.forEach(p=>(p.history||[]).forEach(op=>{
        if(String(op.type)!=='СПИСАНИЕ'||Number(op.amount)>=0||!op.booking||!op.numbers)return;
        if(filter&&!norm([p.name,p.key,op.booking,op.event,op.numbers,op.id].join(' ')).includes(filter))return;
        all.push({p,op});
      }));
      all.sort((x,y)=>Date.parse(y.op.date||0)-Date.parse(x.op.date||0));
      receiptCount.textContent='Депозитных броней: '+all.length+' · показано '+Math.min(all.length,receiptLimit);
      fill(receiptList,...all.slice(0,receiptLimit).map(({p,op})=>{
        const refunded=(p.history||[]).some(x=>String(x.type)==='ВОЗВРАТ'&&String(x.booking)===String(op.booking));
        return h('div',{class:'gift-item-row bok-deposit-receipt-history-item'},
          h('div',null,h('b',null,String(p.name)+' · эфир №'+String(op.event||'—')),
            h('div',{class:'meta'},'Бронь '+String(op.booking)+' · № '+String(op.numbers)+
              ' · '+Math.abs(Number(op.amount))+' ₽ · '+String(op.date||'').slice(0,10)+
              (refunded?' · ВОЗВРАТ':''))),
          h('button',{type:'button',class:'btn btn-soft btn-sm',onclick:()=>showDepositReceipt({
            key:p.key,name:p.name,booking:op.booking,operationId:op.id,players:accounts,
            photo:(playerDirectory.find(x=>String(x.key)===String(p.key))||{}).photo
          })},'🧾 Чек PNG'));
      }));
      receiptMore.style.display=all.length>receiptLimit?'':'none';
    }
    receiptSearch.addEventListener('input',()=>{receiptLimit=25;renderReceipts();});
    const newId=()=>String(Date.now())+'-'+Math.random().toString(36).slice(2);
    const refresh=async()=>{const [r,p]=await Promise.all([act('adminDepositList'),act('adminPlayers')]);if(p)playerDirectory=p.players||[];if(r){accounts=r.players||[];draw();}};
    function draw(){
      const matchedAccounts=new Set(window.BokPlayerSearch.filter(accounts,search.value,accounts.length||1));
      const rows=accounts.filter(p=>(!positive.checked||p.balance>0)&&matchedAccounts.has(p));
      const newPlayers=positive.checked?[]:window.BokPlayerSearch.filter(playerDirectory,search.value,playerDirectory.length||1).filter(p=>!accounts.some(a=>a.key===p.key)).map(p=>({key:p.key,name:p.name,balance:0,history:[]}));
      rows.push(...newPlayers);
      const cards=rows.map(p=>h('button',{class:'btn btn-soft btn-block',style:{marginTop:'7px',textAlign:'left'},onclick:()=>{selected=p;draw();}},p.name+' · '+p.balance+' ₽'));
      const current=selected&&(accounts.find(p=>p.key===selected.key)||selected);
      const key=h('select',{class:'input'},h('option',{value:''},'— Выберите участника —'),...playerDirectory.map(p=>h('option',{value:p.key,selected:!!current&&p.key===current.key},p.name)));
      key.addEventListener('change',()=>{selected=accounts.find(p=>p.key===key.value)||playerDirectory.find(p=>p.key===key.value)||null;draw();});
      const amount=h('input',{class:'input',type:'number',min:'1',placeholder:'Сумма пополнения, ₽'});
      const adjustment=h('input',{class:'input',type:'number',step:'1',placeholder:'Например: −250 или 500'});
      const adjustmentNote=h('input',{class:'input',maxlength:'300',placeholder:'Причина корректировки (обязательно)'});
      const adjustBtn=h('button',{class:'btn btn-soft btn-block',onclick:async()=>{
        const owner=key.value.trim(),delta=Number(adjustment.value),reason=adjustmentNote.value.trim();
        const account=accounts.find(p=>String(p.key)===owner);
        const currentBalance=account?Number(account.balance)||0:0;
        if(!owner)return toast('Выберите участника','bad');
        if(!adjustment.value||!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000)
          return toast('Введите целую сумму от −100000 до +100000 ₽ (кроме нуля)','bad');
        if(reason.length<3)return toast('Укажите причину корректировки (минимум 3 символа)','bad');
        if(currentBalance+delta<0)return toast('Нельзя уменьшить баланс ниже нуля. Сейчас: '+currentBalance+' ₽','bad');
        const fingerprint=owner+'|'+delta+'|'+reason;
        if(!pendingAdjust||pendingAdjust.fingerprint!==fingerprint)
          pendingAdjust={fingerprint,requestId:'adjust-'+newId()};
        if(!confirm('Участник: '+(account&&account.name||owner)+'\\nБаланс: '+currentBalance+' ₽\\nИзменение: '+(delta>0?'+':'')+delta+' ₽\\nПосле: '+(currentBalance+delta)+' ₽\\nПричина: '+reason+'\\n\\nЗаписать корректировку?'))return;
        adjustBtn.disabled=true;
        const r=await act('adminDepositAdjust',{key:owner,amount:delta,requestId:pendingAdjust.requestId,note:reason});
        adjustBtn.disabled=false;
        if(r){
          pendingAdjust=null;
          accounts=r.players||[];
          selected=accounts.find(p=>p.key===owner);
          A.depositFetchedAt=0;A.depositBalances=null;
          draw();toast('Корректировка записана. Остаток: '+r.balance+' ₽');
        }else toast('Если ответ сервера потерян, повторите с теми же данными — ID операции сохранён.','bad');
      }},'✏ Скорректировать баланс (+/−)');
      const nums=h('input',{class:'input',placeholder:'Номерки через запятую: 2, 8, 15'});
      const note=h('input',{class:'input',placeholder:'Комментарий'});
      const vkId=h('input',{class:'input',inputmode:'numeric',placeholder:'Числовой VK ID, например 55560074'});
      const linkBtn=h('button',{class:'btn btn-soft btn-block',onclick:async()=>{
        if(!key.value||!/^\\d{3,15}$/.test(vkId.value.trim()))return toast('Выберите игрока и укажите числовой VK ID','bad');
        const p=playerDirectory.find(x=>x.key===key.value);
        if(!p)return toast('Игрок не найден','bad');
        if(!confirm('Связать VK ID '+vkId.value+' с карточкой «'+p.name+'» ('+(p.url||'нет ссылки')+')? Убедитесь, что это один человек.'))return;
        const r=await act('adminVkLink',{key:key.value,vkId:vkId.value.trim(),note:'Ручная привязка старого профиля'});
        if(r)toast('VK ID привязан. Старая карточка и накопления сохранены.');
      }},'🔗 Привязать старый профиль к VK ID');
      const credit=h('button',{class:'btn btn-soft btn-block',onclick:async()=>{
        if(!key.value.trim()||!amount.value)return toast('Укажите игрока и сумму','bad');
        if(!confirm('Пополнить тестовый баланс на '+amount.value+' ₽?'))return;
        const r=await act('adminDepositCredit',{key:key.value.trim(),amount:Number(amount.value),requestId:newId(),note:note.value});
        if(r){accounts=r.players||[];selected=accounts.find(p=>p.key===key.value.trim());draw();toast('Баланс пополнен');}
      }},'Пополнить условный баланс');
      const book=h('button',{class:'btn btn-primary btn-block',onclick:async()=>{
        if(!key.value.trim()||!nums.value.trim())return toast('Укажите игрока и номерки','bad');
        if(!confirm('Назначить номерки '+nums.value+' и списать условный баланс?'))return;
        const r=await act('adminDepositBook',{key:key.value.trim(),numbers:nums.value.split(/[,;\\s]+/).map(Number),requestId:newId(),note:note.value});
        if(r){
          const owner=key.value.trim(),profile=playerDirectory.find(p=>String(p.key)===owner);
          accounts=r.players||[];selected=accounts.find(p=>String(p.key)===owner);
          const ledger=selected&&(selected.history||[]).find(op=>String(op.booking)===String(r.booking)&&String(op.type)==='СПИСАНИЕ');
          draw();toast('Номерки назначены');pollOnce();
          await showDepositReceipt({key:owner,name:profile&&profile.name||selected&&selected.name,
            photo:profile&&profile.photo,numbers:ledger&&ledger.numbers||nums.value,
            booking:r.booking,players:r.players});
        }
      }},'Назначить и списать');
      const history=current?(current.history||[]).map(op=>h('div',{class:'gift-item-row'},
        h('b',null,(op.amount>0?'+':'')+op.amount+' ₽ · '+op.type),
        h('div',{class:'meta'},String(op.date).slice(0,10)+' · № '+op.numbers+' · '+op.note),
        String(op.type)==='СПИСАНИЕ'&&op.booking&&op.numbers
          ?h('button',{class:'btn btn-soft btn-sm',type:'button',onclick:()=>showDepositReceipt({
            key:current.key,name:current.name,booking:op.booking,operationId:op.id,players:accounts,
            photo:(playerDirectory.find(p=>String(p.key)===String(current.key))||{}).photo
          })},'🧾 Чек PNG'):null)):[];
      renderReceipts();
      // Keep the focused search toolbar outside the redraw subtree. Moving an
      // active <input> with fill() on every keystroke loses caret/focus,
      // especially in iOS Safari. Only results and operation controls redraw.
      fill(body,h('div',null,...cards),
        h('h3',null,current?current.name+' · '+(current.balance||0)+' ₽':'Операции с условным балансом'),
        key,amount,note,credit,h('h4',null,'Ручная корректировка депозита'),h('p',{class:'hint'},'Для уменьшения введите отрицательную сумму, например −250. Остаток не может быть меньше 0 ₽. Каждая корректировка записывается в историю с причиной.'),adjustment,adjustmentNote,adjustBtn,nums,book,h('h4',null,'Привязка старых VK-профилей'),h('p',{class:'hint'},'Выберите участника и введите его числовой VK ID. Старая ссылка и история останутся без изменений. Не связывайте по одному только имени.'),vkId,linkBtn,h('h4',null,'История'),...history);
    }
    const migration=h('div',{class:'card',style:{marginTop:'16px'}});
    let migrationOffset=0;
    const migrationRows=h('div');
    const scan=h('button',{class:'btn btn-soft btn-block',onclick:async()=>{
      scan.disabled=true;
      const r=await act('adminVkMigrationPreview',{offset:migrationOffset});
      scan.disabled=false;
      if(!r)return;
      migrationOffset=r.nextOffset;
      const rows=(r.items||[]).map(p=>{
        const status=h('span',{class:'meta'},p.status==='resolved'?'VK ID: '+p.vkId:'Не удалось определить VK ID');
        const apply=h('button',{class:'btn btn-soft btn-sm',disabled:p.status!=='resolved',onclick:async()=>{
          if(!confirm('Проверили, что «'+p.name+'» действительно владелец '+p.oldUrl+'? Связать с VK ID '+p.vkId+'?'))return;
          const result=await act('adminVkMigrationApply',{key:p.key,vkId:p.vkId});
          if(result){apply.disabled=true;apply.textContent='Привязан ✓';}
        }},'Подтвердить привязку');
        return h('div',{class:'gift-item-row'},h('b',null,p.name),h('div',{class:'meta'},p.oldUrl),status,apply);
      });
      migrationRows.append(...rows);
      scan.textContent=migrationOffset>=r.total?'Проверка завершена':'Проверить следующие 10 записей';
      scan.disabled=migrationOffset>=r.total;
    }},'Проверить первые 10 записей');
    fill(migration,h('h3',null,'🔗 Проверка старых никнеймов'),h('p',{class:'hint'},'Сверка через VK API без изменения записей. Подтверждайте только проверенные профили: никнейм мог сменить владельца.'),scan,migrationRows);
    body.parentNode&&body.parentNode.appendChild(migration);
    search.addEventListener('input',draw);positive.addEventListener('change',draw);
    const searchToolbar=h('div',{class:'gift-add-row bok-deposit-search-toolbar'},
      search,h('label',{class:'bok-deposit-positive-filter'},positive,'Только с остатком'));
    refresh();
    return h('section',{class:'card'},h('h2',null,'💳 Тестовые балансы'),
      h('p',{class:'hint'},'Только условные суммы. Не принимайте реальные платежи через этот модуль.'),
      h('section',{class:'bok-deposit-receipt-browser'},
        h('h3',null,'🧾 Архив чеков депозитных броней'),
        h('p',{class:'hint'},'Все списания из журнала, включая старые эфиры и участников с нулевым текущим остатком. Сумма и остаток чека восстанавливаются на дату операции.'),
        receiptSearch,receiptCount,receiptList,receiptMore),
      searchToolbar,body,migration);
  }

  function bokExchangeAdminPanel(){
    const host=h('div',{class:'bok-x-admin-inner'});
    const panel=h('details',{class:'bok-friend-admin bok-x-admin'},
      h('summary',null,'🔁 BOK Exchange · Биржа, торг и лоты мастерской'),host);
    let busy=false,scope='all',search='';
    const refresh=async()=>{
      if(busy)return;
      busy=true;fill(host,h('p',{class:'hint'},'Загружаем настройки и предложения…'));
      const data=await act('adminBokXState');
      busy=false;
      if(!data){fill(host,h('button',{class:'btn btn-soft',onclick:refresh},'Повторить загрузку'),h('p',{class:'msg err'},'Серверная часть биржи не активирована. Проверьте развёртывание GAS.'));return;}
      if(data.needsSetup){
        fill(host,h('h4',null,'📁 Отдельная таблица BOK Exchange'),
          h('p',{class:'hint'},'Все курсы, лоты, предложения и права на подарки — в отдельной Google Таблице. Балансы накопительных номерков не затрагиваются.'),
          h('button',{class:'btn btn-primary btn-block',onclick:async()=>{
            if(!confirm('Создать отдельную Google Таблицу биржи?'))return;
            if(await act('adminBokXSetup',{confirm:'CREATE_BOK_EXCHANGE_DATABASE'}))refresh();
          }},'📁 Создать таблицу BOK Exchange'));
        return;
      }
      const dbLink=data.spreadsheetUrl?h('a',{href:data.spreadsheetUrl,target:'_blank',rel:'noopener noreferrer'},'📊 Открыть Google Таблицу BOK Exchange'):null;
      const toggle=h('button',{class:'btn '+(data.enabled?'btn-danger':'btn-primary')+' btn-block',
        onclick:async()=>{
          if(!confirm((data.enabled?'Отключить':'Включить')+' биржу BOK Exchange?'))return;
          if(await act('adminBokXEnable',{enabled:!data.enabled}))refresh();
        }},data.enabled?'⛔ Приостановить биржу':'✅ Включить биржу');
      const renderRate=item=>{
        const bc=h('input',{class:'input',type:'number',min:'0',max:'10000',step:'1',value:String(item.bc||0),'aria-label':'Номинальная стоимость BC'});
        const buy=h('input',{class:'input',type:'number',min:'0',max:'10000',step:'1',value:String(item.buyBc==null?item.bc:item.buyBc),'aria-label':'Принимаем за BC'});
        const sell=h('input',{class:'input',type:'number',min:'0',max:'10000',step:'1',value:String(item.sellBc==null?item.bc:item.sellBc),'aria-label':'Выдаём за BC'});
        const stock=h('input',{class:'input',type:'number',min:'0',max:'10000',step:'1',value:String(item.stock||0),'aria-label':'Остаток мастерской'});
        const active=h('input',{type:'checkbox',checked:!!item.active});
        const issue=h('input',{type:'checkbox',checked:!!item.issue});
        const special=/^(ничего|секретный приз)$/i.test(String(item.title||'').trim());
        const studioOnly=h('input',{type:'checkbox',checked:!!item.onlyStudio||special,disabled:special});
        const save=h('button',{class:'btn btn-soft btn-sm',onclick:async()=>{
          const result=await act('adminBokXRate',{id:item.id,bc:Number(bc.value),
            buyBc:Number(buy.value),sellBc:Number(sell.value),stock:Number(stock.value),
            active:active.checked,issue:issue.checked,onlyStudio:studioOnly.checked});
          if(result)toast('Курс и остаток сохранены');
        }},'Сохранить курс');
        return h('div',{class:'bok-x-admin-rate'},
          h('b',null,item.title),h('span',{class:'hint'},item.category||'Подарок'),
          h('label',null,'Номинал BC',bc),h('label',null,'Принимаем за BC',buy),
          h('label',null,'Выдаём за BC',sell),h('label',null,'В наличии',stock),
          h('label',{class:'sw'},active,' Принимаем в обмен'),
          h('label',{class:'sw'},issue,' Выдаём из мастерской'),
          h('label',{class:'sw'},studioOnly,' 🔒 Только с мастерской'),
          special?h('small',{class:'hint'},'P2P запрещён независимо от переключателя. По умолчанию выдача мастерской выключена.'):null,
          save);
      };
      const shopItems=(data.rates||[]).filter(r=>r.active&&r.issue&&r.stock>0&&Number(r.sellBc)>0);
      const studioCreate=shopItems.length?(function(){
        const product=h('select',{class:'input'},...shopItems.map(x=>h('option',{value:x.id},x.title)));
        const title=h('input',{class:'input',maxlength:'120',placeholder:'Название спецпредложения'});
        const description=h('textarea',{class:'input',rows:2,maxlength:300,placeholder:'Что интересного в этом лоте?'});
        const price=h('input',{class:'input',type:'number',min:'1',max:'10000',value:String(shopItems[0].sellBc||1)});
        const qty=h('input',{class:'input',type:'number',min:'1',max:'100',value:'1'});
        const days=h('input',{class:'input',type:'number',min:'1',max:'30',value:'2'});
        const haggle=h('input',{type:'checkbox',checked:true});
        product.addEventListener('change',()=>{
          const x=shopItems.find(y=>y.id===product.value);
          if(x)price.value=String(x.sellBc);
        });
        return h('details',{class:'bok-x-group'},
          h('summary',null,'✦ Создать предложение мастерской'),
          h('p',{class:'hint'},'Лот доступен всем участницам. Можно включить торг, срок и ограниченный остаток. Он не выставляется на аукцион.'),
          h('label',null,'Подарок'),product,h('label',null,'Заголовок'),title,
          h('label',null,'Описание'),description,h('label',null,'Стоимость получения, BC'),price,
          h('label',null,'Количество'),qty,h('label',null,'Срок, дней'),days,
          h('label',{class:'sw'},haggle,' Разрешить торг'),
          h('button',{class:'btn btn-primary btn-block',onclick:async()=>{
            if(!confirm('Опубликовать специальный лот для всех участниц?'))return;
            if(await act('adminBokXStudioLot',{catalogId:product.value,title:title.value,
              description:description.value,askBc:Number(price.value),quantity:Number(qty.value),
              days:Number(days.value),haggle:haggle.checked}))refresh();
          }},'Опубликовать спецпредложение'));
      })():h('p',{class:'hint'},'Для спецпредложений сначала разрешите выдачу подарка из мастерской и укажите остаток.');
      const studioLots=(data.studioLots||[]).map(l=>
        h('div',{class:'bok-x-card'},h('b',null,l.title+' · '+l.askBc+' BC'),
          h('p',{class:'hint'},'Осталось: '+l.remaining+' / '+l.total+' · '+(l.haggle?'Торг открыт':'Без торга')+
            ' · '+(l.open?'Активен':l.status)),
          l.description?h('p',{class:'hint'},l.description):null,
          l.status==='OPEN'?h('button',{class:'btn btn-soft btn-sm',onclick:async()=>{
            if(confirm('Закрыть спецпредложение? Новые заявки перестанут приниматься.')){
              if(await act('adminBokXCloseStudioLot',{id:l.id}))refresh();
            }
          }},'Закрыть лот'):null));
      const rateById=new Map((data.rates||[]).map(x=>[x.id,x]));
      const states={PENDING:'Ждёт ответа',APPROVED:'К проведению',COUNTERED:'Встречное предложение',FINALIZING:'Нужна сверка'};
      const renderOffer=o=>{
        const q=o.quote||{},shortage=Number(q.missing)||0;
        const label=o.type==='SHOP'?'🏪 Торг / обмен с мастерской':'🔁 Между участницами';
        const target=o.type==='SHOP'?rateById.get(o.target):{title:o.lotTitle||'Подарок'};
        const msg=h('textarea',{class:'input',rows:2,maxlength:300,
          placeholder:'Например: добавьте ещё одного котёнка или замените один подарок'});
        const waiting=o.type==='P2P'&&o.status==='PENDING';
        const canSettle=o.status==='APPROVED'||(o.status==='PENDING'&&o.type==='SHOP');
        return h('div',{class:'bok-x-admin-offer'},
          h('b',null,label+' · '+o.actorName+(o.ownerName?' → '+o.ownerName:'')),
          h('p',{class:'hint'},'Отдаёт: '+o.titles.join(', ')+
            (target?' · Получает: '+target.title:'')+' · '+(states[o.status]||o.status)),
          waiting?h('small',{class:'hint'},'Владелица лота ещё не ответила.'):null,
          o.type==='SHOP'?h('p',{class:'bok-x-quote'},'Зачёт '+(q.given||0)+' BC · нужно '+(q.required||0)+
            ' BC · '+(shortage?'Недостача '+shortage+' BC, требуется согласие администратора':
            'Остаток '+(q.unused||0)+' BC не переносится')):null,
          o.note?h('p',{class:'hint'},'Сообщение участницы: '+o.note):null,
          o.counter?h('p',{class:'bok-x-counter'},'Встречные условия: '+o.counter):null,
          o.status==='PENDING'&&o.type==='SHOP'?h('div',{class:'bok-x-revise'},
            msg,h('button',{class:'btn btn-soft btn-sm',onclick:async()=>{
              if(!msg.value.trim())return toast('Укажите встречные условия','bad');
              if(await act('adminBokXCounter',{id:o.id,message:msg.value}))refresh();
            }},'🤝 Встречное предложение')):null,
          h('div',{class:'bok-x-actions'},
            canSettle?h('button',{class:'btn btn-primary btn-sm',onclick:async()=>{
              const warning=shortage?'ВНИМАНИЕ: согласиться с недостачей '+shortage+' BC. ':'';
              if(!confirm(warning+'Провести обмен '+o.id+'? Операция необратима без ручной сверки.'))return;
              const result=await act('adminBokXSettle',{id:o.id,acceptShortfall:shortage>0});
              if(result){toast('Обмен завершён');refresh();}
            }},shortage?'Принять торг и провести':'Подтвердить и провести'):null,
            waiting?null:o.status!=='FINALIZING'?h('button',{class:'btn btn-soft btn-sm',onclick:async()=>{
              if(confirm('Отклонить заявку?')&&await act('adminBokXReject',{id:o.id}))refresh();
            }},'Отклонить'):h('p',{class:'msg err'},'Частичная операция. Требуется ручная сверка журнала.')));
      };
      const catalog=h('details',{class:'bok-x-group'},h('summary',null,'Каталог и обменные курсы'));
      catalog.addEventListener('toggle',()=>{
        if(catalog.open&&catalog.childElementCount===1)catalog.append(...data.rates.map(renderRate));
      });
      const offers=data.offers||[],lots=data.market||[];
      const items=offers.map(o=>({
        kind:o.type,audit:o.status==='FINALIZING',ready:o.status==='APPROVED'||(o.type==='SHOP'&&o.status==='PENDING'),
        text:[o.actorName,o.ownerName,o.lotTitle,rateById.get(o.target)?.title,...o.titles,o.note,o.counter].join(' ').toLowerCase().replace(/ё/g,'е'),
        render:()=>renderOffer(o)
      })).concat(lots.map(l=>({
        kind:'LOT',text:[l.ownerName,l.title,l.wish].join(' ').toLowerCase().replace(/ё/g,'е'),
        render:()=>h('div',{class:'bok-x-card'},h('b',null,l.title+' · '+l.bc+' BC'),
          h('p',{class:'hint'},l.ownerName+' · '+(l.category==='CABINET'?'Кабинет':'Эфир')+' · Открытый лот'),
          l.wish?h('p',{class:'hint'},'В обмен хочет '+l.wish):null)
      })));
      const filters=[
        ['all','Все активные',()=>true],
        ['people','От участников',x=>x.kind!=='SHOP'],
        ['lots','Лоты участников',x=>x.kind==='LOT'],
        ['peer','Между участниками',x=>x.kind==='P2P'],
        ['shop','Мастерской',x=>x.kind==='SHOP'],
        ['ready','К проведению',x=>x.ready],
        ['audit','Сверка',x=>x.audit]
      ];
      const toolbar=h('div',{class:'x96-filters'}),result=h('div'),count=h('p',{class:'hint',role:'status'});
      const query=h('input',{class:'input',type:'search',placeholder:'Имя, подарок или пожелание',
        'aria-label':'Поиск предложений',value:search,oninput:()=>{search=query.value;show();}});
      function show(){
        const match=filters.find(f=>f[0]===scope)[2],q=norm(search.trim());
        const visible=items.filter(x=>match(x)&&x.text.includes(q));
        count.textContent='Найдено '+visible.length+' из '+items.length;
        fill(result,visible.length?visible.map(x=>x.node||(x.node=x.render())):
          h('p',{class:'msg'},items.length?'По этому фильтру ничего не найдено.':'Сейчас нет действующих предложений.'));
        fill(toolbar,filters.map(([id,title,fn])=>h('button',{type:'button',class:'btn btn-sm '+(id===scope?'btn-primary':'btn-soft'),
          'aria-pressed':String(id===scope),onclick:()=>{scope=id;show();}},title+' · '+items.filter(fn).length)));
      }
      show();
      fill(host,h('div',{class:'x96-head'},h('h4',null,'Действующие предложения'),
        h('button',{class:'btn btn-soft btn-sm',onclick:refresh},'↻ Обновить')),
        !data.enabled?h('p',{class:'msg'},'Биржа приостановлена'):null,
        toolbar,query,count,result,catalog,
        h('details',{class:'bok-x-group'},h('summary',null,'Лоты мастерской'),studioCreate,...studioLots),
        h('details',{class:'bok-x-group'},h('summary',null,'Настройки биржи'),
          h('p',{class:'hint'},'BC — условная стоимость подарков. В таблице отдельно задаются номинал, приём и выдача.'),dbLink,toggle));
    };
    panel.addEventListener('toggle',()=>{if(panel.open)refresh();});
    return panel;
  }

  function gameHistory(){
    const root=h('section',{class:'card'}),list=h('div',{style:{maxHeight:'60vh',overflowY:'auto'}});
    const games=h('select',{class:'select','aria-label':'Игра',onchange:draw},['Все игры','Ёлка для Варежки','Жемчужный бабл','Арканоид','Мастерская поз'].map(x=>h('option',{value:x},x)));
    const query=h('input',{class:'input',placeholder:'Поиск по имени',oninput:draw});
    const status=h('p',{class:'hint'}),totals=h('p');
    let items=[],catalog=[];
    function liveWheel(x){
      const picks=catalog.map(g=>({g,box:h('input',{type:'checkbox'})}));
      const manual=h('select',{class:'select','aria-label':'Приз с внешнего колеса',style:{width:'100%'}},
        h('option',{value:''},'Выберите выпавший подарок'),catalog.map(g=>h('option',{value:g.id},g.title)));
      const stage=h('div',{style:{textAlign:'center'}}),note=h('p',{role:'status',class:'hint'});
      const drawButton=h('button',{class:'btn btn-primary btn-block',onclick:()=>issue(false)},'🎡 Крутить на эфире');
      const record=h('button',{class:'btn btn-soft btn-block',onclick:()=>issue(true)},'Записать выпавший подарок');
      async function issue(external){
        const pool=picks.filter(p=>p.box.checked).map(p=>p.g);
        if(external?!manual.value:pool.length<2){note.textContent=external?'Выберите подарок':'Отметьте минимум два подарка';return;}
        if(!confirm((external?'Записать выбранный подарок':'Разыграть один из выбранных подарков')+' для '+x.name+'? Вращение будет использовано.'))return;
        record.disabled=drawButton.disabled=true;note.textContent='Фиксируем результат…';
        try{
          const r=await act('adminLivePrize',{id:x.id,...(external?{catalogId:manual.value}:{pool:pool.map(g=>g.id)})});
          if(!r){note.textContent='Проверьте журнал и повторите попытку.';record.disabled=drawButton.disabled=false;return;}
          if(!external){
            const step=360/pool.length;
            const face=h('div',{style:{width:'min(260px,70vw)',aspectRatio:'1',margin:'0 auto',borderRadius:'50%',position:'relative',border:'5px solid #fff',boxShadow:'0 0 0 3px #93511d',background:'conic-gradient('+pool.map((g,i)=>'hsl('+Math.round(i*137.5)%360+' 55% 40%) '+i*step+'deg '+(i+1)*step+'deg').join(',')+')'}},
              pool.map((g,i)=>h('b',{style:{position:'absolute',inset:'6%',color:'#fff',textAlign:'center',transform:'rotate('+(i+.5)*step+'deg)'}},String(i+1))));
            fill(stage,h('b',null,'▼'),face,h('p',null,pool.map((g,i)=>(i+1)+'. '+g.title).join(' · ')));
            const index=pool.findIndex(g=>g.title===r.title);
            if(index>=0&&face.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
              await face.animate([{transform:'rotate(0deg)'},{transform:'rotate('+(1800-(index+.5)*step)+'deg)'}],{duration:3800,easing:'cubic-bezier(.15,.65,.1,1)',fill:'forwards'}).finished.catch(()=>{});
          }
          fill(note,h('h2',null,'🎁 '+r.title),x.name+' · подарок добавлен');
          load();
        }catch(e){note.textContent='Обновите журнал для проверки результата.';}
      }
      openModal([h('h3',null,'Колесо фортуны · '+x.name),stage,note,
        h('p',{class:'hint'},'Выберите подарки для розыгрыша. У каждого одинаковый шанс.'),
        h('div',{style:{maxHeight:'28vh',overflowY:'auto'}},picks.map(({g,box})=>h('label',{class:'sw',style:{display:'flex',padding:'8px'}},box,g.title))),drawButton,
        h('details',null,h('summary',null,'Уже крутили внешнее колесо?'),manual,record)]);
    }

    function draw(){
      const rows=items.filter(x=>(!games.selectedIndex||x.game===games.value)&&norm(x.name).includes(norm(query.value.trim())));
      totals.textContent='Побед — '+rows.length+' · результатов — '+rows.filter(x=>x.prize).length;
      fill(list,rows.length?rows.map(x=>h('div',{style:{padding:'12px 0',borderTop:'1px solid #e6ddd3'}},
        h('b',null,x.name+' · '+x.score.toLocaleString('ru-RU')+' очков'),
        h('div',null,x.game+' · '+(x.label||(x.game==='Мастерская поз'?'день ':'неделя с '))+Nomerok.giftDate(x.period)),
        h('strong',{style:{color:x.prize?'#116745':'#a63819'}},x.prize?(x.title?'🎁 '+x.title+' · '+x.state:'✓ +1 вращение')+(x.at?' · '+new Date(x.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}):''):x.state),
        x.live&&!x.prize&&x.state==='Вращение на эфире'?h('button',{class:'btn btn-primary btn-block',onclick:()=>liveWheel(x)},'🎡 Вращение на эфире'):null)):'Нет записей');
    }
    async function load(){
      status.textContent='Загружаем результаты и подарки…';
      const r=await act('adminGameHistory');
      if(!r){status.textContent='Не удалось загрузить журнал';return;}
      items=r.items;catalog=r.catalog||[];status.textContent=r.timer?'Результаты по московскому времени':'Таймер не обнаружен. Проверьте запуск в Apps Script.';draw();
    }
    fill(root,h('h2',null,'Победители игр и призы'),status,games,query,totals,list,h('button',{class:'btn btn-soft btn-block',onclick:load},'Обновить журнал'));
    load();return root;
  }

  function bokPlayAdminPanel(){
    const host=h('div',{class:'bok-play-admin-body'});
    let active=false;
    const panel=h('details',{class:'bok-friend-admin bok-play-admin'},
      h('summary',null,'🔮 BOK PLAY · Игры, рейтинги и награды'),host);
    const load=async()=>{
      fill(host,h('p',{class:'hint'},'Проверяем игровую базу…'));
      const [info,ark,winter]=await Promise.all([
        act('adminBubbleState'),act('adminArkState'),api.post('winterPublic',{})
      ]);
      if(!info){fill(host,h('p',{class:'msg err'},'Игровой модуль ещё не опубликован в GAS. Обновите серверный /exec.'));return;}
      if(!info.enabled){
        fill(host,h('p',{class:'hint'},'Создайте отдельную Google Таблицу BOK PLAY. Она будет хранить партии, игроков и историю призов независимо от базы бронирования.'),
          h('button',{class:'btn btn-primary btn-block',onclick:async()=>{
            if(!confirm('Создать новую игровую Google Таблицу?'))return;
            const r=await act('adminBubbleSetup',{confirm:'CREATE_BOK_PLAY_DB'});
            if(r){toast('Игровая база создана');load();}
          }},'📁 Создать таблицу BOK PLAY'));
        return;
      }
      fill(host,
        h('p',{class:'hint'},'«Ёлка для Варежки» и «Жемчужный бабл» — по одному вращению в эфире за победу недели. Арканоид — розыгрыш в кабинете за три дня. Мастерская поз — еженедельное ускорение отправки.'),
        h('a',{href:info.url,target:'_blank',rel:'noopener noreferrer'},'📊 Открыть таблицу BOK PLAY'),
        h('a',{href:'play.html?v=6.7.96',target:'_blank',rel:'noopener noreferrer'},'🎮 Игровой клуб BOK PLAY'),
        h('h4',null,'Ёлка для Варежки · текущая неделя'),
        winter?.ok&&winter.enabled?(winter.leaders.length?winter.leaders.slice(0,20).map(p=>h('div',{class:'bok-play-admin-rank'},
          h('b',null,p.rank+'. '+p.name),h('span',null,Number(p.score).toLocaleString('ru-RU')+' очков'))):
          h('p',{class:'hint'},'Пока нет завершённых партий.')):h('p',{class:'hint'},'Рейтинг пока недоступен.'),
        h('a',{href:'winter.html',target:'_blank',rel:'noopener noreferrer'},'Открыть «Ёлку для Варежки»'),
        info.pendingSessions?h('p',null,'Ожидаем завершения партий бабла — '+info.pendingSessions):null,
        h('h4',null,'Жемчужный бабл · прошедшая неделя'),
        ...(info.leaders||[]).map((p,i)=>h('div',{class:'bok-play-admin-rank'},
          h('b',null,(i+1)+'. '+p.name),h('span',null,Number(p.score).toLocaleString('ru-RU')+' очков'))),
        h('h4',null,'⚡ Кристальный Арканоид · отдельная лига'),
        h('p',{class:'hint'},'Каждые три дня колесо кабинета автоматически выбирает подарок.'),
        ark?.ok?h('p',{class:'hint'},'Три дня с '+(ark.week||'—')+
          ' · '+(ark.leaders?.length||0)+' участниц с результатом'):h('p',{class:'msg'},'Сервер арканоида пока не опубликован. После развёртывания GAS рейтинг появится здесь.'),
        ...(ark?.leaders||[]).slice(0,20).map((p,i)=>h('div',{class:'bok-play-admin-rank'},
          h('b',null,(i+1)+'. '+p.name),h('span',null,Number(p.score).toLocaleString('ru-RU')+' очков · ур. '+p.level))),
        h('a',{href:'arkanoid.html',target:'_blank',rel:'noopener noreferrer'},'⚡ Открыть Кристальный Арканоид'),
        h('button',{class:'btn btn-soft btn-block',onclick:load},'↻ Обновить результаты'));
    };
    panel.addEventListener('toggle',()=>{if(panel.open&&!active){active=true;load();}});
    return panel;
  }

  function giftsView() {
    const body=h('div'),catalogBox=h('div'),suggestions=h('div');
    const player=h('input',{class:'input',placeholder:'Имя или ссылка ВК'});
    const catalogSelect=h('select',{class:'input'}),event=h('input',{class:'input',value:String(A.st.event.number),placeholder:'Номер эфира'});
    let chosen=null,expanded=new Set(),last=[];
    let catalog=[];
    const rename=x=>{
      const name=h('input',{class:'input',value:x.title,maxlength:160,'aria-label':'Новое название'});
      const msg=h('p',{class:'msg err',role:'alert'});
      const save=h('button',{class:'btn btn-primary btn-block',onclick:async()=>{
        const title=name.value.trim();
        if(!title||title===x.title){msg.textContent='Введите новое название.';return;}
        save.disabled=true;
        try{
          const r=await act('adminGiftCatalogRename',{id:x.id,previous:x.title,title});
          if(!r){msg.textContent='Не удалось сохранить. Проверьте название и обновите каталог.';return;}
          closeModal();api.invalidateBalances();
          await refresh();toast('Название обновлено. Привязано старых записей — '+r.linked);
        }finally{save.disabled=false;}
      }},'Сохранить название');
      openModal([h('h3',null,'Переименовать подарок'),h('p',null,x.title),
        h('p',{class:'hint'},'ID каталога · '+x.id),h('label',{class:'field'},'Новое название',name),
        h('p',{class:'hint'},'Название обновится у всех участников, в обменах и посылках. Владельцы, стоимость и статусы сохранятся.'),
        x.aliases?.length?h('p',{class:'hint'},'Прежние названия · '+x.aliases.join(' · ')):null,
        msg,save,h('button',{class:'btn btn-soft btn-block',onclick:closeModal},'Отмена')]);
    };
    const renderCatalog=items=>{
      catalog=items;
      const selected=catalogSelect.value;
      fill(catalogSelect,h('option',{value:''},'— Выберите подарок из каталога —'),...items.filter(x=>x.active).map(x=>h('option',{value:x.id},x.title)));
      if(items.some(c=>c.id===selected&&c.active))catalogSelect.value=selected;
      const newTitle=h('input',{class:'input',maxlength:160,placeholder:'Название нового подарка'});
      fill(catalogBox,h('h3',null,'📚 Каталог подарков'),h('p',{class:'hint'},'Каталог общий для всех эфиров. Неактивные позиции не предлагаются для новых назначений.'),
        h('div',{class:'gift-catalog-list'},...items.map(x=>h('div',{class:'gift-catalog-row',style:{display:'flex',gap:'6px',alignItems:'center',flexWrap:'wrap'}},
          h('span',{style:{flex:'1 1 190px',overflowWrap:'anywhere'}},x.title),
          h('button',{class:'btn btn-soft btn-sm',onclick:()=>rename(x)},'✎ Переименовать'),h('button',{class:'btn btn-soft btn-sm',onclick:async()=>{const r=await act('adminGiftCatalogSet',{id:x.id,active:!x.active});if(r)renderCatalog(r.catalog);}},x.active?'Отключить':'Включить')))),
        h('div',{class:'gift-add-row'},newTitle,h('button',{class:'btn btn-soft',onclick:async()=>{if(!newTitle.value.trim())return toast('Введите название','bad');const r=await act('adminGiftCatalogAdd',{title:newTitle.value});if(r)renderCatalog(r.catalog);}},'Добавить в каталог')));
    };
    let focusedKey=null;
    const focusToggle=h('button',{class:'btn btn-soft btn-sm',onclick:()=>{focusedKey=null;renderList();}},'Показать всех участников');
    const editGift=g=>{
      const title=h('select',{class:'input','aria-label':'Позиция каталога'},h('option',{value:''},'Выберите позицию каталога'),
        catalog.filter(x=>x.active||x.id===g.catalogId).map(x=>h('option',{value:x.id},x.title+' · '+x.id.slice(-6))));
      title.value=g.catalogId||'';
      const eventInput=h('input',{class:'input',value:g.event||'',placeholder:'Номер эфира'});
      const note=h('input',{class:'input',value:g.note||'',placeholder:'Комментарий'});
      const form=h('div',{class:'gift-edit-panel'},
        h('b',null,'Исправить выдачу · '+g.name),h('p',{class:'hint'},'Сейчас — '+g.title+'. Изменения затронут только эту выдачу.'),title,eventInput,note,
        h('div',{class:'gift-add-row'},
          h('button',{class:'btn btn-primary btn-sm',onclick:async()=>{
            const product=catalog.find(c=>c.id===title.value);if(!product)return toast('Выберите подарок','bad');
            if(!window.confirm('Заменить подарок «'+g.title+'» на «'+product.title+'»?'))return;
            const r=await act('adminGiftEdit',{id:g.id,catalogId:product.id,title:product.title,event:eventInput.value,note:note.value});
            if(r){refresh();toast('Подарок исправлен');}
          }},'Сохранить изменения'),
          h('button',{class:'btn btn-soft btn-sm',onclick:()=>renderList()},'Отмена')));
      fill(body,form);
    };
    const renderList=()=>{
      const groups=new Map();for(const g of last){const id=g.key||g.name;if(!groups.has(id))groups.set(id,{name:g.name,gifts:[]});groups.get(id).gifts.push(g);}
      const arr=Array.from(groups.entries()).filter(([key])=>!focusedKey||key===focusedKey).sort((a,b)=>a[1].name.localeCompare(b[1].name,'ru'));
      if(chosen&&groups.has(chosen.key)&&!focusedKey)arr.sort((a,b)=>(a[0]===chosen.key?-1:b[0]===chosen.key?1:0));
      fill(body,focusedKey?h('div',{class:'gift-focus-bar'},'Показан один участник · ',focusToggle):null,arr.length?arr.map(([key,group])=>{
        const pending=group.gifts.filter(g=>!g.received).length,done=group.gifts.length-pending;
        return h('div',{class:'gift-player-group'},h('button',{class:'gift-player-head',onclick:()=>{expanded.has(key)?expanded.delete(key):expanded.add(key);renderList();}},
          h('span',null,(expanded.has(key)?'▾ ':'▸ ')+group.name),h('span',{class:'gift-counts'},'📦 Ожидают: '+pending+'   ·   ✅ Получено: '+done)),
          h('button',{class:'btn btn-soft btn-sm',onclick:()=>{focusedKey=focusedKey===key?null:key;expanded.add(key);renderList();}},focusedKey===key?'Показать всех':'Только этот участник'),
          expanded.has(key)?h('div',{class:'gift-player-items'},...Nomerok.sortedGifts(group.gifts).map(g=>h('div',{class:'gift-item-row'+(g.received?' gift-received':'')},
            h('div',null,h('b',null,g.title),!g.catalogId?h('div',{class:'meta'},'Нет связи с каталогом · выберите позицию через «Редактировать»'):null,
              h('div',{class:'meta'},(g.event==='BOK Exchange'?
                '🔁 BOK Exchange · '+(g.wonAt||'дата не указана')+' · мастерская':
                'Эфир №'+(g.event||'—'))+' · '+
                (g.received?('Получен '+Nomerok.giftDate(g.receivedAt)).trim():'Ожидает выдачи')),
              g.bc>0?h('div',{class:'meta'},'Ценность: '+g.bc+' BC · приём мастерской: '+g.buyBc+' BC'):null,
              g.note&&g.note.indexOf('BOK Exchange')>=0?
               h('div',{class:'meta'},g.note.split(' · сделка ')[0]):null),
            h('div',{class:'gift-add-row'},
              h('button',{class:'btn btn-soft btn-sm',onclick:()=>editGift(g)},'✏ Редактировать'),
              h('button',{type:'button',class:'btn btn-sm gift-toggle '+(g.received?'gift-undo':'gift-issue'),
                onclick:async e=>{
                  const button=e.currentTarget;
                  button.disabled=true;
                  try{
                    const r=await act('adminGiftReceived',{id:g.id,received:!g.received});
                    if(r)await refresh();
                  }finally{button.disabled=false;}
                }},g.received?'↶ Отменить выдачу':'✓ Выдать подарок'))))):null);
      }):h('p',{class:'hint'},'Подарков пока нет'));
    };
    const refresh=async()=>{const r=await act('adminGifts');if(!r)return;last=r.gifts||[];renderList();renderCatalog(r.catalog||[]);};
    const lookup=async()=>{if(!A.players){const r=await act('adminPlayers');if(!r)return;A.players=r.players;A.rules=r.rules;}
      const q=norm(player.value.trim());fill(suggestions,q.length<2?null:window.BokPlayerSearch.filter(A.players,player.value,8).map(p=>h('button',{class:'btn btn-soft btn-block',onclick:()=>{chosen=p;player.value=p.name;focusedKey=p.key;expanded.add(p.key);fill(suggestions);renderList();}},p.name)));
    };
    player.addEventListener('input',()=>{chosen=null;lookup();});
    const add=h('button',{class:'btn btn-primary btn-block',onclick:async()=>{if(!chosen)return toast('Выберите участника из подсказок','bad');if(!catalogSelect.value)return toast('Выберите подарок','bad');const r=await act('adminGiftAdd',{key:chosen.key,catalogId:catalogSelect.value,event:event.value});if(r){focusedKey=chosen.key;expanded.add(chosen.key);refresh();toast('Подарок назначен');}}},'Назначить подарок');
    refresh();return h('section',{class:'card'},h('h2',null,'🎁 Подарки участников'),h('p',{class:'hint'},'Нажмите на имя, чтобы увидеть все подарки участника. Получение подтверждается вручную.'),
      bokExchangeAdminPanel(),
      h('details',{class:'gift-catalog-panel'},h('summary',null,'⚙ Управление каталогом подарков'),catalogBox),
      h('div',{class:'gift-assignment'},h('h3',null,'Назначить подарок'),player,suggestions,catalogSelect,event,add),h('h3',null,'Участники с подарками'),body,
      bokPlayAdminPanel());
  }

  function playersView() {
    if (!A.players) {
      if (!A.pl) { A.pl = true; loadPlayers(); }
      return h('section', { class: 'card' }, h('p', { class: 'lead' }, 'Загружаем игроков…'));
    }
    const q = h('input', { class: 'input', type: 'search', placeholder: 'Поиск по имени или ссылке', value: A.pq, autocomplete: 'off' });
    const listEl = h('div', { class: 'blist', style: { maxHeight: 'none' } });
    const filters={miss:new Set([2]),frozen:false,zero:false,ex:false,win:false,sort:'name'};
    const filtersEl=h('div',{class:'filters'},h('span',null,'Пропуски:'),...[0,1,2,3,4].map(n=>h('label',{class:'sw fl'},h('input',{type:'checkbox',checked:n===2,onchange:e=>{e.target.checked?filters.miss.add(n):filters.miss.delete(n);draw();}}),'❌'+n)),...[[ 'frozen','❄ Показывать замороженных'],['zero','Нулевой баланс'],['ex','Можно обменять'],['win','Победители']].map(([key,label])=>h('label',{class:'sw fl'},h('input',{type:'checkbox',onchange:e=>{filters[key]=e.target.checked;draw();}}),label)),h('select',{class:'input',onchange:e=>{filters.sort=e.target.value;draw();}},...[['name','По имени'],['balance','По балансу ↓'],['misses','По пропускам ↓'],['wins','По победам ↓'],['freezeTo','По сроку заморозки']].map(([v,label])=>h('option',{value:v},label))));
    const rules = A.rules || {};
    const draw = () => {
      const t = norm(A.pq.trim());
      const matched = new Set(window.BokPlayerSearch.filter(A.players,A.pq,A.players.length||1));
      const rows = A.players.filter(p=>matched.has(p)&&(filters.frozen||!p.frozen)&&(filters.zero||p.balance>0)&&(!filters.miss.size||filters.miss.has(Math.min(4,p.misses||0)))&&(!filters.ex||p.balance>=Number(rules.exchangeMin||30))&&(!filters.win||p.wins>0)).sort((a,b)=>filters.sort==='name'?norm(a.name).localeCompare(norm(b.name)):(Number(b[filters.sort]||0)-Number(a[filters.sort]||0)));
      fill(listEl, rows.length ? rows.map((p) => h('div', { class: 'prow', style: { cursor: 'pointer' }, onclick: () => openPlayer(p.key) },
        avatar(p.name, p.photo, 38),
        h('div', { class: 'pname' }, h('b', {class:p.frozen?'frozen-name':''}, p.name),
          h('div', { class: 'chips' }, h('span', { class: 'bal' }, '🎟 ' + p.balance), crosses(p.misses), p.frozen ? h('span', { class: 'frz snow-big',title:p.freezeTo?'До бесплатной разморозки '+Math.max(0,Math.ceil((p.freezeTo-Date.now())/86400000))+' дн.':'Старая бессрочная заморозка' }, '❄ '+(p.freezeTo?Math.max(0,Math.ceil((p.freezeTo-Date.now())/86400000))+' дн.':'∞')) : null,
            rules.exchangeMin && p.balance >= rules.exchangeMin ? h('span', { class: 'chip ex' }, '⭐ можно обменять') : null,
            p.wins ? h('span', { class: 'meta' }, '🏆 ' + p.wins) : null)))) : h('div', { class: 'empty' }, A.players.length ? 'Никого не нашли' : 'Игроков пока нет. Они появятся после первого завершённого эфира или добавьте вручную.'));
    };
    q.addEventListener('input', () => { A.pq = q.value; draw(); });
    draw();
    return h('div', null,
      h('section', { class: 'card' },
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' } },
          h('button', { class: 'btn btn-primary btn-sm', onclick: openAddPlayer }, '＋ Добавить игрока'),
          h('button', { class: 'btn btn-soft btn-sm', onclick: () => runImport(true) }, 'Импорт из таблицы: проверить'),
          h('button', { class: 'btn btn-soft btn-sm', onclick: () => runImport(false) }, 'Импорт из таблицы: загрузить')),
        h('p', { class: 'hint' }, 'Игроков: ' + A.players.length + '. Курс: 1 номерок = ' + (rules.rate || '—') + ' ₽, обмен от ' + (rules.exchangeMin || '—') + '. Импорт читает лист «Импорт» в таблице (ссылка ВК, имя, баланс, пропуски, заметка).'),
        q, filtersEl, listEl));
  }

  async function runImport(dry) {
    if (!dry && !window.confirm('Загрузить игроков из листа «Импорт»? Уже обработанные строки пропускаются.')) return;
    const r = await act('adminImport', { dryRun: dry });
    if (!r) return;
    openModal([h('h3', null, dry ? 'Проверка импорта' : 'Импорт выполнен'),
      h('p', { class: 'lead' }, (dry ? 'Будет создано/обновлено: ' + r.created : 'Создано: ' + r.created + ', обновлено: ' + r.updated) + ' · ошибок: ' + r.errors + (r.skipped ? ' · уже обработано: ' + r.skipped : '') + (r.remaining ? ' · осталось (запустите ещё раз): ' + r.remaining : '')),
      r.problems && r.problems.length ? h('div', { class: 'blist' }, r.problems.map((x) => h('div', { class: 'msg err' }, 'Строка ' + x.row + ': ' + x.text))) : null]);
    if (!dry) { A.players = null; renderTab(); }
  }

  function openAddPlayer() {
    const vk = h('input', { class: 'input', type: 'text', placeholder: 'vk.com/id… или vk.com/ник', autocapitalize: 'off', spellcheck: 'false' });
    const name = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Имя (если пусто — из профиля ВК)' });
    const bal = h('input', { class: 'input', type: 'text', inputmode: 'numeric', placeholder: 'Стартовый баланс, номерков', value: '0' });
    const miss = h('input', { class: 'input', type: 'text', inputmode: 'numeric', placeholder: 'Пропусков подряд', value: '0' });
    const note = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Заметка (необязательно)' });
    const err = h('div', { class: 'msg err' });
    const preview = h('div', { class: 'msg' });
    let vkTimer = null, vkSeq = 0;
    async function previewNewPlayer() {
      const query = vk.value.trim() || (/^@[a-z0-9_.]{2,64}$/i.test(name.value.trim()) ? name.value.trim() : '');
      const seq = ++vkSeq;
      if (!query) { fill(preview); return; }
      fill(preview, h('span', { class: 'hint' }, 'Проверяем профиль ВК…'));
      const result = await api.post('adminResolveVk', { password: A.pw, vkUrl: query });
      if (seq !== vkSeq) return;
      if (!result || !result.ok) {
        fill(preview, h('span', { class: 'msg err' }, result && result.error ? result.error.message : 'Не удалось проверить профиль'));
        return;
      }
      const existing = (A.players || []).find(p => String(p.key) === String(result.key) || window.BokPlayerSearch.slug(p.url) === 'id'+result.key);
      fill(preview, h('div', { class: 'profile-card' }, avatar(result.name, result.photo, 42),
        h('div', null, h('b', null, result.name), h('div', { class: 'meta' },
          existing ? 'Уже в базе: ' + existing.name + ' — повторно добавлять не нужно' : 'VK ID '+result.key+' · новый участник'))));
      if (!name.value.trim()) name.placeholder = 'Имя из ВК: ' + result.name;
    }
    vk.addEventListener('input', () => { clearTimeout(vkTimer); vkTimer = setTimeout(previewNewPlayer, 500); });
    name.addEventListener('input', () => { if (!vk.value.trim() && /^@[a-z0-9_.]{2,64}$/i.test(name.value.trim())) { clearTimeout(vkTimer); vkTimer = setTimeout(previewNewPlayer, 500); } });
    const btn = h('button', { class: 'btn btn-primary btn-block', onclick: async () => {
      err.textContent = ''; btn.disabled = true;
      const r = await api.post('adminPlayerAdd', { password: A.pw, vkUrl: vk.value, name: name.value, balance: bal.value, misses: miss.value, note: note.value });
      btn.disabled = false;
      if (!r.ok) { err.textContent = r.error.message; return; }
      adoptPlayers(r); closeModal(); renderTab(); toast('Игрок добавлен');
    } }, 'Добавить');
    openModal([h('h3', null, 'Новый игрок'),
      h('div', { class: 'field' }, h('label', null, 'Ссылка ВК или @никнейм'), vk, preview),
      h('div', { class: 'field' }, h('label', null, 'Имя'), name),
      h('div', { class: 'field' }, h('label', null, 'Накопленные номерки'), bal),
      h('div', { class: 'field' }, h('label', null, 'Текущее число пропусков (✖)'), miss),
      h('div', { class: 'field' }, h('label', null, 'Заметка'), note), err, btn]);
    vk.focus();
  }

  function openPlayer(key) {
    const p = A.players.find((x) => x.key === key);
    if (!p) return;
    const rules = A.rules || {};
    const err = h('div', { class: 'msg err' });
    const doAct = async (action, extra, okText) => {
      err.textContent = '';
      const r = await api.post(action, Object.assign({ password: A.pw, key }, extra));
      if (!r.ok) { err.textContent = r.error.message; return null; }
      adoptPlayers(r); toast(okText || 'Готово'); renderTab(); openPlayer(key);
      return r;
    };
    const delta = h('input', { class: 'input', type: 'text', inputmode: 'numeric', placeholder: '+5 или -3' });
    const reason = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Причина (необязательно)' });
    const miss = h('input', { class: 'input', type: 'text', inputmode: 'numeric', value: String(p.misses) });
    const exN = h('input', { class: 'input', type: 'text', inputmode: 'numeric', value: String(p.balance) });
    const exNote = h('input', { class: 'input', type: 'text', maxlength: '40', placeholder: 'Промокод / комментарий (необязательно)' });
    const hist = h('div', { class: 'blist' });
    const group = (title, ...kids) => h('div', { class: 'set-group' }, h('h3', null, title), kids);
    openModal([
      h('div', { class: 'profile-card' }, avatar(p.name, p.photo, 48),
        h('div', null, h('b', null, p.name), h('div', { class: 'meta' }, p.url ? h('a', { href: p.url, target: '_blank', rel: 'noopener' }, p.url) : ''))),
      h('p', { class: 'lead' }, '🎟 баланс: ', h('b', null, p.balance), ' · пропусков: ', crosses(p.misses) || '0', ' · побед: ' + p.wins + ' · куплено за всё время: ' + p.bought + (p.frozen ? ' · ❄ заморожен' : '')),
      group('Начислить или списать', h('div', { class: 'field' }, delta), h('div', { class: 'field' }, reason),
        h('button', { class: 'btn btn-primary btn-block', onclick: () => doAct('adminPlayerAdjust', { delta: delta.value, reason: reason.value }, 'Баланс изменён') }, 'Применить')),
      group('Пропуски', h('div', { class: 'field' }, miss, h('div', { class: 'hint' }, 'От 0 до ' + Math.max(0, (rules.missLimit || 3) - 1) + '; на ' + (rules.missLimit || 3) + '-м баланс обнуляется')),
        h('button', { class: 'btn btn-soft btn-block', onclick: () => doAct('adminPlayerSetMisses', { misses: miss.value }, 'Пропуски обновлены') }, 'Сохранить пропуски')),
      group('Заморозка',
        h('p', { class: 'hint' }, p.frozen
          ? (p.freezeTo ? 'Заморожен до ' + fmtDT(p.freezeTo, off()) + '. Бронировать за этого участника нельзя.' : 'Старая бессрочная заморозка. Разморозка без штрафа.')
          : 'От 10 накопленных номерков. Срок задаётся в настройках. При досрочной разморозке штраф 1 номерок.'),
        ...(p.frozen ? [h('button', { class: 'btn btn-soft btn-block', onclick: () => {
          const early = !!p.freezeTo && p.freezeTo > Date.now();
          if (!window.confirm(early ? 'Досрочно разморозить и списать 1 номерок?' : 'Снять старую бессрочную заморозку без штрафа?')) return;
          doAct('adminPlayerFreeze', { frozen: false, confirmPenalty: early }, 'Разморожено');
        } }, 'Разморозить')] : [
          h('div', { class: 'field' }, h('label', null, 'Срок заморозки, дней (по настройкам)'),
            (() => { const inp = h('input', { class: 'input', type: 'number', min: '1', max: '90', step: '1', value: '30' });
              return h('div', null, inp, h('button', { class: 'btn btn-soft btn-block', onclick: () => {
                const days = Number(inp.value);
                if (!Number.isInteger(days) || days < 1 || days > 90) { toast('Укажите целое число от 1 до 90; сервер проверит действующие лимиты', 'bad'); return; }
                if (!window.confirm('Заморозить баланс на ' + days + ' дней? Бронирование будет недоступно.')) return;
                doAct('adminPlayerFreeze', { frozen: true, days }, 'Баланс заморожен');
              } }, '❄ Заморозить')); })())
        ])),
      group('Обмен на скидку (от имени игрока)',
        h('p', { class: 'hint' }, 'Курс: 1 номерок = ' + (rules.rate || 0) + ' ₽. Минимум для обмена игроком — ' + (rules.exchangeMin || 0) + '. Промокод выдайте игроку в ВК вручную.'),
        h('div', { class: 'field' }, h('label', null, 'Сколько номерков списать'), exN), h('div', { class: 'field' }, exNote),
        h('button', { class: 'btn btn-soft btn-block', onclick: async () => {
          const n = Number(exN.value) || 0;
          if (!window.confirm('Списать ' + n + ' номерк. = скидка ' + Math.round(n * (rules.rate || 0)) + ' ₽ для ' + p.name + '?')) return;
          const r = await doAct('adminExchange', { tickets: exN.value, note: exNote.value }, 'Обмен выполнен');
          if (r && r.discountRub !== undefined) toast('Скидка для игрока: ' + r.discountRub + ' ₽', null, 10000);
        } }, 'Обменять')),
      group('История', h('button', { class: 'btn btn-soft btn-block', onclick: async () => {
        const r = await api.post('adminPlayerHistory', { password: A.pw, key });
        if (!r.ok) { err.textContent = r.error.message; return; }
        fill(hist, r.history.length ? r.history.map((x) => h('div', { class: 'prow' }, h('div', { class: 'pname' },
          h('b', null, x.type + (x.delta ? ' ' + (x.delta > 0 ? '+' : '') + x.delta : '')),
          h('div', { class: 'meta' }, fmtDT(x.time, off()) + ' · баланс ' + x.balance + ' · пропусков ' + x.misses + (x.event ? ' · эфир ' + x.event : '') + (x.comment ? ' · ' + x.comment : ''))))) : h('div', { class: 'empty' }, 'Записей нет'));
      } }, 'Показать историю'), hist),
      err]);
  }

  function control(f) {
    const set = (v) => { A.draft[f.key] = v; };
    let input;
    if (f.type === 'yesno') {
      input = h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: f.value.trim().toUpperCase() === 'ДА', onchange: (e) => set(e.target.checked ? 'ДА' : 'НЕТ') }), 'Включено');
    } else if (f.type === 'select') {
      input = h('select', { class: 'select', onchange: (e) => set(e.target.value) }, f.options.map((o) => h('option', { value: o, selected: o === f.value.trim().toLowerCase() }, o)));
    } else if (f.type === 'textarea') {
      input = h('textarea', { class: 'textarea', oninput: (e) => set(e.target.value) }); input.value = f.value;
    } else {
      input = h('input', { class: 'input', type: f.type === 'time' ? 'time' : 'text', inputmode: f.type === 'number' ? 'decimal' : null, oninput: (e) => set(e.target.value) });
      input.value = f.value;
    }
    return h('div', { class: 'field' }, h('label', null, f.label), input, f.hint ? h('div', { class: 'hint' }, f.hint) : null);
  }

  // ───── Запуск ─────
  setInterval(()=>{if(!document.hidden)tickTimers();}, 1000);
  document.addEventListener('click', unlockAudio, { once: true });
  let saved = savedPw();
  try { saved = saved || sessionStorage.getItem('nomerok_admin_pw') || ''; } catch (e) { /* ignore */ }
  if (DEMO && !saved) document.getElementById('demo').replaceChildren(h('div', { class: 'demo-flag' }, 'Демо-режим: данные не сохраняются. Пароль: demo.'));
  if (saved) {
    tryLogin(saved, !!savedPw()).then((ok) => { if (!ok) renderLogin('Сессия истекла, войдите заново'); });
  } else {
    renderLogin();
  }
})();
