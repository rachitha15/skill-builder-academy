# Untutorial | The Reply Test — Product Requirements

**Version:** 1.0 · 25 December 2026  
**Status:** Approved direction for implementation; release remains subject to owner approval  
**Owner:** Untutorial  
**Companion:** `02-TECH-SPEC.md` · `START-HERE.md`  
**Target route:** `https://www.untutorial.in/reply-test` (proposed; not deployed)

## 1. Product thesis

People use AI to write emails because they want better work, faster. Too often the output is superficially polished, verbose, generic, or makes promises the sender cannot keep. Removing an em dash does not make an email useful. Equally, requiring the learner to write the entire reply themselves defeats the benefit of AI.

Untutorial teaches people to use AI to produce work beyond their own starting point while retaining judgment. The Reply Test is a free, no-signup, mobile-first learning experience for working professionals. Its first episode tackles a recognizable task-status email to a manager, across roles.

**Promise:** In about five minutes, discover a substantive improvement you may not have considered, decide what belongs in your reply, see AI improve the wording, and leave with a portable writing playbook you can use in the AI tool you already have.

**Design principle:** Demonstrate the value first. Ask only for inputs that change the result. AI does the heavy lifting; the learner makes the consequential calls.

## 2. People and outcomes

Primary audience: professionals who already draft workplace messages with AI (operations, customer support, marketing, sales, engineering, finance, HR, consulting and general office roles). Secondary: curious professionals new to AI. The lesson is platform-neutral; no PM jargon is required. Students and deep courses are separate future products.

Jobs to be done:
- When I need to update someone at work, help me think of better options and communicate accurately.
- When AI makes me sound unlike myself, show me where and why, and let me choose my preferred voice.
- Give me something to reuse on my next real email without returning to another app or memorizing prompts.

**Learning outcome:** After completing one round, the learner can explain one thing AI improved, one decision the human owned, and one writing rule they can reuse. A second unfamiliar example tests transfer.

**Business hypothesis:** Instagram/LinkedIn discovery can lead to completed learning experiences and a reason to return. This is a demand-validation experiment, not an assumption of virality.

## 3. MVP scope and non-goals

| Must ship before public promotion | Explicitly out of scope |
|---|---|
| Direct, responsive, mobile-first page; role chips; fictional manager update | Accounts, subscriptions, payment, logins, profiles, leaderboards |
| Role-relevant scenario with known facts, uncertainty, recipient request | Reading real inboxes, employer data, email integrations, sending messages |
| Illustrative flawed reply; automatic specific slop/problem audit | Mandatory typing, manual markup, generic AI detector score |
| 1 consequential decision and 1 optional tone choice; "Not sure" available | Endless prompt wizard, mandatory long assessment, videos, course catalog changes |
| Improved reply grounded in selected decision; before/after explanation | Claiming a short message or no punctuation always means high quality |
| Personal playbook: copy and download plain text; optional second round | Public sharing of personal inputs, emails, or tracking identifiable content |
| Private pilot, event funnel, clear service/error fallback | Production deployment, paid infrastructure or promotional publishing without owner's authorization |

No real workplace email is needed or accepted in the public MVP; use synthetic cases. No requirement to redesign the existing Untutorial website. Use its current theme/tokens for compatibility while keeping exercise content native, clean and readable. Visual styling is a starting point, not a validated final aesthetic.

## 4. User journey and interaction requirements

Estimated first-round time: 3–5 minutes; validate this in the pilot. One visible primary action per screen. Show meaningful progress (e.g. 1 of 4); preserve state on Back; no modal signup gate. Each screen must fit a narrow mobile width and allow scrolling for longer text.

### Screen 0 — Arrive and personalize

Headline: **Can AI make you better at writing work emails?**
Subhead: Try a realistic workplace situation. Spot what AI gets wrong, make one decision, and take away your own AI writing playbook.
CTA: “Try the Reply Test”
Role choices (required with General preselected): General office, Operations, Customer support, Marketing/sales, Finance, Engineering/IT, People/HR. Optional role labels can be considered after testing; no employer name or identifying information. Default General lets visitor start in one tap.
No email capture. Brief notice: “All examples are fictional. Don't use confidential work information.”

### Screen 1 — The situation and the default draft

