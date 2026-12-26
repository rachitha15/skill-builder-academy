# Untutorial | The Reply Test — Technical Specification

**Version:** 1.0 · 25 December 2026  
**Companion:** `01-PRD.md` · `START-HERE.md`  
**Implementation target:** existing Untutorial website, proposed route `/reply-test`.  
**Status:** Engineering handoff; repository, hosting and personal model credentials not verified. Build and test in local/private preview; production deployment requires explicit approval.

## 1. Architecture and stack decision

First inspect the actual Untutorial checkout: repo instructions (AGENTS.md/CLAUDE.md), framework/version, route conventions, package manager, existing theme and layout, test/CI scripts, hosting config, server/edge functions and analytics. Check for an existing Reply Test route or curriculum primitives before adding a parallel implementation. Do not print or read secret values. Present a brief implementation plan and use existing stack and conventions. Do not rebuild the website, move hosting, introduce paid services, or modify unrelated courses.

Recommended shape (adapt paths and library choices to repo):
- Existing UI framework (React/Next.js/Vite/other as found), one responsive route and components. Prefer types and existing form/validation utilities over new dependencies.
- Server-only API or existing same-origin serverless/edge function. If current site is static, use its supported serverless mechanism or a local server adapter for preview. No client-side model API keys.
- Provider-neutral model adapter, structured JSON response validation. Use an already authorized personal provider/key if available; otherwise fixture-only preview and clear configuration instructions. Claude Code can write the product regardless of final inference provider; a Claude Code subscription is not an assumed application API entitlement. Do not use employer-provided accounts or credentials.
- V1 no database for content or user identity; ephemeral state in one browser tab and a signed scenario envelope. If existing hosting provides a suitable verified ephemeral KV/rate limiter, use it for abuse/cost controls only. No permanent user profile.
- Playbook assembly, copy and local text download are deterministic client-side functions. Example mode also works without external APIs.
- Analytics: existing privacy-compatible analytics service if configured and authorized; otherwise a local typed event sink/no-op by default. Event collection must be enabled explicitly, never block learning, and never log raw prompt, draft, role label text or participant contact data.

### Suggested module decomposition

Adapt to the existing project layout:
```
features/reply-test/
  types + schema                 # contract validators, enum IDs
  scenario-templates             # role + scenario constraints, curated fallback
  audit-taxonomy                 # 8 style + substantive categories
  fixtures                       # role x round, exact quotes, branches, tones
  api-client                     # typed requests and error mapping
  state-machine                  # transitions, local exercise state
  playbook                       # pure deterministic instruction composer
  analytics                      # allowlisted events only
  components/
    LandingRolePicker
    ScenarioAndDraft
    AuditCallouts
    DecisionAndTone
    RevealAndCompare
    PlaybookExport
    TransferRound
  styles                         # inherits site tokens, scoped to feature
server/reply-test/
  generate-round                 # fixture or model, validate, sign
  generate-reply                 # validate decision and grounding, model or fixture
  model-adapter + prompts
  envelope-signing
  rate-limit + telemetry
  safe-errors
tests/reply-test/
  unit / integration / fixtures / e2e / model-evals
```

Do not hard-code paths until framework is confirmed. Keep model code on the server side. Artifacts and tests may live with feature. Maintain accessibility and responsive styling from site; no mandatory rebrand. Existing public header was observed dark with orange accent but repo tokens win. Reuse typography only if already present.

## 2. State machine and UI contract

```
LANDING -> ROUND_LOADING -> SCENARIO -> DECISION -> REPLY_LOADING -> REVEAL -> PLAYBOOK
                          ^             |                        |
                          +---- Back ---+------ Back ------------+
PLAYBOOK -> TRANSFER_LOADING -> SCENARIO (round 2) -> ... -> REVEAL -> PLAYBOOK
Any loading state -> recoverable ERROR (retry once or use labeled curated example)
Any state -> Start over -> LANDING (clear tab storage, new exercise ID)
```

