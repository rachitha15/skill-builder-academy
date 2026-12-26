import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { createAnalytics } from "@/features/reply-test/analytics";
import { ReplyTest } from "@/features/reply-test/ReplyTest";
import { HighlightedDraft, segmentBaseline, orderAudit } from "@/features/reply-test/components/AuditCallouts";
import { LoadBoundary } from "@/features/reply-test/LoadBoundary";
import type { ReplyTestService } from "@/features/reply-test/service";
import { ServiceError, curatedRound, curatedService } from "@/features/reply-test/service";
import { ROLE_IDS } from "@/features/reply-test/core";
import { ROLE_LABELS } from "@/features/reply-test/labels";

const quiet = createAnalytics({ enabled: false, transport: () => undefined });
const mount = (service: ReplyTestService = curatedService, analytics = quiet) =>
  render(<MemoryRouter initialEntries={["/reply-test"]}><ReplyTest service={service} analytics={analytics} /></MemoryRouter>);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const pick = (name: RegExp) => fireEvent.click(screen.getByRole("radio", { name }));
const begin = async () => {
  click(/Try the Reply Test/);
  await screen.findByRole("button", { name: /Make it better/ });
};
const decide = async (option = 0) => {
  click(/Make it better/);
  fireEvent.click(screen.getAllByRole("radio").filter((r) => (r as HTMLInputElement).name === "decision")[option]);
  click(/Show my improved reply/);
};
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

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
  it("runs from role to playbook to a second situation", async () => {
    mount();
    expect((screen.getByRole("radio", { name: "General office" }) as HTMLInputElement).checked).toBe(true);
    pick(/Operations/);
    await begin();
    expect(screen.getByText("Curated interactive example")).toBeTruthy();
    expect(screen.getByText(/Illustrative AI-style draft \(contains intentional weaknesses\)/)).toBeTruthy();
    const first = heading();
    click(/Reveal what’s off/);
    expect(screen.getByText("What it says")).toBeTruthy();
    expect(screen.getByText("All eight writing habits")).toBeTruthy();
    await decide();
    await screen.findByTestId("improved-reply");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    click(/Get my writing playbook/);
    expect(screen.getByTestId("playbook").textContent).toContain("Do not send anything");
    click(/Try it on another situation/);
    await screen.findByRole("button", { name: /Make it better/ });
    expect(heading()).not.toBe(first);
    await decide(2);
    await screen.findByTestId("improved-reply");
    const quiz = screen.getByRole("region", { name: "What still needed your judgment?" });
    fireEvent.click(within(quiz).getAllByRole("button")[1]);
    expect(quiz.textContent).toContain("it stays with you");
  });

  it("blocks the reveal until there's a decision, and gives each decision its own reply", async () => {
    mount();
    await begin();
    click(/Make it better/);
    expect((screen.getByRole("button", { name: "Choose an option to continue" }) as HTMLButtonElement).disabled).toBe(true);
    const replies = new Set<string>();
    for (const option of [0, 1, 2]) {
      fireEvent.click(screen.getAllByRole("radio").filter((r) => (r as HTMLInputElement).name === "decision")[option]);
      click(/Show my improved reply/);
      replies.add((await screen.findByTestId("improved-reply")).textContent!);
      click("Back");
      await screen.findByRole("button", { name: /Show my improved reply/ });
    }
    expect(replies.size).toBe(3);
  });

  it("starts over cleanly", async () => {
    mount();
    pick(/Finance/);
    await begin();
    click(/Start over/);
    expect(heading()).toContain("Can AI make you better");
    expect((screen.getByRole("radio", { name: "General office" }) as HTMLInputElement).checked).toBe(true);
  });

  it("restores the screen after a refresh", async () => {
    const view = mount();
    await begin();
    await decide();
    const text = (await screen.findByTestId("improved-reply")).textContent;
    view.unmount();
    mount();
    expect(screen.getByTestId("improved-reply").textContent).toBe(text);
  });
});

