/* BOK • New Year. All motion samples stay on this device. */
(() => {
  'use strict';
  const {h,store,gridQuality,toast}=window.Nomerok;
  const canvas=h('canvas',{class:'bok-snow','aria-hidden':'true'});
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const key='bok_snow_v1', reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const Orientation=window.DeviceOrientationEvent;
  const needsTap=typeof Orientation?.requestPermission==='function';
  let enabled=store(key)==='on'||(store(key)!=='off'&&!reduced.matches);
  let granted=!needsTap, frame=0, last=0, wind=0, target=0, phase=0;
  let width=0,height=0,flakes=[],lite=false;
  const toggle=h('button',{type:'button',class:'snow-switch','aria-label':'Снег',
    onclick:()=>{enabled=!enabled;store(key,enabled?'on':'off');sync();}},
    h('span',{'aria-hidden':'true'},'❄︎'),'Снег',h('i',{'aria-hidden':'true'}));
  const tilt=h('button',{type:'button',class:'snow-tilt',title:'Разрешить управление снегом наклоном телефона',
    onclick:async()=>{
      tilt.disabled=true;
      try{granted=await Orientation.requestPermission()==='granted';}catch(_){granted=false;}
      tilt.disabled=false;
      if(!granted)toast('Датчик недоступен. Снег продолжит падать без наклона.');
      sync();
    }},'Наклон');
  const controls=h('div',{class:'snow-controls'},toggle,tilt);
  window.BokSnow={controls};
  document.body.appendChild(canvas);

  // Prepaint the crystals once, including a fine blue edge on light backgrounds.
  function sprite(kind){
    const c=document.createElement('canvas');c.width=c.height=72;
    const g=c.getContext('2d');g.translate(36,36);
    g.lineCap='round';g.lineJoin='round';
    g.shadowColor='#609bbc';g.shadowBlur=5;
    if(!kind){
      g.fillStyle='#fff';g.beginPath();g.arc(0,0,18,0,Math.PI*2);g.fill();return c;
    }
    g.beginPath();
    for(let i=0;i<6;i++){
      g.moveTo(0,0);g.lineTo(0,-29);
      for(const y of kind===1?[16]:[12,21]){
        const d=kind===1?9:6;
        g.moveTo(-d,-y-d);g.lineTo(0,-y);g.lineTo(d,-y-d);
      }
      if(kind===3){g.moveTo(0,-10);g.lineTo(8.66,-5);}
      g.rotate(Math.PI/3);
    }
    g.strokeStyle='#7dbad7';g.lineWidth=5;g.stroke();
    g.shadowBlur=0;g.strokeStyle='#fff';g.lineWidth=3.4;g.stroke();
    return c;
  }
  const sprites=[0,1,2,3].map(sprite);
  function resize(){
    width=innerWidth;height=innerHeight;lite=gridQuality.isLite();
    const scale=lite?1:Math.min(devicePixelRatio||1,1.5,Math.sqrt(3000000/Math.max(1,width*height)));
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    const count=Math.round(Math.min(110,Math.max(29,width*height/13000))*(lite ? 0.5 : 1));
    flakes=Array.from({length:count},(_,i)=>{
      const depth=Math.random(),crystal=i%3===0;
      return {x:Math.random()*width,y:Math.random()*height,d:depth,
        size:crystal?13+depth*15:4+depth*7,img:sprites[crystal?1+i/3%3:0],
        a:Math.random()*6.28,spin:(Math.random()-.5)*.8,offset:Math.random()*6.28};
    });
  }
  function orient(e){
    if(!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
    const rad=Math.PI/180,angle=(window.screen.orientation?.angle??window.orientation??0)*rad;
    const x=Math.sin(e.gamma*rad)*Math.cos(e.beta*rad)*Math.cos(angle)+Math.sin(e.beta*rad)*Math.sin(angle);
    target=Math.max(-1,Math.min(1,x*2.7));
  }
  function animate(now){
    frame=requestAnimationFrame(animate);
    if(now-last<(lite?40:16))return;
    const dt=Math.min(.06,(now-last)/1000);last=now;phase+=dt;
    wind+=(target-wind)*(1-Math.exp(-4*dt));
    ctx.clearRect(0,0,width,height);
    for(const f of flakes){
      const sway=phase*(.65+.35*f.d)+f.offset;
      f.x+=dt*((75+55*f.d)*wind+12*Math.sin(sway)+7*Math.cos(phase*.4));
      f.y+=dt*(22+35*f.d);f.a+=dt*f.spin;
      if(f.y>height+16){f.y=-16;f.x=Math.random()*width;}
      if(f.x>width+16)f.x=-16;
      if(f.x< -16)f.x=width+16;
      ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.a);
      ctx.globalAlpha=.44+.34*f.d+.12*Math.sin(sway*1.6);
      ctx.drawImage(f.img,-f.size/2,-f.size/2,f.size,f.size);ctx.restore();
    }
  }
  function sync(){
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.title=enabled?'Выключить снег':'Включить снег';
    tilt.hidden=!enabled||granted;
    cancelAnimationFrame(frame);frame=0;last=0;
    window.removeEventListener('deviceorientation',orient);
    window.removeEventListener('resize',resize);
    canvas.hidden=!enabled||document.hidden;
    if(canvas.hidden){wind=target=0;canvas.width=canvas.height=1;return;}
    resize();
    window.addEventListener('resize',resize);
    if(granted&&Orientation)window.addEventListener('deviceorientation',orient,{passive:true});
    frame=requestAnimationFrame(animate);
  }
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener?.('change',()=>{if(reduced.matches||!store(key)){enabled=!reduced.matches;sync();}});
  new MutationObserver(()=>{if(enabled&&!document.hidden&&lite!==gridQuality.isLite())resize();})
    .observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  sync();
})();