Display:
- Role and fictional scenario (recipient, incoming request, 3–5 source facts, one known uncertainty). Explicitly distinguish what is verified within the fictional case and what remains unknown.
- A deliberately flawed, plausible AI-style reply. Label **“Illustrative AI-style draft (contains intentional weaknesses)”**. Never pretend this proves a real model always behaves this way.
- “Reveal what’s off” expands an automatic audit; a few useful callouts appear by default. Group into (a) meaning/facts/commitments and (b) tone/style. Highlight exact phrases, with one concise explanation and optional “see all.” No exercise completion gate for manually identifying defects.
- A short, positive suggestion from AI: e.g. an early review draft could be valuable. Explain the condition under which it is helpful.

Optional lightweight game: “What bothered you most?” select one of flagged issues, skip permitted. This cannot be required for progression or change factual choices.

Primary CTA: **“Make it better.”**

### Screen 2 — You make the judgment

Show exactly one important, context-specific decision with two plausible branches and “I'm not sure.” The options describe real work outcomes, not superficial wording. Show a one-line tradeoff for each. Do not label one option universally correct.
- Example: send draft today for review (two figures visibly pending) vs. wait for confirmed numbers before sharing a final version.
- “I'm not sure” uses a safe clarification/checkpoint, with no commitments beyond known facts; explain why.
- Optional tone chip group (default: Direct and professional): Concise and direct, Warm and conversational, Formal and precise. One optional “Prefer no bullets unless needed” preference can be inferred only from explicit selection; do not infer personality from role.
- One visible CTA **“Show my improved reply.”** Enable with a valid decision; if none selected, select “I'm not sure” only on explicit tap. Do not ask people to type their own complete email or justify each sentence.

AI should improve the substance through the selected strategy and improve the writing through the selected voice. It cannot silently choose what to promise.

### Screen 3 — The reveal

Show the improved reply first. Copy button. No fake quality number, no "AI detection" claim. Show before/after toggle with source facts still accessible.
- **What AI added**: one concrete and useful suggestion that was accepted (or what it surfaced if user chose the alternate/uncertain branch).
- **What you decided**: a factual statement of the choice, not flattery.
- **Why this reads better**: 2–4 exact edits, including style and substance; clear why they matter for the recipient. If no example of a meme pattern remains, don't invent one. Surface any unverified claims instead of hiding them.
- “Check another approach” (optional) explains the alternative branch without generating another paid request; user can go Back and revise subject to limits.
- Clear primary CTA: **“Get my writing playbook.”** Can also reveal playbook inline to avoid an extra click. Design target: no more than 3 important actions from starting to seeing payoff.

### Screen 4 — A take-home product

Build the playbook deterministically from confirmed choices. Show preview and provide **Copy to clipboard** and **Download .txt** (no login). Content:
1. Personal tone preferences and scope (work emails; applies to this context, can be changed).
2. A short 3-stage workflow: **Improve the substance → Decide → Polish the writing.**
3. A practical pre-send checklist: recipient action; facts vs. unknowns; commitments within control; relevant context; natural voice and appropriate length.
4. A pasteable instruction for ChatGPT/Claude/Copilot, not vendor-specific commands. It explains why and when a human decision is necessary and includes the style audit.
5. One concrete before/after edit from this scenario and a one-line lesson, e.g. “Mark a review draft as provisional; a status checkpoint is not a promised delivery.”
6. Optional transfer test **“Try it on another situation”** (no signup). Same pattern, novel situation (customer follow-up, cross-team handoff, request for help). Reuse explicit tone preferences, ask a new decision, show result and one short check (“What still needed your judgment?”). No mandatory typing. It is not the same scenario with names swapped.

No claiming export was retained on a server; download/copy happens on device. Resume only in tab/session if implemented. “Start over” clears exercise state.

## 5. Worked example: launch round

**Illustrative case (General / Operations)**  
Manager: “Can we close this today? I need to update the team.”  
Source: draft is ready; two Finance figures are not confirmed; user can send a review copy today if useful; can give a status checkpoint by 10 AM tomorrow. Finance's confirmation time is unknown.

Illustrative AI-style draft:
> Hi,
>
> Thank you for asking such an insightful question. This isn't just about closing a task — it's about ensuring alignment, accuracy, and impact.
>
> I've made pivotal progress on the draft, and I want to underscore three key points:
> - **Progress:** The draft is ready.
> - **Alignment:** I'm working to finalise the remaining financial inputs.
> - **Delivery:** I'll ensure we deliver the final version tomorrow morning.
>
> Ultimately, this is a testament to our commitment to excellence. Looking forward to driving this across the finish line!

