import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { runInThisContext } from "node:vm";
import { gunzipSync } from "node:zlib";
import { INITIAL_FEN, XiangqiGame } from "@xiangqi/core";
import { describe, expect, it } from "vitest";
import {
  DIFFICULTY_PROFILES,
  type EngineTransport,
  NativeSidecarAdapter,
  PikafishWasmEngine,
  formatGoCommand,
  formatPositionCommand,
  parseUciLine,
} from "../src/index";

function createMockTransport() {
  const sent: string[] = [];
  let stdoutHandler: ((line: string) => void) | null = null;
  let stderrHandler: ((line: string) => void) | null = null;
  let readyHandler: ((info?: { backend?: "pikafish-wasm-simd" }) => void) | null = null;
  let errorHandler: ((err: Error) => void) | null = null;
  let terminated = false;

  const transport: EngineTransport = {
    sendCommand(cmd) {
      sent.push(cmd);
      if (cmd === "uci") {
        stdoutHandler?.("id name KuihuaFish Mock");
        stdoutHandler?.("uciok");
      } else if (cmd === "isready") {
        stdoutHandler?.("readyok");
      } else if (cmd.startsWith("go ")) {
        stdoutHandler?.("info depth 6 seldepth 9 score cp 42 nodes 1500 nps 120000 pv h2e2 h9g7");
        stdoutHandler?.("bestmove h2e2 ponder h9g7");
      }
    },
    onStdout(h) {
      stdoutHandler = h;
    },
    onStderr(h) {
      stderrHandler = h;
    },
    onReady(h) {
      readyHandler = h;
      queueMicrotask(() => {
        readyHandler?.({ backend: "pikafish-wasm-simd" });
      });
    },
    onError(h) {
      errorHandler = h;
    },
    terminate() {
      terminated = true;
    },
  };

  return {
    transport,
    sent,
    triggerError: (err: Error) => errorHandler?.(err),
    triggerStderr: (line: string) => stderrHandler?.(line),
    isTerminated: () => terminated,
  };
}

