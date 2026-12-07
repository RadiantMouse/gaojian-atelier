# GAOJIAN / autonomous engineering handoff

## Mission
Improve the real evidence-first manuscript review workflow, not just screenshots. Keep the original manuscript immutable, separate model suggestions from instructor decisions, and never represent source matching as fact verification. Prioritize measurable improvements and verifiable user flows. The release target is a local-first hackathon prototype; do not claim a production or multi-tenant security certification.

## Project map
- `index.html`: orchestration, session state, actual report, model requests and archive journal.
- `review-studio.js`: three-pane review and evidence navigation.
- `revision-lab.js`: deterministic patch eligibility/conflict detection, review editing UI, native DOCX export.
- `library.js`: reference library, evidence feedback and student export.
- `server.py`, `team_store.py`: standard-library server and SQLite corpus.
- `app.css`, `img/*.webp`: design system and locally hosted assets.

## Iteration protocol
1. Read the previous iteration report and inspect the actual code. Identify a meaningful failure or workflow bottleneck before changing features.
2. Implement a bounded, reversible change. Do not modify user archives, collection, library database or credentials. Do not commit real papers or secret keys.
3. Run `python test_smoke.py` and `node tests/test_revision_engine.js`. Start the service in an isolated working copy. Run `python tests/test_studio.py` and `python tests/test_revision_lab.py` with Playwright; set `GJ_BROWSER_REAL=1` for real HTTP where supported. Run `node --check` on edited standalone JS. Check desktop and mobile with actual screenshots, not only generated concepts.
4. Test edge cases, failure paths and a sample demo from an empty environment. If a test is simulated or blocked, say so; do not claim production validation. Confirm no model keys are exposed in front end or release package.
5. Include actual evidence, reproducible instructions, a list of tradeoffs, and an update to `V2.4_REVIEW.md` or the next version report. Update static allowlist, asset references and release sync script for added files.

## Invariants
- No silent overwrite of original manuscript. Patches must match exact original range, be accepted and explicitly confirmed; overlapping patches block export.
- Instructor-only remarks stay out of student exports. Demonstration records must stay isolated from formal work. Distinguish simulated literature and real sources.
- No invented academic evidence, benchmark results, or model measurements. Do not present DOCX reconstruction as preservation of original page formatting or Word Track Changes.
- No credential storage in browser. Local mode is not suitable for public deployment. Keep the standard-library runtime unless a justified change is agreed.

## Highest-value next work
1. Real-model validation with an authorized API key and consented sample papers, reporting cost, latency, quote match and review quality separately.
2. Multi-tab archive revision checks and explicit recovery export/import; design and test permission boundaries before any shared deployment.
3. True revision round comparison against newly submitted text, mapping accepted items to their evidence and verified resolution; preserve the original immutable snapshot.
4. If required, implement native Word tracked changes with layout preservation and a document round-trip test corpus.
