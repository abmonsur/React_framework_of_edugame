import { describe, expect, it } from "vitest";
import { prepareLegacyBody } from "./LegacyGameHost";
describe("legacy shell adapter", () => {
  it("keeps markup, strips scripts, and scopes relative assets", () => {
    const result = prepareLegacyBody('<body class="pre-auth"><img src="./logo.png"><main id="game"></main><script src="app.js"></script></body>');
    expect(result.classes).toBe("pre-auth");
    expect(result.markup).toContain('src="/legacy/logo.png"');
    expect(result.markup).not.toContain("script");
  });
});
