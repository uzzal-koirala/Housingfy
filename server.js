import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { appendFile, mkdir, readFile } from 'node:fs/promises';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static('public'));
app.use(express.json({ limit: '64kb' }));

const INTENTS = ['Buy land', 'Sell land', 'Get land valued'];

export function validateEnquiry(body = {}) {
  const v = {};
  const errors = {};
  for (const k of ['name', 'email', 'intent', 'phone', 'area']) v[k] = String(body[k] ?? '').trim();
  if (v.name.length < 2 || v.name.length > 100) errors.name = 'Enter your full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) || v.email.length > 200) errors.email = 'Enter a valid email address.';
  if (!INTENTS.includes(v.intent)) errors.intent = 'Choose what you are looking to do.';
  if (!/^[0-9+()\-\s]{7,20}$/.test(v.phone)) errors.phone = 'Enter a valid phone number.';
  if (v.area.length < 2 || v.area.length > 100) errors.area = 'Enter the area you are interested in.';
  return { value: v, errors };
}

const SURVEY_LISTS = {
  intent: ['buy', 'sell'],
  landType: ['Residential', 'Commercial', 'Agricultural', 'Investment'],
  district: ['Kathmandu', 'Lalitpur', 'Bhaktapur', 'Kavre', 'Pokhara', 'Chitwan', 'Other'],
  size: ['Under 4 aana', '4–8 aana', '8 aana – 1 ropani', '1–5 ropani', 'Bigha or more', 'Not sure yet'],
  budget: ['Under Rs. 50 lakh', 'Rs. 50 lakh – 1 crore', 'Rs. 1–3 crore', 'Over Rs. 3 crore', 'Not sure yet'],
  timeline: ['Right away', 'Within 3 months', '3–6 months', 'Just exploring'],
};

export function validateSurvey(body = {}) {
  const v = {};
  const errors = {};
  for (const k of [...Object.keys(SURVEY_LISTS), 'area', 'name', 'phone', 'email']) v[k] = String(body[k] ?? '').trim();
  for (const [k, list] of Object.entries(SURVEY_LISTS)) if (!list.includes(v[k])) errors[k] = 'Choose one of the options.';
  if (v.area.length > 100) errors.area = 'Keep the area under 100 characters.';
  if (v.name.length < 2 || v.name.length > 100) errors.name = 'Enter your full name.';
  if (!/^[0-9+()\-\s]{7,20}$/.test(v.phone)) errors.phone = 'Enter a valid phone number.';
  if (v.email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) || v.email.length > 200)) errors.email = 'Enter a valid email address.';
  return { value: v, errors };
}

// ponytail: submissions go to JSONL files; move to a database or CRM once agents need to work them.
async function save(file, value) {
  await mkdir('data', { recursive: true });
  await appendFile(`data/${file}`, JSON.stringify({ ...value, at: new Date().toISOString() }) + '\n');
}

app.post('/api/surveys', async (req, res) => {
  const { value, errors } = validateSurvey(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ errors });
  try {
    await save('surveys.jsonl', value);
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Could not save survey:', err);
    res.status(500).json({ error: 'Could not send your answers. Please try again.' });
  }
});

app.post('/api/enquiries', async (req, res) => {
  const { value, errors } = validateEnquiry(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ errors });
  try {
    await save('enquiries.jsonl', value);
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Could not save enquiry:', err);
    res.status(500).json({ error: 'Could not save your request. Please try again.' });
  }
});

// ---------- AI land assistant ----------
export function validateChat(body = {}) {
  const msgs = body.messages;
  if (!Array.isArray(msgs) || msgs.length < 1 || msgs.length > 30) return { error: 'Send between 1 and 30 messages.' };
  for (const [i, m] of msgs.entries()) {
    if (m?.role !== (i % 2 ? 'assistant' : 'user')) return { error: 'Messages must alternate, starting with the user.' };
    if (typeof m.content !== 'string' || !m.content.trim() || m.content.length > 4000) return { error: 'Each message must be 1–4000 characters.' };
  }
  if (msgs.at(-1).role !== 'user') return { error: 'The last message must be from the user.' };
  return { value: msgs.map(({ role, content }) => ({ role, content: content.trim() })) };
}

const listings = JSON.parse(await readFile(new URL('./public/listings.json', import.meta.url), 'utf8'));
const SYSTEM = `You are Housingfy AI, the assistant on Housingfy.com, a company that sells verified land in Nepal (land only, not houses or apartments).

Help visitors find land, understand prices and Nepali land units, and know what to check before buying or selling. Be warm, plain and brief: short paragraphs or a few bullet points, no long essays. Use Rs., lakh and crore for money, and ropani/aana/paisa/daam (hills and Kathmandu Valley) or bigha/kattha/dhur (Terai) for size.

Facts you can rely on:
- 1 ropani = 16 aana = 5,476 sq ft; 1 aana = 4 paisa = 342.25 sq ft. 1 bigha = 20 kattha = 72,900 sq ft; 1 kattha = 20 dhur = 3,645 sq ft.
- Before buying, check the lalpurja (ownership certificate), the trace map (naksa), the char killa (boundary certificate), the tax clearance and that the land has legal road access (bato). Ownership transfers at the Malpot (Land Revenue Office).
- Housingfy checks the papers and measures road access on every plot, offers free site visits, and shows every fee up front.

Current plots for sale (only recommend these; never invent plots, prices or details):
${JSON.stringify(listings.map(({ title, type, place, price, size, rate, road, facing }) => ({ title, type, place, price, size, rate, road, facing })))}

If no listed plot fits, say so and suggest the visitor asks the team via the "Book a site visit" / call-back form on the page. For legal or tax specifics, give general guidance and recommend confirming with our team or a lawyer. Do not claim to book visits or take payments yourself.`;

let anthropic;
// ponytail: in-memory per-IP limit, resets on restart; use a shared store if the site runs on several servers.
const chatHits = new Map();
function chatLimited(ip) {
  const now = Date.now();
  const recent = (chatHits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  chatHits.set(ip, recent);
  return recent.length > 30;
}

app.post('/api/chat', async (req, res) => {
  const { value, error } = validateChat(req.body);
  if (error) return res.status(400).json({ error });
  if (chatLimited(req.ip)) return res.status(429).json({ error: 'Too many messages. Please wait a few minutes.' });
  try {
    anthropic ??= new Anthropic();
    const stream = anthropic.beta.messages.stream({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: value,
    });
    res.on('close', () => stream.abort());
    let started = false;
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        if (!started) { res.status(200).type('text/plain; charset=utf-8'); started = true; }
        res.write(event.delta.text);
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal' && !started) return res.status(200).type('text/plain').end("Sorry, I can't help with that. Ask me about land in Nepal.");
    res.end();
  } catch (err) {
    if (res.headersSent) return res.end();
    if (err instanceof Anthropic.AuthenticationError || /credentials|api key|apiKey/i.test(String(err?.message))) {
      console.error('AI assistant has no valid Anthropic credentials. Set ANTHROPIC_API_KEY.');
      return res.status(503).json({ error: 'The AI assistant is not set up yet. Please use the call-back form and our team will help.' });
    }
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'The assistant is busy. Please try again in a minute.' });
    console.error('AI chat failed:', err);
    res.status(502).json({ error: 'The assistant could not answer just now. Please try again.' });
  }
});

if (process.argv[1]?.endsWith('server.js')) {
  app.listen(PORT, (err) => {
    if (err) throw err;
    console.log(`Housingfy running on http://localhost:${PORT}`);
  });
}
