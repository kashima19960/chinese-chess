import { uciToMove } from "@xiangqi/core";
import type { EngineTransport, IXiangqiEngine } from "./interface";
import { formatGoCommand, formatPositionCommand, parseUciLine } from "./protocol";
import {
  DIFFICULTY_PROFILES,
  type EngineBackendKind,
  type EngineStatus,
  type EngineThinkingInfo,
  type ThinkRequest,
  type ThinkResult,
} from "./types";

export interface PikafishWasmEngineOptions {
  /** Base path to the directory containing pikafish-worker.js & kuihuafish WASM files */
  assetBaseUrl?: string;
  /** Optional custom transport factory (primarily for unit tests) */
  createTransport?: () => EngineTransport;
  /** Hard safety timeout added on top of difficulty movetimeMs */
  safetyTimeoutBufferMs?: number;
  /** Hash table size in MB passed via `setoption name Hash value <MB>` */
  hashMb?: number;
}

interface PendingSearch {
  resolve: (result: ThinkResult) => void;
  reject: (reason: Error) => void;
  startedAt: number;
  info: EngineThinkingInfo;
  onProgress?: (info: EngineThinkingInfo) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Default Web Worker transport loading `pikafish-worker.js` as a classic Worker.
 * Runs cleanly on Web, Tauri Desktop, and Tauri Mobile without blocking the UI thread.
 */
export function createBrowserPikafishWorkerTransport(
  assetBaseUrl = "/engines/pikafish",
): EngineTransport {
  const normalizedBase = assetBaseUrl.endsWith("/") ? assetBaseUrl.slice(0, -1) : assetBaseUrl;
  const workerUrl = `${normalizedBase}/pikafish-worker.js`;
  const worker = new Worker(workerUrl);

  let stdoutHandler: ((line: string) => void) | null = null;
  let stderrHandler: ((line: string) => void) | null = null;
  let readyHandler: ((info?: { backend?: EngineBackendKind }) => void) | null = null;
  let progressHandler: ((progress: number) => void) | null = null;
  let errorHandler: ((error: Error) => void) | null = null;

  worker.onmessage = (
    event: MessageEvent<{
      ready?: boolean;
      backend?: EngineBackendKind;
      progress?: number;
      output?: string;
      stderr?: string;
      error?: string;
    }>,
  ) => {
    const payload = event.data;
    if (!payload) return;
    if (typeof payload.progress === "number") {
      progressHandler?.(payload.progress);
    }
    if (payload.ready) {
      readyHandler?.({ backend: payload.backend });
      return;
    }
    if (typeof payload.output === "string") {
      stdoutHandler?.(payload.output);
      return;
    }
    if (typeof payload.stderr === "string") {
      stderrHandler?.(payload.stderr);
      return;
    }
    if (typeof payload.error === "string") {
      errorHandler?.(new Error(payload.error));
    }
  };

  worker.onerror = (event: ErrorEvent) => {
    errorHandler?.(new Error(event.message || "Pikafish Web Worker crashed"));
  };

  return {
    sendCommand(command: string) {
      worker.postMessage(command);
    },
    onStdout(handler) {
      stdoutHandler = handler;
    },
    onStderr(handler) {
      stderrHandler = handler;
    },
    onReady(handler) {
      readyHandler = handler;
    },
    onProgress(handler) {
      progressHandler = handler;
    },
    onError(handler) {
      errorHandler = handler;
    },
    terminate() {
      worker.terminate();
    },
  };
}

export class PikafishWasmEngine implements IXiangqiEngine {
  private readonly assetBaseUrl: string;
  private readonly createTransportFn: () => EngineTransport;
  private readonly safetyTimeoutBufferMs: number;
  private readonly hashMb: number;

  private transport: EngineTransport | null = null;
  private initPromise: Promise<void> | null = null;
  private pendingSearch: PendingSearch | null = null;
  private uciHandshakeWaiter: {
    stage: "uci" | "ready";
    resolve: () => void;
    reject: (err: Error) => void;
  } | null = null;

  private status: EngineStatus = {
    ready: false,
    thinking: false,
    backend: "pikafish-wasm-simd",
    loadingProgress: 0,
    engineName: null,
    error: null,
  };

  constructor(options: PikafishWasmEngineOptions = {}) {
    this.assetBaseUrl = options.assetBaseUrl ?? "/engines/pikafish";
    this.createTransportFn =
      options.createTransport ?? (() => createBrowserPikafishWorkerTransport(this.assetBaseUrl));
    this.safetyTimeoutBufferMs = options.safetyTimeoutBufferMs ?? 12000;
    this.hashMb = options.hashMb ?? 16;
  }

  public getStatus(): EngineStatus {
    return { ...this.status };
  }

