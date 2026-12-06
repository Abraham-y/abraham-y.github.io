# Safety Scroll: daily update procedure

This is the checklist the daily scheduled run follows. It adds 1 to 3 new AI safety papers to
https://abrahamyeung.com/scroll/ and pushes them to `main` of `Abraham-y/abraham-y.github.io`
(GitHub Pages deploys on push).

## Hard rules

- Only create or edit files under `scroll/data/`. Never touch the rest of the website.
- Every card follows `scroll/SCHEMA.md`, including its accuracy rules. When in doubt, cut it.
- Adding zero papers is a fine outcome on a day with nothing good. Never pad.
- No duplicates: skip any arXiv id that already has `scroll/data/p/<id>.json`.

## Steps

1. **Repo.** Attach `Abraham-y/abraham-y.github.io` with push access, clone it with
   `--depth 1`, and work in that clone.
2. **Find candidates.** The shell cannot reach arxiv.org; use WebFetch and WebSearch.
   Query the arXiv API through WebFetch, newest first, for papers first submitted in the last
   3 days, e.g.
   `http://export.arxiv.org/api/query?search_query=(cat:cs.AI OR cat:cs.LG OR cat:cs.CL OR cat:cs.CR) AND (abs:"reward hacking" OR abs:alignment OR abs:deceptive OR abs:scheming OR abs:interpretability OR abs:"sparse autoencoder" OR abs:"chain-of-thought" OR abs:jailbreak OR abs:"prompt injection" OR abs:backdoor OR abs:"dangerous capabilities" OR abs:sandbagging OR abs:"AI control" OR abs:"evaluation awareness")&sortBy=submittedDate&sortOrder=descending&max_results=100`.
   Also check the latest Alignment Forum / lab safety blogs (Anthropic, OpenAI, Google DeepMind,
   METR, Apollo, Redwood, UK AISI) for papers they released on arXiv in that window.
3. **Pick 1 to 3.** Prefer: clearly about one of the four topics; real results (experiments
   or proofs); credible group or clear novelty; a result a curious undergrad would find
   surprising. Spread across topics over the week. Skip surveys, position papers without
   results, and incremental benchmark tweaks unless unusually important.
4. **Write the cards** to `scroll/data/p/<id>.json` with `"added"` = today's date. Read the
   abstract page and the HTML full text (`https://arxiv.org/html/<id>v1`); ask WebFetch for
   verbatim quotes of every number you use.
5. **Verify.** For each card, re-fetch the paper and check every number, model name and claim
   on the slides, `tldr` and `why` against a verbatim quote. Fix or delete anything that does not
   match. Check the hook is true as stated, not just approximately.
6. **Build.** `python3 scroll/tools/build_index.py` must print no ERROR lines and exit 0.
7. **Publish.** `git add scroll/data && git commit -m "scroll: add <ids>"` then
   `git -c push.negotiate=true push origin main`. If the push is rejected because `main`
   moved, `git fetch --depth=50 origin main`, rebase your one commit onto it, and push again.
8. **Report** the ids and titles added (or that nothing was added and why) in the run's final
   message.
