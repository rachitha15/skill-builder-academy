import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import type { Analytics } from "@/features/reply-test/analytics";
import { createAnalytics } from "@/features/reply-test/analytics";
import type { Combination, DraftPair, Preference } from "@/features/reply-test/core";
import { AS_IS_TEXT, COMBINATIONS, LAPTOPS, PREFERENCES, PREFERENCE_TEXT, REPORT, buildCard } from "@/features/reply-test/core";
import type { LiveDrafts } from "@/features/reply-test/live-drafts";
import { LiveError } from "@/features/reply-test/live-drafts";
import { LoadBoundary } from "@/features/reply-test/LoadBoundary";
import { ReplyTest } from "@/features/reply-test/ReplyTest";
import { WITH, WITHOUT } from "./helpers";

const quiet = createAnalytics({ enabled: false, transport: () => undefined });
const mount = ({ live = null as LiveDrafts | null, analytics = quiet as Analytics } = {}) =>
  render(<MemoryRouter initialEntries={["/reply-test"]}><ReplyTest live={live} analytics={analytics} /></MemoryRouter>);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const text = () => document.body.textContent!;
const draft = (id = "draft") => screen.getByTestId(id).textContent;
const tap = (p: Preference) => click(PREFERENCE_TEXT[p].label);
const chosen = (c: Combination) => (c === "none" ? [] : (c.split("+") as Preference[]));
const toFeedback = () => click("Give your intern feedback");
const toPayoff = (...picks: Preference[]) => {
  toFeedback();
  if (picks.length) picks.forEach(tap);
  else click(AS_IS_TEXT.label);
  click("Give it a new email");
};
const toCard = (...picks: Preference[]) => { toPayoff(...picks); click("Get my instructions"); };
/** The card as someone selecting it by hand would copy it. */
const card = () => [...screen.getByTestId("card").children].map((line) => line.textContent).join("\n");

