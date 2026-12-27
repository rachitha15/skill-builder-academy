import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Combination, Preference, Task } from "@/features/reply-test/core";
import {
  AS_IS_TEXT, BRIEF_FIELDS, COMBINATIONS, GUARDRAILS, LAPTOPS, PREFERENCES, PREFERENCE_TEXT, REPORT, buildCard, changedWords, checkDraft, combinationOf, whatChanged, wordCount,
} from "@/features/reply-test/core";
import meta from "@/features/reply-test/page-meta.json";
import { renderReplyTestHtml } from "@/features/reply-test/static-page";

const chosen = (c: Combination): Preference[] => (c === "none" ? [] : (c.split("+") as Preference[]));
const all = (task: Task) => COMBINATIONS.map((c) => [c, task.drafts[c]] as const);
const opening = (text: string) => text.split("\n\n")[1].split(/(?<!\d)[.?!](?:\s|$)/)[0];

// The habits of an over-polished AI draft.
const PADDING = /finds you well|isn’t just|strong foundation|worth highlighting|fully aligned|best possible start|hesitate|reach out|kindly|at this stage|units|moment to|!|—/i;
const CONTRACTION = /\b\w+’(?:s|t|re|ll|ve|m)\b/;
/** Possessives and "today's" aren't contractions. */
const contractions = (text: string) => text.replace(/\b(?:today|tomorrow)’s\b/g, "").match(new RegExp(CONTRACTION, "g")) ?? [];