Audit examples:
- “I'll ensure we deliver … tomorrow morning” is an unsupported commitment. You control a checkpoint, not Finance's confirmation.
- “such an insightful question” is unnecessary praise in a routine status update.
- “isn't just about …” and “alignment, accuracy, and impact” dramatize a simple request.
- Bullet list and bold labels repeat one short update. Lists would be useful if independently actionable items existed.
- “pivotal”, “underscore”, “testament” and grand conclusion add words without helping the manager act.

**AI insight:** “The draft could unblock your manager's review today, provided it is clearly marked as provisional. If they need final figures to forward, wait and give a reliable checkpoint.”

**Decision A: review copy is useful.**
> The draft is ready. I can send it today for review with two Finance figures marked pending. I'll update you by 10 AM tomorrow.

**Decision B: final figures only.**
> The draft is ready, but two Finance figures are still unconfirmed. I'll hold off on sharing the final version and update you by 10 AM tomorrow.

**Decision C: uncertain recipient need.**
> The draft is ready; two Finance figures are still pending. I can send a review copy today if that helps, or update you by 10 AM tomorrow on the final version.

The human selects the strategy; AI finds and expresses a way to help. All branches preserve uncertainty. This is a teaching scenario, not a request to send an email.

## 6. The eight-pattern audit framework

Use the taxonomy below as teaching labels, not a forensic detector. Many human writers use these forms. Flag only cases where context makes them undesirable; flag zero if none apply. Do not manufacture all eight patterns in every example.

| ID / meme theme | What to look for | Better principle |
|---|---|---|
| antithesis | Gratuitous “not X, but Y”/dramatic contrast | Say the intended thing directly unless contrast clarifies |
| glazing | Disproportionate praise, agreement or compliments | Calibrate warmth to relationship and context |
| inflated_vocabulary | Delve, tapestry, testament, realm, pivotal, underscore, etc. used as ornament | Prefer precise everyday words; keep necessary terms |
| em_dash_overuse | Repeated dramatic pauses or long chained clauses | Use punctuation for clarity; one legitimate dash is fine |
| forced_structure | Triads, repetitive bold labels or bullet lists without substance | Structure only when it aids scanning/action |
| grand_conclusion | Inspirational or redundant wrap-up | Stop after useful information and real next step |
| apology_spiral | Excessive apology before correcting a small mistake | Own the error and state correction; sincere apology when warranted |
| ai_disclaimer | Unnecessary “as an AI” in a human sender's email | Write from the sender's perspective, avoid pretend expertise |

Substantive issues outrank style: unsupported claim; missing recipient need/next step; ambiguity; overpromise; omission of critical fact; irrelevant detail; conflicting statement. A polite formality or empathy may be useful, especially in customer support or a genuine apology. Never apply a blanket ban on lists, kindness, or punctuation.

## 7. Personalization: expected output

Example playbook (Direct + review-copy branch):
---
**My AI writing playbook — work emails**
- Tone: direct and professional; use short paragraphs, lists only where genuinely helpful.
- Start with the recipient's need and the facts. Ask AI for one useful option beyond my initial plan.
- Ask me only about decisions that change the result or commitments. Never turn missing information into certainty.
- Keep the actual answer and next action. Remove gratuitous not-X-but-Y contrasts, overpraise, inflated words, overused em dashes, forced lists/triads, grand finales, overlong apologies and AI disclaimers.
- Read it aloud; would I say it? Is it accurate? Can I deliver the promise?

**Paste this into my usual AI tool when writing a reply:**
“First, use my source facts and the incoming message to identify the recipient's need. Suggest one improvement or overlooked alternative. Ask a short clarifying question only if my choice changes the outcome, and wait for my decision before drafting when needed. Draft in direct, professional language. Preserve important facts and uncertainty. Do not invent deadlines, completed actions, or commitments. Audit for unnecessary contrasts, flattery, ornamental vocabulary, excessive dramatic punctuation, forced lists and empty conclusions, excessive apologies, and AI disclaimers; revise only where they hurt clarity. Give me the reply and flag any remaining assumption separately. Do not send anything.”

**Example lesson:** An optional review copy can unblock progress; it must be marked provisional until the figures are confirmed.
---

