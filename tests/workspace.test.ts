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
      packageManager?: string;
      repository?: { url?: string };
    };
    expect(pkg.license).toBe("GPL-3.0");
    expect(pkg.packageManager).toContain("pnpm@");
    expect(pkg.repository?.url).toBe("git@github.com:kashima19960/chinese-chess.git");
  });

  it("excludes private local agent memory directories from git", () => {
    const gitignore = readFileSync(resolve(rootDir, ".gitignore"), "utf8");
    expect(gitignore).toContain(".agents/");
    expect(gitignore).toContain(".gemini/");
  });

  it("includes GitHub Actions CI, Release Assets workflows, docs, and engine notices", () => {
    const ciPath = resolve(rootDir, ".github/workflows/ci.yml");
    const releasePath = resolve(rootDir, ".github/workflows/release-assets.yml");
    const readmePath = resolve(rootDir, "README.md");
    const archPath = resolve(rootDir, "docs/architecture.md");
    const engineNotice = resolve(rootDir, "apps/app/public/engines/pikafish/NOTICE.md");

    expect(existsSync(ciPath)).toBe(true);
    expect(existsSync(releasePath)).toBe(true);
    expect(existsSync(readmePath)).toBe(true);
    expect(existsSync(archPath)).toBe(true);
    expect(existsSync(engineNotice)).toBe(true);

    const releaseYml = readFileSync(releasePath, "utf8");
    expect(releaseYml).toContain("contents: write");
    expect(releaseYml).toContain("tauri-apps/tauri-action");
    expect(releaseYml).toContain("chinese-chess-web-dist.zip");

    const readme = readFileSync(readmePath, "utf8");
    expect(readme).toContain("GPL-3.0");
    expect(readme).toContain("Pikafish");
    expect(readme).toContain("pnpm dev:web");
  });
});
