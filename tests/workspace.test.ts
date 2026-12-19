import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = resolve(__dirname, "..");

describe("workspace configuration", () => {
  it("declares GPL-3.0 license file and package metadata", () => {
    const licensePath = resolve(rootDir, "LICENSE");
    expect(existsSync(licensePath)).toBe(true);
    const licenseText = readFileSync(licensePath, "utf8");
    expect(licenseText).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(licenseText).toContain("Version 3, 29 June 2007");

    const pkg = JSON.parse(readFileSync(resolve(rootDir, "package.json"), "utf8")) as {
      license?: string;
      repository?: { url?: string };
    };
    expect(pkg.license).toBe("GPL-3.0");
    expect(pkg.repository?.url).toBe("git@github.com:kashima19960/chinese-chess.git");
  });

  it("excludes private local agent memory directories from git", () => {
    const gitignore = readFileSync(resolve(rootDir, ".gitignore"), "utf8");
    expect(gitignore).toContain(".agents/");
    expect(gitignore).toContain(".gemini/");
  });
});