beforeEach(() => {
  sessionStorage.clear();
  window.scrollTo = vi.fn() as never;
  // The course pages animate on scroll; jsdom has no IntersectionObserver.
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the exercise", () => {
  it("opens on the intern, the facts and the draft, with nothing to type unless you open the invitation to join", () => {
    mount();
    expect(heading()).toBe("Meet your AI intern");
    expect(text()).toContain("Train your AI intern in 60 seconds");
    expect(text()).toContain(REPORT.recipient);
    for (const fact of REPORT.facts) expect(text()).toContain(fact);
    expect(draft()).toBe(REPORT.drafts.none);
    expect(text()).toMatch(/written in advance\. No live AI/);
    expect(screen.getByRole("img").getAttribute("alt")).toMatch(/orange robot.*proudly/);
    expect(document.querySelectorAll("input, textarea, select").length).toBe(document.querySelectorAll("details:not([open]) input").length);
  });

  it.each(COMBINATIONS.filter((c) => c !== "none"))("%s: rewrites the first email, applies the same feedback to the second, and saves it", (c) => {
    mount();
    toFeedback();
    expect(heading()).toBe("What would you change before sending this?");
    // Reverse order: how someone taps must not matter.
    [...chosen(c)].reverse().forEach(tap);
    expect(draft()).toBe(REPORT.drafts[c]);
    expect(document.querySelectorAll("[data-testid=draft] mark").length > 0).toBe(c !== "short");
    for (const p of PREFERENCES) expect(button(PREFERENCE_TEXT[p].label).getAttribute("aria-pressed")).toBe(String(chosen(c).includes(p)));
    click("Give it a new email");
    expect(heading()).toBe("Your intern remembered");
    expect(text()).toMatch(/I remembered your feedback and applied it to this new task/);
    for (const fact of LAPTOPS.facts) expect(text()).toContain(fact);
    expect(draft("draft-with")).toBe(LAPTOPS.drafts[c]);
    expect(draft("draft-without")).toBe(LAPTOPS.drafts.none);
    expect(within(screen.getByTestId("changes")).getAllByRole("listitem")).toHaveLength(chosen(c).length);
    click("With feedback");
    click("Get my instructions");
    expect(heading()).toBe("Take your intern with you");
    expect(card()).toBe(buildCard(chosen(c)));
  });

  it("stops at two, says why, and lets the learner swap", () => {
    mount();
    toFeedback();
    expect((button("Pick one to continue") as HTMLButtonElement).disabled).toBe(true);
    tap("status");
    tap("short");
    tap("plain");
    expect(screen.getAllByRole("status")[0].textContent).toMatch(/Two notes is my limit/);
    expect(draft()).toBe(REPORT.drafts["status+short"]);
    tap("short");
    tap("plain");
    expect(draft()).toBe(REPORT.drafts["status+plain"]);
    expect(screen.getAllByRole("status")[0].textContent).toMatch(/status first, everyday words/);
    tap("status");
    tap("plain");
    expect(draft()).toBe(REPORT.drafts.none);
    expect(button("Pick one to continue")).toBeTruthy();
  });

  it("respects someone who likes the draft, and still shows what an instruction does", () => {
    mount();
    toFeedback();
    tap("short");
    // "This version" would now mean the rewrite, so the button changes.
    expect(screen.queryByRole("button", { name: AS_IS_TEXT.label })).toBeNull();
    click("I prefer the first draft");
    expect(draft()).toBe(REPORT.drafts.none);
    expect(button(PREFERENCE_TEXT.short.label).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getAllByRole("status")[0].textContent).toMatch(/keep this style/);
    click("Give it a new email");
    // Nothing was changed, so nothing may claim that feedback was remembered.
    expect(heading()).toBe("What one instruction can do");
    expect(text()).not.toMatch(/remembered/i);
    expect([draft("draft-with"), draft("draft-without")]).toEqual([LAPTOPS.drafts.status, LAPTOPS.drafts.none]);
    click("Usual style");
    click("Get my instructions");
    expect(card()).toBe(buildCard([]));
    click("Back");
    click("Back");
    click(AS_IS_TEXT.label);
    click(AS_IS_TEXT.label);
    click("Give it a new email");
    click("Status first");
    expect(text()).toMatch(/add that instruction to your card/);
    click("Get my instructions");
    expect(card()).toBe(buildCard(["status"], true));
    expect(card()).toContain(AS_IS_TEXT.instruction);
  });

  it("shows the word count it replaces, and marks nothing when words were only cut", () => {
    mount();
    toFeedback();
    tap("short");
    expect(text()).toMatch(/39 words, was 77/);
    expect(document.querySelector("mark")).toBeNull();
    expect(text()).toMatch(/The padding is gone\. The facts are the same/);
    tap("status");
    expect(document.querySelectorAll("[data-testid=draft] mark").length).toBeGreaterThan(0);
  });

  it("someone who finished and follows a link back starts again; a refresh doesn't", () => {
    mount();
    toCard("short");
    cleanup();
    const at = (path: string, state?: object) => render(<MemoryRouter initialEntries={[{ pathname: path, state }]}><Link to="/reply-test">go</Link><Routes><Route path="/" element={null} /><Route path="/reply-test" element={<ReplyTest live={null} analytics={quiet} />} /></Routes></MemoryRouter>);
    at("/reply-test", { replyTest: 3 });
    expect(heading()).toBe("Take your intern with you");
    cleanup();
    at("/");
    fireEvent.click(screen.getByText("go"));
    expect(heading()).toBe("Meet your AI intern");
  });

  it("accepts either vote, a change of mind, or none", () => {
    mount();
    toPayoff("plain");
    click("With feedback");
    click("Without it");
    expect([button("With feedback"), button("Without it")].map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(text()).toMatch(/both work/);
    expect(text()).not.toMatch(/correct|wrong|right answer/i);
    click("Get my instructions");
    expect(card()).toBe(buildCard(["plain"]));
    cleanup();
    sessionStorage.clear();
    mount();
    toCard("plain");
    expect(heading()).toBe("Take your intern with you");
  });

  it("never says the AI itself was trained, and says where the effect comes from", () => {
    mount();
    toPayoff("formal");
    expect(text()).toMatch(/AI itself doesn’t change\. Your feedback is saved as written instructions/);
    expect(text()).toMatch(/Both drafts are examples we wrote in advance\. No live AI/);
    expect(text()).not.toMatch(/fine-tun|learned your|retrain/i);
  });

  it("copies the card, and explains where to save it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    mount();
    toCard("status", "formal");
    await act(async () => click("Copy my instructions"));
    expect(writeText).toHaveBeenCalledWith(buildCard(["status", "formal"]));
    expect(button("Copied")).toBeTruthy();
    expect(text()).toMatch(new RegExp(`Free accounts can save 1,500 characters\\. This card has ${buildCard(["status", "formal"]).length.toLocaleString("en-US")}`));
    const hosts = screen.getAllByRole("link").map((a) => a.getAttribute("href")!).filter((h) => h.startsWith("http")).map((h) => new URL(h).host);
    expect(new Set(hosts)).toEqual(new Set(["help.openai.com", "support.claude.com"]));
    expect(text()).toMatch(/Untutorial never connects to your mailbox/);
    expect(text()).toMatch(/Read every draft before you send it/);
  });

  it("comes back after a refresh, and starts over cleanly", () => {
    mount();
    toPayoff("status", "short");
    cleanup();
    mount();
    expect([heading(), draft("draft-with")]).toEqual(["Your intern remembered", LAPTOPS.drafts["status+short"]]);
    click("Start over");
    expect(heading()).toBe("Meet your AI intern");
    toFeedback();
    expect(draft()).toBe(REPORT.drafts.none);
  });

  it("gives people who prefer less motion a still robot", () => {
    mount();
    const source = document.querySelector("picture source")!;
    expect(source.getAttribute("media")).toBe("(prefers-reduced-motion: reduce)");
    expect(source.getAttribute("srcset")).toMatch(/still/);
    expect(document.querySelector("video, audio")).toBeNull();
  });
});

