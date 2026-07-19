// ===== AI ADVISORY CHATBOT (general Q&A, calls Spring Boot -> Flask RAG) =====
// This is separate from the report-grounded chat in scan.js: this one isn't
// tied to a specific crop report, it's a general "ask anything about
// farming" chatbot backed by /api/advisory.
//
// Include this file on any page (after main.js) and it will inject a
// floating button + panel, and expose window.kmOpenAdvisoryChat() so other
// elements (e.g. the dashboard sidebar) can open it directly.

const KM_ADVISORY_API_BASE = (typeof KM_API_BASE !== 'undefined') ? KM_API_BASE : 'http://localhost:8080/api';

let kmAdvisoryLang = 'hi';
let kmAdvisoryOpen = false;

function kmBuildAdvisoryWidget(){
  if(document.getElementById('kmAdvisoryRoot')) return; // already injected

  const root = document.createElement('div');
  root.id = 'kmAdvisoryRoot';
  root.innerHTML = `
    <button id="kmAdvisoryFab" aria-label="Open AI Advisory chat" style="
      position:fixed;right:22px;bottom:22px;z-index:9999;
      width:56px;height:56px;border-radius:50%;border:none;cursor:pointer;
      background:var(--primary);color:#04170a;font-size:24px;
      box-shadow:0 8px 24px rgba(0,0,0,.35);
      display:flex;align-items:center;justify-content:center;">🤖</button>

    <div id="kmAdvisoryPanel" style="
      position:fixed;right:22px;bottom:90px;z-index:9999;
      width:340px;max-width:calc(100vw - 44px);max-height:70vh;
      background:var(--card2, #14181c);border:1px solid var(--border);
      border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.45);
      display:none;flex-direction:column;overflow:hidden;font-family:var(--font-b, inherit);">
      <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-weight:700;font-size:14px;color:var(--text)">🤖 AI Advisory</div>
          <div style="font-size:11px;color:var(--muted)">Hindi/English RAG Engine</div>
        </div>
        <button id="kmAdvisoryClose" aria-label="Close" style="background:none;border:none;color:var(--muted);font-size:18px;cursor:pointer">✕</button>
      </div>
      <div style="display:flex;gap:8px;padding:10px 16px 0">
        <button class="sbtn km-adv-lang active" data-lang="hi" style="font-size:11px;padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:var(--primary);color:#04170a;cursor:pointer">हिन्दी</button>
        <button class="sbtn km-adv-lang" data-lang="en" style="font-size:11px;padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--text);cursor:pointer">English</button>
      </div>
      <div id="kmAdvisoryMessages" style="flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:8px;min-height:180px"></div>
      <div style="display:flex;gap:8px;padding:12px;border-top:1px solid var(--border)">
        <input id="kmAdvisoryInput" type="text" placeholder="सिंचाई, खाद, कीट... के बारे में पूछें"
          style="flex:1;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:rgba(0,0,0,.2);color:var(--text);font-size:13px">
        <button id="kmAdvisorySend" class="btn-p" style="padding:10px 14px;font-size:13px;white-space:nowrap">Send</button>
      </div>
    </div>`;
  document.body.appendChild(root);

  document.getElementById('kmAdvisoryFab').addEventListener('click', kmToggleAdvisoryChat);
  document.getElementById('kmAdvisoryClose').addEventListener('click', () => kmSetAdvisoryOpen(false));
  document.getElementById('kmAdvisorySend').addEventListener('click', kmSendAdvisoryMessage);
  document.getElementById('kmAdvisoryInput').addEventListener('keydown', (e) => {
    if(e.key === 'Enter') kmSendAdvisoryMessage();
  });
  root.querySelectorAll('.km-adv-lang').forEach(btn => {
    btn.addEventListener('click', () => {
      kmAdvisoryLang = btn.dataset.lang;
      root.querySelectorAll('.km-adv-lang').forEach(b => {
        const active = b.dataset.lang === kmAdvisoryLang;
        b.classList.toggle('active', active);
        b.style.background = active ? 'var(--primary)' : 'transparent';
        b.style.color = active ? '#04170a' : 'var(--text)';
      });
      const input = document.getElementById('kmAdvisoryInput');
      input.placeholder = kmAdvisoryLang === 'hi'
        ? 'सिंचाई, खाद, कीट... के बारे में पूछें'
        : 'Ask about irrigation, fertilizer, pests...';
    });
  });

  kmAppendAdvisoryBubble('assistant', kmAdvisoryLang === 'hi'
    ? 'नमस्ते! 🌾 मुझसे सिंचाई, खाद, मिट्टी या कीट नियंत्रण के बारे में कुछ भी पूछें।'
    : "Hi! 🌾 Ask me anything about irrigation, fertilizer, soil, or pest control.");
}

