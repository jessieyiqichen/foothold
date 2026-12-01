import { describe, expect, it } from "vitest";
import { HOME_PATH } from "./auth/routes";
import { TODAY_PATH, TRACKER_PATH } from "./cards/constants";
import { MATCHES_PATH } from "./matches/constants";
import { isCurrentLink, NAV_LINKS, PUBLIC_NAV_LINKS, WORDMARK } from "./nav";
import { CONNECTIONS_PATH } from "./connections/constants";
import { PROFILE_PATH } from "./profile/constants";

describe("the signed-in shell", () => {
  it("is named Foothold, never Nudge", () => {
    expect(WORDMARK).toBe("Foothold");
    expect(JSON.stringify(NAV_LINKS)).not.toMatch(/nudge/i);
  });

  // The Saved page is the tracker, and "Saved" is its first stage: the v2 walkthrough (2026-11-30) read "Saved 0" on a
  // page called Saved right after saving, so the page is named for what it is (user, 2026-11-30)
  // Connections took Companies' place (user, 2026-12-01; named People for its first hour): a company card already opens its roles
  it("links to Today, Jobs, Connections, Tracker and Profile, Today first because it is the front door", () => {
    expect(NAV_LINKS).toEqual([
      { href: TODAY_PATH, label: "Today" }, { href: MATCHES_PATH, label: "Jobs" }, { href: CONNECTIONS_PATH, label: "Connections" },
      { href: TRACKER_PATH, label: "Tracker" }, { href: PROFILE_PATH, label: "Profile" },
    ]);
    expect(NAV_LINKS[0].href).toBe(HOME_PATH);
  });

  it("shows a signed-out visitor Jobs and Connections only, and Companies to nobody", () => {
    expect(PUBLIC_NAV_LINKS).toEqual([{ href: MATCHES_PATH, label: "Jobs" }, { href: CONNECTIONS_PATH, label: "Connections" }]);
    expect([...NAV_LINKS, ...PUBLIC_NAV_LINKS].map((link) => link.label)).not.toContain("Companies");
  });
});

describe("isCurrentLink: which link is marked as the page you are on", () => {
  const [today, roles, connections, tracker, profile] = NAV_LINKS;

  it("marks the link of the page and of anything under it", () => {
    expect(isCurrentLink(today, "/today")).toBe(true);
    expect(isCurrentLink(tracker, "/tracker")).toBe(true);
    expect(isCurrentLink(roles, "/matches")).toBe(true);
    expect(isCurrentLink(profile, "/profile")).toBe(true);
    expect(isCurrentLink(profile, "/profile/anything")).toBe(true);
    expect(isCurrentLink(connections, "/connections")).toBe(true);
  });

  it("marks no link on a company page, now that Companies is out of the navigation", () => {
    for (const link of NAV_LINKS) expect(isCurrentLink(link, "/companies/4677"), link.label).toBe(false);
  });

  it("marks nothing on another page, on one that only starts with the same letters, or before the path is known", () => {
    expect(isCurrentLink(today, "/profile")).toBe(false);
    expect(isCurrentLink(today, "/matches")).toBe(false);
    expect(isCurrentLink(tracker, "/trackers")).toBe(false);
    expect(isCurrentLink(today, null)).toBe(false);
  });

  it("marks Jobs on its three landing pages, but not on Nudge's old /jobs or anything else under it", () => {
    for (const path of ["/jobs/internships", "/jobs/new-grad", "/jobs/remote"]) {
      expect(isCurrentLink(roles, path), path).toBe(true);
      expect(isCurrentLink(today, path), path).toBe(false);
    }
    expect(isCurrentLink(roles, "/jobs")).toBe(false);
    expect(isCurrentLink(roles, "/jobs/other")).toBe(false);
  });
});
