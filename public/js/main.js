// Mobile menu
const toggle = document.querySelector('.nav-toggle');
const nav = document.getElementById('nav');
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
});

// Dropdowns: click toggles, outside click or Escape closes
const dds = document.querySelectorAll('.dd');
const closeAll = (except) => dds.forEach((d) => {
  if (d !== except) { d.classList.remove('open'); d.querySelector('.dd-btn').setAttribute('aria-expanded', 'false'); }
});
dds.forEach((d) => d.querySelector('.dd-btn').addEventListener('click', () => {
  const open = d.classList.toggle('open');
  d.querySelector('.dd-btn').setAttribute('aria-expanded', open);
  closeAll(d);
}));
document.addEventListener('click', (e) => { if (!e.target.closest('.dd')) closeAll(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

// Hero parallax: each [data-speed] layer moves at scrollY * speed. Positive lags behind, negative runs ahead.
const layers = [...document.querySelectorAll('.hero [data-speed]')];
const hero = document.querySelector('.hero');
const scene = document.querySelector('.footer-scene');
const wordmark = scene.querySelector('.wordmark');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let ticking = false;
  const update = () => {
    const y = Math.min(window.scrollY, hero.offsetHeight);
    layers.forEach((el) => { el.style.transform = `translate3d(0, ${y * el.dataset.speed}px, 0)`; });
    // Footer wordmark rises out of the lawn as the footer scrolls into view
    const r = scene.getBoundingClientRect();
    const p = Math.min(Math.max((innerHeight - r.top) / r.height, 0), 1);
    wordmark.style.transform = `translate3d(0, ${(1 - p) * 35}%, 0)`;
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

// Land listings
// ponytail: listings live in a JSON file shared with the AI assistant; move to a database when agents add plots themselves.
const LISTINGS = await (await fetch('/listings.json')).json();

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pin = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const heart = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.2 3.4 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.6 0 6 3.7 4.5 7.3C19.5 16.4 12 21 12 21z"/></svg>';
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  size: ico('<path d="M4 4h16v16H4z"/><path d="M4 9h3M4 14h3M9 4v3M14 4v3"/>'),
  road: ico('<path d="M5 20L9 4M19 20L15 4M12 6v2M12 11v2M12 16v2"/>'),
  facing: ico('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  arrow: ico('<path d="M7 17L17 7M9 7h8v8"/>'),
};
const card = (l) => `
  <article class="feat">
    <div class="feat-img">
      <img src="${l.img}" alt="${esc(l.alt)}" loading="lazy">
      ${l.badge ? `<span class="lx-badge">${esc(l.badge)}</span>` : ''}
      <span class="lx-tag">${esc(l.type)}</span>
      <button class="save" aria-pressed="false" aria-label="Save ${esc(l.title)}">${heart}</button>
    </div>
    <div class="feat-body">
      <h3><a href="#contact">${esc(l.title)}</a></h3>
      <p class="feat-loc">${pin}${esc(l.place)}</p>
      <ul class="lx-specs">
        <li>${ICON.size}${esc(l.size)}</li>
        <li>${ICON.road}${esc(l.road)}</li>
        <li>${ICON.facing}${esc(l.facing)}</li>
      </ul>
      <div class="lx-foot"><div><strong>${esc(l.price)}</strong><span>${esc(l.rate)}</span></div><span class="lx-go" aria-hidden="true">${ICON.arrow}</span></div>
    </div>
  </article>`;

const lxGrid = document.getElementById('lx-grid');
const lxChips = [...document.querySelectorAll('.lx-chip')];
const searchInput = document.querySelector('#search input[name=q]');
const lx = { type: '', q: '' };
function renderListings() {
  const q = lx.q.toLowerCase();
  const list = LISTINGS.filter((l) => (!lx.type || l.type === lx.type)
    && (!q || `${l.title} ${l.place} ${l.type}`.toLowerCase().includes(q)));
  lxGrid.innerHTML = list.map(card).join('');
  document.getElementById('lx-empty').hidden = list.length > 0;
  document.getElementById('lx-count').textContent = `${list.length} plot${list.length === 1 ? '' : 's'}${lx.q ? ` matching “${lx.q}”` : ''}`;
  lxChips.forEach((c) => c.setAttribute('aria-pressed', c.dataset.type === lx.type));
}
lxChips.forEach((c) => c.addEventListener('click', () => { lx.type = c.dataset.type; renderListings(); }));
document.querySelectorAll('[data-filter]').forEach((a) => a.addEventListener('click', () => {
  lx.type = a.dataset.filter; lx.q = ''; searchInput.value = ''; renderListings();
}));
renderListings();

// Featured land slider: glides continuously. The cards are rendered twice inside a rail, and the rail
// slides left by exactly one copy (-50%) on an endless loop, so there is no visible seam. It moves with a
// Web Animations transform, which is GPU-smoothed, instead of scrollLeft, which snaps to whole pixels.
const slTrack = document.getElementById('sl-track');
const slCards = LISTINGS.filter((l) => l.featured).map(card).join('');
slTrack.innerHTML = `<div class="sl-rail">${slCards}${slCards}</div>`;
const slRail = slTrack.firstElementChild;
[...slRail.children].slice(slRail.children.length / 2).forEach((c) => { c.setAttribute('aria-hidden', 'true'); c.inert = true; });
const SPEED = 40; // pixels per second
const slAnim = slRail.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }], { duration: 1000, iterations: Infinity, easing: 'linear' });
const slTime = () => { // keep the speed constant whatever the screen width
  const ms = (slRail.scrollWidth / 2 / SPEED) * 1000;
  const progress = (slAnim.currentTime % slAnim.effect.getTiming().duration) / slAnim.effect.getTiming().duration || 0;
  slAnim.effect.updateTiming({ duration: ms });
  slAnim.currentTime = progress * ms;
};
slTime();
addEventListener('resize', slTime);

// Pause while hovered, focused or touched, off screen, or for visitors who prefer reduced motion
const slReduced = matchMedia('(prefers-reduced-motion: reduce)');
const slHolds = new Set();
const slUpdate = () => (slHolds.size || slReduced.matches ? slAnim.pause() : slAnim.play());
const slHold = (why, on) => { if (on) slHolds.add(why); else slHolds.delete(why); slUpdate(); };
slTrack.addEventListener('pointerenter', () => slHold('hover', true));
slTrack.addEventListener('pointerleave', () => slHold('hover', false));
slTrack.addEventListener('focusin', () => slHold('focus', true));
slTrack.addEventListener('focusout', () => slHold('focus', false));
new IntersectionObserver(([e]) => slHold('offscreen', !e.isIntersecting)).observe(slTrack);
slUpdate();

// Buttons glide the rail one card forward or back, easing over 600ms, then the loop carries on
const slPrev = document.getElementById('sl-prev');
const slNext = document.getElementById('sl-next');
let slNudge = 0;
function slMove(dir) {
  const card = slRail.firstElementChild;
  const stepMs = ((card.offsetWidth + parseFloat(getComputedStyle(card).marginRight)) / SPEED) * 1000;
  const from = slAnim.currentTime;
  const to = from + dir * stepMs;
  const start = performance.now();
  const id = ++slNudge;
  slHold('nudge', true);
  const frame = (t) => {
    if (id !== slNudge) return;
    const k = Math.min((t - start) / 600, 1);
    const ease = 1 - (1 - k) ** 3;
    const total = slAnim.effect.getTiming().duration;
    slAnim.currentTime = (((from + (to - from) * ease) % total) + total) % total;
    if (k < 1) requestAnimationFrame(frame); else slHold('nudge', false);
  };
  requestAnimationFrame(frame);
}
slPrev.addEventListener('click', () => slMove(-1));
slNext.addEventListener('click', () => slMove(1));

// Save buttons on listings (delegated, since cards are re-rendered)
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.feat .save');
  if (btn) btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') !== 'true');
});

