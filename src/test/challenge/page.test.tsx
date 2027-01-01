import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChallengeFeedback, RealWorkFollowUp } from "@/features/challenge/ChallengeFeedback";
import type { BrowserState } from "@/features/challenge/contract";
import { STATE_COOKIE, emptyState, writeState } from "@/features/challenge/contract";
import { JoinChallenge } from "@/features/challenge/JoinChallenge";
import { ChallengeHero, ChallengeProgress } from "@/launch/ChallengeSection";

const remember = (state: Partial<BrowserState> | null) => {
  document.cookie = state ? `${STATE_COOKIE}=${writeState({ ...emptyState(), ...state })}; Path=/` : `${STATE_COOKIE}=; Max-Age=0; Path=/`;
};
const COUNTS = { joined: 12, challenges: 1, helped: 3 };
let posts: Record<string, unknown>[];
/** Answers GET with `counts` and each POST with the next of `replies` (the last one repeats). */
function api({ counts = COUNTS as unknown, replies = [() => Response.json({ ok: true })] as (() => Response | Promise<Response>)[] } = {}) {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return counts instanceof Response ? counts : Response.json(counts);
    posts.push(JSON.parse(init.body as string));
    return (replies.length > 1 ? replies.shift()! : replies[0])();
  }));
}
const home = () => render(<MemoryRouter><ChallengeHero /><ChallengeProgress /></MemoryRouter>);
const form = (next = <button>Next</button>) => render(<JoinChallenge source="reply-test" next={next} />);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (value: string) => fireEvent.change(screen.getByLabelText("Your email"), { target: { value } });

