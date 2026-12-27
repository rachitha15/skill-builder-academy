// Checks a live draft of the second email against its facts. Used by the server and
// again by the browser, so nothing unchecked reaches the screen. It is deliberately
// strict: a good draft refused only means the learner sees the written example.
import { LIMITS } from "./contract.ts";

export type Checked = { ok: true; value: string } | { ok: false; issues: string[] };

const NUMBER_WORDS = /\b(?:three|four|five|six|seven|nine|ten|eleven|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|dozens?|hundreds?|couple|several|half|first|second|third)\b/i;
const OTHER_TIMES =
  /\b(?:tuesday|wednesday|friday|saturday|sunday|tomorrow|tonight|yesterday|next|weeks?|weekend|months?|hours?|minutes?|noon|midday|midnight|morning|evening|asap|immediately|earlier|soon|shortly|january|february|march|april|may \d|june|july|august|september|october|november|december)\b/i;
/** Reasons, threats, deals and actions the facts don't mention. */
const INVENTED =
  /\b(?:because of|due to|delay(?:ed|s)?|mistake|error|shipping|courier|warehouse|stock|supply|refund\w*|discount\w*|cancel\w*|penalt\w*|contracts?|invoices?|payments?|replace\w*|called|spoke|phoned|promised|agreed|guarantee\w*|damaged|faulty|wrong|legal|escalat\w*|manager|team(?:s|’s|'s)? (?:has|have|is|are|will))\b/i;
/** The writer offering or committing to something. */
const COMMITS = /\b(?:I|we)(?:[’']ll| will| can| shall| plan to| intend to| am going to| are going to)\b(?! (?:be )?(?:need|grateful|appreciate))/i;
const PLACEHOLDER = /\[[^\]]*\]|https?:|www\.|[*_#`{}<>]/;

export function checkDraft(raw: unknown): Checked {
  if (typeof raw !== "string") return { ok: false, issues: ["shape"] };
  const text = raw.replace(/\r\n/g, "\n").replace(/[‘’]/g, "’").trim();
  const issues: string[] = [];
  // "3:00 p.m." has full stops that would otherwise look like the ends of sentences.
  const plain = text.replace(/\b3(?::00)?\s*(?:PM\b|p\.m\.)/gi, "THREEPM");
  const need = (issue: string, pattern: RegExp) => { if (!pattern.test(plain)) issues.push(issue); };
  const refuse = (issue: string, pattern: RegExp) => { if (pattern.test(plain)) issues.push(issue); };

  if (text.length < 80 || text.length > LIMITS.draft) issues.push("length");
  refuse("markup", PLACEHOLDER);
  need("missing_recipient", /\bDaniel\b/);
  need("missing_ordered", /\b(?:20|twenty)\b/i);
  need("missing_arrived", /\b(?:12|twelve)\b/i);
  need("missing_rest", /\b(?:8|eight)\b/i);
  need("missing_start", /\bstart\w*[^.?!]*\bMonday\b|\bMonday\b[^.?!]*\bstart/i);
  need("missing_deadline", /THREEPM[^.?!]*\bThursday\b|\bThursday\b[^.?!]*THREEPM/i);
  need("missing_request", /\b(?:confirm|tell|let (?:me|us) know|send|share|provide|give)\b[^.?!]*\b(?:dates?|when)\b/i);
  if ((plain.match(/\d+/g) ?? []).some((n) => !["20", "12", "8"].includes(n)) || NUMBER_WORDS.test(plain)) issues.push("new_number");
  refuse("new_time", OTHER_TIMES);
  refuse("invented", INVENTED);
  refuse("commitment", COMMITS);
  // Two days are used for two different things. Swapping them would still match above.
  for (const sentence of plain.split(/[.?!\n]+/)) if (/\bMonday\b/i.test(sentence) && !/\bstart/i.test(sentence)) issues.push("wrong_day");
  return issues.length ? { ok: false, issues: [...new Set(issues)] } : { ok: true, value: text };
}
