(()=>{
  const canvas = document.getElementById('game');
  const c = canvas.getContext('2d');
  const cpEl = document.getElementById('cp');
  const coinsEl = document.getElementById('coins');
  const modeEl = document.getElementById('mode');
  const startBtn = document.getElementById('start');
  const overlay = document.getElementById('overlay');

  const touch = {left:false, right:false, jump:false};
  document.getElementById('left').onpointerdown = ()=> touch.left=true;
  document.getElementById('left').onpointerup = ()=> touch.left=false;
  document.getElementById('right').onpointerdown = ()=> touch.right=true;
  document.getElementById('right').onpointerup = ()=> touch.right=false;
  document.getElementById('jump').onpointerdown = ()=> touch.jump=true;
  document.getElementById('jump').onpointerup = ()=> touch.jump=false;

  const keys = {};
  addEventListener('keydown', e=> keys[e.key.toLowerCase()]=true);
  addEventListener('keyup', e=> keys[e.key.toLowerCase()]=false);

  const YT = ['3WfegWZzxek','wPtJYDtkflE','CuV40qn4WB8'];

  // City Run mode assets
  const city = {
    img: (()=>{ const im=new Image(); im.src='./assets/beuningen_map.png'; return im; })(),
    mask: null,
    data: null,
    ready: false,
    spawn: {x:220, y:180}
  };
  (async ()=>{
    const res = await fetch('./assets/beuningen_mask.png');
    const blob = await res.blob();
    const bm = await createImageBitmap(await blob.arrayBuffer().then(buf=>new Blob([buf]))).catch(()=>null);
  })();

  // Load mask pixels
  async function loadMask(){
    const img = new Image(); img.src = './assets/beuningen_mask.png';
    await new Promise(res=>{ img.onload=res; img.onerror=res; });
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const cx = cv.getContext('2d'); cx.drawImage(img,0,0);
    city.data = cx.getImageData(0,0,cv.width,cv.height);
    city.ready = true;
  }
  loadMask();

  function maskAllows(x,y){
    if(!city.ready || !city.data) return true;
    const ix = Math.max(0, Math.min(city.data.width-1, Math.round(x)));
    const iy = Math.max(0, Math.min(city.data.height-1, Math.round(y)));
    const i = (iy*city.data.width + ix)*4; // RGBA
    return city.data.data[i] > 200; // white road
  }

  function playVideo(i){
    const box = document.getElementById('video-modal');
    const yt = document.getElementById('yt');
    document.getElementById('skip').onclick = ()=>{ yt.src=''; box.style.display='none'; state.running=true; };
    box.style.display='flex';
    yt.src = 'https://www.youtube.com/embed/'+YT[i]+'?autoplay=1&rel=0';
  }

  const GRAV=1700, JUMP=560, SPEED=260, FRICTION=0.82;
  const W = canvas.width, H = canvas.height;


  // Timer & best time
  const timerEl = document.getElementById('timer');
  const bestEl = document.getElementById('best');
  let tStart = 0, tNow = 0, bestTime = null;

  // Nick + Leaderboard
  const nickEl = document.getElementById('nick');
  try { const savedNick = localStorage.getItem('br_nick'); if(savedNick) nickEl.value = savedNick; } catch(e){}
  const LB_API = ''; // optional Cloudflare Worker URL, e.g., 'https://your-worker.workers.dev'
  const lbList = document.getElementById('lbList');
  document.getElementById('postScore').onclick = async ()=>{
    const nick = (nickEl.value||'Player').slice(0,24);
    try { localStorage.setItem('br_nick', nick); } catch(e){}
    if (LB_API){
      try {
        await fetch(LB_API + '/lb/submit', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ nickname:nick, ms: Math.round((bestTime||tNow)*1000) }) });
        await refreshLB();
      } catch(e){ addLocalLB(nick, bestTime||tNow); }
    } else {
      addLocalLB(nick, bestTime||tNow);
    }
  };

  function addLocalLB(nick, sec){
    const key = 'br_lb_local';
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key)||'[]'); } catch(e){}
    list.push({ nickname:nick, ms: Math.round(sec*1000) });
    list.sort((a,b)=> a.ms-b.ms);
    list = list.slice(0,10);
    try { localStorage.setItem(key, JSON.stringify(list)); } catch(e){}
    renderLB(list);
  }
  function renderLB(rows){
    lbList.innerHTML = '';
    rows.forEach((r,i)=>{
      const li = document.createElement('li');
      li.textContent = `#${i+1} ${r.nickname} — ${(r.ms/1000).toFixed(2)}s`;
      lbList.appendChild(li);
    });
  }
  async function refreshLB(){
    if (!LB_API){ // local
      try { const list = JSON.parse(localStorage.getItem('br_lb_local')||'[]'); renderLB(list); } catch(e){}
      return;
    }
    const r = await fetch(LB_API + '/lb/top'); if(!r.ok) return;
    const rows = await r.json();
    renderLB(rows);
  }
  refreshLB();


  // === Collection: Brainrot Figures ===
  const FIGS = [
    {id:'tralalero', name:'Tralalero', rarity:'common',    w:60},
    {id:'ballerina', name:'Ballerina', rarity:'rare',      w:28},
    {id:'bombardiro', name:'Bombardiro', rarity:'rare',    w:28},
    {id:'brrbrr', name:'Brr Brr',       rarity:'mythic',   w:8}
  ];
  const RAR_COLOR = { common:'#9fd5ff', rare:'#b18bff', mythic:'#ffb84d' };
  let owned = new Set();
  try { const s = JSON.parse(localStorage.getItem('br_owned')||'[]'); owned = new Set(s); } catch(e){}
  function saveOwned(){ try { localStorage.setItem('br_owned', JSON.stringify(Array.from(owned))); } catch(e){} }

  function rollFigure(){
    const total = FIGS.reduce((a,f)=> a+f.w, 0);
    let r = Math.random()*total;
    for(const f of FIGS){ if((r -= f.w) <= 0) return f; }
    return FIGS[0];
  }

  function openCapsule(){
    const modal = document.getElementById('collection-modal');
    const grid = document.getElementById('collectionGrid');
    const res = document.getElementById('colResult');
    modal.style.display='flex'; grid.innerHTML=''; res.innerHTML='';

    // Draw collection grid
    for(const f of FIGS){
      const ownedFlag = owned.has(f.id);
      const card = document.createElement('div');
      card.style.cssText = 'background:#141628; border:1px solid #2b325b; border-radius:12px; padding:8px; text-align:center;';
      card.innerHTML = `<div style="font-size:12px; margin-bottom:6px; color:${RAR_COLOR[f.rarity]}">${f.rarity.toUpperCase()}</div>
        <img src="./skins/${f.id}.png" style="width:72px; height:72px; border-radius:10px; opacity:${ownedFlag?1:0.4}" />
        <div style="margin-top:6px;">${f.name}</div>
        <div style="font-size:12px; opacity:.7;">${ownedFlag? 'In bezit' : 'Nog niet'}</div>`;
      grid.appendChild(card);
    }

    // Roll reward
    const f = rollFigure();
    const dup = owned.has(f.id);
    if (!dup){ owned.add(f.id); saveOwned(); try { localStorage.setItem('br_skin', f.id); } catch(e){} currentSkin = f.id; }
    else { state.coins += 3; coinsEl.textContent = state.coins; } // duplicate -> +3 coins

    const msg = dup ? `Dupe → +3🪙` : `Nieuwe skin ontgrendeld!`;
    res.innerHTML = `<div style="display:flex; gap:12px; align-items:center;">
      <img src="./skins/${f.id}.png" style="width:84px; height:84px; border-radius:12px;"/>
      <div>
        <div style="font-size:13px; color:${RAR_COLOR[f.rarity]}">${f.rarity.toUpperCase()}</div>
        <div style="font-size:18px; font-weight:700;">${f.name}</div>
        <div style="opacity:.8">${msg}</div>
      </div>
    </div>`;
  }
  document.getElementById('colClose').onclick = ()=>{
    document.getElementById('collection-modal').style.display='none';
    state.running = true;
  };

  // Skins
  const skinEls = Array.from(document.querySelectorAll('.skin'));
  let currentSkin = 'tralalero';
  try { const savedSkin = localStorage.getItem('br_skin'); if(savedSkin) currentSkin = savedSkin; } catch(e){}
  skinEls.forEach(el=> el.addEventListener('click', ()=>{
    currentSkin = el.dataset.id;
    try { localStorage.setItem('br_skin', currentSkin); } catch(e){}
  }));

  // Draw skin helper
  const skinImgs = {};
  ['tralalero','ballerina','bombardiro','brrbrr'].forEach(id=>{ const im=new Image(); im.src='./skins/'+id+'.png'; skinImgs[id]=im; });

  // Inject into existing flow:
  const origRenderPlayers = renderPlayers || null;

  const state = {
    mode:'parkour',
    running:false,
    twoP:false,
    cp:0,
    coins:0,
    players:[],
    coinsList:[],
    hazards:[],
    movers:[],
    spinners:[],
    finish:{x: 1080, y: 140, r: 28}
  };

  function makePlayer(x,y,color){
    return {x,y,vx:0,vy:0,w:26,h:26,onGround:false, djump:true, color, dead:false};
  }

  function levelBuild(){
    if (state.mode==='city'){
      // Simple city setup: player on roads, coins along intersections, chasers patrolling
      state.players = [ {x: city.spawn.x-13, y: city.spawn.y-13, vx:0, vy:0, w:26, h:26, color:'#ffd166'} ];
      if(state.twoP) state.players.push({x: city.spawn.x+20, y: city.spawn.y-13, vx:0, vy:0, w:26, h:26, color:'#06d6a0'});
      state.cp = 0; state.coins = 0; state.coinsList.length=0; state.hazards.length=0; state.movers.length=0; state.spinners.length=0;
      // place coins at grid intersections
      const xs = []; for(let x=80; x<1120; x+=140) xs.push(x);
      const ys = []; for(let y=120; y<640; y+=120) ys.push(y);
      for(const x of xs){ for(const y of ys){ state.coinsList.push({x, y, r:9}); } }
      // finish near far end
      state.finish = {x: 1080, y: 140, r: 26};
      // no platforms in city
      platforms = [];
      return;
    }

    state.players = [ makePlayer(60, H-120, '#ffd166') ];
    if(state.twoP) state.players.push(makePlayer(100, H-120, '#06d6a0'));
    state.cp = 0; state.coins = 0; state.coinsList.length=0; state.hazards.length=0; state.movers.length=0; state.spinners.length=0;

    // Platforms: ground + segments
    platforms = [
      {x:0,y:H-60,w:W,h:60},
      {x:200,y:H-150,w:160,h:20},
      {x:420,y:H-240,w:160,h:20},
      {x:660,y:H-300,w:160,h:20},
      {x:920,y:H-360,w:180,h:20},
      // checkpoint 1
      {x:220,y:H-190,w:20,h:40, cp:1},
      // moving platform
      {x:520,y:H-340,w:100,h:16, move:{dx:120, t:0}},
      // spinner hazard near cp2
      // checkpoint 2
      {x:940,y:H-400,w:20,h:40, cp:2},
      // vertical towers leading to finish
      {x:1080,y:H-260,w:26,h:120},
      {x:1120,y:H-300,w:26,h:160},
      {x:1160,y:H-340,w:26,h:200}
    ];

    // Spinning hazards (blades)
    state.spinners.push({x:480,y:H-260, r:60, w:8, t:0, speed:2.2});
    state.spinners.push({x:820,y:H-320, r:70, w:10, t:0, speed:-1.8});

    // Moving saw (horizontal hazard)
    state.movers.push({x:280,y:H-100, w:30, h:10, t:0, dx:180, speed:1.4});

    // Coins sprinkled
    for(let i=0;i<8;i++){ state.coinsList.push({x:220+i*100, y:H-220 - (i%3)*30, r:9}); }
    for(let i=0;i<6;i++){ state.coinsList.push({x:720+i*60, y:H-360 - (i%2)*30, r:9}); }
  }
  let platforms = [];

  function toggle2p(){
    state.twoP = !state.twoP;
    modeEl.textContent = state.twoP ? '2P' : 'Solo';
    levelBuild();
  }
  document.getElementById('toggle2p').onclick = toggle2p;

  function collideAABB(a,b){ return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }

  function step(dt){
    if (state.mode==='city'){
      for (let i=0;i<state.players.length;i++){
        const p = state.players[i];
        const left = (i===0 ? (keys['a']||keys['arrowleft']||touch.left) : keys['j']);
        const right= (i===0 ? (keys['d']||keys['arrowright']||touch.right): keys['l']);
        const up   = (i===0 ? (keys['w']||keys['arrowup']) : keys['i']);
        const down = (i===0 ? (keys['s']||keys['arrowdown']) : keys['k']);
        const speed = 200;
        let nx = p.x, ny = p.y;
        const cx = p.x + p.w/2, cy = p.y + p.h/2;
        if (left)  nx -= speed*dt;
        if (right) nx += speed*dt;
        if (up)    ny -= speed*dt;
        if (down)  ny += speed*dt;
        // sample center and four offsets to approximate circle collision
        const ok = (dx,dy)=> maskAllows(cx+dx, cy+dy);
        if (ok(0,0) && ok(-10,0) && ok(10,0) && ok(0,-10) && ok(0,10)){
          // current pos is ok
        }
        // check proposed move
        const okMove = ok(nx - p.x, 0) && ok(nx - p.x, -10) && ok(nx - p.x, 10) and ok(0, ny - p.y) and ok(-10, ny - p.y) and ok(10, ny - p.y)
        ;
        if (ok(cx + (nx-p.x), cy) && ok(cx + (nx-p.x), cy-10) && ok(cx + (nx-p.x), cy+10)) p.x = nx;
        if (ok(cx, cy + (ny-p.y)) && ok(cx-10, cy + (ny-p.y)) && ok(cx+10, cy + (ny-p.y))) p.y = ny;

        // coins
        for (let k=state.coinsList.length-1;k>=0;k--){
          const coin = state.coinsList[k];
          const dx = (p.x+13) - coin.x, dy = (p.y+13) - coin.y;
          if (dx*dx + dy*dy < (coin.r+12)**2){
            state.coinsList.splice(k,1);
            state.coins += 1; coinsEl.textContent = state.coins;
          }
        }
        // finish
        const dx = (p.x+13) - state.finish.x, dy = (p.y+13) - state.finish.y;
        if (dx*dx + dy*dy < state.finish.r*state.finish.r){
          state.running=false; playVideo(2);
        }
      }
      return;
    }

    for(let i=0;i<state.players.length;i++){
      const p = state.players[i];
      const left = (i===0 ? (keys['a']||keys['arrowleft']||touch.left) : keys['j']);
      const right= (i===0 ? (keys['d']||keys['arrowright']||touch.right): keys['l']);
      const jump = (i===0 ? (keys[' ']||keys['w']||keys['arrowup']||touch.jump) : keys['i']);

      if (left) p.vx -= SPEED*dt;
      if (right) p.vx += SPEED*dt;
      p.vx *= FRICTION;
      p.vy += GRAV*dt;

      // jump & double jump
      if (jump && p.onGround){ p.vy = -JUMP; p.onGround=false; p.djump=true; }
      else if (jump && p.djump && p.vy> -JUMP*0.3){ p.vy = -JUMP*0.9; p.djump=false; }

      let nx = p.x + p.vx*dt, ny = p.y + p.vy*dt;
      p.onGround=false;

      // Platform collisions
      for(const m of platforms){
        const rect = {x:m.x, y:m.y, w:m.w, h:m.h};
        // moving platform position update
        if (m.move){
          m.move.t += dt*m.move.speed || dt;
          rect.x = m.x + Math.sin(m.move.t)*m.move.dx;
        }
        // horizontal
        const testH = {x:nx, y:p.y, w:p.w, h:p.h};
        if (collideAABB(testH, rect)){
          if (p.vx>0) nx = rect.x - p.w; else nx = rect.x + rect.w;
          p.vx = 0;
        }
        // vertical
        const testV = {x:nx, y:ny, w:p.w, h:p.h};
        if (collideAABB(testV, rect)){
          if (p.vy>0){ ny = rect.y - p.h; p.vy = 0; p.onGround=true; }
          else { ny = rect.y + rect.h; p.vy = 50; }
        }
        // checkpoint
        if (m.cp && collideAABB({x:nx,y:ny,w:p.w,h:p.h}, rect)){
          if (state.cp < m.cp){
            state.cp = m.cp;
            cpEl.textContent = state.cp;
            if (state.cp===1) { state.running=false; openCapsule(); playVideo(0); }
            if (state.cp===2) { state.running=false; openCapsule(); playVideo(1); }
          }
        }
      }

      p.x = Math.max(0, Math.min(W-p.w, nx));
      p.y = Math.min(H-1, ny);

      // hazards
      for(const s of state.spinners){
        s.t += s.speed*dt;
        // treat as rotating line from center to radius
        const hx = s.x + Math.cos(s.t)*s.r;
        const hy = s.y + Math.sin(s.t)*s.r;
        // distance to line segment approx
        const dx = hx - s.x, dy = hy - s.y;
        const t = Math.max(0, Math.min(1, ((p.x+13 - s.x)*dx + (p.y+13 - s.y)*dy) / (dx*dx+dy*dy) ));
        const lx = s.x + t*dx, ly = s.y + t*dy;
        const d2 = (p.x+13 - lx)**2 + (p.y+13 - ly)**2;
        if (d2 < 18*18){ respawn(p); }
      }
      for(const m of state.movers){
        m.t += dt*m.speed;
        const mx = m.x + Math.sin(m.t)*m.dx, my = m.y;
        const rect = {x:mx, y:my, w:m.w, h:m.h};
        if (collideAABB({x:p.x,y:p.y,w:p.w,h:p.h}, rect)) respawn(p);
      }

      // coins
      for (let k=state.coinsList.length-1;k>=0;k--){
        const coin = state.coinsList[k];
        const dx = p.x+13 - coin.x, dy = p.y+13 - coin.y;
        if (dx*dx + dy*dy < (coin.r+12)**2){
          state.coinsList.splice(k,1);
          state.coins += 1; coinsEl.textContent = state.coins;
        }
      }

      // finish gate
      const dx = (p.x+13) - state.finish.x, dy = (p.y+13) - state.finish.y;
      if (dx*dx + dy*dy < state.finish.r*state.finish.r && state.cp>=2){
        state.running=false;
        // time logic
        const t = (tNow - tStart);
        if (bestTime===null || t < bestTime){ bestTime = t; bestEl.textContent = t.toFixed(2); try { localStorage.setItem('br_best', String(bestTime)); } catch(e){} }
        openCapsule();
        playVideo(2);
      }
    }
  }

  function respawn(p){
    // Back to last checkpoint
    if (state.cp===0){ p.x=60; p.y=H-120; }
    if (state.cp===1){ p.x=520; p.y=H-380; }
    if (state.cp===2){ p.x=940; p.y=H-450; }
    p.vx=0; p.vy=0; p.onGround=false; p.djump=true;
    screenFlash();
  }

  let flashT = 0;
  function screenFlash(){ flashT = 0.18; }

  function render(){
    c.clearRect(0,0,W,H);
    if (state.mode==='city'){ 
      // draw map
      if (city.img.complete){ c.drawImage(city.img, 0,0, W,H); }
    } else {
      // bg grid
    c.fillStyle = '#0b0d1a'; c.fillRect(0,0,W,H);
    c.strokeStyle = '#182044'; c.lineWidth = 1;
    for(let x=0;x<W;x+=50){ c.beginPath(); c.moveTo(x,0); c.lineTo(x,H); c.stroke(); }
    for(let y=0;y<H;y+=50){ c.beginPath(); c.moveTo(0,y); c.lineTo(W,y); c.stroke(); }

    if (state.mode==='city'){ 
      // coins
      for(const coin of state.coinsList){
        c.fillStyle = '#ffd166'; c.beginPath(); c.arc(coin.x, coin.y, coin.r, 0, Math.PI*2); c.fill();
        c.strokeStyle = '#a37b00'; c.lineWidth = 2; c.beginPath(); c.arc(coin.x, coin.y, coin.r-3, 0, Math.PI*2); c.stroke();
      }
      // finish
      c.strokeStyle = '#7cf'; c.lineWidth = 4; c.beginPath(); c.arc(state.finish.x, state.finish.y, state.finish.r, 0, Math.PI*2); c.stroke();
      c.fillStyle = '#7cf'; c.font = '12px system-ui'; c.fillText('FINISH', state.finish.x-20, state.finish.y-20);
    } else {
    // platforms
    for(const m of platforms){
      let x = m.x, y = m.y;
      if (m.move){ x = m.x + Math.sin((m.move.t||0))*m.move.dx; }
      c.fillStyle = '#20305a'; c.fillRect(x,y,m.w,m.h);
      if (m.cp){ c.fillStyle = '#7cf'; c.fillRect(x,y,m.w,4); }
    }
    // spinners
    for(const s of state.spinners){
      const t = s.t||0;
      const hx = s.x + Math.cos(t)*s.r;
      const hy = s.y + Math.sin(t)*s.r;
      c.strokeStyle = '#ff5577'; c.lineWidth = s.w;
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(hx, hy); c.stroke();
      c.fillStyle = '#ff5577'; c.beginPath; c.beginPath(); c.arc(s.x, s.y, 6, 0, Math.PI*2); c.fill();
    }
    // movers
    for(const m of state.movers){
      const x = m.x + Math.sin(m.t||0)*m.dx, y = m.y;
      c.fillStyle = '#ff9933'; c.fillRect(x,y,m.w,m.h);
    }
    // coins
    for(const coin of state.coinsList){
      c.fillStyle = '#ffd166'; c.beginPath(); c.arc(coin.x, coin.y, coin.r, 0, Math.PI*2); c.fill();
      c.strokeStyle = '#a37b00'; c.lineWidth = 2; c.beginPath(); c.arc(coin.x, coin.y, coin.r-3, 0, Math.PI*2); c.stroke();
    }
    // finish
    c.strokeStyle = '#7cf'; c.lineWidth = 4; c.beginPath(); c.arc(state.finish.x, state.finish.y, state.finish.r, 0, Math.PI*2); c.stroke();
    c.fillStyle = '#7cf'; c.font = '12px system-ui'; c.fillText('FINISH', state.finish.x-20, state.finish.y-20);

    // players with skins
    for(const p of state.players){
      const cx = p.x+p.w/2, cy = p.y+p.h/2, r = p.w/2;
      const im = skinImgs && skinImgs[currentSkin];
      if (im && im.complete){ c.save(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI*2); c.clip(); c.drawImage(im, cx-r, cy-r, r*2, r*2); c.restore(); }
      else { c.fillStyle = p.color; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI*2); c.fill(); }
      c.fillStyle = '#fff'; c.font = '10px system-ui'; c.fillText('You', p.x-6, p.y-10);
    }

    if (flashT>0){
      c.fillStyle = 'rgba(255,220,220,'+(flashT/0.18)+')';
      c.fillRect(0,0,W,H);
    }
  }

  let last=0;
  function loop(t){
    const now = t/1000, dt = Math.min(0.033, now - last || 0.016);
    last = now;
    if(state.running){ tNow = now; timerEl.textContent = (tNow - tStart).toFixed(2); step(dt); }
    if (flashT>0){ flashT -= dt; }
    render();
    requestAnimationFrame(loop);
  }

  const modeSelect = document.getElementById('modeSelect');
  startBtn.onclick = ()=>{
    overlay.style.display='none';
    state.mode = (modeSelect && modeSelect.value)||'parkour';
    levelBuild();
    cpEl.textContent = state.cp;
    coinsEl.textContent = state.coins;
    try { const b = parseFloat(localStorage.getItem('br_best')); if(!Number.isNaN(b)) { bestTime = b; bestEl.textContent = b.toFixed(2); } } catch(e){}
    state.running = true; tStart = 0; tNow = 0; requestAnimationFrame(()=>{ tStart = performance.now()/1000; });
  };

  // init
  requestAnimationFrame(loop);
})();