beforeEach(() => {
  posts = [];
  remember(null);
  api();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("progress on the homepage", () => {
  it("shows real numbers, and measures the bar by people helped, not signups", async () => {
    home();
    const bar = await screen.findByRole("progressbar", { name: "3 of 100 people say a challenge helped with their real work" });
    expect(bar.getAttribute("aria-valuenow")).toBe("3");
    expect(screen.getByText("Professionals joined").parentElement!.textContent).toBe("Professionals joined12");
    expect(screen.getByText(/Joining doesn’t move the bar/)).toBeTruthy();
  });
  it("shows zero when zero is real", async () => {
    api({ counts: { joined: 0, challenges: 1, helped: 0 } });
    home();
    expect((await screen.findByRole("progressbar", { name: /^0 of 100/ })).getAttribute("aria-valuenow")).toBe("0");
  });
  it.each([
    ["an error", () => Response.json({ ok: false }, { status: 503 })], ["the site's own page, where there is no API", () => new Response("<!doctype html>")],
    ["numbers that make no sense", () => Response.json({ joined: null, challenges: 1, helped: -1 })],
  ])("shows no number at all for %s, and can try again", async (_name, answer) => {
    api({ counts: answer() });
    home();
    await screen.findByText("The live progress numbers aren’t available right now.");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("link", { name: "Or try Challenge #1 without joining" }).getAttribute("href")).toBe("/reply-test");
    api();
    press("Try again");
    await screen.findByRole("progressbar", { name: /^3 of 100/ });
  });
});

describe("joining", () => {
  it("comes first on the homepage, with emails unticked, without taking over the keyboard", () => {
    home();
    expect(screen.getByRole("button", { name: "Join the challenge" }).className).toContain("bg-primary");
    expect(screen.getByRole("link", { name: /without joining/ }).className).not.toContain("bg-primary");
    expect(document.activeElement).toBe(document.body);
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    expect(document.querySelectorAll("input[required]")).toHaveLength(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("sends the email once, says thank you and offers the next step", async () => {
    form();
    type(" Asha@example.com ");
    fireEvent.click(screen.getByRole("checkbox"));
    press("Join the challenge");
    press("Joining…");
    const heading = await screen.findByRole("heading", { name: "You’re in. Thank you!" });
    expect(document.activeElement).toBe(heading);
    expect(posts).toEqual([{ visit: expect.any(String), action: "join", email: "Asha@example.com", updates: true, source: "reply-test", fax: "", completed: [] }]);
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
    // No email service is set up, so the page must not promise one.
    expect(document.body.textContent).not.toMatch(/inbox|sent you|check your email/i);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/asha/i);
  });
  it("leads on to Challenge #1 after joining, and for anyone who already has", async () => {
    home();
    type("asha@example.com");
    press("Join the challenge");
    await screen.findByText("You’re in. Thank you!");
    expect(screen.getAllByRole("link").map((a) => a.textContent!.trim())).toEqual(["Start Challenge #1"]);
    cleanup();
    remember({ joined: true });
    home();
    expect(screen.getAllByRole("link").map((a) => a.textContent!.trim())).toEqual(["Start Challenge #1"]);
  });
  it("keeps where someone came from when they go on to the challenge", () => {
    window.history.pushState({}, "", "/?source=Instagram&email=x@y.z");
    home();
    expect(screen.getByRole("link", { name: /without joining/ }).getAttribute("href")).toBe("/reply-test?source=instagram");
    window.history.pushState({}, "", "/");
  });
  it("catches a wrong email before sending", () => {
    form();
    type("asha@");
    press("Join the challenge");
    expect(screen.getByRole("alert").textContent).toMatch(/doesn’t look right/);
    expect(screen.getByLabelText("Your email").getAttribute("aria-invalid")).toBe("true");
    expect(posts).toEqual([]);
  });
  it.each([
    [() => Response.json({}, { status: 503 }), /couldn’t confirm that you’ve joined/], [() => Promise.reject(new TypeError("offline")), /couldn’t confirm that you’ve joined/],
    [() => new Response("<!doctype html>"), /couldn’t confirm that you’ve joined/], [() => Response.json({}, { status: 429 }), /Try again in an hour/],
  ])("keeps what was typed after failure %#, and works on the next try", async (failure, message) => {
    api({ replies: [failure, () => Response.json({ ok: true })] });
    form();
    type("asha@example.com");
    press("Join the challenge");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(message));
    expect((screen.getByLabelText("Your email") as HTMLInputElement).value).toBe("asha@example.com");
    press("Join the challenge");
    await screen.findByText("You’re in. Thank you!");
    expect(posts[1]).toEqual(posts[0]);
  });
  it("doesn't ask again in a browser that has joined, and lets them leave", async () => {
    remember({ joined: true });
    home();
    expect(screen.getByText("You’ve joined the challenge.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Join the challenge" })).toBeNull();
    press("Leave");
    expect(posts).toEqual([]);
    press("Leave and delete");
    await screen.findByText(/Everything sent from this browser is deleted/);
    expect(posts[0]).toMatchObject({ action: "leave" });
  });
});

describe("feedback", () => {
  it("saves with one tap, can be changed, and takes an optional comment", async () => {
    const onRate = vi.fn();
    render(<ChallengeFeedback challenge="reply-test" onRate={onRate} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    press("Somewhat");
    await screen.findByText("Saved. Thank you.");
    press("Yes");
    await waitFor(() => expect(posts).toHaveLength(2));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " Good " } });
    press("Send comment");
    await screen.findByText("Sent. Thank you.");
    expect(posts.map(({ visit, ...rest }) => rest)).toEqual([
      { action: "feedback", challenge: "reply-test", useful: "somewhat" }, { action: "feedback", challenge: "reply-test", useful: "yes" },
      { action: "feedback", challenge: "reply-test", useful: "yes", comment: "Good" },
    ]);
    expect(onRate.mock.calls).toEqual([["somewhat"], ["yes"]]);
    expect(screen.getByRole("button", { name: "Yes" }).getAttribute("aria-pressed")).toBe("true");
  });
  it("says when it didn't save, and tries again", async () => {
    api({ replies: [() => Response.json({}, { status: 503 }), () => Response.json({ ok: true })] });
    render(<ChallengeFeedback challenge="reply-test" />);
    press("No");
    await screen.findByText(/That didn’t save/);
    press("Try again");
    await screen.findByText("Saved. Thank you.");
    expect(posts.map((p) => p.useful)).toEqual(["no", "no"]);
  });
  it("asks about real work only someone who joined and has finished", () => {
    const question = "Have you tried this on a real work email?";
    for (const [state, asked] of [[{}, false], [{ done: ["reply-test"] }, false], [{ joined: true }, false], [{ joined: true, done: ["reply-test"] }, true]] as const) {
      remember(state as Partial<BrowserState>);
      home();
      expect(Boolean(screen.queryByText(question)), JSON.stringify(state)).toBe(asked);
      cleanup();
    }
  });
  it("shows the earlier answer about real work, and changes it", async () => {
    remember({ joined: true, done: ["reply-test"], realWork: { "reply-test": "not_yet" } });
    render(<RealWorkFollowUp challenge="reply-test" question="Tried it?" />);
    expect(screen.getByRole("button", { name: "Not yet" }).getAttribute("aria-pressed")).toBe("true");
    press("Tried it; it helped");
    await screen.findByText(/I’m glad it helped/);
    expect(posts[0]).toMatchObject({ action: "real-work", challenge: "reply-test", answer: "helped" });
  });
});
