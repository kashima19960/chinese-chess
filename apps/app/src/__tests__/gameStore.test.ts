import { uciToMove } from "@xiangqi/core";
import type { EngineStatus, IXiangqiEngine, ThinkRequest, ThinkResult } from "@xiangqi/engine";
import { describe, expect, it } from "vitest";
import { createGameStore } from "../stores/useGameStore";

function createFakeEngine(responses: string[]): IXiangqiEngine & { calls: ThinkRequest[] } {
  let idx = 0;
  const calls: ThinkRequest[] = [];
  let ready = false;

  const status: EngineStatus = {
    ready: false,
    thinking: false,
    backend: "pikafish-wasm-simd",
    loadingProgress: 0,
    engineName: "Fake Pikafish",
    error: null,
  };

  return {
    calls,
    getStatus() {
      return { ...status, ready };
    },
    async init() {
      ready = true;
    },
    async think(request: ThinkRequest): Promise<ThinkResult> {
      calls.push(request);
      const uci = responses[idx++] ?? "h9g7";
      const move = uciToMove(uci);
      if (!move) {
        throw new Error(`Invalid fake UCI ${uci}`);
      }
      return {
        uci,
        move,
        info: { depth: 8, scoreCp: 35 },
        elapsedMs: 12,
      };
    },
    stop() {},
    dispose() {},
  };
}

describe("@xiangqi/app game store", () => {
  it("supports PvE play, AI response, smart 2-ply undo, and Chinese notation", async () => {
    const fakeEngine = createFakeEngine(["h9g7"]);
    const store = createGameStore(fakeEngine);

    await store.getState().initEngine();
    expect(store.getState().engineReady).toBe(true);

    // Select Red cannon at h2 (col=7, row=2) -> legalTargets populated
    await store.getState().clickSquare(7, 2);
    expect(store.getState().selectedSquare).toEqual({ col: 7, row: 2 });
    expect(store.getState().legalTargets.length).toBeGreaterThan(0);

    // Play 炮二平五 (h2 -> e2: col=4, row=2), triggering fake AI response h9g7 (马8进7)
    await store.getState().clickSquare(4, 2);
    expect(store.getState().snapshot.history.length).toBe(2);
    expect(store.getState().snapshot.history[0]?.notation).toBe("炮二平五");
    expect(store.getState().snapshot.history[1]?.notation).toBe("马8进7");
    expect(store.getState().snapshot.currentTurn).toBe("red");

    // Smart undo removes both AI + human moves
    store.getState().undo();
    expect(store.getState().snapshot.history.length).toBe(0);
    expect(store.getState().snapshot.currentTurn).toBe("red");
  });

  it("supports playing Black (AI moves first & board auto-flips)", async () => {
    const fakeEngine = createFakeEngine(["h2e2"]);
    const store = createGameStore(fakeEngine);

    await store.getState().newGame({ mode: "pve", humanSide: "black" });
    expect(store.getState().flipped).toBe(true);
    expect(store.getState().snapshot.history.length).toBe(1);
    expect(store.getState().snapshot.history[0]?.notation).toBe("炮二平五");
    expect(store.getState().snapshot.currentTurn).toBe("black");
  });

  it("requests AI hint with selectable strength and applies it on one click", async () => {
    const fakeEngine = createFakeEngine(["b0c2", "b9c7"]);
    const store = createGameStore(fakeEngine);

    store.getState().setHintDifficulty("master");
    expect(store.getState().hintDifficulty).toBe("master");

    await store.getState().requestHint();
    expect(fakeEngine.calls[0]?.difficulty).toBe("master");
    expect(store.getState().hintMove?.uci).toBe("b0c2");
    expect(store.getState().hintMove?.notation).toBe("马八进七");

    // Apply hint executes Red's move AND triggers AI response
    await store.getState().applyHint();
    expect(store.getState().hintMove).toBeNull();
    expect(store.getState().snapshot.history.length).toBe(2);
    expect(store.getState().snapshot.history[0]?.notation).toBe("马八进七");
    expect(store.getState().snapshot.history[1]?.notation).toBe("马2进3");
  });

  it("supports PvP mode, board flip, theme & board skin switching, FEN loading, and resign/draw", async () => {
    const fakeEngine = createFakeEngine([]);
    const store = createGameStore(fakeEngine);

    await store.getState().newGame({ mode: "pvp" });
    store.getState().toggleFlip();
    expect(store.getState().flipped).toBe(true);

    store.getState().setThemePreference("dark");
    expect(store.getState().resolvedTheme).toBe("dark");

    store.getState().setBoardTheme("celadon");
    expect(store.getState().boardTheme).toBe("celadon");

    const ok = await store.getState().loadFen("4k4/9/9/9/9/9/9/9/9/R2K5 w - - 0 1");
    expect(ok).toBe(true);
    expect(store.getState().snapshot.status).toBe("playing");

    store.getState().agreeDraw();
    expect(store.getState().snapshot.status).toBe("draw");

    await store.getState().newGame({ mode: "pvp" });
    store.getState().resign();
    expect(store.getState().snapshot.status).toBe("black_win");
  });
});
