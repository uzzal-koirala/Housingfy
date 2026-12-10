// Housingfy AI: a floating orb that opens a full-page chat with a macOS-style zoom out of the orb.
const fab = document.getElementById('ai-fab');
const dlg = document.getElementById('ai');
const win = document.getElementById('ai-win');
const main = document.getElementById('ai-main');
const scroller = document.getElementById('ai-scroll');
const list = document.getElementById('ai-msgs');
const form = document.getElementById('ai-form');
const input = document.getElementById('ai-q');
const send = document.getElementById('ai-send');
const historyEl = document.getElementById('ai-history');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.2, .9, .25, 1)';

// ---------- Open / close: the window grows out of the orb and shrinks back into it ----------
function fromOrb() {
  const o = fab.getBoundingClientRect();
  const w = win.getBoundingClientRect();
  const s = o.width / w.width;
  const dx = o.left + o.width / 2 - (w.left + w.width / 2);
  const dy = o.top + o.height / 2 - (w.top + w.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${s})`;
}
function open() {
  if (dlg.open) return;
  dlg.showModal();
  document.documentElement.classList.add('ai-lock');
  fab.classList.add('is-hidden');
  if (!reduced.matches) {
    win.animate([{ transform: fromOrb(), opacity: 0, borderRadius: '50%' }, { opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1, borderRadius: '22px' }], { duration: 300, easing: EASE });
    dlg.animate([{ backgroundColor: 'rgba(22, 32, 28, 0)' }, { backgroundColor: 'rgba(22, 32, 28, .45)' }], { duration: 240, fill: 'forwards' });
  }
  input.focus({ preventScroll: true });
}
async function close() {
  if (!dlg.open || dlg.dataset.closing) return;
  dlg.dataset.closing = '1';
  if (!reduced.matches) {
    dlg.animate([{ backgroundColor: 'rgba(22, 32, 28, .45)' }, { backgroundColor: 'rgba(22, 32, 28, 0)' }], { duration: 220, fill: 'forwards' });
    await win.animate([{ transform: 'none', opacity: 1, borderRadius: '22px' }, { opacity: 1, offset: 0.6 }, { transform: fromOrb(), opacity: 0, borderRadius: '50%' }], { duration: 240, easing: 'cubic-bezier(.5, 0, .75, .2)' }).finished;
  }
  dlg.close();
  delete dlg.dataset.closing;
  document.documentElement.classList.remove('ai-lock');
  fab.classList.remove('is-hidden');
  fab.focus({ preventScroll: true });
}
fab.addEventListener('click', open);
document.getElementById('ai-close').addEventListener('click', close);
dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
document.getElementById('ai-person').addEventListener('click', async (e) => {
  e.preventDefault();
  await close();
  document.getElementById('contact').scrollIntoView({ behavior: 'smooth' });
});

// ---------- Chats, kept in this browser ----------
const KEY = 'hf-ai-chats';
let chats = [];
try { chats = JSON.parse(localStorage.getItem(KEY)) || []; } catch { chats = []; }
let chat = null; // { id, title, messages: [{ role, content }] }
let busy = null; // AbortController of the answer being streamed
const save = () => localStorage.setItem(KEY, JSON.stringify(chats.slice(0, 20)));

function renderHistory() {
  historyEl.innerHTML = '';
  for (const c of chats) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c.title;
    b.className = c === chat ? 'is-current' : '';
    b.addEventListener('click', () => load(c));
    li.append(b);
    historyEl.append(li);
  }
}
function load(c) {
  busy?.abort();
  busy = null;
  send.disabled = false;
  chat = c;
  list.innerHTML = '';
  for (const m of c?.messages || []) bubble(m.role).querySelector('.ai-text').innerHTML = m.role === 'user' ? esc(m.content) : md(m.content);
  main.classList.toggle('is-empty', !c);
  renderHistory();
  scroller.scrollTop = scroller.scrollHeight;
  input.focus({ preventScroll: true });
}
document.getElementById('ai-new').addEventListener('click', () => load(null));

// ---------- Messages ----------
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Just enough markdown for chat answers: paragraphs, bullet and numbered lists, **bold**.
function md(text) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return text.trim().split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*[-*•] /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*•] /, ''))}</li>`).join('')}</ul>`;
    if (lines.every((l) => /^\s*\d+[.)] /.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)] /, ''))}</li>`).join('')}</ol>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}
function bubble(role) {
  const li = document.createElement('li');
  li.className = `ai-msg ai-${role}`;
  li.innerHTML = role === 'assistant' ? '<span class="ai-orb" aria-hidden="true"></span><div class="ai-text"></div>' : '<div class="ai-text"></div>';
  list.append(li);
  return li;
}

async function ask(q) {
  q = q.trim();
  if (!q || busy) return;
  if (!chat) {
    chat = { id: Date.now(), title: q.length > 42 ? `${q.slice(0, 40)}…` : q, messages: [] };
    chats.unshift(chat);
  }
  main.classList.remove('is-empty');
  chat.messages.push({ role: 'user', content: q });
  bubble('user').querySelector('.ai-text').textContent = q;
  input.value = '';
  fit();
  renderHistory();

  const li = bubble('assistant');
  const out = li.querySelector('.ai-text');
  out.innerHTML = '<span class="ai-typing" aria-label="Thinking"><i></i><i></i><i></i></span>';
  scroller.scrollTop = scroller.scrollHeight;
  const mine = chat;
  const ctrl = (busy = new AbortController());
  send.disabled = true;
  let text = '';
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: mine.messages }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The assistant could not answer just now.');
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
      out.innerHTML = md(text);
      const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
      if (nearBottom) scroller.scrollTop = scroller.scrollHeight;
    }
    if (!text.trim()) throw new Error('The assistant did not answer. Please try again.');
    mine.messages.push({ role: 'assistant', content: text });
  } catch (err) {
    mine.messages.pop(); // keep the conversation valid: the unanswered question is dropped from history
    if (!mine.messages.length) { chats = chats.filter((c) => c !== mine); if (chat === mine) chat = null; }
    if (err.name === 'AbortError') return;
    li.classList.add('ai-error');
    out.textContent = err.message === 'Failed to fetch' ? 'Could not reach the server. Check your connection and try again.' : err.message;
  } finally {
    if (busy === ctrl) { busy = null; send.disabled = false; }
    save();
    renderHistory();
  }
}

// ---------- Input ----------
const fit = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 180)}px`; };
input.addEventListener('input', fit);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
});
form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
dlg.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.q)));

renderHistory();
// Links to #ask open the assistant (e.g. from an email or another page)
const fromHash = () => { if (location.hash === '#ask') { history.replaceState(null, '', location.pathname); open(); } };
addEventListener('hashchange', fromHash);
fromHash();
