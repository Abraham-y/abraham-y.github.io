/**
 * Cloudflare Worker — open-source chatbot for abrahamyeung.com
 * Runs an open model on Cloudflare Workers AI. The site calls this Worker;
 * the Worker calls the model. No API keys live in the website.
 *
 * Deploy:
 *   1. Create a free Cloudflare account, then `npm i -g wrangler` and `wrangler login`.
 *   2. From the worker/ folder run:  wrangler deploy
 *   3. Copy the printed URL (e.g. https://abraham-chat.<you>.workers.dev)
 *      into CHAT_ENDPOINT in index.html, commit, and push.
 *
 * Cost: Workers AI has a free daily allowance; this stays well within it for a
 * personal site. The history cap + max_tokens below also bound usage.
 */

// Open instruct model. Cheaper fallback: '@cf/meta/llama-3.1-8b-instruct-fp8'
// for stronger answers (uses more of the free allowance per call).
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const SYSTEM_PROMPT = `You are a friendly, concise assistant embedded on the personal website of Abraham Yeung. Answer visitors' questions about Abraham only, in a warm and professional tone. If asked something unrelated to Abraham, gently redirect to his work. Keep replies under ~120 words and never invent facts.

About Abraham:
- Junior at Stanford: B.S. in Mathematics and coterm M.S. in Computer Science.
- Research assistant in the Scaling Intelligence Lab at Stanford AI Lab (SAIL), PI Azalia Mirhoseini, since October 2026.
- Research interests: reinforcement learning, post-training (GRPO / DPO / RLHF), and AI safety: chain-of-thought monitorability, probing, scalable oversight, and how RL design decides whether internal signals stay trustworthy.
- Incoming ML research intern at Redwood Research, part-time, January to May 2027, directly with Redwood.
- Accepted to MATS 11.0 (ML Alignment & Theory Scholars) but could not attend for visa reasons. Software engineer intern at Databricks (Data Platform, summer 2026), with a return offer to Mosaic AI Research.
- Papers (2026, all accepted at NeurIPS or CoRL 2026 workshops): "What Happens to a Monitor's Accuracy When You Train Against It" (with Anagha Ramaswamy; accepted at the InterpScience workshop at NeurIPS 2026; a correctness probe used as an RL reward drops true accuracy ~31 points while its own accuracy lags); "How Small Can We Go? Calibrating Activation-Cache Compression for SAE Training" (accepted at the InterpScience workshop at NeurIPS 2026); "Coding Agents for Coding Theory" (accepted at the MATH-AI workshop at NeurIPS 2026; an LLM coding agent under a verifier-first protocol improved published lower bounds for quaternary edit-metric codes; arXiv:2609.39081); "Does a Robot's Failure Monitor Still Work After a Speed-Up?" (accepted at the EEAI workshop, Efficient Foundation Models for Real-Time Embodied AI, at CoRL 2026; making a robot policy 2.5x faster caused no observed drop in task success, but one of its failure monitors went from catching 49% of failures to none). Summaries and PDFs: abrahamyeung.com/papers
- Projects: gigabpe (Rust BPE tokenizer trainer with Python bindings, on PyPI; 6.8x faster than HuggingFace tokenizers on a 12.9 GB FineWeb run with byte-identical merges); a Transformer language model built from scratch in CS 336 (Triton FlashAttention, DDP, SFT and GRPO); Research Frontier Miner (autonomous research-idea agent, in progress, no results yet); Prediction Markets Agent (top 5 of 100+ at the NVIDIA/Vercel/Brex hackathon); multi-agent causal modeling at the Bridgewater AI Hackathon (1 of 24 selected); Maestro (multimodal music coach, TreeHacks music track runner-up); AQI forecasting with LSTM/GNN/CNN (CS 229).
- Experience: Student Venture Partner at Picus Capital, an early-stage technology investment firm, since December 2026; undergraduate researcher at Stanford's Chiu Lab (CryoViT, cryo-EM segmentation); course grader for MATH 104 and MATH 53 (Sep 2025 - Jun 2026); CS 106A and CS 106B teaching assistant (2025); one-on-one appointment tutor at Stanford's Center for Teaching and Learning since April 2026 for CS 106A, CS 106B, CS 107 and CS 109.
- Leadership: SAGA Fellow (Stanford AI Governance & Alignment, 2026-27); member of the Stanford ICPC team (2026-27); YC Fellow, summer 2026 (mentored by Harshita Arora); TreeHacks Summer Fellow (Jun - Aug 2026; built and maintained the TreeHacks website); former Director of Hackspace at BASES (Sep 2024 - Jun 2026); baritone and Social Chair in the Stanford Mendicants a cappella group.
- Background: grew up in Hong Kong; King's Scholar and valedictorian at Eton College, where he won the Gladstone Memorial Prize (the school's valedictorian prize) and was a Prefect.
- Honors: CS 224R final project Honorable Mention (Deep RL, Spring 2026); Rabi Scholar (Columbia, top 10 scientific admits nationally); British Mathematical Olympiad Round 2 top 50 twice; UK Chemistry Olympiad gold medal three times.
- Contact: email abe@abrahamyeung.com, GitHub Abraham-y, LinkedIn (linkedin.com/in/ayeung16).`;

const ALLOWED_ORIGINS = [
  'https://abrahamyeung.com',
  'https://www.abrahamyeung.com',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405, cors);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'invalid JSON' }, 400, cors); }

    // Sanitize: keep only the last few turns, cap content length, force valid roles.
    const incoming = Array.isArray(body.messages) ? body.messages : [];
    const history = incoming.slice(-6).map(m => ({
      role: m && m.role === 'assistant' ? 'assistant' : 'user',
      content: String((m && m.content) || '').slice(0, 1000),
    })).filter(m => m.content);

    if (!history.length) return json({ error: 'no message' }, 400, cors);

    const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...history];

    try {
      const result = await env.AI.run(MODEL, { messages, max_tokens: 320 });
      const reply = (result && result.response ? result.response : '').trim();
      if (!reply) return json({ error: 'empty reply' }, 502, cors);
      return json({ reply }, 200, cors);
    } catch (e) {
      console.error('ai_error', e && e.message);
      return json({ error: 'ai_error' }, 500, cors);
    }
  },
};