describe("the optional live comparison", () => {
  const LIVE = /AI write both/;
  const fake = (write: LiveDrafts["write"]) => ({ provider: "groq" as const, write: vi.fn(write) });

  it("is absent when no provider is set up", () => {
    mount();
    toPayoff("short");
    expect(screen.queryByRole("button", { name: LIVE })).toBeNull();
  });
  it("sends nothing until pressed, then shows both new drafts and who wrote them", async () => {
    const live = fake(async () => ({ without: WITHOUT, with: WITH }));
    mount({ live });
    toPayoff("plain", "status");
    expect(text()).toMatch(/made-up situation and your choices to Groq\. Nothing else/);
    expect(live.write).not.toHaveBeenCalled();
    await act(async () => click(LIVE));
    expect(live.write).toHaveBeenCalledTimes(1);
    expect(live.write.mock.calls[0][0]).toEqual(["status", "plain"]);
    expect([draft("draft-with"), draft("draft-without")]).toEqual([WITH, WITHOUT]);
    expect(text()).toMatch(/just written by Groq’s AI model\. Only the instructions differed/);
    // Claims about the written examples don't apply to a model's wording.
    expect(screen.queryByTestId("changes")).toBeNull();
    expect(text()).not.toMatch(/No live AI/);
  });
  it.each([["busy", /reached its limit/], ["unavailable", /didn’t give a usable answer/]] as const)("%s: says so, and the written examples and the way on stay", async (reason, message) => {
    mount({ live: fake(async () => { throw new LiveError(reason); }) });
    toPayoff("short");
    await act(async () => click(LIVE));
    expect(screen.getByTestId("live-status").textContent).toMatch(message);
    expect(draft("draft-with")).toBe(LAPTOPS.drafts.short);
    expect(text()).toMatch(/No live AI/);
    click("With feedback");
    click("Get my instructions");
    expect(card()).toBe(buildCard(["short"]));
  });
  it("sends once however often it's pressed, never blocks the way on, and is cancelled by leaving", async () => {
    let finish: (d: DraftPair) => void = () => undefined;
    const live = fake(() => new Promise((resolve) => { finish = resolve; }));
    mount({ live });
    toPayoff("short");
    click(LIVE);
    fireEvent.click(button("Writing…"));
    expect(live.write).toHaveBeenCalledTimes(1);
    click("Get my instructions");
    expect(heading()).toBe("Take your intern with you");
    expect(live.write.mock.calls[0][2].aborted).toBe(true);
    await act(async () => finish({ without: WITHOUT, with: WITH }));
    expect(card()).toBe(buildCard(["short"]));
  });
});