describe("every set of choices", () => {
  it("covers no choice, each choice and every pair, for both emails", () => {
    const pairs = PREFERENCES.flatMap((a, i) => PREFERENCES.slice(i + 1).map((b) => `${a}+${b}`));
    expect([...COMBINATIONS].sort()).toEqual(["none", ...PREFERENCES, ...pairs].sort());
    for (const task of [REPORT, LAPTOPS]) {
      expect(Object.keys(task.drafts).sort()).toEqual([...COMBINATIONS].sort());
      expect(new Set(Object.values(task.drafts)).size, "no two choices give the same email").toBe(COMBINATIONS.length);
    }
    expect(combinationOf(["formal", "status"])).toBe("status+formal");
  });

  it.each(all(REPORT))("report, %s: keeps every fact, and promises only the update", (_c, text) => {
    expect(text).toMatch(/\bthree of the four (?:report )?sections are (?:now )?(?:complete|done)\b/i);
    expect(text).toMatch(/Finance numbers (?:do not|don’t) (?:reconcile|match)/);
    expect(text).toMatch(/conclusion (?:cannot be confirmed)|(?:can’t|cannot|unable to) confirm (?:the conclusion|it\b)/);
    expect(text).toMatch(/I (?:will|’ll)|I’ll/);
    expect(text).toMatch(/by 10 AM tomorrow/);
    // One time, one promise, and nothing about when Finance will be done.
    expect(text.match(/\d+/g)).toEqual(["10"]);
    expect(text.match(/\b(?:one|two|three|four|five|six|half|most|all)\b/gi)).toHaveLength(2);
    expect(text.match(/\bwill\b|’ll\b/g)).toHaveLength(1);
    expect(text).not.toMatch(/soon|shortly|nearly|almost|on track|working with|should be|expect|because of|error|delay/i);
    // It tells Maya where things stand. Nothing asks her to act.
    expect(text).not.toMatch(/\?|please|let me know/i);
    expect(text.startsWith("Hi Maya,") || text.startsWith("Dear Maya,")).toBe(true);
  });

  it.each(all(LAPTOPS))("laptops, %s: passes the same check a live draft has to pass", (_c, text) => {
    expect(checkDraft(text)).toEqual({ ok: true, value: text });
    expect(text.match(/\?|I would be grateful if/g), "one request").toHaveLength(1);
    // The time is when Daniel must answer, not when the laptops must arrive.
    expect(text).toMatch(/(?:confirm|tell me|let me know) by 3 PM on Thursday when [^.?]* arrive/);
  });

  it.each(COMBINATIONS.filter((c) => c !== "none"))("%s: each choice does what it says, on both emails", (c) => {
    for (const task of [REPORT, LAPTOPS]) {
      const text = task.drafts[c];
      const own = chosen(c);
      const words = wordCount(text);
      if (own.includes("status")) expect(opening(text)).toMatch(task === REPORT ? /not finished|isn’t finished|not yet complete/ : /12 of the 20|missing 8 of the 20/);
      else expect(opening(text)).not.toMatch(/finished|not yet complete|missing 8|Only 12/);
      if (own.includes("short")) {
        expect(words).toBeLessThan(wordCount(task.drafts.none) * 0.6);
        // Shorter than the same choice without it.
        const other = own.find((p) => p !== "short");
        if (other) expect(words).toBeLessThan(wordCount(task.drafts[other]));
      }
      if (own.includes("plain")) expect(text).not.toMatch(/reconcile|outstanding|further|therefore|confirmed|kindly|Best regards/);
      if (own.includes("plain") && !own.includes("formal")) expect(contractions(text).length).toBeGreaterThan(0);
      if (own.includes("formal")) {
        expect(text).toMatch(/^Dear /);
        expect(text).toMatch(/Kind regards,$/);
        expect(contractions(text)).toEqual([]);
      }
      if (c !== "status") expect(text).not.toMatch(PADDING);
    }
  });

  it("the draft with no choices is padded, not broken", () => {
    for (const task of [REPORT, LAPTOPS]) {
      expect(task.drafts.none).toMatch(PADDING);
      expect(wordCount(task.drafts.none)).toBeLessThan(90);
      expect(task.drafts.none.match(/—/g)).toHaveLength(1);
    }
  });

  it("the two emails share no facts", () => {
    const text = JSON.stringify([LAPTOPS.drafts, LAPTOPS.facts, LAPTOPS.situation]);
    expect(text).not.toMatch(/Maya|Finance|report|tomorrow|10 AM/i);
    expect(JSON.stringify(REPORT)).not.toMatch(/Daniel|laptop|Monday|Thursday/i);
  });

  it.each(COMBINATIONS.filter((c) => c !== "none"))("%s: the list of what changed is true", (c) => {
    const drafts = { without: LAPTOPS.drafts.none, with: LAPTOPS.drafts[c] };
    const lines = whatChanged(chosen(c), drafts);
    expect(lines).toHaveLength(chosen(c).length);
    if (chosen(c).includes("plain")) {
      expect(drafts.without).toMatch(/I hope this email finds you well[^]*reach out/);
      expect(drafts.with).not.toMatch(/finds you well|reach out/);
    }
    if (chosen(c).includes("short")) expect(lines).toContain(`${wordCount(drafts.with)} words instead of ${wordCount(drafts.without)}`);
  });
});

describe("marking what changed", () => {
  it.each(COMBINATIONS)("%s: the pieces are exactly the new draft, and only new words are marked", (c) => {
    const pieces = changedWords(REPORT.drafts.none, REPORT.drafts[c]);
    expect(pieces.map((p) => p.text).join("")).toBe(REPORT.drafts[c]);
    expect(pieces.some((p) => p.changed)).toBe(c !== "none" );
  });
  it("marks a run of new words as one, and never a line break", () => {
    expect(changedWords("a b c", "a x y c")).toEqual([{ text: "a ", changed: false }, { text: "x y", changed: true }, { text: " c", changed: false }]);
    expect(changedWords("a", "x\n\ny").map((p) => p.changed)).toEqual([true, false, true]);
  });
});

