// @vitest-environment node
import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, type Options } from "tsup";
import configs from "../../tsup.config";

describe("identity.iife.js", () => {
  it("has no process.env reference, so bundled React loads in a browser", async () => {
    const iife = (configs as Options[]).find((c) =>
      (c.format as string[]).includes("iife"),
    )!;
    const outDir = mkdtempSync(join(tmpdir(), "identity-iife-"));
    try {
      await build({ ...iife, outDir, silent: true, config: false });
      const code = readFileSync(join(outDir, "identity.iife.js"), "utf8");
      expect(/process\.env/.test(code)).toBe(false);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);
});