describe("a failed download", () => {
  it("offers a reload instead of a blank page", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Broken = () => { throw new TypeError("Failed to fetch dynamically imported module"); };
    render(<LoadBoundary><Broken /></LoadBoundary>);
    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe("events", () => {
  it("reports the whole funnel with fixed labels, each view once", async () => {
    const transport = vi.fn();
    mount({ analytics: createAnalytics({ enabled: true, transport }) });
    toFeedback();
    tap("status");
    tap("short");
    tap("plain");
    click("Give it a new email");
    click("Back");
    await waitFor(() => expect(heading()).toMatch(/What would you change/));
    click("Give it a new email");
    click("With feedback");
    click("With feedback");
    click("Get my instructions");
    const writeText = vi.fn().mockRejectedValueOnce(new Error("blocked")).mockResolvedValue(undefined);
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    await act(async () => click("Copy my instructions"));
    expect(transport.mock.calls.at(-1)![0], "a blocked copy isn't counted").toBe("preference_vote");
    await act(async () => click("Copy my instructions"));
    await act(async () => click("Somewhat"));
    expect(transport.mock.calls.map(([name]) => name)).toEqual(["start", "feedback_selected", "first_rewrite_seen", "feedback_selected", "transfer_seen", "preference_vote", "instructions_copied", "usefulness_rated"]);
    expect(transport.mock.calls.find(([name]) => name === "preference_vote")![1]).toEqual({ schemaVersion: 3, vote: "with", choices: "status+short" });
    expect(JSON.stringify(transport.mock.calls)).not.toMatch(/Maya|Daniel|Finance|laptop/);
  });
  it("says that taps are counted, only when they are", () => {
    mount({ analytics: createAnalytics({ enabled: true, transport: vi.fn() }) });
    expect(text()).toMatch(/We count visits and taps to improve this, without cookies/);
  });
  it("asks if it was useful after the card, whether or not steps are counted, because the answer is saved", () => {
    mount();
    expect(text()).not.toMatch(/We count/);
    toCard("plain");
    expect(text().indexOf("Read every draft before you send it")).toBeLessThan(text().indexOf("Was this challenge useful?"));
    expect(text().indexOf("Join my 90-day challenge")).toBeLessThan(text().indexOf("Was this challenge useful?"));
  });
});

describe("routing in the full app", () => {
  it.each([["/reply-test", /Meet your AI intern/], ["/", /Stop watching/], ["/course/skills", /Build Your First Claude Skill/], ["/course/lenny", /Build a PM Playbook/], ["/survey", /AI at Work/]])("%s renders", async (path, expected) => {
    window.history.pushState({}, "", path);
    render(<App />);
    await waitFor(() => expect(screen.getAllByRole("heading")[0].textContent).toMatch(expected), { timeout: 10_000 });
    expect(window.location.pathname).toBe(path);
  });
});