For Warm or Formal, change the descriptive preferences and examples while preserving epistemic/commitment rules. Do not claim to know the user's voice perfectly after one round. Tell them these are initial, editable rules to refine with real use.

## 8. Content distribution and pilot

Direct entry from personal profile/Untutorial collaborator Reels via the link. Do not add auto-posting, comment automation or social login. First Reel hook: recognizable overlong manager update; next beat asks whether a review copy should be sent; call to action invites a role-relevant test and playbook. Content should not merely mock AI.

Private pilot first: 3–5 willing working professionals, ideally different roles. No outreach performed by product. Ask them to use test unaided, observe completion, then ask:
- What did AI add that was useful?
- What decision was yours?
- What rule will you keep for the next email?
- Will you try a second example or use the playbook?
No testimonials or participant material posted without permission. Do not present tiny pilot numbers as market validation.

## 9. Metrics and success criteria

Instrument aggregate funnel without recording email contents or personal information. Define one first-round session as anonymous local exercise ID.
- Discoverability: tagged landing visits (campaign links), start rate = started/landing sessions.
- Activation: baseline displayed and meaningful choice submitted.
- Completion: result shown / started, playbook viewed / started.
- Takeaway use: copy or download / completed.
- Transfer: second round started and completed / completed.
- Time from start to result (median + rough ranges, not precise tracking of people).
- Model reliability: successful live scenarios and rewrites / requests; fallback rate; latency buckets; invalid output and unsupported-commitment report categories.
- Optional one-tap “Useful?” and structured reason. No free-text feedback in initial release.

Hypotheses for a small private pilot (not guarantees): At least 4 of 5 reach result unaided within five minutes, at least 3 of 5 can name AI contribution + human decision, at least 3 of 5 copy/download or say when they would use the playbook. With fewer than five, report raw counts, not pass-rate conclusions. If completion weak, remove friction first; if take-home use weak, improve playbook; if substantive understanding weak, improve scenario/decision and feedback. Set public conversion targets only after real traffic; prioritize result and playbook value above views.

## 10. Functional acceptance and release gate

- F1: General default starts without text input; at least five role variants are meaningful, including nontechnical roles.
- F2: Arrival to result completes on mobile with no mandatory paragraph writing or manual highlighting. Back/restart behaves correctly.
- F3: Scenario, baseline draft, audit and options remain consistent with source facts. Baseline is clearly illustrative.
- F4: Distinct decisions produce distinct useful outputs; uncertainty and checkpoints preserved. “Not sure” supported.
- F5: All eight taxonomy labels supported by teaching examples and automated checks. Audit flags only real instances, with exact excerpts and brief explanations. Improved output still meets recipient need.
- F6: Personal tone selection is reflected in output and playbook; no generalizations unsupported by selections.
- F7: Copy/download yields complete, readable plain text, including safe reusable instruction. Transfer case is meaningfully different.
- F8: Model timeout, invalid JSON, lost network and rate limit have usable labeled sample fallbacks, recoverable errors and preserved selections. No blank page or concealed mock generation.
- F9: No login, no inbox access, no external sends, no personal text in analytics, no client-visible secret. All examples synthetic.
- F10: Private preview is tested on mobile and desktop; owner approves launch, personal API budget and public exposure before production deploy. Preserve existing site and course routes.

## 11. After MVP (only after evidence)

Add other professional skills in separate interactive episodes (status update, client communication, decision memo, research judgment, data interpretation). Reuse scenario/decision/audit/playbook primitives. Optional real-email mode would require separate privacy and retention review. Do not add accounts, paid courses, broader website redesign or a content platform now.

## Decision log and context

- Dec 24–25: Rachitha parked the breastfeeding-app story and prioritized Untutorial launch. She wanted a credible, cross-role manager update; named eight common AI writing memes; rejected manual editing as a drop-off risk and emphasized AI improving the person's own ability with human judgment. The reusable playbook, automatic audit and role-driven fictional scenarios follow those decisions.
- Previous internal worksheet, “Untutorial-The-Reply-Test.pdf” (Dec 19), used a scheduling email and required manual edits. This specification supersedes that interaction while retaining the learn-by-doing and teach-your-AI principles.
- Target user time and pilot thresholds, role list, endpoint shapes, deployment mode and design details are implementation proposals, not verified audience behavior. Confirm the repository and provider configuration before release.
