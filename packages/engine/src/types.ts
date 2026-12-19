import type { Move } from "@xiangqi/core";

export type EngineDifficulty = "easy" | "medium" | "hard" | "master";

export type EngineBackendKind =
  | "pikafish-wasm-simd"
  | "pikafish-wasm-nosimd"
  | "pikafish-wasm-mt"
  | "pikafish-native-sidecar";

export interface DifficultyProfile {
  readonly id: EngineDifficulty;
  readonly label: string;
  readonly maxDepth: number;
  readonly maxNodes?: number;
  readonly movetimeMs: number;
}

export const DIFFICULTY_PROFILES: Readonly<Record<EngineDifficulty, DifficultyProfile>> = {
  easy: {
    id: "easy",
    label: "入门",
    maxDepth: 2,
    maxNodes: 350,
    movetimeMs: 200,
  },
  medium: {
    id: "medium",
    label: "进阶",
    maxDepth: 6,
    movetimeMs: 450,
  },
  hard: {
    id: "hard",
    label: "高手",
    maxDepth: 11,
    movetimeMs: 1200,
  },
  master: {
    id: "master",
    label: "大师",
    maxDepth: 16,
    movetimeMs: 2600,
  },
};

export interface EngineThinkingInfo {
  depth?: number;
  seldepth?: number;
  /** Score in centipawns from the side-to-move's perspective */
  scoreCp?: number;
  /** Mate in N moves (positive = side-to-move mates, negative = gets mated) */
  scoreMate?: number;
  nodes?: number;
  nps?: number;
  pv?: string[];
  message?: string;
}

export interface EngineStatus {
  readonly ready: boolean;
  readonly thinking: boolean;
  readonly backend: EngineBackendKind;
  readonly loadingProgress: number;
  readonly engineName: string | null;
  readonly error: string | null;
}

export interface ThinkRequest {
  /** Starting FEN before `uciMoves` (usually INITIAL_FEN or custom endgame FEN) */
  readonly initialFen: string;
  /** Sequence of UCI moves played since `initialFen` (e.g. ["h2e2", "h9g7"]) */
  readonly uciMoves: ReadonlyArray<string>;
  readonly difficulty: EngineDifficulty;
  readonly onProgress?: (info: EngineThinkingInfo) => void;
}

export interface ThinkResult {
  readonly uci: string;
  readonly move: Move;
  readonly ponderUci?: string;
  readonly info: EngineThinkingInfo;
  readonly elapsedMs: number;
}
