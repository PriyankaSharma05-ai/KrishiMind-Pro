// Points at the Spring Boot backend (see backend/src/main/resources/application.properties -> server.port=8080)
//
// ⚠️ IMPORTANT for the mobile app / real device testing:
// 'localhost' means "this device" — on a phone that's the phone itself, NOT
// your dev machine or deployed server. Fix depends on where you're testing:
//   - Browser on your own PC (dev):        leave as-is
//   - Android emulator (dev):              use 'http://10.0.2.2:8080/api'
//   - Real phone on same Wi-Fi as backend:  use 'http://<your-PC-LAN-IP>:8080/api'
//                                           (find it with `ipconfig` on Windows)
//   - Production (deployed backend):        use your real HTTPS URL, e.g.
//                                           'https://api.krishimind.com/api'
const KM_API_BASE = 'http://localhost:8080/api';

function kmShowMsg(el, text, ok){
  el.textContent = text;
  el.classList.remove('ok','err');
  el.classList.add('show', ok ? 'ok' : 'err');
}

function kmSetLoading(btn, loading, labelBusy, labelDefault){
  btn.disabled = loading;
  btn.textContent = loading ? labelBusy : labelDefault;
}

// ===== REGISTER =====
function kmInitRegisterForm(){
  const form = document.getElementById('registerForm');
  if(!form) return;
  const msg = document.getElementById('authMsg');
  const submitBtn = document.getElementById('registerSubmit');

  // role pills
  const roleOpts = document.querySelectorAll('.role-opt');
  const roleInput = document.getElementById('role');
  roleOpts.forEach(opt => opt.addEventListener('click', () => {
    roleOpts.forEach(o => o.classList.remove('sel'));
    opt.classList.add('sel');
    roleInput.value = opt.dataset.role;
  }));

  // password strength meter
  const pw = document.getElementById('password');
  const fill = document.getElementById('strengthFill');
  if(pw && fill){
    pw.addEventListener('input', () => {
      const v = pw.value;
      let score = 0;
      if(v.length >= 8) score++;
      if(/[A-Z]/.test(v)) score++;
      if(/[0-9]/.test(v)) score++;
      if(/[^A-Za-z0-9]/.test(v)) score++;
      const pct = (score/4)*100;
      fill.style.width = pct + '%';
      fill.style.background = score <= 1 ? '#E5484D' : score === 2 ? '#F4A21E' : '#1DB954';
    });
  }

  // show/hide password
  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.textContent = input.type === 'password' ? 'Show' : 'Hide';
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.classList.remove('show');
    let valid = true;

    const fields = {
      fullName: document.getElementById('fullName'),
      email: document.getElementById('email'),
      password: document.getElementById('password'),
      confirmPassword: document.getElementById('confirmPassword'),
      phone: document.getElementById('phone'),
      state: document.getElementById('state'),
      district: document.getElementById('district'),
      village: document.getElementById('village'),
    };

    Object.values(fields).forEach(f => f.closest('.field') && f.closest('.field').classList.remove('error'));

    if(fields.fullName.value.trim().length < 2){
      fields.fullName.closest('.field').classList.add('error'); valid = false;
    }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.value.trim())){
      fields.email.closest('.field').classList.add('error'); valid = false;
    }
    if(fields.password.value.length < 8){
      fields.password.closest('.field').classList.add('error'); valid = false;
    }
    if(fields.confirmPassword.value !== fields.password.value){
      fields.confirmPassword.closest('.field').classList.add('error'); valid = false;
    }
    if(!document.getElementById('agreeTerms').checked){
      kmShowMsg(msg, 'Please agree to the terms to continue.', false);
      valid = false;
    }
    if(!valid){
      if(!msg.classList.contains('show')) kmShowMsg(msg, 'Please fix the highlighted fields.', false);
      return;
    }

    const payload = {
      fullName: fields.fullName.value.trim(),
      email: fields.email.value.trim(),
      password: fields.password.value,
      phone: fields.phone.value.trim(),
      state: fields.state.value.trim(),
      district: fields.district.value.trim(),
      village: fields.village.value.trim(),
      role: roleInput.value || 'FARMER'
    };

    kmSetLoading(submitBtn, true, 'Creating account…', 'Create Account');

    try{
      const res = await fetch(`${KM_API_BASE}/auth/register`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => null);
      if(res.ok && data){
        kmShowMsg(msg, 'Account created! Redirecting to your dashboard…', true);
        kmSetSession({ token: data.data && data.data.accessToken, user: (data.data && data.data.user) || {fullName: payload.fullName, state: payload.state, district: payload.district} });
        setTimeout(() => location.href = 'dashboard.html', 900);
      } else {
        const errMsg = (data && (data.message || (data.errors && data.errors[0]))) || 'Registration failed. Please check your details.';
        kmShowMsg(msg, errMsg, false);
        kmSetLoading(submitBtn, false, '', 'Create Account');
      }
    } catch(err){
      // Backend not reachable (e.g. Spring Boot isn't running locally) — fall back to a local demo account
      // so the frontend can still be demoed end-to-end without the Java service.
      kmShowMsg(msg, "Backend not reachable — created a local demo account instead. Start the Spring Boot API on :8080 for real accounts.", true);
      kmSetSession({ token: 'demo-token', user: payload, demo: true });
      setTimeout(() => location.href = 'dashboard.html', 1400);
    }
  });
}

// ===== LOGIN =====
function kmInitLoginForm(){
  const form = document.getElementById('loginForm');
  if(!form) return;
  const msg = document.getElementById('authMsg');
  const submitBtn = document.getElementById('loginSubmit');

  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.textContent = input.type === 'password' ? 'Show' : 'Hide';
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.classList.remove('show');
    const email = document.getElementById('email');
    const password = document.getElementById('password');
    email.closest('.field').classList.remove('error');
    password.closest('.field').classList.remove('error');

    let valid = true;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())){ email.closest('.field').classList.add('error'); valid = false; }
    if(password.value.length < 1){ password.closest('.field').classList.add('error'); valid = false; }
    if(!valid){ kmShowMsg(msg, 'Enter a valid email and password.', false); return; }

    kmSetLoading(submitBtn, true, 'Logging in…', 'Login');

    try{
      const res = await fetch(`${KM_API_BASE}/auth/login`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email: email.value.trim(), password: password.value})
      });
      const data = await res.json().catch(() => null);
      if(res.ok && data){
        kmShowMsg(msg, 'Welcome back! Redirecting…', true);
        kmSetSession({ token: data.data && data.data.accessToken, user: data.data && data.data.user });
        setTimeout(() => location.href = 'dashboard.html', 700);
      } else {
        kmShowMsg(msg, (data && data.message) || 'Invalid email or password.', false);
        kmSetLoading(submitBtn, false, '', 'Login');
      }
    } catch(err){
      kmShowMsg(msg, "Backend not reachable — logging in with a local demo session. Start the Spring Boot API on :8080 for real accounts.", true);
      kmSetSession({ token: 'demo-token', user: { fullName: email.value.split('@')[0] || 'Farmer', email: email.value }, demo: true });
      setTimeout(() => location.href = 'dashboard.html', 1200);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  kmInitRegisterForm();
  kmInitLoginForm();
});
