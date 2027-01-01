import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FullApp from "@/App";
import LaunchApp from "@/launch/LaunchApp";
import { hasSavedCourse } from "@/launch/CoursesComingSoon";
import { parseLaunchMode } from "@/launch/launch-mode";
import { renderLaunchHtml } from "@/launch/launch-site";

// jsdom has no canvas for the certificate pages to draw on.
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

const COURSE_URLS = [
  "/course", "/course/", "/Course/Skills", "/course/skills", "/course/skills/1", "/course/skills/7", "/course/module/2", "/course/complete",
  "/course/lenny", "/course/lenny/1", "/course/lenny/6", "/course/lenny/complete", "/course/anything/else?x=1#y",
];
const SKILLS = "untutorial-progress";
const LENNY = "untutorial-lenny-progress";
const visit = (App: () => JSX.Element, url: string) => {
  window.history.pushState({}, "", url);
  return render(<App />);
};
const links = () => screen.getAllByRole("link").map((a) => a.getAttribute("href"));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = vi.fn() as never;
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the flag", () => {
  it("accepts two values, defaults to the full site and refuses a typo or a blank", () => {
    expect([undefined, "full", " reply-test "].map(parseLaunchMode)).toEqual(["full", "full", "reply-test"]);
    for (const wrong of ["replytest", "", " "]) expect(() => parseLaunchMode(wrong)).toThrow(/VITE_LAUNCH_MODE/);
  });
});

