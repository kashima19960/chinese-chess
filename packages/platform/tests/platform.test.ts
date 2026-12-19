import { describe, expect, it } from "vitest";
import {
  BOARD_THEMES,
  createSafeStorage,
  detectRuntime,
  isValidBoardTheme,
  playChessSound,
  resolveTheme,
  supportsWasmSimd,
} from "../src/index";

describe("@xiangqi/platform adapters", () => {
  it("detects runtime capabilities safely in non-browser environments", () => {
    const info = detectRuntime();
    expect(info.target).toBe("web");
    expect(info.isTauri).toBe(false);
    expect(typeof info.wasmSimd).toBe("boolean");
    expect(typeof supportsWasmSimd()).toBe("boolean");
  });

  it("resolves theme preferences and validates board themes", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");

    expect(BOARD_THEMES.length).toBe(3);
    expect(isValidBoardTheme("sandalwood")).toBe(true);
    expect(isValidBoardTheme("ink-paper")).toBe(true);
    expect(isValidBoardTheme("celadon")).toBe(true);
    expect(isValidBoardTheme("unknown")).toBe(false);
  });

  it("falls back to in-memory storage when Storage backend is unavailable or throws", () => {
    const throwingStorage = {
      length: 0,
      clear() {},
      key() {
        return null;
      },
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("quota exceeded");
      },
      removeItem() {
        throw new Error("blocked");
      },
    } as Storage;

    const safe = createSafeStorage(throwingStorage);
    safe.setItem("k", "v");
    expect(safe.getItem("k")).toBe("v");
    safe.removeItem("k");
    expect(safe.getItem("k")).toBeNull();
  });

  it("executes chess sound synthesis safely without AudioContext", () => {
    expect(() => playChessSound(true, "move")).not.toThrow();
    expect(() => playChessSound(true, "capture")).not.toThrow();
    expect(() => playChessSound(true, "check")).not.toThrow();
    expect(() => playChessSound(false, "move")).not.toThrow();
  });
});