// Hero search filters the listings by place, title or type
document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  lx.q = searchInput.value.trim();
  lx.type = '';
  renderListings();
  document.getElementById('featured').scrollIntoView();
});

// Call-back form: native validity checks first, then POST to the server
const lead = document.getElementById('lead-form');
const leadStatus = lead.querySelector('.lf-status');
lead.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fields = [...lead.querySelectorAll('.lf-field')];
  fields.forEach((f) => f.classList.toggle('invalid', !f.querySelector('input, select').checkValidity()));
  const firstBad = lead.querySelector('.invalid input, .invalid select');
  if (firstBad) {
    leadStatus.className = 'lf-status error';
    leadStatus.textContent = 'Check the highlighted fields.';
    return firstBad.focus();
  }
  const btn = lead.querySelector('.lf-submit');
  btn.disabled = true;
  try {
    const res = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(lead))),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || Object.values(data.errors || {})[0] || 'Request failed.');
    lead.reset();
    leadStatus.className = 'lf-status ok';
    leadStatus.textContent = 'Request sent. An agent will call you back, usually today.';
  } catch (err) {
    leadStatus.className = 'lf-status error';
    leadStatus.textContent = err.message === 'Failed to fetch' ? 'Could not reach the server. Check your connection and try again.' : err.message;
  } finally {
    btn.disabled = false;
  }
});
lead.addEventListener('input', (e) => e.target.closest('.lf-field')?.classList.remove('invalid'));

