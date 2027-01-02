import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LaunchApp from "@/launch/LaunchApp";
import { createTracker } from "@/features/briefing-test/analytics";
import { BriefingTest } from "@/features/briefing-test/BriefingTest";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const text = () => document.body.textContent!;
/** Pip's work is timed one step after another, and each needs a render first. */
const wait = () => { for (let i = 0; i < 12; i++) act(() => void vi.advanceTimersByTime(700)); };
const seats = () => ["confirmed", "held", "empty"].map((kind) => document.querySelectorAll(`[data-seat=${kind}]`).length);
const sent: string[] = [];
const mount = () => render(<MemoryRouter initialEntries={["/briefing-test"]}><BriefingTest tracker={createTracker(true, (p) => sent.push(p))} /></MemoryRouter>);

beforeEach(() => {
  sessionStorage.clear();
  sent.length = 0;
  window.scrollTo = vi.fn() as never;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const toAsk = () => { click("Get Pip working"); click("Last week’s review"); click("RSVP tracker"); };
const toUpdated = () => {
  toAsk(); click(/^Tell me what changed/); click("Ask Pip"); wait();
  click("Head to the meeting"); click("Add the new message"); click("Run it again"); wait();
};

describe("the exercise", () => {
  it("goes from two sources to a changed decision, a second job and a card, and counts each step", () => {
    mount();
    expect(heading()).toBe("Your meeting starts in 60 seconds");
    toAsk();
    click(/^Tell me what changed/);
    click("Ask Pip");
    expect(screen.getByRole("button", { name: "Pip is working…" })).toBeDisabled();
    wait();
    expect(heading()).toBe("Your briefing");
    expect(seats()).toEqual([38, 8, 4]);
    click("Head to the meeting");
    click("Add the new message");
    click("Run it again");
    wait();
    expect(heading()).toBe("Your briefing, updated");
    expect(seats()).toEqual([46, 0, 4]);
    expect(screen.getByTestId("count").textContent).toBe("46");
    expect(screen.queryByTestId("check-first")).toBeNull();
    click("8 new people signed up");
    expect(text()).toMatch(/They’re the same 8 people/);
    click("The 8 people on hold have confirmed");
    expect(screen.getByTestId("check-first").textContent).toMatch(/Did all 8 really accept/);
    click("Try a different job");
    click("Weekend rota");
    click(/^Is Saturday covered/);
    click("Ask Pip");
    wait();
    expect(screen.getByTestId("other-answer").textContent).toMatch(/I don’t know if that’s enough/);
    click("Cover rules");
    expect(screen.queryByTestId("other-answer")).toBeNull();
    click("Message from Asha");
    click("Ask Pip");
    wait();
    expect(screen.getByTestId("other-answer").textContent).toMatch(/Saturday isn’t covered/);
    fireEvent.click(screen.getAllByRole("button", { name: "Message from Asha" })[1]);
    click("Use it on my own work");
    click("Planning");
    fireEvent.change(screen.getByLabelText("My rule for deciding"), { target: { value: "A very private rule" } });
    expect(screen.getByTestId("workflow").textContent).toContain("A very private rule");
    expect(sent).toEqual([
      "start/direct", "asked/full", "briefing-seen", "update-applied", "decision/new-people", "decision/moved", "scenario-tried/missing-source",
      "scenario-tried/solved", "scenario-solved", "scenario-check/swap", "workflow/planning", "complete/under-2m",
    ].map((p) => `/briefing-test/${p}`));
  });

  it("shows what a vague request gets, and fixes it in one tap", () => {
    mount();
    toAsk();
    click("Are we ready? Just yes or no.");
    click("Ask Pip");
    wait();
    expect(screen.getByTestId("thin-answer").textContent).toMatch(/No\.$/);
    expect(text()).toMatch(/you’d have nothing to show/);
    click("Ask for a full briefing");
    wait();
    expect(heading()).toBe("Your briefing");
  });

  it("labels every answer as written in advance", () => {
    mount();
    toUpdated();
    expect(text()).toMatch(/we wrote Pip’s answers in advance\. A real AI can miss an update/);
  });

  it("recovers after a refresh without replaying the change", () => {
    mount();
    toUpdated();
    cleanup();
    mount();
    expect(heading()).toBe("Your briefing, updated");
    expect(screen.getByTestId("count").textContent).toBe("46");
    expect(document.querySelector(".seat-moved")).toBeNull();
  });
});

describe("in the launch site", () => {
  it("opens at its own address, asks not to be indexed, and isn't linked from home", async () => {
    vi.useRealTimers();
    vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
    window.history.pushState({}, "", "/briefing-test");
    render(<LaunchApp />);
    await screen.findByText("Your meeting starts in 60 seconds", {}, { timeout: 10_000 });
    expect(document.title).toMatch(/Briefing Test/);
    expect(document.querySelector("meta[name=robots]")?.getAttribute("content")).toBe("noindex");
    cleanup();
    expect(document.querySelector("meta[name=robots]")).toBeNull();
    window.history.pushState({}, "", "/");
    render(<LaunchApp />);
    expect(screen.getAllByRole("link").filter((a) => /briefing/.test(a.getAttribute("href")!))).toEqual([]);
    vi.unstubAllGlobals();
  });
});
