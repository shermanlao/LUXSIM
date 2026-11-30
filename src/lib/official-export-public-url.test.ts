import { describe, expect, it } from "vitest";
import { officialPublicHref } from "./official-export-public-url";

const page = {
  protocol: "http:",
  hostname: "export.example",
  host: "export.example:8088",
  origin: "http://export.example:8088",
  port: "8088",
};

describe("officialPublicHref", () => {
  it("adds the current port when the stored host matches but omits it", () => {
    expect(officialPublicHref("http://export.example/view/token-abc", page)).toBe(
      "http://export.example:8088/view/token-abc"
    );
  });

  it("does not invent a hostname when the stored host is different", () => {
    expect(officialPublicHref("https://other.example/view/token-abc", page)).toBe(
      "https://other.example/view/token-abc"
    );
  });

  it("rewrites a matching website origin the same way", () => {
    expect(officialPublicHref("http://export.example", page)).toBe("http://export.example:8088/");
  });
});
