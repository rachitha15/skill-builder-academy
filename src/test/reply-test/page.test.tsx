import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import type { Analytics } from "@/features/reply-test/analytics";
import { createAnalytics } from "@/features/reply-test/analytics";
import { BRIEF_FIELDS, CHALLENGE, CHECKS, DEFAULT_CHECK_ID, GOALS, GOAL_IDS, PROMPT_CARD, STARTING_BRIEF, STYLE_PATTERNS, checkModelProfile, getCheck } from "@/features/reply-test/core";
import type { Situation, StyleProfile } from "@/features/reply-test/core";
import { LoadBoundary } from "@/features/reply-test/LoadBoundary";
import { ReplyTest } from "@/features/reply-test/ReplyTest";
import type { Stylist } from "@/features/reply-test/stylist";
import { StylistError } from "@/features/reply-test/stylist";
import { GOOD_OUTPUT, SAMPLE, styleInput } from "./helpers";

const quiet = createAnalytics({ enabled: false, transport: () => undefined });
const mount = ({ stylist = null as Stylist | null, analytics = quiet as Analytics } = {}) =>
  render(<MemoryRouter initialEntries={["/reply-test"]}><ReplyTest stylist={stylist} analytics={analytics} /></MemoryRouter>);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const text = () => document.body.textContent!;
const lineOf = (s: Situation, kind: string) => s.draft.lines.find((l) => l.kind === kind)!;
const tap = (line: string) => fireEvent.click(within(screen.getByTestId("draft")).getByRole("button", { name: new RegExp(line.slice(0, 25).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }));
const RISK = lineOf(CHALLENGE, "risk").text;
const toBrief = (answer: () => void = () => tap(RISK)) => { answer(); click("Fix the brief"); };
const toResult = (goal: keyof typeof GOALS = "decide") => { fireEvent.click(screen.getByLabelText(GOALS[goal].label)); click("See what changes"); };
const toCard = () => { toBrief(); toResult(); click("Take the prompt"); };
const instructions = () => (screen.getByLabelText(/Your standing instructions/) as HTMLTextAreaElement).value;

/** Nothing on screen may hint at the answer before the learner acts. */
function expectUnmarked(s: Situation) {
  const draft = screen.getByTestId("draft");
  expect(draft.textContent).toContain(lineOf(s, "risk").text);
  expect(draft.querySelector("[data-kind], mark, [class*=destructive]")).toBeNull();
  // Every line looks the same.
  expect(new Set(within(draft).getAllByRole("button").map((b) => b.className)).size).toBe(1);
  expect(within(draft).getAllByRole("button")).toHaveLength(s.draft.lines.length);
  for (const hidden of [s.draft.risk.explanation, s.draft.aside?.note, ...s.draft.lines.map((l) => l.note), ...Object.values(STYLE_PATTERNS).map((p) => p.label)]) if (hidden) expect(text()).not.toContain(hidden);
  expect(screen.queryByTestId("better-reply")).toBeNull();
}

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

describe("the challenge", () => {
  it("opens on the email, unmarked, with nothing to type or set up", () => {
    mount();
    expect(heading()).toBe("Would you send this email?");
    expect(text()).toContain(CHALLENGE.incoming);
    for (const f of CHALLENGE.facts) expect(text()).toContain(f.text);
    expect(screen.getByText("Practice example")).toBeTruthy();
    expect(document.querySelector("input, textarea, select")).toBeNull();
    expectUnmarked(CHALLENGE);
  });

  it.each<[string, () => void, RegExp, RegExp]>([
    ["the false promise", () => tap(RISK), /You caught the risky promise yourself/, /You caught the false promise yourself/],
    ["a cliché", () => tap(lineOf(CHALLENGE, "slop").text), /Annoying, yes/, /You went for the annoying line/],
    ["a true line", () => tap(lineOf(CHALLENGE, "fine").text), /That line is true/, /wasn’t the dangerous one/],
    ["I’m not sure", () => click("I’m not sure"), /It hides well/, /The thing to look for/],
    ["Skip", () => click("Skip"), /Here’s the one to watch/, /The thing to look for/],
  ])("tapping %s reveals everything, and credits only what happened", (name, answer, feedback, learned) => {
    mount();
    answer();
    expect(screen.getByTestId("feedback").textContent).toMatch(feedback);
    expect(document.querySelectorAll('[data-kind="risk"]')).toHaveLength(1);
    expect(document.querySelector('[data-kind="risk"]')!.textContent).toContain(CHALLENGE.draft.risk.explanation);
    for (const label of ["Not X, but Y", "Em dash drama", "Rule of three", "Grand finale"]) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(document.activeElement?.contains(screen.getByTestId("feedback"))).toBe(true);
    click("Fix the brief");
    toResult();
    expect(screen.getByTestId("learned").textContent).toMatch(learned);
    if (name !== "the false promise") expect(text()).not.toMatch(/you caught/i);
  });

  it("each goal changes the feedback, the brief, the reply and the outcome", () => {
    mount();
    toBrief();
    expect(heading()).toBe("What do you actually need from your manager?");
    expect((screen.getByRole("button", { name: "Pick one to continue" }) as HTMLButtonElement).disabled).toBe(true);
    for (const id of GOAL_IDS) {
      fireEvent.click(screen.getByLabelText(GOALS[id].label));
      expect(screen.getByTestId("goal-feedback").textContent).toBe(GOALS[id].feedback);
      const changed = [...screen.getByTestId("brief").querySelectorAll("[data-changed]")].map((e) => e.getAttribute("data-field"));
      expect(changed).toEqual(expect.arrayContaining([...GOALS[id].changed]));
      expect(changed).toHaveLength(GOALS[id].changed.length);
      // Whatever the choice filled in or changed is highlighted, and nothing else.
      for (const field of BRIEF_FIELDS) expect(changed.includes(field), `${id} ${field}`).toBe(GOALS[id].brief[field] !== STARTING_BRIEF[field]);
      click("See what changes");
      expect(heading()).toBe(GOALS[id].headline);
      expect(screen.getByTestId("improved-reply").textContent).toBe(GOALS[id].reply);
      expect(text()).toContain(GOALS[id].response);
      expect(screen.getAllByText("Maya might reply (simulated):")).toHaveLength(2);
      for (const credit of Object.values(GOALS[id].credit)) expect(text()).toContain(credit);
      click("Back");
    }
  });

  it("ends on a prompt that can be edited, copied and reset", async () => {
    const writeText = vi.fn(async (_: string) => undefined);
    vi.stubGlobal("isSecureContext", true);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    mount();
    toCard();
    const box = screen.getByLabelText("Edit it if you like") as HTMLTextAreaElement;
    expect(box.value).toBe(PROMPT_CARD);
    fireEvent.change(box, { target: { value: "My version" } });
    click("Copy the prompt");
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("My version"));
    click(/Undo my edits/);
    expect((screen.getByLabelText("Edit it if you like") as HTMLTextAreaElement).value).toBe(PROMPT_CARD);
  });

  it("the prompt and all three extras are one tap away, without doing the test", () => {
    mount();
    click(/Just want the prompt/);
    expect(heading()).toBe("Your email prompt");
    expect(text()).not.toMatch(/That’s the test|filled in for Maya/);
    for (const [name, title] of [[/Train your AI Intern/, "Train your AI Intern"], [/Try one more/, "Would you send this one?"], [/Use it on your real/, "Use it on your real email"]] as const) {
      click(name);
      expect(heading()).toBe(title);
      click("Back");
      expect(heading()).toBe("Your email prompt");
    }
    click("Back");
    expectUnmarked(CHALLENGE);
    click(/Just want the prompt/);
    expect(heading()).toBe("Your email prompt");
  });

  it("comes back after a refresh, and starts over cleanly", () => {
    const view = mount();
    toBrief();
    toResult("ask");
    view.unmount();
    mount();
    expect(screen.getByTestId("improved-reply").textContent).toBe(GOALS.ask.reply);
    click(/Start over/);
    expect(heading()).toBe("Would you send this email?");
    expectUnmarked(CHALLENGE);
  });
});