describe("launch mode", () => {
  it("home asks people to join the challenge, and links to the Reply Test", () => {
    visit(LaunchApp, "/");
    expect(screen.getByRole("button", { name: "Join the challenge" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Try Challenge #1/ }).getAttribute("href")).toBe("/reply-test");
    expect(links().filter((href) => /^\/(?:course|survey)/.test(href!))).toEqual([]);
    expect(document.body.textContent).not.toMatch(/course|module|playbooks with AI|Claude|waitlist/i);
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("home leads with joining, then explains the first challenge, and keeps the survey figures lower down with their sources", () => {
    visit(LaunchApp, "/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Join my 90-day AI challenge");
    const text = document.querySelector("main")!.textContent!;
    expect(text).toMatch(/better first drafts/);
    expect(text.indexOf("Your email")).toBeLessThan(text.indexOf("train your AI intern in 60 seconds"));
    expect(text.indexOf("train your AI intern in 60 seconds")).toBeLessThan(text.indexOf("25%"));
    expect(text).toMatch(/People described their own habits, so these aren’t figures for all email/);
    const sources = links().filter((href) => /^https/.test(href!) && !/rachithasuresh/.test(href!));
    expect(sources).toEqual([
      "https://www.omnicalculator.com/reports/ai-personality-shift",
      "https://www-cms.pipedriveassets.com/documents/AI-and-Humanity-at-Work.pdf#page=9",
      "https://preply.com/en/blog/ai-and-workplace-communication-survey/",
    ]);
  });

  it.each(COURSE_URLS)("%s shows the coming-soon page at the same address", (url) => {
    visit(LaunchApp, url);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Courses are coming soon");
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(url);
    expect(document.title).toMatch(/coming soon/i);
    expect(links().filter((href) => /course/.test(href!))).toEqual([]);
  });

  it("does not catch addresses that only start like a course", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    visit(LaunchApp, "/courses-x");
    expect(screen.getByText("404")).toBeTruthy();
  });

  it("opens the Reply Test and the survey", async () => {
    visit(LaunchApp, "/reply-test");
    expect((await screen.findByRole("heading", { level: 1 }, { timeout: 10_000 })).textContent).toMatch(/Meet your AI intern/);
    cleanup();
    visit(LaunchApp, "/survey");
    expect((await screen.findByRole("heading", { level: 1 }, { timeout: 10_000 })).textContent).toMatch(/AI at Work/);
  });

  it("never writes course progress, and tells returning learners it is safe", () => {
    const saved = JSON.stringify({ currentModule: 3, totalXP: 420, modules: [{ id: 1, status: "completed" }, { id: 2, status: "in_progress" }] });
    localStorage.setItem(SKILLS, saved);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const removeItem = vi.spyOn(Storage.prototype, "removeItem");
    for (const url of ["/", "/course/skills/3", "/course/lenny/complete"]) {
      visit(LaunchApp, url);
      expect(Boolean(screen.queryByText(/Your progress is still saved/))).toBe(url !== "/");
      cleanup();
    }
    expect([...setItem.mock.calls, ...removeItem.mock.calls].filter(([key]) => key === SKILLS || key === LENNY)).toEqual([]);
    expect(localStorage.getItem(SKILLS)).toBe(saved);
  });

  it("does not claim progress for visitors who never started, or trip on bad data", () => {
    // The full site writes its empty starting state for every visitor.
    visit(FullApp, "/");
    cleanup();
    expect(localStorage.getItem(SKILLS)).toBeTruthy();
    expect(hasSavedCourse()).toBe(false);
    for (const junk of ["{", "null", "[]", '"x"', '{"modules":5}', '{"modules":[null]}']) {
      localStorage.setItem(SKILLS, junk);
      expect(hasSavedCourse(), junk).toBe(false);
    }
    localStorage.setItem(LENNY, JSON.stringify({ selectedTopic: "Growth", modules: [] }));
    expect(hasSavedCourse()).toBe(true);
  });

  it("the page source no longer advertises courses", () => {
    const shell = readFileSync("index.html", "utf8");
    expect(shell).toMatch(/Hands-on AI courses/);
    const html = renderLaunchHtml(shell);
    expect(html).not.toMatch(/courses|Claude|og-image\.png/i);
    expect(html).toContain("og-challenge.png");
    for (const image of ["og-challenge.png", "og-reply-test.png"]) expect(statSync(`public/${image}`).size).toBeGreaterThan(10_000);
    expect(() => JSON.parse(/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1])).not.toThrow();
  });
});

describe("full mode", () => {
  it.each([
    ["/", /Stop watching tutorials/, "/"],
    ["/course", /Build Your First Claude Skill/, "/course/skills"],
    ["/course/skills", /Build Your First Claude Skill/, "/course/skills"],
    ["/course/skills/1", /Module 1/, "/course/skills/1"],
    ["/course/module/1", /Module 1/, "/course/skills/1"],
    ["/course/complete", /You built your first Claude Skill/, "/course/complete"],
    ["/course/lenny", /Build a PM Playbook/, "/course/lenny"],
    // With no topic chosen, a mission sends you to choose one.
    ["/course/lenny/1", /Build a PM Playbook/, "/course/lenny"],
    ["/course/lenny/complete", /You built your first AI playbook/, "/course/lenny/complete"],
  ])("%s is the original page", async (url, text, address) => {
    visit(FullApp, url);
    await waitFor(() => expect(document.getElementById("root")?.textContent ?? document.body.textContent).toMatch(text));
    expect(window.location.pathname).toBe(address);
    expect(document.body.textContent).not.toMatch(/Courses are coming soon|Page not found/);
  });
});

describe("isolation", () => {
  /** Every project file that `entry` can reach, following static and dynamic imports. */
  function reach(entry: string, seen = new Set<string>()): Set<string> {
    if (seen.has(entry)) return seen;
    seen.add(entry);
    if (/\.(webp|css)$/.test(entry)) return seen;
    for (const [, spec] of readFileSync(entry, "utf8").matchAll(/(?:from|import)\s*\(?\s*['"]((?:@\/|\.)[^'"]+)['"]/g)) {
      const base = spec.startsWith("@/") ? path.resolve("src", spec.slice(2)) : path.resolve(path.dirname(entry), spec);
      const file = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find((f) => /\.(tsx?|json|webp|css)$/.test(f) && statSync(f, { throwIfNoEntry: false })?.isFile());
      if (!file) throw new Error(`cannot resolve ${spec} from ${entry}`);
      reach(file, seen);
    }
    return seen;
  }
  const relative = (files: Set<string>) => [...files].map((f) => path.relative(process.cwd(), f));

  it("launch mode cannot reach a course page, course state or a course evaluator", () => {
    const files = relative(reach(path.resolve("src/launch/LaunchApp.tsx")));
    expect(files).toContain("src/pages/ReplyTest.tsx");
    expect(files.filter((f) => /Course(?!sComingSoon)|Lesson|Lenny|lenny|HomePage|Evaluator|workspaces|courseData/.test(f))).toEqual([]);
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/functions\.invoke/);
  });

  it("the Reply Test never touches the Supabase client, and calls only its own endpoint", () => {
    const files = relative(reach(path.resolve("src/pages/ReplyTest.tsx")));
    expect(files.filter((f) => /integrations\/supabase/.test(f))).toEqual([]);
    const endpoints = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/functions\/v1\/([a-z-]+)/g)].map((m) => m[1]));
    expect(new Set(endpoints)).toEqual(new Set(["reply-test"]));
    const courseFunctions = readdirSync("supabase/functions").filter((d) => !d.startsWith("_") && d !== "reply-test");
    expect(courseFunctions.length).toBeGreaterThan(0);
    for (const f of files) for (const name of courseFunctions) expect(readFileSync(f, "utf8").includes(name), `${f} mentions ${name}`).toBe(false);
  });
});