// Get-started survey: a native <dialog> with six steps
const survey = document.getElementById('survey');
const svForm = document.getElementById('survey-form');
const svSteps = [...svForm.querySelectorAll('.sv-step')];
const svBack = svForm.querySelector('.sv-back');
const svNext = svForm.querySelector('.sv-next');
const svNav = svForm.querySelector('.sv-nav');
const svDone = svForm.querySelector('.sv-done');
const svError = svForm.querySelector('.sv-error');
let svCur = 0;
const svTrack = [...survey.querySelectorAll('.sv-track li')];

const svIntent = () => svForm.elements.intent.value || 'buy';
function svApplyIntent() {
  svForm.querySelectorAll('[data-buy]').forEach((el) => { el.textContent = el.dataset[svIntent()]; });
}
function svGo(i) {
  svCur = i;
  svSteps.forEach((s, k) => { s.hidden = k !== i; });
  svTrack.forEach((li, k) => { li.classList.toggle('is-done', k < i); li.classList.toggle('is-current', k === i); });
  svForm.querySelector('#sv-n').textContent = i + 1;
  svForm.querySelector('#sv-bar').style.width = `${((i + 1) / svSteps.length) * 100}%`;
  svBack.hidden = i === 0;
  svNext.textContent = i === svSteps.length - 1 ? 'Request my call back' : 'Next';
  svError.textContent = '';
  svSteps[i].querySelector('input')?.focus({ preventScroll: true });
}
function svStepError(step) {
  const groups = new Set([...step.querySelectorAll('input[type=radio][required]')].map((r) => r.name));
  for (const g of groups) if (!svForm.elements[g].value) return 'Choose an option to continue.';
  let msg = '';
  step.querySelectorAll('.sv-field').forEach((f) => {
    const bad = !f.querySelector('input').checkValidity();
    f.classList.toggle('invalid', bad);
    if (bad && !msg) msg = `Check your ${f.querySelector('span').firstChild.textContent.trim().toLowerCase()}.`;
  });
  return msg;
}
async function svSubmit() {
  svNext.disabled = true;
  try {
    const res = await fetch('/api/surveys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(svForm))),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || Object.values(data.errors || {})[0] || 'Request failed.');
    const name = svForm.elements.name.value.trim().split(' ')[0];
    svSteps.forEach((s) => { s.hidden = true; });
    svNav.hidden = true;
    svError.textContent = '';
    svForm.querySelector('#sv-bar').style.width = '100%';
    svTrack.forEach((li) => { li.classList.add('is-done'); li.classList.remove('is-current'); });
    svForm.querySelector('#sv-n').textContent = svSteps.length;
    svForm.querySelector('#sv-done-title').textContent = `Thank you, ${name}.`;
    svForm.querySelector('#sv-done-text').textContent = svIntent() === 'sell'
      ? 'A land expert will call you within one working day to arrange a free valuation.'
      : 'A land expert will call you within one working day with plots that match what you told us.';
    svDone.hidden = false;
    svDone.querySelector('button').focus();
  } catch (err) {
    svError.textContent = err.message === 'Failed to fetch' ? 'Could not reach the server. Check your connection and try again.' : err.message;
  } finally {
    svNext.disabled = false;
  }
}
function svNextStep() {
  const msg = svStepError(svSteps[svCur]);
  if (msg) { svError.textContent = msg; return; }
  if (svCur === svSteps.length - 1) svSubmit(); else svGo(svCur + 1);
}
function svOpen(preset) {
  svForm.reset();
  svForm.querySelectorAll('.invalid').forEach((f) => f.classList.remove('invalid'));
  svDone.hidden = true;
  svNav.hidden = false;
  if (preset === 'sell' || preset === 'buy') svForm.querySelector(`input[name=intent][value=${preset}]`).checked = true;
  svApplyIntent();
  survey.showModal();
  svGo(preset ? 1 : 0);
}

document.querySelectorAll('[data-survey]').forEach((el) => el.addEventListener('click', (e) => {
  e.preventDefault();
  svOpen(el.dataset.survey);
}));
svNext.addEventListener('click', svNextStep);
svBack.addEventListener('click', () => svGo(Math.max(0, svCur - 1)));
svForm.querySelector('.sv-close').addEventListener('click', () => survey.close());
svForm.querySelector('.sv-finish').addEventListener('click', () => survey.close());
survey.addEventListener('click', (e) => { if (e.target === survey) survey.close(); });
svForm.addEventListener('submit', (e) => { e.preventDefault(); svNextStep(); });
svForm.addEventListener('input', (e) => e.target.closest('.sv-field')?.classList.remove('invalid'));
// Single-question steps move on by themselves once an answer is picked
svForm.addEventListener('change', (e) => {
  if (e.target.name === 'intent') svApplyIntent();
  if (['intent', 'landType', 'timeline'].includes(e.target.name)) setTimeout(svNextStep, 220);
});
