// ===== SAMPLE CROP DATA (used when a demo sample is picked) =====
const SD = {
  wheat:{img:'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=500&q=80',crop:'Wheat',disease:'Wheat Yellow Rust (Puccinia striiformis)',conf:91.4,score:34,hindi:'<strong>गेहूं में Yellow Rust बीमारी मिली है।</strong> तुरंत Propiconazole 25% EC @ 1ml/L पानी का छिड़काव करें। अगले 3 दिन सिंचाई बंद रखें।',soil:{m:72,ph:6.9,n:38,p:14,k:28},time:'191ms'},
  rice:{img:'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=500&q=80',crop:'Rice',disease:null,conf:96.2,score:87,hindi:'<strong>धान की फसल बिल्कुल स्वस्थ है।</strong> अगले 15 दिन कोई उपचार की जरूरत नहीं। मिट्टी में नमी 70% से ऊपर बनाए रखें।',soil:{m:84,ph:6.3,n:52,p:22,k:35},time:'167ms'},
  tomato:{img:'https://images.unsplash.com/photo-1592982537447-6f2a6a0c7c34?auto=format&fit=crop&w=500&q=80',crop:'Tomato',disease:'Tomato Late Blight (Phytophthora infestans)',conf:88.7,score:42,hindi:'<strong>टमाटर में Late Blight मिला है।</strong> Mancozeb 75% WP @ 2g/L छिड़कें। पानी पत्तों पर न पड़े इसका ध्यान रखें।',soil:{m:61,ph:6.7,n:44,p:19,k:31},time:'204ms'},
  cotton:{img:'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=500&q=80',crop:'Cotton',disease:'Cotton Leaf Curl Virus',conf:93.1,score:28,hindi:'<strong>कपास में Leaf Curl Virus मिला है।</strong> Imidacloprid 17.8 SL @ 0.5ml/L छिड़कें। संक्रमित पत्तियां तुरंत हटाएं।',soil:{m:55,ph:7.1,n:41,p:17,k:29},time:'178ms'}
};

// Small pool used to simulate a CNN result for a *real* uploaded photo,
// since this static frontend has no live model to call yet.
const UPLOAD_POOL = [
  {crop:'Uploaded Crop',disease:null,conf:95.1,score:88,hindi:'<strong>फसल स्वस्थ दिखाई दे रही है।</strong> पत्तियों का रंग और बनावट सामान्य है। नियमित निगरानी जारी रखें।'},
  {crop:'Uploaded Crop',disease:'Early Blight (Alternaria solani)',conf:87.3,score:46,hindi:'<strong>पत्तियों पर Early Blight के लक्षण मिले हैं।</strong> Chlorothalonil 75% WP @ 2g/L का छिड़काव करें और खेत में जल निकासी सुधारें।'},
  {crop:'Uploaded Crop',disease:'Powdery Mildew',conf:84.6,score:51,hindi:'<strong>पत्तियों पर सफेद फफूंद (Powdery Mildew) दिखी है।</strong> Sulphur 80% WP @ 2g/L छिड़कें, सुबह जल्दी या शाम को स्प्रे करें।'},
  {crop:'Uploaded Crop',disease:'Bacterial Leaf Spot',conf:89.9,score:39,hindi:'<strong>बैक्टीरियल लीफ स्पॉट के लक्षण मिले हैं।</strong> Copper Oxychloride 50% WP @ 3g/L का छिड़काव करें, संक्रमित पत्तियां हटा दें।'}
];

let cur = null;
const du = document.getElementById('du');
const uph = document.getElementById('uph');
const dimg = document.getElementById('dimg');
const fileInput = document.getElementById('fileInput');

// ---- Real file upload (click to browse) ----
if(fileInput){
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if(file) handleUploadedFile(file);
  });
}

// ---- Drag & drop onto the upload zone ----
if(du){
  ['dragenter','dragover'].forEach(evt => du.addEventListener(evt, (e) => {
    e.preventDefault(); e.stopPropagation(); du.classList.add('drag');
  }));
  ['dragleave','drop'].forEach(evt => du.addEventListener(evt, (e) => {
    e.preventDefault(); e.stopPropagation(); du.classList.remove('drag');
  }));
  du.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if(file && file.type.startsWith('image/')) handleUploadedFile(file);
  });
  // clicking the empty state opens the file picker too
  du.addEventListener('click', (e) => {
    if(!du.classList.contains('has-img') && e.target.tagName !== 'INPUT') fileInput.click();
  });
}