function kmToggleAdvisoryChat(){
  kmSetAdvisoryOpen(!kmAdvisoryOpen);
}

function kmSetAdvisoryOpen(open){
  kmAdvisoryOpen = open;
  const panel = document.getElementById('kmAdvisoryPanel');
  if(panel) panel.style.display = open ? 'flex' : 'none';
  if(open){
    const input = document.getElementById('kmAdvisoryInput');
    if(input) setTimeout(() => input.focus(), 50);
  }
}

// Exposed so other elements (e.g. the dashboard "AI Advisory" nav item) can
// open the chat directly instead of just linking off to another page.
function kmOpenAdvisoryChat(){
  kmBuildAdvisoryWidget();
  kmSetAdvisoryOpen(true);
}
window.kmOpenAdvisoryChat = kmOpenAdvisoryChat;

function kmAppendAdvisoryBubble(role, text){
  const box = document.getElementById('kmAdvisoryMessages');
  if(!box) return;
  const isUser = role === 'user';
  const bubble = document.createElement('div');
  bubble.style.cssText = `align-self:${isUser?'flex-end':'flex-start'};max-width:85%;padding:9px 13px;border-radius:12px;font-size:13px;line-height:1.5;background:${isUser?'var(--primary)':'rgba(255,255,255,.06)'};color:${isUser?'#04170a':'var(--text)'};white-space:pre-wrap`;
  bubble.textContent = text;
  box.appendChild(bubble);
  box.scrollTop = box.scrollHeight;
}

async function kmSendAdvisoryMessage(){
  const input = document.getElementById('kmAdvisoryInput');
  const question = input.value.trim();
  if(!question) return;
  input.value = '';
  kmAppendAdvisoryBubble('user', question);

  const box = document.getElementById('kmAdvisoryMessages');
  const thinking = document.createElement('div');
  thinking.id = 'kmAdvisoryThinking';
  thinking.style.cssText = 'align-self:flex-start;font-size:12px;color:var(--muted)';
  thinking.textContent = '● ● ● ' + (kmAdvisoryLang === 'hi' ? 'सोच रहा है' : 'thinking');
  box.appendChild(thinking);
  box.scrollTop = box.scrollHeight;

  const session = (typeof kmGetSession === 'function') ? kmGetSession() : null;

  if(!session || !session.token){
    thinking.remove();
    kmAppendAdvisoryBubble('assistant', kmAdvisoryLang === 'hi'
      ? 'चैट करने के लिए कृपया लॉग इन करें।'
      : 'Please log in to chat with the AI Advisory.');
    return;
  }

  if(session.demo){
    thinking.remove();
    kmAppendAdvisoryBubble('assistant', kmAdvisoryLang === 'hi'
      ? 'आप अभी डेमो मोड में हैं (लॉगिन के समय बैकएंड उपलब्ध नहीं था)। असली जवाब पाने के लिए बैकएंड चालू रखें और दोबारा लॉग इन करें।'
      : "You're currently in demo mode (the backend wasn't reachable when you logged in). Make sure the backend is running and log in again for real answers.");
    return;
  }

  try{
    const res = await fetch(`${KM_ADVISORY_API_BASE}/advisory`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.token}`
      },
      body: JSON.stringify({ question, language: kmAdvisoryLang })
    });
    if(!res.ok) throw new Error(`Advisory request failed: ${res.status}`);
    const json = await res.json();
    const data = json.data || json;
    const answer = data.answer || (kmAdvisoryLang === 'hi' ? 'माफ़ कीजिए, जवाब नहीं मिल सका।' : "Sorry, couldn't get a response.");
    thinking.remove();
    kmAppendAdvisoryBubble('assistant', answer);
  }catch(err){
    console.warn('Advisory chat failed:', err);
    thinking.remove();
    kmAppendAdvisoryBubble('assistant', kmAdvisoryLang === 'hi'
      ? 'अभी जवाब देने में समस्या हो रही है। सुनिश्चित करें कि बैकएंड (localhost:8080) और ML सेवा (localhost:5000) दोनों चल रहे हैं।'
      : "Having trouble responding right now. Make sure both the backend (localhost:8080) and ML service (localhost:5000) are running.");
  }
}

document.addEventListener('DOMContentLoaded', kmBuildAdvisoryWidget);