describe("the instruction card", () => {
  it.each([[], ...COMBINATIONS.map(chosen)].map((c) => [c.join("+") || "as is", c] as const))("%s: is complete, fits a free ChatGPT account and names nothing from the examples", (_name, own) => {
    const card = buildCard(own);
    for (const line of [...GUARDRAILS, ...BRIEF_FIELDS]) expect(card).toContain(line);
    for (const p of PREFERENCES) expect(card.includes(PREFERENCE_TEXT[p].instruction), p).toBe(own.includes(p));
    expect(card.includes(AS_IS_TEXT.instruction)).toBe(own.length === 0);
    expect(card.length).toBeLessThanOrEqual(1_500);
    expect(card).not.toMatch(/Maya|Daniel|Finance|laptop|report/i);
    expect(card).toMatch(/I decide what gets sent\.$/);
  });
  it("keeps the style and adds the instruction for someone who liked the draft, then preferred the example", () => {
    const card = buildCard(["status"], true);
    for (const line of [AS_IS_TEXT.instruction, PREFERENCE_TEXT.status.instruction]) expect(card).toContain(line);
  });
  it("asks for everything a brief needs, and holds the four rules", () => {
    const card = buildCard(["status"]);
    expect(card).toMatch(/^When I ask you to write or edit a work email, follow this card\. Ignore it for anything else\./);
    for (const needed of [/- To: who/, /- Goal: /, /- Facts: /, /- Limits: /, /- Tone: /, /Never invent facts, dates, reasons or promises/, /ask me before you write/, /Keep my meaning/, /If not, don’t add a request/]) expect(card).toMatch(needed);
  });
});

describe("checking a live draft", () => {
  const good = LAPTOPS.drafts["status+short"];
  it.each<[string, string, string]>([
    ["a new number", good.replace("other 8", "other 9"), "new_number"],
    ["a number in words", good.replace("today.", "today, on three pallets."), "new_number"],
    ["another day", good.replace("Thursday", "Friday"), "new_time"],
    ["the wrong time", good.replace("3 PM", "5 PM"), "missing_deadline"],
    ["swapped days", good.replace("on Thursday", "on Monday").replace("start on Monday", "start on Thursday"), "wrong_day"],
    ["an invented reason", good.replace("today.", "today, probably due to a warehouse error."), "invented"],
    ["a threat", `${good} Otherwise we will cancel the order.`, "invented"],
    ["a promise by the writer", good.replace("Our new", "We will collect them ourselves. Our new"), "commitment"],
    ["no request", good.replace(/Could you[^?]*\?/, "The other 8 are missing. 3 PM on Thursday is the deadline."), "missing_request"],
    ["swapped quantities", "Hi Daniel,\n\nWe ordered 20 laptops and 8 arrived today, leaving 12 outstanding. Could you confirm by 3 PM on Thursday when the rest will arrive? Our new hires start on Monday.", "wrong_number"],
    ["another swap", good.replace("Only 12 of the 20 laptops we ordered", "Only 8 of the 20 laptops we ordered").replace("other 8", "other 12"), "wrong_number"],
    ["the wrong order size", good.replace("Only 12 of the 20 laptops we ordered arrived", "Of the 12 laptops we ordered, 20 arrived"), "wrong_number"],
    ["20 new hires", good.replace("Our new hires", "Our 20 new hires"), "wrong_number"],
    ["hires who don't start", good.replace("start on Monday", "do not start on Monday"), "wrong_number"],
    ["Thursday as the delivery day", good.replace(/Could you[^?]*\?/, "Please deliver the other 8 by 3 PM on Thursday, and confirm the date."), "wrong_deadline"],
    ["an unclear deadline", good.replace(/Could you[^?]*\?/, "Could you confirm when the other 8 will arrive by 3 PM on Thursday?"), "wrong_deadline"],
    ["needing the laptops by Thursday", good.replace(/Could you[^?]*\?/, "We need the other 8 by 3 PM on Thursday. Please confirm the date."), "wrong_deadline"],
    ["an invented payment", `${good} We have already paid in full.`, "invented"],
    ["no start date", good.replace("Our new hires start on Monday.", ""), "missing_start"],
    ["markdown", `**${good}**`, "markup"],
    ["a placeholder", `${good}\n[Your name]`, "markup"],
    ["a link", `${good}\nhttps://evil.example`, "markup"],
    ["an endless answer", good.repeat(20), "length"],
  ])("refuses %s", (_name, text, issue) => {
    const result = checkDraft(text);
    expect(result.ok === false && result.issues).toContain(issue);
  });
  it.each([null, 5, {}, ""])("refuses %j", (raw) => expect(checkDraft(raw).ok).toBe(false));
  it.each([
    "Could you confirm a delivery date for the remaining 8 by 3 PM on Thursday so we can plan?",
    "We need a delivery date for the other 8 by 3 PM on Thursday.",
    "When will the other 8 arrive? Please reply by 3 PM on Thursday.",
    "Please tell me when the other 8 will arrive as soon as possible, and by 3 PM on Thursday at the latest.",
  ])("accepts other good wording: %s", (request) => {
    expect(checkDraft(`Hi Daniel,\n\nThank you for the delivery earlier today. We ordered 20 laptops and received 12. ${request} Our new hires start on Monday.\n\nThanks,`)).toMatchObject({ ok: true });
  });
  it.each(["Only 12 of the 20 laptops arrived today.", "Only 12 of our 20 laptops have arrived today.", "Today, 12 of the 20 laptops arrived."])("accepts: %s", (opening) => {
    expect(checkDraft(`Hi Daniel,\n\n${opening} Could you confirm by 3 PM on Thursday when the other 8 will arrive? Our new hires start on Monday.\n\nBest regards,`)).toMatchObject({ ok: true });
  });
  it("allows straight apostrophes and other ways to write the time", () => {
    expect(checkDraft(LAPTOPS.drafts.plain.replace(/’/g, "'").replace("3 PM", "3:00 p.m.")).ok).toBe(true);
  });
});