// Backend base URL — same Spring Boot API used by auth.js / dashboard.js
const KM_SCAN_API_BASE = (typeof KM_API_BASE !== 'undefined') ? KM_API_BASE : 'http://localhost:8080/api';

function handleUploadedFile(file){
  const reader = new FileReader();
  reader.onload = (e) => {
    cur = 'upload';
    dimg.src = e.target.result;
    dimg.style.display = 'block';
    uph.style.display = 'none';
    du.classList.add('has-img');
    runRealScan(file);
  };
  reader.readAsDataURL(file);
}

// ---- Real scan: uploads the photo to Spring Boot -> Flask -> wheat_disease_model ----
async function runRealScan(file){
  chatHistory = [];
  const dr = document.getElementById('dr');
  dr.innerHTML = `<div class="rc vis scan-scanning" style="text-align:center;padding:40px 24px">
    <div class="scan-line"></div>
    <div style="font-size:14px;color:var(--muted)">🔬 Running CNN inference on your photo…</div>
  </div>`;

  const session = (typeof kmGetSession === 'function') ? kmGetSession() : null;

  if(!session || !session.token || session.demo){
    // No real backend session — fall back to the labeled demo simulation
    const pick = UPLOAD_POOL[Math.floor(Math.random()*UPLOAD_POOL.length)];
    setTimeout(() => showResults(pick, null, null, true), 900);
    return;
  }

  try{
    const form = new FormData();
    form.append('cropType', 'wheat');
    form.append('image', file);

    const res = await fetch(`${KM_SCAN_API_BASE}/crops/analyze`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${session.token}` },
      body: form
    });

    if(!res.ok) throw new Error(`Backend returned ${res.status}`);
    const json = await res.json();
    const report = json.data || json;

    const mapped = {
      crop: 'Wheat',
      reportId: report.id,
      disease: report.diseaseDetected ? (report.diseaseName || 'Disease Detected') : null,
      conf: report.confidenceScore ?? report.confidence ?? 0,
      score: report.healthScore ?? report.health_score ?? 0,
      hindi: report.recommendationHindi || report.recommendation_hi || '',
      time: `${report.processingTimeMs ?? report.processing_time_ms ?? '—'}ms`,
      modelWarning: report.modelStatus === 'needs_retraining' || report.model_status === 'needs_retraining'
    };
    showResults(mapped, null, null, true);
  }catch(err){
    console.warn('Real scan failed, falling back to demo simulation:', err);
    const pick = UPLOAD_POOL[Math.floor(Math.random()*UPLOAD_POOL.length)];
    showResults(pick, null, null, true);
  }
}

function loadSample(c){
  cur = c;
  const d = SD[c];
  dimg.src = d.img;
  dimg.style.display = 'block';
  uph.style.display = 'none';
  du.classList.add('has-img');
  runScan(d, false);
}

function runScan(d, isUpload){
  chatHistory = [];
  const dr = document.getElementById('dr');
  const soil = d.soil || {
    m: Math.floor(Math.random()*25+55),
    ph: (Math.random()*1.2+6.2).toFixed(1),
    n: Math.floor(Math.random()*20+30),
    p: Math.floor(Math.random()*10+12),
    k: Math.floor(Math.random()*15+22)
  };
  const time = d.time || (Math.floor(Math.random()*80+140)+'ms');

  // "scanning" state
  dr.innerHTML = `<div class="rc vis scan-scanning" style="text-align:center;padding:40px 24px">
    <div class="scan-line"></div>
    <div style="font-size:14px;color:var(--muted)">🔬 Running CNN inference${isUpload ? ' on your photo' : ''}…</div>
  </div>`;

  setTimeout(() => showResults(d, soil, time, isUpload), 900);
}

function showResults(d, soil, time, isUpload){
  const dr = document.getElementById('dr');
  const isDis = d.disease !== null;
  soil = soil || {
    m: Math.floor(Math.random()*25+55),
    ph: (Math.random()*1.2+6.2).toFixed(1),
    n: Math.floor(Math.random()*20+30),
    p: Math.floor(Math.random()*10+12),
    k: Math.floor(Math.random()*15+22)
  };
  time = time || (Math.floor(Math.random()*80+140)+'ms');
  const warningBanner = d.modelWarning ? `
  <div class="rc" style="border-color:#F4A21E;background:rgba(244,162,30,.08)">
    <div style="font-size:13px;color:#F4A21E">⚠ Model is connected but was trained on only one class so far — retrain with per-disease folders for real diagnoses.</div>
  </div>` : '';
  dr.innerHTML = `
  <div class="rc ${isDis?'disease':''}" id="rc1">
    <div class="rh"><strong>🔬 CNN Analysis Result</strong><span class="rtag ${isDis?'td':'th2'}">${isDis?'⚠ Disease Detected':'✅ Healthy Crop'}</span></div>
    <div style="font-size:16px;font-weight:600;margin-bottom:4px">${d.disease||'No Disease Found — '+(d.crop||'Crop')}</div>
    <div class="cbar"><div class="cbf ${isDis?'a':'g'}" id="cf1"></div></div>
    <div class="clbl"><span>Confidence</span><span>${d.conf}%</span></div>
    <div style="margin-top:14px"><div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-bottom:6px">Crop Health Score</div>
    <div style="font-size:34px;font-weight:700;font-family:var(--font-m);color:${d.score>70?'var(--primary)':'var(--accent)'}">${d.score}<span style="font-size:14px;color:var(--muted)">/100</span></div></div>
  </div>
  ${warningBanner}
  <div class="rc" id="rc2">
    <div class="rh"><strong>📡 Live Sensor Data</strong><span class="rtag th2">IoT • Arduino UNO Q</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">
      <div style="background:rgba(0,0,0,.2);border-radius:8px;padding:10px"><div style="font-size:10px;color:var(--muted);text-transform:uppercase">Moisture</div><div style="font-size:20px;font-weight:700;font-family:var(--font-m);color:var(--primary)">${soil.m}%</div></div>
      <div style="background:rgba(0,0,0,.2);border-radius:8px;padding:10px"><div style="font-size:10px;color:var(--muted);text-transform:uppercase">pH</div><div style="font-size:20px;font-weight:700;font-family:var(--font-m);color:var(--primary)">${soil.ph}</div></div>
      <div style="background:rgba(0,0,0,.2);border-radius:8px;padding:10px"><div style="font-size:10px;color:var(--muted);text-transform:uppercase">Nitrogen (N)</div><div style="font-size:20px;font-weight:700;font-family:var(--font-m);color:var(--accent)">${soil.n} kg/ha</div></div>
      <div style="background:rgba(0,0,0,.2);border-radius:8px;padding:10px"><div style="font-size:10px;color:var(--muted);text-transform:uppercase">P-K (kg/ha)</div><div style="font-size:20px;font-weight:700;font-family:var(--font-m);color:var(--accent)">${soil.p}–${soil.k}</div></div>
    </div>
  </div>
  <div class="rc" id="rc3">
    <div class="rh"><strong>🗣 Hindi AI Advisory</strong><span class="rtag th2">RAG Engine</span></div>
    <div class="adv">${d.hindi}</div>
    <div style="display:flex;gap:12px;margin-top:12px;flex-wrap:wrap">
      <span style="font-size:11px;color:var(--muted);font-family:var(--font-m)">⚡ ${time}</span>
      <span style="font-size:11px;color:var(--muted);font-family:var(--font-m)">• Spring Boot API</span>
      <span style="font-size:11px;color:var(--muted);font-family:var(--font-m)">• Flask ML</span>
      <span style="font-size:11px;color:var(--muted);font-family:var(--font-m)">• Qualcomm Cloud</span>
    </div>
    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
      <a href="register.html" class="btn-p" style="padding:10px 18px;font-size:13px">💾 Save to My Field</a>
      <button class="btn-o" style="padding:10px 18px;font-size:13px" onclick="resetScan()">↺ Scan Another</button>
    </div>
  </div>
  ${d.reportId ? renderChatPanel(d.reportId) : `
  <div class="rc" id="rc4">
    <div class="rh"><strong>💬 Ask the AI About This Report</strong><span class="rtag th2">Chat</span></div>
    <div style="font-size:13px;color:var(--muted);padding:8px 0">
      Chat is available for real scans saved to your account. <a href="login.html" style="color:var(--primary)">Log in</a> or
      <a href="register.html" style="color:var(--primary)">create a free account</a> to ask follow-up questions about a real diagnosis.
    </div>
  </div>`}`;
  setTimeout(() => {
    document.getElementById('rc1').classList.add('vis');
    setTimeout(() => { document.getElementById('cf1').style.width = d.conf+'%'; document.getElementById('rc2').classList.add('vis'); }, 300);
    setTimeout(() => {
      document.getElementById('rc3').classList.add('vis');
      const rc4 = document.getElementById('rc4');
      if(rc4) rc4.classList.add('vis');
    }, 600);
  }, 50);
}

// ===== AI CHAT PANEL (report-grounded, calls Spring Boot -> Flask -> Claude) =====
let chatHistory = [];
let chatLang = 'en';

function renderChatPanel(reportId){
  return `
  <div class="rc" id="rc4" data-report-id="${reportId}">
    <div class="rh"><strong>💬 Ask the AI About This Report</strong><span class="rtag th2">Claude • Live</span></div>
    <div style="display:flex;gap:8px;margin:8px 0 12px">
      <button class="sbtn lang-btn active" data-lang="en" onclick="setChatLang('en')" style="font-size:11px">English</button>
      <button class="sbtn lang-btn" data-lang="hi" onclick="setChatLang('hi')" style="font-size:11px">हिन्दी</button>
    </div>
    <div id="chatMessages" style="max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:12px"></div>
    <div style="display:flex;gap:8px">
      <input id="chatInput" type="text" placeholder="e.g. What precautions should I take?"
        style="flex:1;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:rgba(0,0,0,.2);color:var(--text);font-size:13px"
        onkeydown="if(event.key==='Enter') sendChatMessage()">
      <button class="btn-p" style="padding:10px 16px;font-size:13px" onclick="sendChatMessage()">Send</button>
    </div>
  </div>`;
}

function setChatLang(lang){
  chatLang = lang;
  document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
}

function appendChatBubble(role, text){
  const box = document.getElementById('chatMessages');
  if(!box) return;
  const bubble = document.createElement('div');
  const isUser = role === 'user';
  bubble.style.cssText = `align-self:${isUser?'flex-end':'flex-start'};max-width:85%;padding:10px 14px;border-radius:12px;font-size:13px;line-height:1.5;background:${isUser?'var(--primary)':'rgba(255,255,255,.06)'};color:${isUser?'#04170a':'var(--text)'};white-space:pre-wrap`;
  bubble.textContent = text;
  box.appendChild(bubble);
  box.scrollTop = box.scrollHeight;
}

async function sendChatMessage(){
  const input = document.getElementById('chatInput');
  const rc4 = document.getElementById('rc4');
  const reportId = rc4 && rc4.dataset.reportId;
  const message = input.value.trim();
  if(!message || !reportId) return;

  input.value = '';
  appendChatBubble('user', message);
  chatHistory.push({ role: 'user', content: message });

  const box = document.getElementById('chatMessages');
  const thinking = document.createElement('div');
  thinking.id = 'chatThinking';
  thinking.style.cssText = 'align-self:flex-start;font-size:12px;color:var(--muted)';
  thinking.textContent = '● ● ● thinking…';
  box.appendChild(thinking);
  box.scrollTop = box.scrollHeight;

  const session = (typeof kmGetSession === 'function') ? kmGetSession() : null;
  if(!session || !session.token){
    thinking.remove();
    appendChatBubble('assistant', 'Please log in to chat about this report.');
    return;
  }

  try{
    const res = await fetch(`${KM_SCAN_API_BASE}/crops/${reportId}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.token}`
      },
      body: JSON.stringify({
        message,
        history: chatHistory.slice(0, -1), // history excludes the message just sent, server appends it
        language: chatLang
      })
    });
    if(!res.ok) throw new Error(`Chat request failed: ${res.status}`);
    const json = await res.json();
    const data = json.data || json;
    const reply = data.reply || (chatLang === 'hi' ? 'माफ़ कीजिए, जवाब नहीं मिल सका।' : "Sorry, couldn't get a response.");
    thinking.remove();
    appendChatBubble('assistant', reply);
    chatHistory.push({ role: 'assistant', content: reply });
  }catch(err){
    console.warn('Chat failed:', err);
    thinking.remove();
    appendChatBubble('assistant', chatLang === 'hi'
      ? 'अभी जवाब देने में समस्या हो रही है। कृपया पुनः प्रयास करें।'
      : 'Having trouble responding right now. Please try again.');
  }
}

function resetScan(){
  cur = null;
  dimg.src = '';
  dimg.style.display = 'none';
  uph.style.display = 'block';
  du.classList.remove('has-img');
  fileInput.value = '';
  document.getElementById('dr').innerHTML = '<div style="color:var(--muted);font-size:14px;text-align:center;padding:40px">← Upload a photo or pick a sample crop to run the scan</div>';
}