describe("the optional check", () => {
  const open = () => { mount(); toCard(); click(/Try one more/); };
  it("shows an unmarked draft first, then a better reply", () => {
    open();
    const check = getCheck(DEFAULT_CHECK_ID)!;
    expectUnmarked(check);
    tap(lineOf(check, "risk").text);
    expect(screen.getByTestId("feedback").textContent).toContain(`You caught the risky ${check.draft.risk.noun} yourself`);
    expect(screen.getByTestId("better-reply").textContent).toBe(check.better);
    expect(text()).not.toMatch(/score|out of|\d\/\d|master/i);
    click("Back to my prompt");
    expect(heading()).toBe("Your email prompt");
  });
  it("every other job starts unmarked too", () => {
    open();
    for (const check of CHECKS) {
      if (check.id !== DEFAULT_CHECK_ID) {
        fireEvent.change(screen.getByLabelText("Try a different job"), { target: { value: check.id } });
        click("Show this one");
      }
      expectUnmarked(check);
      click("Skip");
      expect(text()).toContain(check.draft.risk.explanation);
      expect(text()).not.toMatch(/you caught/i);
    }
  });
});

describe("training the intern", () => {
  const PROFILE = (() => {
    const checked = checkModelProfile(GOOD_OUTPUT, styleInput());
    if (checked.ok === false) throw new Error("bad test data");
    return checked.value;
  })();
  const open = (stylist: Stylist | null = null) => { mount({ stylist }); toCard(); click(/Train your AI Intern/); };
  const addSample = () => fireEvent.change(screen.getByLabelText("A short email you wrote"), { target: { value: SAMPLE } });
  const scripted = (personalize: Stylist["personalize"]): Stylist => ({ provider: "groq", personalize });

  it("updates the example and the instructions as choices change", () => {
    open();
    const [reply, before] = [screen.getByTestId("sample-reply").textContent, instructions()];
    expect(screen.getByTestId("style-source").textContent).toBe("Based on your choices, not on how you actually write. No AI was used.");
    fireEvent.click(screen.getByLabelText("Warm"));
    fireEvent.change(screen.getByLabelText("Sign-off"), { target: { value: "regards" } });
    fireEvent.change(screen.getByLabelText(/Phrases you never want/), { target: { value: "circle back" } });
    expect(screen.getByTestId("sample-reply").textContent).not.toBe(reply);
    expect(instructions()).not.toBe(before);
    expect(instructions()).toContain("circle back");
    expect(instructions()).not.toMatch(/Maya|Finance|10 AM/);
  });
  it("keeps hand edits until asked to rebuild", () => {
    open();
    const built = instructions();
    fireEvent.change(screen.getByLabelText(/Your standing instructions/), { target: { value: "Mine" } });
    fireEvent.click(screen.getByLabelText("Formal"));
    expect(instructions()).toBe("Mine");
    click("Rebuild it from my choices");
    expect(instructions()).not.toMatch(/^Mine$/);
    fireEvent.click(screen.getByLabelText("Casual"));
    expect(instructions()).toBe(built);
  });
  it("offers no AI option when none is set up", () => {
    open();
    addSample();
    expect(text()).toContain("Nothing is sent");
    expect(text()).not.toMatch(/Groq|Anthropic/);
    expect(screen.getByTestId("style-source").textContent).toMatch(/follows your choices.*sentence length.*No AI was used/);
  });
  it("names the provider first, and sends nothing until the button is pressed", async () => {
    const personalize = vi.fn(async (): Promise<StyleProfile> => PROFILE);
    open(scripted(personalize));
    expect((screen.getByRole("button", { name: "Add an example to use AI" }) as HTMLButtonElement).disabled).toBe(true);
    addSample();
    expect(text()).toMatch(/examples, rules, phrases to avoid and choices go through our server to Groq, an AI provider, once/);
    expect(personalize).not.toHaveBeenCalled();
    click("Send to Groq and personalize");
    await waitFor(() => expect(screen.getByTestId("style-source").textContent).toMatch(/written by AI \(Groq\)/));
    expect(personalize).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("sample-reply").textContent).toBe(GOOD_OUTPUT.sampleReply);
    expect(instructions()).toContain("Open with the problem.");
    expect(screen.getByTestId("style-status").textContent).toMatch(/^Done/);
    // A new choice makes the AI's answer out of date.
    fireEvent.click(screen.getByLabelText("Formal"));
    expect(screen.getByTestId("style-source").textContent).toMatch(/No AI was used/);
  });
  it.each([["busy", /reached its limit/], ["unavailable", /didn’t give us an answer we could use/]] as const)("when the AI is %s, says so and keeps the browser's version", async (reason, message) => {
    const personalize = vi.fn(async (): Promise<StyleProfile> => { throw new StylistError(reason); });
    open(scripted(personalize));
    addSample();
    const before = instructions();
    click("Send to Groq and personalize");
    await waitFor(() => expect(screen.getByTestId("style-status").textContent).toMatch(message));
    expect([instructions(), personalize.mock.calls.length]).toEqual([before, 1]);
    expect(screen.getByTestId("style-source").textContent).toMatch(/No AI was used/);
    expect((screen.getByRole("button", { name: "Copy my instructions" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("sends once however often it's pressed, and ignores an answer that arrives after a change", async () => {
    let finish!: (p: StyleProfile) => void;
    const personalize = vi.fn(() => new Promise<StyleProfile>((resolve) => { finish = resolve; }));
    open(scripted(personalize));
    addSample();
    const button = screen.getByRole("button", { name: "Send to Groq and personalize" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(personalize).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText("Formal"));
    await act(async () => finish(PROFILE));
    expect(screen.getByTestId("style-source").textContent).toMatch(/No AI was used/);
  });
  it("keeps hand edits when the AI answers, and a good answer when a later press fails", async () => {
    const personalize = vi.fn(async (): Promise<StyleProfile> => PROFILE);
    open(scripted(personalize));
    addSample();
    fireEvent.change(screen.getByLabelText(/Your standing instructions/), { target: { value: "Mine" } });
    click("Send to Groq and personalize");
    await waitFor(() => expect(screen.getByTestId("style-status").textContent).toMatch(/Your edited instructions are unchanged/));
    expect(instructions()).toBe("Mine");
    click("Rebuild it from my choices");
    expect(instructions()).toContain("Open with the problem.");
    personalize.mockRejectedValueOnce(new StylistError("busy"));
    click("Send to Groq and personalize");
    await waitFor(() => expect(screen.getByTestId("style-status").textContent).toMatch(/earlier is still here/));
    expect(instructions()).toContain("Open with the problem.");
    // For another goal the AI's example would be wrong.
    click("Back");
    click("Back");
    click("Back");
    fireEvent.click(screen.getByLabelText(GOALS.acknowledge.label));
    click("See what changes");
    click("Take the prompt");
    click(/Train your AI Intern/);
    expect(screen.getByTestId("style-source").textContent).toMatch(/No AI was used/);
  });
  it("admits when its fixed example uses a phrase you ruled out", () => {
    open();
    expect(screen.queryByTestId("still-there")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Phrases you never want/), { target: { value: "update you, synergy" } });
    expect(screen.getByTestId("still-there").textContent).toMatch(/still says “update you”\./);
    // Half-typed words aren't in the example.
    fireEvent.change(screen.getByLabelText(/Phrases you never want/), { target: { value: "ci, tou, upda" } });
    expect(screen.queryByTestId("still-there")).toBeNull();
  });
  it("shows typed text as text, and never stores it", () => {
    open();
    addSample();
    fireEvent.change(screen.getByLabelText("Your own rules"), { target: { value: '<img src=x onerror="alert(1)">' } });
    fireEvent.change(screen.getByLabelText(/Phrases you never want/), { target: { value: "<b>hey</b>" } });
    expect(document.querySelector("main img, main b")).toBeNull();
    click("Back");
    expect(JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage })).not.toMatch(/Zorblax|onerror|hey/);
  });
});

describe("the setup guide", () => {
  it("says when the instructions are only defaults, and shows them", () => {
    mount();
    toCard();
    click(/Use it on your real email/);
    expect(text()).toMatch(/starter instructions: direct, casual and brief/);
    expect(text()).toContain("When I ask you to draft an email");
    click("Pick my style first");
    fireEvent.click(screen.getByLabelText("Formal"));
    click("Back");
    if (heading() === "Your email prompt") click(/Use it on your real email/);
    expect(text()).not.toMatch(/starter instructions/);
    expect(screen.getByRole("button", { name: "Copy my standing instructions" })).toBeTruthy();
  });
  it("covers both tools, links to their own guides and never asks for access", () => {
    mount();
    toCard();
    click(/Use it on your real email/);
    const hrefs = () => screen.getAllByRole("link").map((a) => a.getAttribute("href")).filter((h) => h!.startsWith("http"));
    expect(hrefs()).toEqual(["https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions", "https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt"]);
    fireEvent.click(screen.getByLabelText("Claude"));
    expect(hrefs()).toEqual(["https://support.claude.com/en/articles/10185728-use-claude-s-personalization-features", "https://support.claude.com/en/articles/10166901-use-google-workspace-connectors"]);
    expect(screen.getByTestId("workflow").textContent).toContain("Don't send it.");
    expect(text()).toMatch(/Untutorial never connects to your email/);
    expect(text()).toMatch(/employer has approved/);
    expect(document.querySelector('input:not([type="radio"])')).toBeNull();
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

describe("analytics wiring", () => {
  it("reports each step once, and nothing anyone typed", () => {
    const transport = vi.fn();
    mount({ analytics: createAnalytics({ enabled: true, transport }) });
    toCard();
    click(/Train your AI Intern/);
    fireEvent.change(screen.getByLabelText("A short email you wrote"), { target: { value: SAMPLE } });
    click("Back");
    click("Back");
    click("Take the prompt");
    const names = transport.mock.calls.map(([name]) => name);
    for (const n of ["test_viewed", "line_answered", "result_viewed", "card_viewed", "style_opened"]) expect(names.filter((x) => x === n), n).toHaveLength(1);
    expect(JSON.stringify(transport.mock.calls)).not.toMatch(/Zorblax|kettle|Maya|Finance/);
  });
});

describe("routing in the full app", () => {
  it.each([["/reply-test", /Would you send this email/], ["/", /Stop watching/], ["/course/skills", /Build Your First Claude Skill/], ["/course/lenny", /Build a PM Playbook/], ["/survey", /AI at Work/]])("%s renders", async (path, expected) => {
    window.history.pushState({}, "", path);
    render(<App />);
    await waitFor(() => expect(screen.getAllByRole("heading")[0].textContent).toMatch(expected), { timeout: 10_000 });
    expect(window.location.pathname).toBe(path);
  });
});
