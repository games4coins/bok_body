/* BOK PLAY · Pearl Bubble. Canvas particles + deterministic server-verified game. */
(function(){
 'use strict';
 const N=window.Nomerok,Engine=window.BOK_BUBBLE_ENGINE;
 if(!N||!Engine)return;
 const {h,fill,avatar,toast}=N;
 const palettes=Engine.PALETTE;
 const rand=(a,b)=>a+Math.random()*(b-a);
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const format=n=>Number(n||0).toLocaleString('ru-RU');
 function mount(host,options){
  const api=options.api,getToken=options.getToken,player=options.player||{};
  const wrap=h('div',{class:'bok-play-wrap'});
  const toggle=h('button',{type:'button',class:'bok-play-entry','aria-expanded':'false'},
    h('span',{class:'bok-play-entry-icon'},'🫧'),
    h('span',{class:'bok-play-entry-text'},
      h('strong',null,'BOK PLAY · Жемчужный бабл'),
      h('small',null,'Лопай жемчужины · Собирай комбо · Побеждай в рейтинге')),
    h('span',{class:'bok-play-entry-chevron'},'⌄'));
  const panel=h('div',{class:'bok-play-panel hidden'});
  const badge=h('span',{class:'bok-play-chip'},'🎮 Игровой клуб');
  const heading=h('div',{class:'bok-play-heading'},
    h('div',null,h('h3',null,'ЖЕМЧУЖНЫЙ БАБЛ'),h('p',null,'Твой лучший выстрел — твоя новая история')),
    badge);
  const info=h('p',{class:'bok-play-hint'},
    '🏆 Победитель недельного рейтинга получает бесплатное вращение барабана в эфире после проверки администратором.');
  const serverStatus=h('div',{class:'bok-play-status',role:'status'});
  const gameStatus=h('div',{class:'bok-play-game-status',role:'status', 'aria-live':'polite'},'Выбери режим игры');
  const canvas=h('canvas',{class:'bok-play-canvas',width:'400',height:'550',
    role:'img','aria-label':'Игровое поле Жемчужный бабл. Перемещайте прицел и нажмите для выстрела.'});
  const ctx=canvas.getContext('2d');
  const scoreEl=h('strong',{class:'bok-play-points'},'0');
  const movesEl=h('strong',null,'0 / 50');
  const comboEl=h('strong',null,'×0');
  const modeEl=h('strong',null,'Тренировка');
  const scorebar=h('div',{class:'bok-play-scorebar'},
    h('span',null,h('small',null,'ОЧКИ'),scoreEl),
    h('span',null,h('small',null,'ВЫСТРЕЛЫ'),movesEl),
    h('span',null,h('small',null,'КОМБО'),comboEl),
    h('span',null,h('small',null,'РЕЖИМ'),modeEl));
  const startPractice=h('button',{class:'bok-play-btn bok-play-btn-soft',type:'button'},'✨ Тренировка');
  const startRanked=h('button',{class:'bok-play-btn bok-play-btn-primary',type:'button'},'🏆 Рейтинговая игра');
  const buttons=h('div',{class:'bok-play-buttons'},startPractice,startRanked);
  const ruler=h('div',{class:'bok-play-ruler'},
    h('span',null,'👆 Нажми на поле, чтобы прицелиться и выстрелить'),
    h('span',null,'⌨ ← → + пробел на ПК'));
  const leaderboard=h('div',{class:'bok-play-leaderboard'});
  const yourRank=h('div',{class:'bok-play-you'});
  const leaderboardTitle=h('div',{class:'bok-play-leaderboard-title'},
    h('h4',null,'🏆 Рейтинг недели'),h('button',{type:'button',class:'bok-play-refresh'},'↻ Обновить'));
  const foot=h('p',{class:'bok-play-foot'},
    'Рейтинг: лучший результат из 3 зачётных партий за день. Тренировка не влияет на рейтинг. Неделя считается по Москве.');
  fill(panel,heading,info,serverStatus,scorebar,
    h('div',{class:'bok-play-arena'},canvas,gameStatus),
    buttons,ruler,h('section',{class:'bok-play-ladder'},leaderboardTitle,yourRank,leaderboard),foot);
  fill(wrap,toggle,panel);fill(host,wrap);

  let live=false,open=false,state=null,shots=[],seed=0,session=null,ranked=false,
      shooting=false,animation=null,particles=[],aim=0,keys={},
      leaderboardData=null,hasServer=false,rankedRemaining=0,closed=false,
      lastPaint=0,lastScores=0,gameFinished=false;
  function syncHUD(){
    if(!state)return;
    scoreEl.textContent=format(state.score);
    movesEl.textContent=state.moves+' / '+state.maxMoves;
    comboEl.textContent='×'+state.combo;
    modeEl.textContent=ranked?'Рейтинг':'Тренировка';
  }
  function status(message,type){
    gameStatus.textContent=message;
    gameStatus.className='bok-play-game-status'+(type?' is-'+type:'');
  }
  function playTone(frequency,duration,kind){
    try{
      const Ctx=window.AudioContext||window.webkitAudioContext;
      if(!Ctx)return;
      const audio=playTone.audio||(playTone.audio=new Ctx());
      if(audio.state==='suspended')audio.resume();
      const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
      osc.type=kind||'sine';osc.frequency.setValueAtTime(frequency,now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80,frequency*.7),now+duration);
      gain.gain.setValueAtTime(.055,now);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(gain).connect(audio.destination);osc.start(now);osc.stop(now+duration);
    }catch(_){}
  }
  function createParticles(positions){
    positions.forEach(i=>{
      const center=Engine.point(Math.floor(i/Engine.COLS),i%Engine.COLS);
      for(let n=0;n<8;n++){
        const a=rand(0,Math.PI*2),v=rand(1.4,4.6);
        particles.push({x:center.x,y:center.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,
          r:rand(2,5),t:rand(22,41),life:41,color:palettes[Math.floor(rand(0,4))]});
      }
    });
    if(particles.length>320)particles=particles.slice(-320);
  }
  function bubble(x,y,r,color,glow){
    ctx.save();ctx.shadowBlur=glow?16:8;ctx.shadowColor=color;
    const g=ctx.createRadialGradient(x-r*.45,y-r*.55,2,x,y,r*1.12);
    g.addColorStop(0,'#fffaf8');g.addColorStop(.28,color);g.addColorStop(1,'#3b3452');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    ctx.shadowBlur=0;ctx.globalAlpha=.9;ctx.fillStyle='#ffffff';ctx.beginPath();
    ctx.ellipse(x-r*.3,y-r*.4,r*.27,r*.16,-.8,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=.32;ctx.strokeStyle='#fff';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.arc(x,y,r-2,-.3,2.05);ctx.stroke();ctx.restore();
  }
  function guide(){
    if(!state||state.done||shooting)return;
    const deg=aim*Math.PI/180;
    let x=200,y=516,vx=Math.sin(deg)*13,vy=-Math.cos(deg)*13;
    ctx.fillStyle='rgba(250,234,197,.65)';
    for(let i=0;i<17;i++){
      x+=vx;y+=vy;
      if(x<19){x=38-x;vx=-vx;}if(x>381){x=762-x;vx=-vx;}
      if(y<22||y>520)break;
      ctx.globalAlpha=Math.max(.12,.55-i*.025);ctx.beginPath();ctx.arc(x,y,2.5-i*.075,0,Math.PI*2);ctx.fill();
    }ctx.globalAlpha=1;
  }
  function paint(time){
    if(!open||closed)return;
    if(typeof time!=='number')time=0;
    const dt=Math.min(3,Math.max(0,(time-lastPaint)/16.6||1));lastPaint=time;
    const bg=ctx.createLinearGradient(0,0,0,550);
    bg.addColorStop(0,'#292145');bg.addColorStop(.5,'#1b1a3d');bg.addColorStop(1,'#3d294a');
    ctx.fillStyle=bg;ctx.fillRect(0,0,400,550);
    for(let i=0;i<24;i++){
      let x=(i*89+41)%400,y=(i*59+time*.012*(i%3+1))%550;
      ctx.fillStyle='rgba(255,223,245,'+(0.1+.16*(1+Math.sin(time*.002+i))/2)+')';
      ctx.beginPath();ctx.arc(x,y,i%4===0?2.5:1.3,0,Math.PI*2);ctx.fill();
    }
    const halo=ctx.createRadialGradient(200,40,5,200,60,420);
    halo.addColorStop(0,'rgba(150,124,228,.17)');halo.addColorStop(1,'rgba(150,124,228,0)');
    ctx.fillStyle=halo;ctx.fillRect(0,0,400,550);
    if(state){
      const grid=animation?animation.before:state.grid;
      for(let i=0;i<grid.length;i++)if(grid[i]){
        const p=Engine.point(Math.floor(i/Engine.COLS),i%Engine.COLS);
        bubble(p.x,p.y,Engine.R,palettes[grid[i]-1],false);
      }
      if(animation){
        const progress=clamp((time-animation.started)/460,0,1);
        const path=animation.path,ix=Math.min(path.length-1,Math.floor(progress*(path.length-1)));
        const p=path[ix];
        if(p)bubble(p.x,p.y,Engine.R,palettes[animation.color-1],true);
        if(progress>=1){
          const end=animation;animation=null;shooting=false;
          if(end.removed.length){createParticles(end.removed);playTone(660,0.16,'triangle');}
          else playTone(340,.08,'sine');
          if(state.done){finish();}else status(end.gain?'✨ Комбо! +'+format(end.gain)+' очков':'Прицелься и стреляй ещё!');
          syncHUD();
        }
      }else{
        guide();
        if(!state.done)bubble(200,516,19,palettes[state.next-1],true);
      }
      ctx.fillStyle='rgba(255,255,255,.85)';ctx.font='600 12px system-ui';
      ctx.textAlign='left';ctx.fillText('СЛЕДУЮЩАЯ',12,533);
      if(!state.done){const nextColor=palettes[(state.next%4)];bubble(103,526,10,nextColor,false);}
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.09*dt;p.t-=dt;
      if(p.t<=0){particles.splice(i,1);continue;}
      ctx.globalAlpha=Math.min(1,p.t/20);ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(p.x,p.y,p.r*(p.t/p.life+.2),0,Math.PI*2);ctx.fill();
    }ctx.globalAlpha=1;
    requestAnimationFrame(paint);
  }
  function gameStart(newSeed,isRanked,sid){
    if(!open)return;
    seed=newSeed;state=Engine.init(seed);session=sid||null;shots=[];ranked=isRanked;
    gameFinished=false;shooting=false;animation=null;particles.length=0;
    syncHUD();startPractice.disabled=false;
    status(isRanked?'🏆 Рейтинговая партия · результат проверит сервер':'✨ Тренировка · играй сколько захочешь');
    if(!live){live=true;requestAnimationFrame(paint);}
  }
  function localStart(){gameStart(Math.floor(rand(1,2147483646)),false,null);}
  async function rankStart(){
    if(!hasServer)return status('Рейтинг подключится после обновления сервера GAS. Тренировка уже доступна.','warn');
    if(!rankedRemaining&&!session)return status('Сегодня зачётные попытки закончились. Возвращайся завтра.','warn');
    startRanked.disabled=true;startRanked.textContent='⏳ Проверяем вход VK ID…';
    try{
      const token=await getToken();if(!token)throw Error('Выполни вход VK ID');
      const r=await api.post('bokPlayStart',{vkAccessToken:token});
      if(!r||!r.ok)throw Error(r&&r.error&&r.error.message||'Не удалось создать рейтинговую сессию');
      rankedRemaining=Math.max(0,Number(r.remaining)||0);
      gameStart(Number(r.seed),true,String(r.id));
      startRanked.textContent='🏆 Продолжить рейтинговую';
    }catch(e){status(e.message||String(e),'warn');}
    finally{startRanked.disabled=false;}
  }
  async function finish(){
    if(gameFinished||!state)return;gameFinished=true;syncHUD();
    const scored=state.score;
    if(state.win){createParticles(state.lastRemoved.slice(0,12));playTone(970,.5,'triangle');}
    status((state.win?'🏆 Поле очищено! ':'✨ Партия завершена! ')+'Счёт: '+format(scored),'success');
    if(!ranked||!session)return;
    status('⏳ Проверяем результаты на сервере…');const completed=session;session=null;
    try{
      const token=await getToken();if(!token)throw Error('Сессия VK ID истекла');
      const r=await api.post('bokPlaySubmit',{vkAccessToken:token,id:completed,shots:shots.slice()});
      if(!r||!r.ok)throw Error(r&&r.error&&r.error.message||'Не удалось подтвердить счёт');
      status('🏆 Результат подтверждён: '+format(r.score)+' очков!','success');
      if(r.leaderboard&&r.leaderboard.ok)renderRanking(r.leaderboard);
      await loadState();
    }catch(e){session=completed;status('⚠ Не удалось записать результат: '+(e.message||e)+'. Сделай снимок экрана и проверь результат позднее.','warn');}
  }
  function fire(){
    if(!state||state.done||shooting||gameFinished)return;
    const old=state.grid.slice(),oldColor=state.next;
    try{Engine.shoot(state,Math.round(aim));}catch(e){status('Не удалось выстрелить: '+e.message,'warn');return;}
    shots.push(Math.round(aim));
    shooting=true;
    animation={before:old,color:oldColor,path:state.lastPath.slice(),
      gain:state.lastGain,removed:state.lastRemoved.slice(),started:performance.now()};
    playTone(560,.09,'sine');syncHUD();
  }
  function pointerAngle(e){
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width*400;
    const y=(e.clientY-rect.top)/rect.height*550;
    const a=Math.atan2(x-200,516-y)*180/Math.PI;
    aim=clamp(Math.round(a),-72,72);
  }
  canvas.addEventListener('pointermove',e=>{if(!state||state.done)return;pointerAngle(e);});
  canvas.addEventListener('pointerdown',e=>{
    if(!state||state.done||shooting)return;pointerAngle(e);canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointerup',e=>{if(!state||state.done||shooting)return;pointerAngle(e);fire();});
  canvas.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'){aim=Math.max(-72,aim-4);e.preventDefault();}
    if(e.key==='ArrowRight'){aim=Math.min(72,aim+4);e.preventDefault();}
    if(e.key===' '||e.key==='Enter'){fire();e.preventDefault();}
  });
  canvas.setAttribute('tabindex','0');
  startPractice.addEventListener('click',()=>{if(ranked&&state&&!state.done&&!confirm('Прервать рейтинговую партию и перейти в тренировку?'))return;localStart();});
  startRanked.addEventListener('click',rankStart);
  leaderboardTitle.querySelector('button').addEventListener('click',()=>loadLeaderboard(true));
  function renderRanking(data){
    leaderboardData=data;
    const list=Array.isArray(data.top)?data.top:[];
    const key=String(player.key||'');
    const myIndex=list.findIndex(x=>String(x.key)===key);
    fill(yourRank, myIndex>=0?h('div',{class:'bok-play-my-rank'},
      '✨ Твоё место: №'+(myIndex+1)+' · '+format(list[myIndex].score)+' очков'):
      h('div',{class:'bok-play-my-rank'},'✨ Твой результат появится после зачётной партии'));
    if(!data.ready){fill(leaderboard,h('p',{class:'bok-play-hint'},
      'Рейтинг пока готовится. В тренировке можно играть уже сейчас.'));return;}
    fill(leaderboard,...(list.length?list.slice(0,30).map((p,i)=>{
      const photo=String(p.photo||'');
      return h('div',{class:'bok-play-rank-row'+(String(p.key)===key?' is-me':'')},
        h('span',{class:'bok-play-rank-pos'},i<3?['🥇','🥈','🥉'][i]:String(i+1)),
        avatar(p.name,photo,42),
        h('div',{class:'bok-play-rank-person'},
          h('strong',null,p.name),h('small',null,'Комбо ×'+p.combo+' · '+p.shots+' выстрелов')),
        h('strong',{class:'bok-play-rank-score'},format(p.score)));
    }):[h('div',{class:'bok-play-empty'},'Пока нет результатов. Стань первой чемпионкой BOK! ✨')]));
  }
  async function loadLeaderboard(noisy){
    try{
      const data=await api.post('bokPlayLeaderboard',{});
      if(!data||!data.ok)throw Error(data&&data.error&&data.error.message||'Рейтинг ещё недоступен');
      hasServer=!!data.ready;renderRanking(data);
      serverStatus.textContent=data.ready?
        '📅 Неделя с '+data.week+' · 3 рейтинговые партии в день':
        '✨ Игра уже доступна. Соревнование подключится после запуска GAS.';
      if(noisy)toast('Рейтинг обновлён');
    }catch(e){
      hasServer=false;serverStatus.textContent='Тренировка работает. Серверный рейтинг пока не активирован.';
      if(noisy)toast('Не удалось обновить рейтинг','bad');
    }
  }
  async function loadState(){
    if(!hasServer)return;
    try{
      const token=await getToken();if(!token)return;
      const r=await api.post('bokPlayState',{vkAccessToken:token});
      if(!r||!r.ok)return;
      rankedRemaining=r.me?r.me.remaining:0;
      if(r.top)renderRanking({ok:true,ready:true,top:r.top});
      startRanked.textContent=rankedRemaining?'🏆 Рейтинг · осталось '+rankedRemaining:
        '🏆 Попытки сегодня исчерпаны';
      startRanked.disabled=rankedRemaining===0&&!r.active;
      if(r.active&&!session){
        // Returning to a saved session restarts the same deterministic board;
        // a single server session can only produce one recorded result.
        session=String(r.active.id);
        rankedRemaining=Math.max(0,rankedRemaining);
      }
    }catch(_){}
  }
  let loaded=false;
  toggle.addEventListener('click',async()=>{
    open=!open;toggle.setAttribute('aria-expanded',String(open));
    panel.classList.toggle('hidden',!open);
    if(!open){live=false;return;}
    closed=false;
    if(!loaded){loaded=true;localStart();await loadLeaderboard(false);await loadState();}
    else if(!live){live=true;lastPaint=0;requestAnimationFrame(paint);}
  });
  return{refresh:loadLeaderboard};
 }
 window.BokBubble={mount:mount};
})();