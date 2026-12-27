// Checks a live draft of the second email against its facts. Used by the server and
// again by the browser, so nothing unchecked reaches the screen. It is deliberately
// strict: a good draft refused only means the learner sees the written example.
import { LIMITS } from "./contract.ts";

export type Checked = { ok: true; value: string } | { ok: false; issues: string[] };

const NUMBER_WORDS = /\b(?:two|three|four|five|six|seven|nine|ten|eleven|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|dozens?|hundreds?|couple|several|half|first|second|third)\b/i;
const OTHER_TIMES =
  /\b(?:tuesday|wednesday|friday|saturday|sunday|tomorrow|tonight|yesterday|next|weeks?|weekend|months?|hours?|minutes?|noon|midday|midnight|morning|evening|asap|immediately|earlier|soon|shortly|january|february|march|april|may \d|june|july|august|september|october|november|december)\b/i;
/** Reasons, threats, deals and actions the facts don't mention. */
const INVENTED =
  /\b(?:because of|due to|delay(?:ed|s)?|mistake|error|shipping|courier|warehouse|stock|supply|refund\w*|paid|(?:another|other|different) supplier|discount\w*|cancel\w*|penalt\w*|contracts?|invoices?|payments?|replace\w*|called|spoke|phoned|promised|agreed|guarantee\w*|damaged|faulty|wrong|legal|escalat\w*|manager|team(?:s|’s|'s)? (?:has|have|is|are|will))\b/i;
/** The right numbers in the wrong places: 20 ordered, 12 arrived, 8 still to come. */
const LINK = "(?:(?:of|the|our|20|twenty|laptops|units|we|ordered|have|has|were|only|just) )*";
const SWAPPED = [
  new RegExp(`\\b(?:8|eight) ${LINK}(?:arrived|came|received|delivered)\\b`, "i"),
  /\b(?:received|got|delivered) (?:only |just )?(?:8|eight|20|twenty)\b/i,
  /\b(?:leaving|missing|remaining|waiting (?:for|on)) (?:the )?(?:other )?(?:12|twelve)\b|\b(?:12|twelve) (?:are |is |still |laptops )*(?:outstanding|missing|remaining|left|to come)\b/i,
  /\bordered (?:only |just )?(?:8|eight|12|twelve)\b|\b(?:8|eight|12|twelve) laptops (?:that )?we ordered\b/i,
  /\b(?:all )?(?:20|twenty) (?:laptops )?(?:have |has )?(?:arrived|came)\b|\ball (?:20|twenty)\b/i,
  /\b\d+ new (?:hires|starters|joiners)\b|\b(?:not|n’t) start\b/i,
];
/** Thursday is when the answer is due, not the laptops. */
const DELIVER_BY_THURSDAY = /\b(?:deliver|arrives?|reach(?:es)?|send (?:us )?the (?:other|remaining|rest|last|missing)|(?:need|have|get|want) the (?:other|remaining|rest|last|missing))\b[^.?!,]*\bby (?:THREEPM|Thursday)/i;
/** The writer offering or committing to something. */
const COMMITS = /\b(?:I|we)(?:[’']ll| will| can| shall| plan to| intend to| am going to| are going to)\b(?! (?:be )?(?:need|grateful|appreciate))/i;
const PLACEHOLDER = /\[[^\]]*\]|https?:|www\.|[*_#`{}<>]/;

export function checkDraft(raw: unknown): Checked {
  if (typeof raw !== "string") return { ok: false, issues: ["shape"] };
  const text = raw.replace(/\r\n/g, "\n").replace(/['‘’]/g, "’").trim();
  const issues: string[] = [];
  // "3:00 p.m." has full stops that would otherwise look like the ends of sentences.
  const plain = text.replace(/\b3(?::00)?\s*(?:PM\b|p\.m\.)/gi, "THREEPM").replace(/\bas soon as possible\b|\bearlier (?=today\b)|\bso (?:that )?(?:we|I) can\b/gi, "");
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
  refuse("wrong_deadline", DELIVER_BY_THURSDAY);
  need("missing_request", /\b(?:confirm|tell|let (?:me|us) know|send|share|provide|give|need)\b[^.?!]*\b(?:dates?|when)\b|\bwhen (?:will|can|are|is)\b|\bwhat is the delivery date\b/i);
  // "12 of the 20 laptops arrived" is right, but contains "20 laptops arrived".
  const counted = plain.replace(/\b(?:12|twelve) of (?:the |our )?(?:20|twenty)\b/gi, "12");
  if (SWAPPED.some((pattern) => pattern.test(plain) && pattern.test(counted))) issues.push("wrong_number");
  if ((plain.match(/\d+/g) ?? []).some((n) => !["20", "12", "8"].includes(n)) || NUMBER_WORDS.test(plain)) issues.push("new_number");
  refuse("new_time", OTHER_TIMES);
  refuse("invented", INVENTED);
  refuse("commitment", COMMITS);
  // Two days are used for two different things. Swapping them would still match above.
  for (const sentence of plain.split(/[.?!\n]+/)) if (/\bMonday\b/i.test(sentence) && !/\bstart/i.test(sentence)) issues.push("wrong_day");
  return issues.length ? { ok: false, issues: [...new Set(issues)] } : { ok: true, value: text };
}