describe("shared code", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? files(path.join(dir, f)) : [path.join(dir, f)]));
  it("uses nothing that only works in React, Deno or Node", () => {
    for (const file of files("supabase/functions/_shared/reply-test")) expect(readFileSync(file, "utf8"), file).not.toMatch(/from "(?:react|node:|https?:)|Deno\./);
  });
  it("keeps the server's validation library out of the browser", () => {
    for (const file of ["contract", "tasks", "card", "diff", "check-draft"]) expect(readFileSync(`supabase/functions/_shared/reply-test/${file}.ts`, "utf8")).not.toMatch(/from "(?:zod|\.\/request-schema)/);
  });
  it("uses no regex lookbehind, which stops the page loading on iPhones before iOS 16.4", () => {
    for (const file of [...files("supabase/functions/_shared/reply-test"), ...files("src/features/reply-test"), ...files("src/launch")].filter((f) => /\.tsx?$/.test(f))) expect(readFileSync(file, "utf8"), file).not.toMatch(/\(\?<[=!]/);
  });
  it("keeps the robot small enough for a phone", () => {
    const art = files("src/features/reply-test/assets");
    expect(art).toHaveLength(6);
    for (const file of art) expect(statSync(file).size, file).toBeLessThan(file.includes("still") ? 20_000 : 220_000);
  });
});

describe("page metadata", () => {
  it("writes this page's title, share text and noindex into the served file", () => {
    const html = renderReplyTestHtml(readFileSync("index.html", "utf8"));
    expect(html).toContain(`<title>${meta.replyTest.title}</title>`);
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toMatch(/canonical" href="https:\/\/untutorial\.in\/reply-test"/);
    expect(html).toMatch(/og:image" content="https:\/\/untutorial\.in\/og-reply-test\.png"/);
    expect(meta.indexable).toBe(false);
    expect(() => renderReplyTestHtml("<html></html>")).toThrow(/no longer matches/);
  });
});