describe("@xiangqi/engine UCI protocol & adapter", () => {
  it("formats UCI position and go commands cleanly", () => {
    expect(formatPositionCommand(INITIAL_FEN, [])).toBe("position startpos");
    expect(formatPositionCommand(INITIAL_FEN, ["h2e2", "h9g7"])).toBe(
      "position startpos moves h2e2 h9g7",
    );
    expect(formatPositionCommand("4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1", ["e0e1"])).toBe(
      "position fen 4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1 moves e0e1",
    );

    expect(formatGoCommand(DIFFICULTY_PROFILES.easy)).toContain("depth 2");
    expect(formatGoCommand(DIFFICULTY_PROFILES.easy)).toContain("nodes 350");
    expect(formatGoCommand(DIFFICULTY_PROFILES.master)).toContain("depth 16");
  });

  it("parses UCI id, info, score cp/mate, pv, and bestmove lines", () => {
    expect(parseUciLine("uciok")).toEqual({ kind: "uciok" });
    expect(parseUciLine("readyok")).toEqual({ kind: "readyok" });
    expect(parseUciLine("id name KuihuaFish dev")).toEqual({
      kind: "id",
      field: "name",
      value: "KuihuaFish dev",
    });

    const cpInfo = parseUciLine(
      "info depth 8 seldepth 12 score cp 55 nodes 4200 nps 180000 pv h2e2 h9g7",
    );
    expect(cpInfo).toEqual({
      kind: "info",
      info: {
        depth: 8,
        seldepth: 12,
        scoreCp: 55,
        scoreMate: undefined,
        nodes: 4200,
        nps: 180000,
        pv: ["h2e2", "h9g7"],
      },
    });

    const mateInfo = parseUciLine("info depth 10 score mate 2 pv a0a9");
    expect(mateInfo).toEqual({
      kind: "info",
      info: {
        depth: 10,
        scoreMate: 2,
        scoreCp: undefined,
        pv: ["a0a9"],
      },
    });

    expect(parseUciLine("bestmove h2e2 ponder h9g7")).toEqual({
      kind: "bestmove",
      uci: "h2e2",
      ponder: "h9g7",
    });
  });

  it("completes UCI handshake, thinks, and disposes cleanly with mock transport", async () => {
    const mock = createMockTransport();
    const engine = new PikafishWasmEngine({
      createTransport: () => mock.transport,
    });

    await engine.init();
    expect(engine.getStatus().ready).toBe(true);
    expect(engine.getStatus().engineName).toBe("KuihuaFish Mock");

    const progressUpdates: number[] = [];
    const result = await engine.think({
      initialFen: INITIAL_FEN,
      uciMoves: [],
      difficulty: "medium",
      onProgress: (info) => {
        if (info.depth !== undefined) {
          progressUpdates.push(info.depth);
        }
      },
    });

    expect(result.uci).toBe("h2e2");
    expect(result.move).toEqual({ from: { col: 7, row: 2 }, to: { col: 4, row: 2 } });
    expect(result.ponderUci).toBe("h9g7");
    expect(result.info.scoreCp).toBe(42);
    expect(progressUpdates).toContain(6);

    engine.dispose();
    expect(mock.isTerminated()).toBe(true);
    expect(engine.getStatus().ready).toBe(false);
  });

  it("exposes reserved NativeSidecarAdapter interface", async () => {
    const native = new NativeSidecarAdapter();
    expect(native.getStatus().backend).toBe("pikafish-native-sidecar");
    await expect(native.init()).rejects.toThrow();
  });

  it("runs a real KuihuaFish (Pikafish) WASM + NNUE search smoke test in Node", async () => {
    const engineDir = resolve(__dirname, "../../../apps/app/public/engines/pikafish");
    expect(existsSync(resolve(engineDir, "kuihuafish.js"))).toBe(true);
    expect(existsSync(resolve(engineDir, "kuihuafish.wasm"))).toBe(true);
    expect(existsSync(resolve(engineDir, "xiangqi-net.data"))).toBe(true);
    expect(existsSync(resolve(engineDir, "pikafish-worker.js"))).toBe(true);
    expect(existsSync(resolve(engineDir, "NOTICE.md"))).toBe(true);

    const scriptPath = resolve(engineDir, "kuihuafish.js");
    const cjsRequire = createRequire(scriptPath);
    const cjsModule = { exports: {} as Record<string, unknown> };
    const wrapper = runInThisContext(
      `(function(exports, require, module, __filename, __dirname) {\n${readFileSync(scriptPath, "utf8")}\n})`,
      { filename: scriptPath },
    ) as (
      exports: unknown,
      require: NodeRequire,
      module: { exports: unknown },
      filename: string,
      dirname: string,
    ) => void;
    wrapper(cjsModule.exports, cjsRequire, cjsModule, scriptPath, engineDir);

    const KuihuaFish = cjsModule.exports as unknown as (opts: {
      locateFile: (p: string) => string;
      preRun: Array<(m: { FS: { writeFile: (path: string, data: Uint8Array) => void } }) => void>;
    }) => Promise<{
      postMessage: (cmd: string) => void;
      addMessageListener: (cb: (line: string) => void) => void;
    }>;

    const netBytes = gunzipSync(readFileSync(resolve(engineDir, "xiangqi-net.data")));

    const engine = new PikafishWasmEngine({
      createTransport: () => {
        let stdoutCb: ((line: string) => void) | null = null;
        let readyCb: (() => void) | null = null;
        let errorCb: ((err: Error) => void) | null = null;
        let modRef: { postMessage: (cmd: string) => void } | null = null;

        void KuihuaFish({
          locateFile: (p) => resolve(engineDir, p),
          preRun: [
            (m) => {
              m.FS.writeFile("/xiangqi-c07e94a5c7cb.nnue", netBytes);
            },
          ],
        })
          .then((mod) => {
            modRef = mod;
            mod.addMessageListener((line) => stdoutCb?.(String(line)));
            readyCb?.();
          })
          .catch((err: unknown) => {
            errorCb?.(err instanceof Error ? err : new Error(String(err)));
          });

        return {
          sendCommand(cmd) {
            modRef?.postMessage(cmd);
          },
          onStdout(h) {
            stdoutCb = h;
          },
          onStderr() {},
          onReady(h) {
            readyCb = () => h({ backend: "pikafish-wasm-simd" });
            if (modRef) readyCb();
          },
          onError(h) {
            errorCb = h;
          },
          terminate() {
            modRef = null;
          },
        };
      },
    });

    await engine.init();
    expect(engine.getStatus().ready).toBe(true);
    expect(engine.getStatus().engineName).toContain("KuihuaFish");

    const game = new XiangqiGame();
    const thinkRes = await engine.think({
      initialFen: INITIAL_FEN,
      uciMoves: [],
      difficulty: "easy",
    });

    const playRes = game.play(thinkRes.move.from, thinkRes.move.to);
    expect(playRes.ok).toBe(true);
    engine.dispose();
  }, 20000);
});