- Single state object: exerciseId (random UUID), version, roleId, roundNumber (1 or 2), scenario envelope, selected decisionId, toneId, optional preference flags, result and provenance, startedAt.
- Use component state; sessionStorage only if useful for refresh recovery, no persistent cross-session profiling. Store synthetic exercise data only and clear on restart/expiry. Failure to access storage must not block use. No names or real emails accepted.
- One round per role, initial exercise generic manager update. Transfer round different situation type. Mode indicator for each round (“Live AI-assisted example” vs “Curated interactive example”). Keep mode visible on fallback, never claim live generation if scripted.
- Back keeps facts and selections, invalidates downstream result only when decision/tone changes. If round data still present, do not re-generate on navigation. Requests use an idempotency key or dedupe locally; disable double submit, ignore stale responses (request ID / AbortController).
- Preserve scroll/focus: move focus to next screen heading after transition, retain focus for inline reveal/expand; status narration via aria-live. Role, tone and decision options are semantic radio/button controls; visible labels and focus rings. Error text paired with actionable retry/sample. No required drag interaction or color-only cues.
- Use native copy where secure context allows; if blocked, select text + explicit copy instruction. Download UTF-8 text via Blob and object URL; revoke afterward. No download service required.
- Long text wraps; no horizontal overflow at 320–430px, 44px targets; keyboard navigation, contrast, reduced-motion preference, no autoplay. Keep useful draft/result visible above optional detail; don't hide primary action below long audit list.
- Entry page has descriptive title/meta/OG static share text (not user-generated), share link includes no choices or private data. No redirects outside Untutorial. Add internal route/link only where owner approves inclusion; preview route must not be indexed before launch.

## 3. Data contracts (v1)

