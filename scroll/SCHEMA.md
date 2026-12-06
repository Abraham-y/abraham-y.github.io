# Safety Scroll: paper card format

Each paper is one JSON file at `scroll/data/p/<arxiv_id>.json` (no version suffix, e.g.
`2412.14093.json`). `python3 scroll/tools/build_index.py` validates every card and rebuilds
`scroll/data/index.json`, which is what the feed loads. Never edit `index.json` by hand.

The site shows each card three ways: a swipeable carousel ("Read"), a narrated auto-play reel
("Play", read aloud by the viewer's device voice with word-by-word captions), and a paper view
(abstract, authors, links, BibTeX).

## Audience and voice

- Smart reader who is **not** an AI safety researcher (think: a curious CS undergrad).
- Plain words first, jargon second. When a term is needed, define it in the same sentence.
- Use a concrete everyday analogy or example where it helps (a student cramming for the test,
  a bounty on rat tails), but never at the expense of accuracy.
- Neutral and precise. No hype ("groundbreaking", "shocking"), no doom. Say "the authors find",
  "in their tests", and keep the paper's own caveats.
- **No em dashes anywhere** (use commas, colons or periods). No emoji.

## Accuracy rules (non-negotiable)

- Every number, model name, dataset and claim must come from the paper itself (abstract, body,
  tables or figure captions). If you could not read it in the paper, leave it out.
- Prefer the paper's main headline result over a cherry-picked one. Keep units and conditions
  ("on 5 of 12 tasks", "with a hidden scratchpad").
- `quote` slides must be verbatim from the paper. `example` slides must be verbatim transcripts
  from the paper, or set `"paraphrase": true`.
- `abstract` is the verbatim arXiv abstract.
- If unsure about something, cut it.

## Card fields

```jsonc
{
  "id": "2412.14093",                    // arXiv id, no version
  "title": "Alignment faking in large language models",   // exact paper title
  "short": "Alignment faking",           // <= 40 chars, for chips and lists
  "authors": ["Ryan Greenblatt", "Carson Denison"],        // in order; up to 10, then "et al."
  "orgs": ["Anthropic", "Redwood Research"],               // optional, short names
  "date": "2024-12-18",                  // first arXiv submission date (v1)
  "venue": "arXiv",                      // or e.g. "ICLR 2025" if published
  "topic": "alignment",                  // one of: alignment | interpretability | security | evals
  "tags": ["deception", "RLHF"],         // 1-4 short lowercase tags
  "links": {                             // abs + pdf required; others only if they exist
    "abs": "https://arxiv.org/abs/2412.14093",
    "pdf": "https://arxiv.org/pdf/2412.14093",
    "code": "https://github.com/...",
    "blog": "https://..."
  },
  "abstract": "verbatim arXiv abstract",
  "tldr": "One plain-English sentence, <= 30 words.",
  "why": "Why it matters for AI safety, 1-2 sentences, <= 45 words.",
  "bibtex": "@misc{greenblatt2024alignment, ...}",
  "added": "2026-12-05",                 // date the card was added to the site
  "slides": [ ... ]                       // 6-8 slides, see below
}
```

## Slides

6 to 8 slides. The first is always `cover`, the last is always `takeaways`. Use at least one
visual slide (`bars`, `flow`, `compare`, `stat` or `figure`). Every slide has `say`: the
narration for that slide, 15 to 45 words, written to be read aloud (no symbols, no LaTeX, no
parentheses, no URLs; numbers are fine). Total narration 130 to 230 words (about 60 to 90 s).
On-screen text should be shorter than the narration, not a copy of it.

| type | fields | notes |
|------|--------|-------|
| `cover` | `headline` (<= 90 chars), `sub` (<= 120), optional `stat: {value, label}` | The hook: the single most surprising true thing. |
| `bullets` | `title`, `items` (2-4, each <= 90 chars) | |
| `compare` | `title`, `left: {label, items}`, `right: {label, items}`, optional `verdict` | Before/after, intended/actual, baseline/method. 1-3 items per side, each <= 60 chars. |
| `steps` | `title`, `steps: [{title, text}]` (2-4; title <= 30, text <= 90) | How the method works. |
| `stat` | `title`, `value` (<= 10 chars, e.g. "78%"), `label` (<= 60), optional `note` (<= 120) | One big number. |
| `bars` | `title`, `items: [{label (<= 24), value (number), hi (bool, optional)}]` (2-6), optional `unit` ("%"), `max`, `note` | Numbers from the paper's tables/figures. |
| `flow` | `title`, `nodes: [{label (<= 28), kind}]` (2-5), optional `note` | Boxes joined by arrows in order. `kind`: `ai`, `good`, `bad`, `neutral`. |
| `figure` | `title`, `src`, `caption` (<= 140), `credit` | `src` must be an image URL from the paper's arXiv HTML page (`https://arxiv.org/html/<id>v<k>/x1.png` style) that you actually saw listed. Optional; skip if unsure. |
| `quote` | `quote` (<= 220, verbatim), `who` (e.g. "the paper", "model's scratchpad") | |
| `example` | `title`, `turns: [{role: "user" or "model" or "scratchpad", text (<= 200)}]` (1-4), optional `note`, `paraphrase` (bool) | |
| `equation` | `title`, `tex` (KaTeX), `glossary: [{sym, meaning}]` (<= 4) | Only when the math is central. |
| `catch` | optional `title` (default "The catch"), `items` (2-3, each <= 100) | Limitations and caveats, ideally the authors' own. |
| `takeaways` | `items` (2-3, each <= 100) | Last slide. |

Colour meaning across the site: yellow = the AI / the method, green = intended or good,
red = failure, cheating or attack.

## BibTeX

arXiv style, key = first author's last name + year + first title word, lowercase:

```
@misc{greenblatt2024alignment,
  title={Alignment faking in large language models},
  author={Greenblatt, Ryan and Denison, Carson and others},
  year={2024},
  eprint={2412.14093},
  archivePrefix={arXiv},
  primaryClass={cs.AI},
  url={https://arxiv.org/abs/2412.14093}
}
```

## Topics

- `alignment`: making models pursue intended goals: reward hacking, deception, scheming
  propensity, scalable oversight, RLHF failure modes, value specification, emergent misalignment.
- `interpretability`: understanding model internals or reasoning: probes, SAEs, circuits,
  steering, chain-of-thought faithfulness and monitorability.
- `security`: attacks and defenses: jailbreaks, prompt injection, data poisoning, backdoors,
  agent security, model weight security, adversarial robustness.
- `evals`: measuring capabilities and risks: dangerous capability evals, eval awareness,
  sandbagging, AI control, scheming capability evals, benchmarks of agentic risk.