  public async init(): Promise<void> {
    if (this.status.ready && this.transport) {
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.status = {
      ...this.status,
      ready: false,
      loadingProgress: 0.05,
      error: null,
    };

    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const transport = this.createTransportFn();
        this.transport = transport;

        let settled = false;
        const initTimeout = setTimeout(() => {
          if (!settled) {
            settled = true;
            const err = new Error("Pikafish WASM engine initialization timed out.");
            this.status = { ...this.status, ready: false, error: err.message };
            this.uciHandshakeWaiter = null;
            this.initPromise = null;
            reject(err);
          }
        }, 30000);

        const finishSuccess = () => {
          if (!settled) {
            settled = true;
            clearTimeout(initTimeout);
            this.uciHandshakeWaiter = null;
            this.status = {
              ...this.status,
              ready: true,
              loadingProgress: 1,
              error: null,
            };
            resolve();
          }
        };

        const finishFailure = (err: Error) => {
          this.status = {
            ...this.status,
            ready: false,
            thinking: false,
            error: err.message,
          };
          if (!settled) {
            settled = true;
            clearTimeout(initTimeout);
            this.uciHandshakeWaiter = null;
            this.initPromise = null;
            reject(err);
          }
          if (this.pendingSearch) {
            const pending = this.pendingSearch;
            this.pendingSearch = null;
            clearTimeout(pending.timer);
            pending.reject(err);
          }
        };

        transport.onProgress?.((progress) => {
          this.status = {
            ...this.status,
            loadingProgress: Math.min(0.95, Math.max(this.status.loadingProgress, progress)),
          };
        });

        transport.onError((err) => {
          finishFailure(err);
        });

        transport.onStderr((line) => {
          if (this.pendingSearch) {
            this.pendingSearch.info.message = line;
            this.pendingSearch.onProgress?.({ ...this.pendingSearch.info });
          }
        });

        transport.onStdout((line) => {
          this.handleStdoutLine(line);
        });

        transport.onReady((meta) => {
          if (meta?.backend) {
            this.status = { ...this.status, backend: meta.backend };
          }
          this.uciHandshakeWaiter = {
            stage: "uci",
            resolve: finishSuccess,
            reject: finishFailure,
          };
          transport.sendCommand("uci");
        });
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        this.status = { ...this.status, ready: false, error: error.message };
        this.initPromise = null;
        reject(error);
      }
    });

    return this.initPromise;
  }

  public async think(request: ThinkRequest): Promise<ThinkResult> {
    if (!this.status.ready || !this.transport) {
      await this.init();
    }

    if (this.pendingSearch) {
      this.stop();
      await this.init();
    }

    const activeTransport = this.transport;
    if (!activeTransport) {
      throw new Error("Pikafish engine transport is unavailable.");
    }

    const profile = DIFFICULTY_PROFILES[request.difficulty];
    const startedAt = Date.now();
    this.status = { ...this.status, thinking: true, error: null };

    return new Promise<ThinkResult>((resolve, reject) => {
      const hardTimeoutMs = profile.movetimeMs + this.safetyTimeoutBufferMs;
      const timer = setTimeout(() => {
        if (this.pendingSearch) {
          this.pendingSearch = null;
          this.status = { ...this.status, thinking: false, error: "Pikafish search timed out." };
          this.resetTransport();
          reject(new Error("Pikafish search timed out."));
        }
      }, hardTimeoutMs);

      this.pendingSearch = {
        resolve,
        reject,
        startedAt,
        info: {},
        onProgress: request.onProgress,
        timer,
      };

      activeTransport.sendCommand(formatPositionCommand(request.initialFen, request.uciMoves));
      activeTransport.sendCommand(formatGoCommand(profile));
    });
  }

  public stop(): void {
    if (this.pendingSearch) {
      const pending = this.pendingSearch;
      this.pendingSearch = null;
      clearTimeout(pending.timer);
      this.status = { ...this.status, thinking: false };
      pending.reject(new Error("Search cancelled."));
    }
    // Single-threaded WASM runs synchronously inside a search call; restarting the worker
    // guarantees instant cancellation with zero stale `bestmove` leakage.
    this.resetTransport();
  }

  public dispose(): void {
    if (this.pendingSearch) {
      const pending = this.pendingSearch;
      this.pendingSearch = null;
      clearTimeout(pending.timer);
      pending.reject(new Error("Engine disposed."));
    }
    this.resetTransport();
  }

  private resetTransport(): void {
    if (this.transport) {
      this.transport.terminate();
      this.transport = null;
    }
    this.initPromise = null;
    this.uciHandshakeWaiter = null;
    this.status = {
      ...this.status,
      ready: false,
      thinking: false,
      loadingProgress: 0,
    };
  }

  private handleStdoutLine(rawLine: string): void {
    const parsed = parseUciLine(rawLine);

    if (parsed.kind === "id" && parsed.field === "name") {
      this.status = { ...this.status, engineName: parsed.value };
      return;
    }

    if (this.uciHandshakeWaiter) {
      if (parsed.kind === "uciok" && this.uciHandshakeWaiter.stage === "uci") {
        this.uciHandshakeWaiter.stage = "ready";
        this.transport?.sendCommand(`setoption name Hash value ${this.hashMb}`);
        this.transport?.sendCommand("isready");
        return;
      }
      if (parsed.kind === "readyok" && this.uciHandshakeWaiter.stage === "ready") {
        const waiter = this.uciHandshakeWaiter;
        this.uciHandshakeWaiter = null;
        waiter.resolve();
        return;
      }
    }

    const pending = this.pendingSearch;
    if (!pending) {
      return;
    }

    if (parsed.kind === "info") {
      Object.assign(pending.info, parsed.info);
      pending.onProgress?.({ ...pending.info });
      return;
    }

    if (parsed.kind === "bestmove") {
      this.pendingSearch = null;
      clearTimeout(pending.timer);
      this.status = { ...this.status, thinking: false, error: null };

      const move = uciToMove(parsed.uci);
      if (!move) {
        pending.reject(new Error(`Engine returned invalid or empty bestmove: "${parsed.uci}"`));
        return;
      }

      pending.resolve({
        uci: parsed.uci,
        move,
        ponderUci: parsed.ponder,
        info: { ...pending.info },
        elapsedMs: Date.now() - pending.startedAt,
      });
    }
  }
}
