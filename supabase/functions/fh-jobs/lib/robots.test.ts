import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { robotsVerdict } from "./robots";

// robots.txt files read 2026-11-30, cut: Figma names ClaudeBot and GPTBot and shuts them out of everything but its
// pricing pages; Retool names them and allows them; Ramp shuts every robot out of a few paths.
const file = (name: string) => readFileSync(new URL(`../fixtures/careers/${name}`, import.meta.url), "utf8");

describe("robotsVerdict on real files", () => {
  it("Figma: shut, because it names AI agents and keeps them out of the careers page", () => {
    expect(robotsVerdict(file("figma-robots.txt"), "/careers")).toBe("ai");
    expect(robotsVerdict(file("figma-robots.txt"), "/")).toBe("ai");
  });
  it("Retool: open, it names AI agents only to allow them", () => {
    expect(robotsVerdict(file("retool-robots.txt"), "/careers")).toBe("allowed");
    expect(robotsVerdict(file("retool-robots.txt"), "/reachability-test/x")).toBe("disallowed");
  });
  it("Ramp: open except the listed paths, with * and $ patterns", () => {
    const ramp = file("ramp-robots.txt");
    expect(robotsVerdict(ramp, "/careers")).toBe("allowed");
    expect(robotsVerdict(ramp, "/partners/acme")).toBe("disallowed");
    expect(robotsVerdict(ramp, "/report.csv")).toBe("disallowed");
    expect(robotsVerdict(ramp, "/ramp-at-60-billion-and-more")).toBe("disallowed");
  });
});

describe("robotsVerdict rules", () => {
  it("allows everything when the file is empty, missing (null) or holds no rules", () => {
    expect(robotsVerdict("", "/careers")).toBe("allowed");
    expect(robotsVerdict(null, "/careers")).toBe("allowed");
    expect(robotsVerdict("<!doctype html><html>not a robots file</html>", "/careers")).toBe("allowed");
    expect(robotsVerdict("User-agent: *\nDisallow:\n", "/careers")).toBe("allowed");
  });
  it("obeys the group naming Foothold over the * group", () => {
    const txt = "User-agent: *\nDisallow: /\n\nUser-agent: Foothold\nAllow: /\n";
    expect(robotsVerdict(txt, "/careers")).toBe("allowed");
    expect(robotsVerdict("User-agent: *\nAllow: /\n\nuser-agent: foothold\ndisallow: /careers\n", "/careers")).toBe("disallowed");
  });
  it("takes the longest matching rule, and Allow on a tie", () => {
    const txt = "User-agent: *\nDisallow: /company/\nAllow: /company/careers\n";
    expect(robotsVerdict(txt, "/company/careers")).toBe("allowed");
    expect(robotsVerdict(txt, "/company/about")).toBe("disallowed");
    expect(robotsVerdict("User-agent: *\nDisallow: /careers\nAllow: /careers\n", "/careers")).toBe("allowed");
  });
  it("shares one group's rules among the user-agent lines written together, and ignores comments", () => {
    const txt = "User-agent: Googlebot\nUser-agent: *  # everyone\nDisallow: /jobs # no\n";
    expect(robotsVerdict(txt, "/jobs")).toBe("disallowed");
    expect(robotsVerdict(txt, "/careers")).toBe("allowed");
  });
  it("matches $ as the end and * as any run, on the path with its query", () => {
    const txt = "User-agent: *\nDisallow: /*?ref=\nDisallow: /*.php$\n";
    expect(robotsVerdict(txt, "/careers?ref=home")).toBe("disallowed");
    expect(robotsVerdict(txt, "/index.php")).toBe("disallowed");
    expect(robotsVerdict(txt, "/index.php5")).toBe("allowed");
  });
  it("counts an AI agent's group only when it keeps that agent off the path", () => {
    const blog = "User-agent: ClaudeBot\nDisallow: /blog/\n\nUser-agent: *\nAllow: /\n";
    expect(robotsVerdict(blog, "/careers")).toBe("allowed");
    expect(robotsVerdict(blog, "/blog/post")).toBe("ai");
    expect(robotsVerdict("User-agent: anthropic-ai\nDisallow: /\n", "/careers")).toBe("ai");
    expect(robotsVerdict("User-agent: CCBot\nDisallow: /\n", "/")).toBe("ai");
  });
  it("stays fast on a hostile pattern", () => {
    const txt = `User-agent: *\nDisallow: /${"*a".repeat(200)}b\n`;
    const t = Date.now();
    expect(robotsVerdict(txt, `/${"a".repeat(2000)}`)).toBe("allowed");
    expect(Date.now() - t).toBeLessThan(500);
  });
});
