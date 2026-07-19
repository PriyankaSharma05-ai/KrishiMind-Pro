// ===== PWA: register service worker (installable + offline app shell) =====
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.warn('Service worker registration failed:', err);
    });
  });
}

// ===== NAV: scroll shadow + mobile toggle + active link =====
(function(){
  const nb = document.getElementById('nb');
  if(nb){
    window.addEventListener('scroll', () => nb.classList.toggle('scrolled', scrollY > 40));
    if(scrollY > 40) nb.classList.add('scrolled');
  }
  const toggle = document.getElementById('navToggle');
  const links = document.getElementById('navLinks');
  if(toggle && links){
    toggle.addEventListener('click', () => links.classList.toggle('open'));
    links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => links.classList.remove('open')));
  }
  // active link based on current page filename
  const here = (location.pathname.split('/').pop() || 'index.html');
  document.querySelectorAll('.nav-links a[href]').forEach(a => {
    const href = a.getAttribute('href');
    if(href === here || (here === '' && href === 'index.html')) a.classList.add('active');
  });
})();

// ===== AUTH HEADER STATE =====
// Very small demo auth store using localStorage so the multi-page
// site can remember a logged-in farmer across pages without a server.
const KM_AUTH_KEY = 'krishimind_session';

function kmGetSession(){
  try{
    const raw = localStorage.getItem(KM_AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}
function kmSetSession(session){
  localStorage.setItem(KM_AUTH_KEY, JSON.stringify(session));
}
function kmClearSession(){
  localStorage.removeItem(KM_AUTH_KEY);
}
function kmRenderAuthSlot(){
  const slot = document.getElementById('authSlot');
  if(!slot) return;
  const session = kmGetSession();
  if(session && session.user){
    const first = (session.user.fullName || 'Farmer').split(' ')[0];
    const demoTag = session.demo ? ' <span style="opacity:.6;font-size:11px">(Demo)</span>' : '';
    slot.innerHTML = `
      <a href="dashboard.html" class="nav-ghost" style="display:flex;align-items:center;gap:8px">👤 ${first}${demoTag}</a>
      <a href="#" class="nav-cta" id="logoutBtn">Logout</a>`;
    const lb = document.getElementById('logoutBtn');
    if(lb) lb.addEventListener('click', (e) => { e.preventDefault(); kmClearSession(); location.href='index.html'; });
  } else {
    slot.innerHTML = `
      <a href="login.html" class="nav-ghost">Login</a>
      <a href="register.html" class="nav-cta">Get Started</a>`;
  }
}
document.addEventListener('DOMContentLoaded', kmRenderAuthSlot);

// ===== REVEAL ON SCROLL =====
document.addEventListener('DOMContentLoaded', () => {
  const ro = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting) e.target.classList.add('vis'); }), {threshold:.1});
  document.querySelectorAll('.reveal').forEach(el => ro.observe(el));

  // COUNTER ANIMATION
  function ac(el){
    const tgt = parseInt(el.dataset.target), sfx = el.dataset.sfx || '';
    const dur = 2000, s = Date.now();
    const u = () => {
      const pg = Math.min((Date.now()-s)/dur, 1), ease = 1-Math.pow(1-pg, 3);
      el.textContent = Math.floor(tgt*ease).toLocaleString('en-IN') + sfx;
      if(pg < 1) requestAnimationFrame(u);
    };
    u();
  }
  const co = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ ac(e.target); co.unobserve(e.target); } }), {threshold:.5});
  document.querySelectorAll('[data-target]').forEach(el => co.observe(el));
});

// ===== LIVE SENSOR TICKER (used in nav ticker / hero cards on several pages) =====
function kmUpdateSensors(){
  const m = (Math.random()*20+60).toFixed(0);
  const t = (Math.random()*4+31).toFixed(1);
  const ph = (Math.random()*.6+6.5).toFixed(1);
  const n = Math.floor(Math.random()*15+35), p = Math.floor(Math.random()*8+15), k = Math.floor(Math.random()*12+25);
  const vals = {m: m+'%', t: t+'°C', ph: ph, npk: `${n}-${p}-${k}`};
  ['t-m','fc-m','db-m'].forEach(id => { const el=document.getElementById(id); if(el) el.textContent = vals.m; });
  ['t-t','fc-t','db-t'].forEach(id => { const el=document.getElementById(id); if(el) el.textContent = vals.t; });
  const pEl = document.getElementById('t-p'); if(pEl) pEl.textContent = vals.ph;
  const nEl = document.getElementById('t-n'); if(nEl) nEl.textContent = vals.npk;
  return vals;
}
document.addEventListener('DOMContentLoaded', () => {
  if(document.querySelector('.ticker') || document.getElementById('fc-m')){
    setInterval(kmUpdateSensors, 3000);
  }
  let st = 0;
  const syncEl = document.getElementById('sync-t');
  if(syncEl){
    setInterval(() => {
      st++;
      syncEl.textContent = st + 's';
      if(st >= 5){ st = 0; kmUpdateSensors(); }
    }, 1000);
  }
});

// ===== HERO CANVAS PARTICLES (home page only) =====
document.addEventListener('DOMContentLoaded', () => {
  const cvs = document.getElementById('hero-canvas');
  if(!cvs) return;
  const ctx = cvs.getContext('2d');
  let pts = [];
  function rsz(){ cvs.width = window.innerWidth; cvs.height = window.innerHeight; }
  function np(){ return {x:Math.random()*cvs.width, y:Math.random()*cvs.height, s:Math.random()*2+.5, vx:(Math.random()-.5)*.5, vy:-Math.random()*.8-.2, o:Math.random()*.5+.1, l:Math.random()*200+100}; }
  function anim(){
    ctx.clearRect(0,0,cvs.width,cvs.height);
    pts.forEach((p,i) => {
      ctx.beginPath(); ctx.arc(p.x,p.y,p.s,0,Math.PI*2);
      ctx.fillStyle = `rgba(29,185,84,${p.o})`; ctx.fill();
      p.x += p.vx; p.y += p.vy; p.l--;
      if(p.l <= 0 || p.y < 0){ pts[i] = np(); pts[i].y = cvs.height + 10; }
    });
    requestAnimationFrame(anim);
  }
  rsz();
  for(let i=0;i<80;i++) pts.push(np());
  anim();
  window.addEventListener('resize', rsz);
});