describe("failures", () => {
  const failing = (over: Partial<ReplyTestService>): ReplyTestService => ({ ...curatedService, ...over });
  const down = async (): Promise<never> => { throw new ServiceError("TEMPORARY_UNAVAILABLE", "Live examples aren’t available right now. Your choices are saved."); };

  it("offers a labelled curated example, and only one retry", async () => {
    const getRound = vi.fn(down);
    mount(failing({ getRound }));
    pick(/Finance/);
    click(/Try the Reply Test/);
    await screen.findByRole("alert");
    click("Try again");
    await waitFor(() => expect(getRound).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Try again" })).toBeNull());
    expect((screen.getByRole("radio", { name: "Finance" }) as HTMLInputElement).checked).toBe(true);
    click("Use the curated example");
    await screen.findByText("Curated interactive example");
    expect(heading()).toBe(curatedRound({ roleId: "finance", roundNumber: 1 }).round.scenario.title);
  });

  it("keeps the decision and the live scenario when the reply fails", async () => {
    const live = { ...curatedRound({ roleId: "general", roundNumber: 1 }), mode: "live" as const, roundToken: "v1.a.b" };
    mount(failing({ getRound: async () => live, getReply: down }));
    await begin();
    expect(screen.getByText("Live AI-assisted example")).toBeTruthy();
    await decide(1);
    await screen.findByRole("alert");
    const chosen = screen.getAllByRole("radio").filter((r) => (r as HTMLInputElement).name === "decision")[1] as HTMLInputElement;
    expect(chosen.checked).toBe(true);
    click("Use the curated example");
    await screen.findByTestId("improved-reply");
    expect(screen.getByText("Curated interactive example")).toBeTruthy();
  });

  it("sends one request however often the button is pressed", async () => {
    let finish!: () => void;
    const getRound = vi.fn(() => new Promise<ReturnType<typeof curatedRound>>((resolve) => { finish = () => resolve(curatedRound({ roleId: "general", roundNumber: 1 })); }));
    mount(failing({ getRound }));
    const button = screen.getByRole("button", { name: /Try the Reply Test/ });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(getRound).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(screen.getByRole("button", { name: /Make it better/ })).toBeTruthy();
  });

  it("shows hostile text as text", async () => {
    const round = structuredClone(curatedRound({ roleId: "general", roundNumber: 1 }));
    round.round.aiInsight = '<img src=x onerror="window.hacked=1">';
    mount(failing({ getRound: async () => round }));
    await begin();
    expect(document.querySelector("main img")).toBeNull();
    expect(screen.getByText(/<img src=x/)).toBeTruthy();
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

describe("audit highlights", () => {
  it.each(ROLE_IDS)("%s: every quote is highlighted and the draft is unchanged", (roleId) => {
    for (const roundNumber of [1, 2] as const) {
      const { round } = curatedRound({ roleId, roundNumber });
      const items = orderAudit(round.audit);
      const segments = segmentBaseline(round.baseline, items);
      expect(segments.map((s) => s.text).join("")).toBe(round.baseline);
      expect(segments.filter((s) => s.item)).toHaveLength(items.filter((i) => i.quote).length);
      const view = render(<HighlightedDraft baseline={round.baseline} items={items} />);
      expect(view.container.textContent).not.toContain("**");
      view.unmount();
    }
    expect(ROLE_LABELS[roleId]).toBeTruthy();
  });
});

describe("analytics wiring", () => {
  it("reports the funnel once per step without content", async () => {
    const transport = vi.fn();
    mount(curatedService, createAnalytics({ enabled: true, transport }));
    await begin();
    await decide();
    await screen.findByTestId("improved-reply");
    click(/Get my writing playbook/);
    click("Somewhat");
    const names = transport.mock.calls.map(([name]) => name);
    for (const n of ["landing_viewed", "test_started", "scenario_viewed", "decision_submitted", "result_viewed", "playbook_viewed", "usefulness_selected"]) {
      expect(names.filter((x) => x === n), n).toHaveLength(1);
    }
    expect(JSON.stringify(transport.mock.calls)).not.toMatch(/draft|reply is/i);
  });
});

describe("routing in the full app", () => {
  it.each([["/reply-test", /Can AI make you better/], ["/", /Stop watching/], ["/course/skills", /Build Your First Claude Skill/], ["/course/lenny", /Build a PM Playbook/], ["/survey", /AI at Work/]])("%s renders", async (path, text) => {
    window.history.pushState({}, "", path);
    render(<App />);
    await waitFor(() => expect(screen.getAllByRole("heading")[0].textContent).toMatch(text), { timeout: 10_000 });
    expect(window.location.pathname).toBe(path);
  });
});