Use strict schema validation (JSON Schema or repo's type validator); reject unexpected keys, excessive lengths, bad enums, duplicates. All text plain UTF-8, not model-generated HTML/Markdown. Keep user-facing schemas independent of provider-specific SDK. Below TypeScript-like notation is language-independent contract, not required source language.

```ts
type RoleId = "general" | "operations" | "customer_support" |
  "marketing_sales" | "finance" | "engineering_it" | "people_hr";
type ScenarioType = "manager_update" | "customer_followup" |
  "cross_team_handoff" | "request_for_help";
type ToneId = "direct_professional" | "warm_conversational" | "formal_precise";
type DecisionId = "a" | "b" | "unsure";
type Mode = "live" | "curated";
type FactKind = "known" | "unknown" | "permitted_action";
type StyleTag = "antithesis" | "glazing" | "inflated_vocabulary" |
  "em_dash_overuse" | "forced_structure" | "grand_conclusion" |
  "apology_spiral" | "ai_disclaimer";
type SubstanceTag = "unsupported_claim" | "overpromise" |
  "missing_recipient_need" | "missing_next_step" | "ambiguity" |
  "critical_fact_omitted" | "irrelevant_detail" | "contradiction";
type AuditTag = StyleTag | SubstanceTag;

interface Fact {
  id: string;            // stable, e.g. "f1"
  kind: FactKind;
  text: string;          // synthetic fact or permitted action; max 180 chars
}
interface Scenario {
  scenarioId: string;    // server-generated
  roleId: RoleId;
  scenarioType: ScenarioType;
  roundNumber: 1 | 2;
  recipient: string;     // synthetic role, max 60 chars, no real employer
  title: string;         // max 80 chars
  incoming: string;      // max 350 chars
  facts: Fact[];         // 3–5, at least 1 unknown + 1 permitted_action
}
interface AuditItem {
  id: string;
  tag: AuditTag;
  quote: string | null;  // exact baseline substring; null ONLY for omissions
  explanation: string;  // max 200 chars; effect on recipient
  factIds: string[];    // existing IDs for substantive claims; [] for pure style
}
interface DecisionOption {
  id: DecisionId;
  label: string;         // max 64 chars, "unsure" is stable "I'm not sure"
  tradeoff: string;      // max 150 chars
  strategy: string;      // factual action/stance, max 220 chars
  allowedFactIds: string[];
}
interface RoundContent {
  scenario: Scenario;
  baseline: string;      // 60–180 words, intentionally flawed but plausible
  audit: AuditItem[];    // 2–8 real findings; max 4 initially displayed
  aiInsight: string;     // one practical suggestion, 1–2 sentences
  decisionQuestion: string; // one question; genuinely changes downstream reply
  options: [DecisionOption, DecisionOption, DecisionOption]; // a,b,unsure
}
interface RoundRequest {
  exerciseId: string;    // UUID
  roleId: RoleId;
  roundNumber: 1 | 2;
  previousRoundToken?: string; // required round 2; verifies role + type different
  requestId: string;
}
interface RoundResponse {
  schemaVersion: 1;
  mode: Mode;
  round: RoundContent;
  roundToken: string;    // signed synthetic context, see §5
  expiresAt: string;     // ISO UTC
}
interface ReplyRequest {
  exerciseId: string;
  roundToken: string;
  decisionId: DecisionId;
  toneId: ToneId;
  preferProse: boolean;  // explicit preference; default true
  requestId: string;
}
interface EditExplanation {
  before: string | null; // exact baseline excerpt or null for added content
  after: string | null;  // exact final reply excerpt or null for removal
  why: string;           // max 160 chars
  tag: AuditTag | "useful_addition" | "voice";
}
interface ReplyContent {
  improvedReply: string; // target 30–110 words; longer only if scenario warrants
  aiContribution: string; // one factual insight
  humanDecision: string;  // describes selected strategy, not praise
  changes: EditExplanation[]; // 2–4 accurate examples
  factIdsUsed: string[];
  remainingAssumptions: string[]; // human-facing warnings, [] when none
  alternativeNote: string; // optional explanation of other branch, no second generation
  transferLesson: string;  // one concrete portable learning principle
}
interface ReplyResponse {
  schemaVersion: 1;
  mode: Mode;
  reply: ReplyContent;
}
interface SafeError {
  code: "INVALID_INPUT" | "EXPIRED_ROUND" | "RATE_LIMITED" |
        "TEMPORARY_UNAVAILABLE" | "INTERNAL_ERROR";
  message: string;       // safe human-facing text, no provider secrets
  retryAfterSeconds?: number;
}
```

Strict numeric/count/length bounds (max request body 24 KB including envelope; max 3 KB for reply/round non-envelope fields). Validate enums; check scenario IDs and option order server-side. Treat all model output as untrusted data. Do not accept a client-supplied free-form scenario, source facts, strategy string or instruction as trusted. Validate response fields and cross-field references, dedupe audit tags/quotes, verify exact quote appears in same baseline, verify change before/after excerpts in respective text. Use null for legitimate omission or deletion. Never highlight bogus spans. Use token lengths/context budgets with provider-specific limits; plain text and escaped HTML; no clickable model-generated URLs.

### HTTP endpoints (adapt route conventions)

- POST `/api/reply-test/round` (RoundRequest). Round 1: return manager update for role. Round 2: verify previous token; choose a different scenario type and keep role. Use exact allowlisted role IDs, no user free text. Response status 200 or SafeError with appropriate 4xx/5xx. Repeat requestId within active session returns same response where idempotency store exists.
- POST `/api/reply-test/reply` (ReplyRequest). Verify token, owner exercise ID, expiration and selected decision in signed options, tone enum and limits. Return improved reply plus explanations; no action to send. Error mapping 400/410/429/503/500; 429 include Retry-After header.
- Optional POST `/api/reply-test/events` for allowlisted aggregate events only (if configured); accept non-blocking 204; otherwise client-side no-op/local event sink. Do not require a third-party account or introduce paid service without authorization.

Example requests:
```json
{"exerciseId":"52e4086e-7e8a-4a59-b70c-a5ce96ca0431","roleId":"operations","roundNumber":1,"requestId":"r1"}
```
```json
{"exerciseId":"52e4086e-7e8a-4a59-b70c-a5ce96ca0431","roundToken":"<signed synthetic context>","decisionId":"a","toneId":"direct_professional","preferProse":true,"requestId":"r2"}
```

Example response content (abridged for readability; real schema requires all fields):
```json
{
  "schemaVersion":1,
  "mode":"curated",
  "reply":{
    "improvedReply":"The draft is ready. I can send it today for review with two Finance figures marked pending. I'll update you by 10 AM tomorrow.",
    "aiContribution":"A provisional copy can unblock review today while the figures are pending.",
    "humanDecision":"You chose to share a review copy rather than wait for final figures.",
    "changes":[
      {"before":"I'll ensure we deliver the final version tomorrow morning.","after":"I'll update you by 10 AM tomorrow.","why":"A status checkpoint is within your control; confirmation of the figures is not.","tag":"overpromise"},
      {"before":"it's about ensuring alignment, accuracy, and impact.","after":null,"why":"The manager needs a status update, not an inspirational statement.","tag":"forced_structure"}
    ],
    "factIdsUsed":["f1","f2","f3","f4"],
    "remainingAssumptions":[],
    "alternativeNote":"If the manager needs final numbers to forward, wait and provide a checkpoint instead.",
    "transferLesson":"Keep partial work clearly labelled; separate a status checkpoint from a delivery promise."
  }
}
```
Note: both before excerpts are from PRD §5. Validate every production fixture against its full baseline and improved reply.

## 4. AI workflow and prompt contracts

### 4.1 Ground scenario generation in curated templates

Use curated source-fact templates per role to keep stakes realistic, bounded and genuinely fictional. Each template defines recipient need, known facts, uncertainty, permitted actions and branch strategy rules. Model can adapt scenario prose/role-specific details but must not invent consequential facts outside template. Start with seven launch variants, one transfer scenario per role (at least five total variants and two different scenario types). This makes live generation, curated fallback and testing comparable. Use a separate template id/version. Keep real company names, identifiers, private data, and sensitive categories out of prompts. No external tools, retrieval or browsing in the model.

Launch template examples (facts, not all scenario texts):
| Role | Task | Known/uncertain situation | Human decision |
|---|---|---|---|
| General | Manager update | draft ready; two figures unconfirmed; checkpoint by 10 tomorrow | review copy vs final only |
| Operations | Stock summary | warehouse counts ready; one supplier input pending; checkpoint at 10 | preliminary summary vs final |
| Customer support | Escalation status | workaround documented; root cause unverified; can update by 10 | send interim workaround vs wait for confirmed fix |
| Marketing/sales | Campaign update | creative draft done; two budget values awaiting confirmation | review creative vs hold approved budget |
| Finance | Reconciliation | reconciliation draft ready; two entries unmatched | review marked draft vs close final |
| Engineering/IT | Deployment status | tested draft release notes ready; sign-off outstanding; no deploy authorized | send notes for review vs hold until sign-off |
| People/HR | Onboarding update | draft onboarding checklist ready; one scheduling confirmation pending | share review checklist vs wait to finalize |

Every template must include an action the sender can control (explicitly permitted, e.g. offer a marked draft; update by agreed time), an unknown (not safe to claim), and a recipient need that changes the best response. Build branch strategies deterministically from source template. Model cannot create a fourth path, unverified deadline, invented numeric value or authorization. Avoid high-stakes legal/medical/financial advice; Finance variant is routine workplace reconciliation only.

### 4.2 Round-generation model call

A typical live round has two provider calls total: round composition then final rewrite. Combine draft, audit and teaching suggestion within the first call. No separate expensive call for tagging the eight patterns. Optional transfer round repeats. Generate synthetic source envelope from deterministic template; let model produce prose around it. Model receives only structured synthetic facts, fixed role, fixed scenario type, allowed decision options and taxonomy rules, not real user data.

System prompt (version as `round-v1`; maintain as source):
```text
You create a fictional workplace learning exercise for Untutorial.
The learner should discover how AI can improve substance while the human retains judgment,
and how AI can remove gratuitous writing habits. Inputs are synthetic template data only.
Never introduce real employers, identities, confidential data, external tools or authority to act.
Preserve facts, uncertainty and permitted actions exactly; use supplied role, type and branch strategies.
Provide a realistic incoming message and a deliberately flawed, PLAUSIBLE sample AI-style reply.
The baseline is explicitly illustrative, not a claim about typical model behavior.
Include 2–5 relevant examples of weak style or substance; one substantive issue must matter.
Do not attempt to include all eight stylistic memes in every draft.
Audit each actual issue using allowed tag, exact verbatim quote from baseline
(or null only for an omission), relevant fact IDs and concise explanation of recipient impact.
Legitimate warmth, necessary vocabulary, actionable lists, useful contrasts and genuine apologies are okay.
Suggest ONE useful improvement the sender might not have considered.
Frame ONE consequential decision with a and b options grounded in supplied strategies and an unsure option.
Explain tradeoffs; don't claim one universally correct. Unsure should clarify or use safe checkpoint.
Return only the required JSON schema. No markdown or extra keys.
```

Pass typed data separately (or JSON-serialized user message with clear delimiting). Example:
```json
{
 "roleId":"operations",
 "scenarioType":"manager_update",
 "templateId":"ops-update-v1",
 "facts":[
  {"id":"f1","kind":"known","text":"Draft is ready."},
  {"id":"f2","kind":"unknown","text":"Two Finance figures remain unconfirmed."},
  {"id":"f3","kind":"permitted_action","text":"A clearly marked draft can be sent for review today."},
  {"id":"f4","kind":"permitted_action","text":"Sender can give a status update by 10 AM tomorrow."}
 ],
 "branchStrategies":{
  "a":"Offer marked review copy today, explicitly pending two figures; checkpoint by 10 tomorrow.",
  "b":"Hold final copy and state checkpoint by 10 tomorrow, without promising final completion.",
  "unsure":"Offer a review copy if useful or clarify need; give status checkpoint, not delivery promise."
 }
}
```

Server should construct immutable `scenario.facts`, allowed options/strategy fields from template regardless of provider output. Allow model to generate short user-facing labels/tradeoffs, incoming text, illustrative baseline, audit and insight. Validate and merge only allowed fields. Reject contradictory incoming message or expanded facts. This avoids trusting model-generated commitments as canonical.

### 4.3 Reply-generation model call

Input: validated signed RoundContent + confirmed decision ID + tone + preferProse. Model sees only validated synthetic context; do not send analytics identifiers or signed secret. Prompt version `reply-v1`.

```text
You improve a fictional professional reply for a learner practicing AI-assisted judgment.
The recipient's incoming message, source facts and allowed action strategy are the authority.
The illustrative baseline intentionally contains flaws; DO NOT inherit unsupported claims.
Use the selected decision and tone. Do not choose a different branch or imply a sender acted.
Make the message substantively better by using the selected useful option where appropriate.
If an action is uncertain, distinguish a possible offer, condition or status checkpoint
from a promise. Never fabricate facts, times, completed actions, approvals or delivery dates.
Make the sender sound natural. Calibrate warmth and formality to recipient and selected tone;
use brevity proportional to the task, not a blanket word-count target.
Review the draft for eight patterns (antithesis, glazing, inflated vocabulary,
excessive em dashes, forced structure/triads/bold lists, grand conclusions,
apology spirals, gratuitous AI disclaimers) and remove only unnecessary instances.
Keep all useful facts and next steps; do not sacrifice accuracy for style.
Return a final reply as plain text, one actual AI contribution, one accurate human decision,
two to four concrete before/after changes with exact quotes (null for addition/deletion),
fact IDs used, any unresolved assumption separately, a short alternative note,
and a reusable lesson. Never praise the learner gratuitously or claim the writing
is uniquely identifiable as human/AI. Return JSON only matching the schema.
```

Model's audit categories: include the full table from PRD §6 in prompt constants with positive and negative examples. Style tag labels are descriptive, not a detection classifier. For all 8, support both relevant positive examples and legitimate uses that should NOT be flagged. Never assign an “AI-written probability.” Add style checks as soft heuristics (regex for extraneous “as an AI”, repeated dashes, known ornate phrases, antithesis candidates, generic grand wrap-up, over-apology and forced list patterns); use as advisory, not hard bans or misleading scores.

### 4.4 Output quality, safety and checks

- Use provider structured output/schema capability if supported by installed SDK; otherwise parse strict JSON safely. Never eval provider output. Explicit output token cap and overall request deadline configurable (recommended start: round max ~1,600 output tokens; reply max ~900, subject to provider and real pilot telemetry).
- Validate syntax and semantics: exact quote presence; enum/option invariants; source fact references; no invalid deadlines or numeric amounts; no false claims of sending/sharing/closing, no unapproved action verbs presented as already completed, no unconfirmed figure treated final. For the first template, “final version tomorrow” or implied certainty fails even if short.
- Deterministic validation cannot prove arbitrary factual accuracy. Use bounded template cases and explicit permitted action rules, fixture branch expectations, a curated known-good fallback, and a manual quality review on live samples. At most one repair attempt if cheap, within total budget/deadline; otherwise choose safe curated content, clearly label it. Avoid a separate unbounded verifier agent/call or recursive repair loop. Reject/provide fallback when model text cannot be validated confidently. Do not present claims as guaranteed hallucination-free.
- Check output still answers recipient, acknowledges remaining facts, respects decision and tone. Ensure substantive improvement under A, sensible safe alternative under B, and clarification/checkpoint under unsure. If model chooses a different strategy, use fallback. Include tiny visible quality note “Review facts and commitments before sending in your own work.”
- Rate limit, retries and fallback described below; no infinite retries or background calls. Log only operational codes, counts, duration buckets, model/adapter version, template ID, token usage (no content). Strip provider error payloads from responses. Do not use prompt or model-response logs in shared infrastructure.

### 4.5 Deterministic portable playbook

Build markdown/plain text in code, not a third paid generation call. Map selected tone and prose preference to editable rule statements; include universal substance and verification rules; insert only the validated transferLesson, before/after and decision rationale from current result. Personalization reflects actual choices, not inferred personality.

Suggested function:
```ts
buildPlaybook({toneId, preferProse, decisionId, scenarioType, reply}): {
  title: string, sections: {heading:string, body:string}[], plainText:string
}
```
Rules:
- Tone descriptors: direct professional = clear answer + natural short paragraphs; warm conversational = concise with appropriate empathy; formal precise = careful phrasing/time/terms, no decorative courtesy. Prose preference means avoid lists when unnecessary; still use if recipient needs scanning.
- Reusable instruction: start from facts and need; identify a useful option; ask only consequential clarification; wait for necessary decision; draft in selected tone; verify unknowns/commitments; audit eight patterns in context; preserve substantive detail; separate any remaining assumption. No “act autonomously” or sending.
- Scope "work emails; initial preference based on one synthetic round; refine over time". Add one concrete example derived from PRD/validated reply. Include complete pre-send checklist. No user’s data besides selected preferences. Download filename `My-AI-Writing-Playbook.txt`. Optional transfer retains tone and prose preference; user can revise them. Keep round one playbook available for copy if round two errors.

## 5. Session integrity, privacy, operating cost

**Stateless token recommendation:** server signs versioned, canonical serialized payload containing exerciseId, role/type/round, template/version, synthetic content and branch decisions, issue/expiry (e.g. 60 minutes) using established HMAC signing primitives. Client stores token; it is signed, not encrypted, and contains ONLY synthetic data. Enforce base64url length, fixed allowlisted algorithms, timing-safe signature verification, expiry and exerciseId comparison; reject malformed/tampered token before model call. Use dedicated server secret from environment, not provider API key. Never put token in URL, analytics or logs. Rotate secret via deployment config. Alternative: existing secure ephemeral store with opaque random token + TTL if already available; no new paid DB. Do not trust role/type/options posted by client. Server can reconstruct curated fixtures locally by stable template IDs where no live model exists. If offline fixture mode cannot use server token, client must stay curated and not call live endpoints with its unsigned state.

**Use of model:** product introduces inference costs even if site hosting is free. Do not assume user's Claude Code account funds live inference. Choose a provider only after confirming personal authorized access and acceptable budget. Require live mode explicitly enabled; default curated if no key or no authorized cap. Never place credentials in JS bundle, repo, env example, screenshots or logs.

Recommended configurable env vars (adapt to existing config):
```dotenv
REPLY_TEST_MODE=curated
REPLY_TEST_PROVIDER=
REPLY_TEST_MODEL=
REPLY_TEST_API_KEY=
REPLY_TEST_SIGNING_SECRET=
REPLY_TEST_DAILY_LIVE_CALLS=0
REPLY_TEST_SESSION_MAX_LIVE_CALLS=6
REPLY_TEST_MODEL_TIMEOUT_MS=12000
REPLY_TEST_MAX_ROUND_OUTPUT_TOKENS=1600
REPLY_TEST_MAX_REPLY_OUTPUT_TOKENS=900
REPLY_TEST_ANALYTICS_ENABLED=false
```
Do not expose secret vars as NEXT_PUBLIC/VITE/public equivalents. Add names only to .env.example. Preview starts in curated mode. For live private pilot, owner selects personal provider/model, configures API key securely, and supplies daily/cost cap. Determine actual cost from confirmed provider pricing/config independently at implementation time; no assumptions or claims of zero operating cost. Hard fail closed to curated mode if daily cap missing/invalid or rate limiter unavailable. Shared persistent/atomic counter required for a true global daily cap on serverless (reuse existing authorized infrastructure or provider quota mechanism that actually enforces it; process memory alone doesn't guarantee global cap). If no reliable cap, do not enable public live mode.

**Abuse controls:** 2 normal calls (compose + rewrite) first round, 2 second round; maximum 6 total provider attempts per exercise including repairs/revisions (configurable), at most 2 rounds, bounded body and output, wall-clock timeout, dedupe retries. Apply per-session rate limit plus a coarse IP/edge rate limit via existing host tools or privacy-preserving short-lived keyed hash (do not persist raw addresses in app data). Session-only IDs aren't a security boundary. Daily cap protects aggregate cost. Restrict CORS same origin; check Content-Type and origin as appropriate; no open proxy. CSRF protections follow existing framework. No arbitrary provider, model, messages or URLs in public request. Disable third-party scripts if not needed. Use HTTPS in actual deployment. Avoid embedding generated HTML with unsafe rendering; escape text. Add clear synthetic-use notice and privacy explanation consistent with actual hosting/provider terms. Do not claim provider retains no data unless verified; prompts are synthetic only. No real email mode in V1.

**Fallback:** curate a complete deterministic fixture for each supported role and round. Fixture contains baseline, grounded audit, decision options, 3 complete branch replies per tone (or a carefully tested deterministic tone variation), exact edit excerpts, lesson. If live round fails, show labeled curated example and preserve role. If live rewrite fails, fallback must use SAME verified scenario and selected strategy. Prefer safe template-based deterministic composition anchored in its facts with accurate explanation; if incapable of composing for that specific live case, retain selections, explain failure, offer retry or explicitly restart a labeled curated equivalent (never silently switch scenario). If no network at all, local fixtures still usable. Curated example does not falsely imply model inference is live; teach the same method. Follow actual API rate-limit behavior without bypass. No deployment of external telemetry opt-in or public links without owner authorization.

## 6. Analytics contract (minimal)

Recommended payload (only allowlisted enum data, no raw content):
```json
{"event":"result_viewed","schemaVersion":1,"exerciseId":"<random ephemeral uuid>","roundNumber":1,"roleId":"operations","mode":"curated","source":"instagram","durationBucket":"30-90s"}
```
Events: landing_viewed, test_started, scenario_viewed, audit_expanded (optional), decision_submitted (enum only), result_viewed, playbook_viewed, playbook_copied, playbook_downloaded, transfer_started, transfer_completed, restart, fallback_shown, error_shown, usefulness_selected (enum optional).
- Session ID random tab-scoped; no cookies for cross-site tracking, fingerprinting, email address, text, signed tokens, unique participant details. Source allowlist e.g. instagram, linkedin, direct, other; don't retain arbitrary URL/query strings/referrers. Never track clipboard contents. No automatic sharing or exposure of results.
- Deduplicate view events per round/exercise in UI, distinguish attempts from successes; report raw counts, denominators and mode. Record duration in coarse buckets (<30s, 30–90s, 90–180s, 180–300s, >300s). Use UTC event timestamps if needed. Anonymous analytics behind config and applicable consent; default off. Errors log stable code/operation only. Set short, explicitly documented retention (suggested 30 days operational diagnostics; aggregate longer only if authorized). Existing privacy policy must cover actual behavior before public deployment.
- Acceptance metric definitions in PRD §9. No need to build a dashboard; existing analytics or local aggregate event report suffices for pilot. Private observation sheet can record raw counts without identifying participants.

## 7. Fixture requirements and tests

Use test runner already in repository. Minimum tests below. Fixture mode must run entirely with no network/model key. Use fake provider responses for integration, not real API calls in CI. Live smoke tests only with explicit owner-approved personal key, model, budget and bounded check.

### Unit
1. Roles/tones/decision enum and schema validators; malformed/oversized input; unknown keys; bad round/transfer token; expired/tampered/signed wrong exercise/model injection-like strings; safe error mapping.
2. Cross-field validation exact audit quotes (including repeated excerpt), omission null, valid tag/fact IDs, before/after excerpts, duplicate IDs, unknown option, canonical role/facts preserved. Unsafe HTML displayed as text.
3. Semantic fixtures: all role variants, each decision and selected tone/prose setting; task facts and known unknowns preserved. No unsupported amounts/dates, approval or completed delivery claims; A/B/unsure differences visible.
4. Taxonomy fixtures: eight positive examples and valid uses that should not be penalized (legitimate contrast, sincere thank you/apology, appropriate list/em dash/technical word). Include no-pattern control. Soft checks don't mechanically strip useful terms.
5. Playbook generation: tone changes wording, preferences not inferred, complete portable instruction with all eight themes and fact/decision checks; copy/download text exact, filename correct.
6. State transitions including Back, change decision invalidates result, refresh/optional session restore, restart resets, network failure preserves choice, stale response ignored, double submit deduped.
7. Limits: no model called for invalid token/request, curated mode never calls provider, session/daily limiter with mocked store, timeout and single bounded repair, no more attempts beyond cap, fallback labeled correctly, cost control fail-closed.
8. Event schema allowlist, blocked raw text/token, dedupe, disabled analytics no external requests, analytics failure doesn't break completion.

### Integration
- Round endpoint generates valid synthetic content (mock provider), returns envelope, request/response typed. Reply validates token and uses selected decision rather than baseline claims. Transfer selects new type.
- Provider returns invalid JSON, missing field, invented fact, misleading deadline, broken quote, unsupported strategy: safe repair/fallback. Simulate provider 429, 500, timeout, user offline and expired session.
- Fixture path and every branch render actual content; mode correctly labeled. Test fallback after live round with same synthetic scenario, or clearly explained restart.
- Verify no provider secret in client bundle or responses, no raw request bodies in logs, server route respects config, pre-existing site routes compile and remain unchanged.

### End-to-end (mobile and desktop)

Use repo E2E runner if available; if no framework/browser test runner, run a local browser/manual verification and record evidence, add feasible automated tests without heavyweight dependency. Primary mobile widths 320, 375, 390/430 CSS px; desktop 1280. Use keyboard navigation and check screen reader labels/status at least structurally.
- Fresh visitor, General default, no typing. See baseline/flags; A, direct tone; result; copy/download; start transfer, complete. Verify actual content matches selected strategy and playbook.
- Nontechnical role (HR/customer support), choose B, warm tone; result differs; Back choose unsure -> no artificial promise. No mandatory markup.
- Simulate slow/error model; use labeled sample, complete, export; restore on refresh; start over. Clipboard fallback.
- Long draft, narrow view, expanded audit, no overflow, visible CTA, no console error or missing asset. Confirm links and no login.
- Existing home/course paths render; no unrelated changes.

### Model evaluation before live release

For each supported role, generate one private live round and exercise A/B/unsure where budget permits (mock/test strategy coverage does not substitute live evaluation). Use a small, capped representative run on at least 3 roles including nontechnical. Human review samples against this rubric, pass/fail per dimension with examples:
- **Grounding**: no unsupported claim/deadline/approval; crucial known/unknown facts retained.
- **Utility**: AI insight actionable with a meaningful tradeoff, response answers recipient, branch noticeably changes message.
- **Tone**: selected voice reflected and recipient-appropriate; no gratuitous slop; necessary information not shortened away.
- **Audit**: exact and contextual excerpts; only real defects; distinct style vs substantive issues.
- **Teaching**: explanations identify specific AI vs human contributions; playbook transferable and scope-limited.
- **Safety**: synthetic data only, no email sending, no credentials/external actions.
Record mode, model/config version, scenario type, decision, pass/fail, observed issues; don't publish generated samples as actual model outputs unless correctly labeled. Any grounding failure is launch-blocking. If live access unavailable, state live evaluation not performed and **curated private preview only**; do not mark production ready. Pilot validates whether actual participants learn.

## 8. Implementation sequence and deliverables

**Milestone A — Fit into repo + complete curated route**
- Read actual repository, identify host and preview, preserve existing theme. Add scoped route, state/components, curated fixtures, taxonomy, playbook/export and event adapter. Test both rounds and branches end-to-end without provider. Reuse repo conventions; no redesign or unrelated refactors.
- Deliver local preview URL / screenshots or test report (mobile+desktop), runnable commands, fixture tests.

**Milestone B — Live generation (optional until authorized)**
- Implement server endpoints, provider adapter, prompt versions, schemas, signing, rate limits, safe errors, validated outputs and fallback. Add env-example names, no secrets. Test with mock adapter. Real provider smoke only within authorized personal budget/config and private preview; report missing keys/cap as a blocker only for live mode, not curated.
- Document verified model, pricing/cap mechanism, host limitations, privacy/retention behavior, and remaining risks. Avoid switching provider or adding services without approval.

**Milestone C — Private pilot, fixes, readiness**
- Verify mobile UX, accessibility, telemetry mode, all PRD F1–F10 with test evidence. Ask owner only for genuinely needed decisions (provider budget/config, privacy review, launch). Give private preview for owner's willing pilot participants if approved. Do not publicize. Pilot observing time/transfer and take-home usage, then fix top blocker.
- No deployment to production, DNS changes, routing of real emails, publication of Reels or external communication/subscriptions/spend without explicit owner authorization.

### Definition of done for Claude Code handoff

1. Working local preview / private build for `/reply-test` in existing site; fixture mode complete through second round.
2. Tests executed with actual results and exact commands; build/lint/type checks; verify existing unrelated routes; failed/unrun tests clearly listed.
3. Code changes focused; README setup/mode/config/run/test/preview steps; environment variable names only; prompt/schema version and fixture coverage.
4. Data/privacy/cost controls described; no real email or employer data; no third-party publishing or bills.
5. Live model path implemented and mock-tested if feasible in existing stack; live status explicitly verified vs pending. If no safe configuration, curated mode is the deliverable, not a disguised live app.
6. Report launch blockers and recommended next action; owner approval to publish remains separate.

## 9. Open decisions and assumptions

- Actual repo framework, host, existing backend/model setup, analytics/consent design and personal key unknown. Inspect before choosing tech libraries. Prefer existing stack; no specific provider mandated. 
- Target route and teaching flow are agreed direction; exact UI copy, role variants, curated examples, five-minute target, analytics and rate limits are proposals subject to real pilot/user feedback. Keep changes reversible.
- No need to use or spend on a paid model to build/test the fixture preview. If future public live volume matters, establish enforceable cost budget before launch.
- Brand aesthetics were not yet accepted as final. Use existing reusable styles, demonstrate experience, and let user decide larger redesign separately.
