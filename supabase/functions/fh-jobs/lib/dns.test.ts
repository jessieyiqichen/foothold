import { describe, expect, it } from "vitest";
import { hostChecker, isPrivateIp, lookupWith } from "./dns";

describe("isPrivateIp", () => {
  it("refuses private, loopback, link-local, CGNAT, metadata and reserved IPv4", () => {
    for (const ip of ["0.0.0.0", "10.1.2.3", "100.64.0.1", "100.100.100.200", "127.0.0.1", "169.254.169.254", "172.16.0.1",
      "172.31.255.255", "192.0.0.170", "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1",
      "240.0.0.1", "255.255.255.255"]) expect(isPrivateIp(ip), ip).toBe(true);
  });
  it("lets public IPv4 through, including the edges of the private ranges", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "76.76.21.21", "100.63.255.255", "100.128.0.0", "172.15.255.255", "172.32.0.0",
      "169.253.255.255", "192.169.0.1", "11.0.0.1"]) expect(isPrivateIp(ip), ip).toBe(false);
  });
  it("refuses private and special IPv6, including IPv4 hidden inside one", () => {
    for (const ip of ["::", "::1", "fc00::1", "fd00:ec2::254", "fe80::1", "FE80::abcd%en0", "ff02::1", "2001:db8::1", "100::1",
      "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe", "64:ff9b:1::1", "2002:0a00:0001::1",
      "2001:0:4136:e378::1", "::127.0.0.1"]) expect(isPrivateIp(ip), ip).toBe(true);
  });
  it("lets public IPv6 through", () => {
    for (const ip of ["2606:4700:4700::1111", "2a00:1450:4001:82a::200e", "::ffff:8.8.8.8", "2002:0808:0808::1", "64:ff9b::808:808"]) {
      expect(isPrivateIp(ip), ip).toBe(false);
    }
  });
  it("refuses anything it cannot read as an address", () => {
    for (const ip of ["", "localhost", "256.1.1.1", "1.2.3", "01.2.3.4x", "1::2::3", "12345::1", ":::", "g::1", null, 7]) {
      expect(isPrivateIp(ip as unknown as string), String(ip)).toBe(true);
    }
  });
});

describe("lookupWith", () => {
  it("takes A and AAAA answers together; one kind missing is fine", async () => {
    const lookup = lookupWith(async (host, type) => {
      if (type === "AAAA") throw new Error("no records");
      return host === "acme.ai" ? ["76.76.21.21"] : [];
    });
    expect(await lookup("acme.ai")).toEqual(["76.76.21.21"]);
  });
  it("throws when both fail or no address comes back", async () => {
    await expect(lookupWith(async () => { throw new Error("SERVFAIL"); })("acme.ai")).rejects.toThrow();
    await expect(lookupWith(async () => [])("acme.ai")).rejects.toThrow();
  });
});

describe("hostChecker", () => {
  it("is ok when every address is public, and asks once per host", async () => {
    let asked = 0;
    const check = hostChecker(async () => { asked++; return ["76.76.21.21", "2606:4700::1"]; });
    expect(await check("acme.ai")).toBe("ok");
    expect(await check("ACME.ai")).toBe("ok");
    expect(asked).toBe(1);
  });
  it("refuses a host with any private address", async () => {
    expect(await hostChecker(async () => ["76.76.21.21", "10.0.0.5"])("acme.ai")).toBe("private address");
  });
  it("fails closed when there is no resolver or it throws", async () => {
    expect(await hostChecker(undefined)("acme.ai")).toBe("dns-unchecked");
    expect(await hostChecker(async () => { throw new Error("PermissionDenied"); })("acme.ai")).toBe("dns-unchecked");
  });
});
