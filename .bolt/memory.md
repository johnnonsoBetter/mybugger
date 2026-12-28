# Project memory

## Product intent & audience

- Hackathon product: public, browser-run bug-reporting site for a seeded staging demo app. A visitor reproduces one intentional, deterministic bug; capture produces timestamped evidence; cooperating agents turn it into a clear, reviewable report.
- Core value: a better bug report with less back-and-forth. Open Agentic Web value: triage capability published as a standard, inspectable network callable by peer agent networks.
- Visitor flow: select model + key (BYOK) in runtime → start capture → reproduce bug → `evidence_reader` summarizes capture before questions → `report_assistant` asks max 3 focused questions (only what the trace can't establish: expected result, preconditions) → visitor reviews/edits, sees masked items, copies/exports.
- Agents: `report_assistant` = front agent (owns visitor interaction); `evidence_reader` = distinct specialist grounded only in returned capture evidence.
- Peer-callable triage capability: accepts minimized report object (expected behavior, actual behavior, repro steps, app/build context, selected evidence); returns summary, evidence-linked observations, causes-as-hypotheses, missing questions. Peer requests contain only explicit filtered fields — never full chat, visitor key, or raw capture. Visitor approves peer call before transmission.
- Optional (time permitting): separate-origin static caller network sending a synthetic sanitized report post-consent, proving network-to-network interop. If not built, describe capability as published/interop-ready only — never claim cross-site communication was demonstrated.

## Brand personality & voice

- (not yet inferred — no visual/copy direction given by visitor beyond "great product" quality bar)

## Visual design & UX direction

- Stack: Next.js, React, Tailwind, shadcn/ui, Lucide React icons. (Per `.bolt/prompt` global instructions — referenced, not restated.)
- Two-layer UI shape: demo app (where the bug is reproduced) + assistant capture/review flow (questions, report editor, masked-field visibility, export/copy actions).
- Report must visually separate: captured facts, visitor-provided answers, agent hypotheses.
- Consent card UX before any third-origin/peer transmission.

## Decisions, constraints & rationale

- Capture is deterministic and app-scoped: model never decides which events are recorded; only the included demo app is captured. No extension, general recorder, or team inbox.
- Event capture: allowlisted events only; mask input values at capture time; never retain passwords/secrets. Event buffer in memory only — no analytics, backend, accounts, or persistent raw recordings.
- Agent writes may update draft fields only; export/share gated behind visitor review.
- Runtime: official browser runtime copied unchanged from the skill's `runtime/` folder. Published artifacts: `agent-manifest.json` (networks, router metadata, `allowed_peers`, CORS), resolved JSON network definition, `links.json` (peer URL mapping).
- Network definition: deny-by-default `sly_data` allow rules; front agent lists all `website_*` action tools; plain delegation with `request` param; no demo mode; facts only from tool results.
- Site actions registered via `site-actions.js` as `website_*` tools, methods return `{ok, reason}`, read-only checks before irreversible ones (e.g. `website_start_capture`, `website_get_capture_summary`).
- Build via repo's `build_network.mjs` from `.hocon` + manifest + links.json — generates `.network.json`, `agent-mcp.json`, `.well-known/*`, `bridge/` files with linting.
- Peer protocol: peer URL = site base + network name; caller fetches peer manifest, exact-name match, runs peer agents locally in caller's browser with caller's router.
- Out of scope: UI design review, general UI testing, autonomous replay, ticketing/Jira/Linear/GitHub integrations, production-app instrumentation. One polished bug scenario, one complete report flow.
- Completion gates: works in fresh Chrome (no login/extensions); network valid + front agent reachable + safe results on empty session; repeatable bug with useful timestamped evidence; evidence-grounded questions only; review-before-export; pass `node conformance/check_site.mjs https://<live-url>/`.

## Open questions & assumptions

- Assumed single demo app page/component hosting the seeded bug; exact bug scenario not yet specified.
- Preferred export format (copy to clipboard vs. file download vs. both) not yet decided.
- Demo branding/name/tone not yet established.
- Whether the separate-origin peer caller demo is in scope for this build round is undecided (time permitting per brief).