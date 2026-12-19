import {
  type GameMode,
  type GameSnapshot,
  type Move,
  type Side,
  type Square,
  XiangqiGame,
  formatChineseNotation,
  getPiece,
  opponentOf,
  squaresEqual,
} from "@xiangqi/core";
import {
  type EngineDifficulty,
  type EngineThinkingInfo,
  type IXiangqiEngine,
  PikafishWasmEngine,
} from "@xiangqi/engine";
import {
  type BoardThemeId,
  type ResolvedTheme,
  type RuntimeInfo,
  type ThemePreference,
  applyBoardThemeToDocument,
  applyThemeToDocument,
  createSafeStorage,
  detectRuntime,
  getSystemPrefersDark,
  isValidBoardTheme,
  playChessSound,
  resolveTheme,
} from "@xiangqi/platform";
import { create } from "zustand";

const THEME_STORAGE_KEY = "xiangqi.theme";
const BOARD_THEME_STORAGE_KEY = "xiangqi.boardTheme";
const storage = createSafeStorage();

function loadInitialThemePreference(): ThemePreference {
  const saved = storage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") {
    return saved;
  }
  return "system";
}

function loadInitialBoardTheme(): BoardThemeId {
  const saved = storage.getItem(BOARD_THEME_STORAGE_KEY);
  return isValidBoardTheme(saved) ? saved : "sandalwood";
}

export interface HintSuggestion {
  readonly from: Square;
  readonly to: Square;
  readonly uci: string;
  readonly notation: string;
}

export interface GameStoreState {
  runtime: RuntimeInfo;
  mode: GameMode;
  humanSide: Side;
  difficulty: EngineDifficulty;
  hintDifficulty: EngineDifficulty;
  flipped: boolean;
  snapshot: GameSnapshot;
  selectedSquare: Square | null;
  legalTargets: Square[];
  hintMove: HintSuggestion | null;
  hintThinking: boolean;
  hintInfo: EngineThinkingInfo;
  hintElapsedMs: number | null;
  soundEnabled: boolean;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  boardTheme: BoardThemeId;
  engineReady: boolean;
  engineInitializing: boolean;
  engineName: string | null;
  aiThinking: boolean;
  aiInfo: EngineThinkingInfo;
  aiInfoSide: Side | null;
  aiLastElapsedMs: number | null;
  engineError: string | null;
  notice: string | null;

  initEngine: () => Promise<void>;
  clickSquare: (col: number, row: number) => Promise<void>;
  playMove: (from: Square, to: Square) => Promise<void>;
  requestHint: () => Promise<void>;
  applyHint: () => Promise<void>;
  clearHint: () => void;
  undo: () => void;
  resign: () => void;
  agreeDraw: () => void;
  toggleFlip: () => void;
  loadFen: (fen: string) => Promise<boolean>;
  newGame: (overrides?: {
    mode?: GameMode;
    humanSide?: Side;
    difficulty?: EngineDifficulty;
  }) => Promise<void>;
  setDifficulty: (difficulty: EngineDifficulty) => void;
  setHintDifficulty: (difficulty: EngineDifficulty) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setThemePreference: (pref: ThemePreference) => void;
  syncSystemTheme: (prefersDark: boolean) => void;
  setBoardTheme: (boardTheme: BoardThemeId) => void;
  clearNotice: () => void;
}

export function createGameStore(customEngine?: IXiangqiEngine) {
  const game = new XiangqiGame();
  const engine: IXiangqiEngine =
    customEngine ??
    new PikafishWasmEngine({
      assetBaseUrl: `${import.meta.env?.BASE_URL ?? "/"}engines/pikafish`,
    });

  let searchGeneration = 0;

  const initialPref = loadInitialThemePreference();
  const initialResolved = resolveTheme(initialPref, getSystemPrefersDark());
  const initialBoardTheme = loadInitialBoardTheme();
  applyThemeToDocument(initialResolved);
  applyBoardThemeToDocument(initialBoardTheme);

  return create<GameStoreState>((set, get) => {
    const triggerAiTurnIfNeeded = async () => {
      const state = get();
      if (state.mode !== "pve") return;
      if (state.snapshot.status !== "playing") return;

      const aiSide = opponentOf(state.humanSide);
      if (state.snapshot.currentTurn !== aiSide) return;

      const currentGen = ++searchGeneration;
      set({
        aiThinking: true,
        aiInfo: {},
        aiInfoSide: aiSide,
        engineError: null,
        notice: null,
      });

      try {
        if (!get().engineReady) {
          await get().initEngine();
        }
        if (currentGen !== searchGeneration) {
          return;
        }

        const latestSnap = get().snapshot;
        const result = await engine.think({
          initialFen: latestSnap.initialFen,
          uciMoves: latestSnap.history.map((m) => m.uci),
          difficulty: get().difficulty,
          onProgress: (info) => {
            if (currentGen === searchGeneration) {
              set({ aiInfo: info, aiInfoSide: aiSide });
            }
          },
        });

        if (currentGen !== searchGeneration) {
          return;
        }

        const moveRes = game.play(result.move.from, result.move.to);
        if (!moveRes.ok) {
          set({
            aiThinking: false,
            engineError: `AI 返回了非法走法 (${result.uci}): ${moveRes.message}`,
          });
          return;
        }

        const soundKind = moveRes.record.gaveCheck
          ? "check"
          : moveRes.record.captured
            ? "capture"
            : "move";
        playChessSound(get().soundEnabled, soundKind);

        set({
          snapshot: moveRes.snapshot,
          selectedSquare: null,
          legalTargets: [],
          aiThinking: false,
          aiInfo: result.info,
          aiInfoSide: aiSide,
          aiLastElapsedMs: result.elapsedMs,
        });
      } catch (err) {
        if (currentGen !== searchGeneration) {
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        if (message !== "Search cancelled.") {
          set({
            aiThinking: false,
            engineError: `Pikafish 引擎异常: ${message}`,
          });
        } else {
          set({ aiThinking: false });
        }
      }
    };

    return {
      runtime: detectRuntime(),
      mode: "pve",
      humanSide: "red",
      difficulty: "medium",
      hintDifficulty: "hard",
      flipped: false,
      snapshot: game.getSnapshot(),
      selectedSquare: null,
      legalTargets: [],
      hintMove: null,
      hintThinking: false,
      hintInfo: {},
      hintElapsedMs: null,
      soundEnabled: true,
      themePreference: initialPref,
      resolvedTheme: initialResolved,
      boardTheme: initialBoardTheme,
      engineReady: false,
      engineInitializing: false,
      engineName: null,
      aiThinking: false,
      aiInfo: {},
      aiInfoSide: null,
      aiLastElapsedMs: null,
      engineError: null,
      notice: null,

      async initEngine() {
        if (get().engineReady || get().engineInitializing) {
          return;
        }
        set({ engineInitializing: true, engineError: null });
        try {
          await engine.init();
          const st = engine.getStatus();
          set({
            engineReady: true,
            engineInitializing: false,
            engineName: st.engineName,
            engineError: null,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          set({
            engineReady: false,
            engineInitializing: false,
            engineError: `Pikafish 引擎初始化失败: ${message}`,
          });
        }
      },

      async clickSquare(col: number, row: number) {
        const state = get();
        if (state.snapshot.status !== "playing") return;
        if (state.hintThinking) return;
        if (
          state.mode === "pve" &&
          (state.aiThinking || state.snapshot.currentTurn !== state.humanSide)
        ) {
          return;
        }

        const clicked: Square = { col, row };
        const clickedPiece = getPiece(state.snapshot.board, col, row);

        // 1. If a piece is already selected and clicked square is a legal destination -> move!
        if (state.selectedSquare && state.legalTargets.some((t) => squaresEqual(t, clicked))) {
          await get().playMove(state.selectedSquare, clicked);
          return;
        }

        // 2. If clicked on a friendly piece of current turn -> select (or deselect if clicking same)
        if (clickedPiece && clickedPiece.side === state.snapshot.currentTurn) {
          if (squaresEqual(state.selectedSquare, clicked)) {
            set({ selectedSquare: null, legalTargets: [] });
            return;
          }
          const legalMoves: Move[] = game.getLegalMoves(clicked);
          set({
            selectedSquare: clicked,
            legalTargets: legalMoves.map((m) => m.to),
            notice: null,
          });
          return;
        }

        // 3. Otherwise clear selection
        if (state.selectedSquare) {
          set({ selectedSquare: null, legalTargets: [] });
        }
      },

      async playMove(from: Square, to: Square) {
        const state = get();
        if (state.snapshot.status !== "playing") return;
        if (state.hintThinking) return;
        if (
          state.mode === "pve" &&
          (state.aiThinking || state.snapshot.currentTurn !== state.humanSide)
        ) {
          return;
        }

        const res = game.play(from, to);
        if (!res.ok) {
          set({ notice: res.message, selectedSquare: null, legalTargets: [] });
          return;
        }

        const soundKind = res.record.gaveCheck ? "check" : res.record.captured ? "capture" : "move";
        playChessSound(state.soundEnabled, soundKind);

        set({
          snapshot: res.snapshot,
          selectedSquare: null,
          legalTargets: [],
          hintMove: null,
          hintInfo: {},
          hintElapsedMs: null,
          notice: null,
        });

        if (state.mode === "pve" && res.snapshot.status === "playing") {
          await triggerAiTurnIfNeeded();
        }
      },

      async requestHint() {
        const state = get();
        if (state.snapshot.status !== "playing") return;
        if (state.aiThinking || state.hintThinking) return;
        if (state.mode === "pve" && state.snapshot.currentTurn !== state.humanSide) {
          return;
        }

        const currentGen = ++searchGeneration;
        set({
          hintThinking: true,
          hintMove: null,
          hintInfo: {},
          hintElapsedMs: null,
          engineError: null,
          notice: null,
        });

        try {
          if (!get().engineReady) {
            await get().initEngine();
          }
          if (currentGen !== searchGeneration) {
            return;
          }

          const latest = get();
          const result = await engine.think({
            initialFen: latest.snapshot.initialFen,
            uciMoves: latest.snapshot.history.map((m) => m.uci),
            difficulty: latest.hintDifficulty,
            onProgress: (info) => {
              if (currentGen === searchGeneration) {
                set({ hintInfo: info });
              }
            },
          });

          if (currentGen !== searchGeneration) {
            return;
          }

          const snap = get().snapshot;
          const notation = formatChineseNotation(snap.board, result.move) || result.uci;
          set({
            hintThinking: false,
            hintMove: {
              from: result.move.from,
              to: result.move.to,
              uci: result.uci,
              notation,
            },
            hintInfo: result.info,
            hintElapsedMs: result.elapsedMs,
          });
        } catch (err) {
          if (currentGen !== searchGeneration) {
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          if (message !== "Search cancelled.") {
            set({
              hintThinking: false,
              engineError: `AI 提示计算失败: ${message}`,
            });
          } else {
            set({ hintThinking: false });
          }
        }
      },

      async applyHint() {
        const hint = get().hintMove;
        if (!hint) return;
        await get().playMove(hint.from, hint.to);
      },

      clearHint() {
        set({
          hintMove: null,
          hintInfo: {},
          hintElapsedMs: null,
        });
      },

      undo() {
        const state = get();
        if (state.snapshot.history.length === 0) return;

        if (state.aiThinking || state.hintThinking) {
          searchGeneration += 1;
          engine.stop();
          set({ aiThinking: false, hintThinking: false, engineReady: false });
        }

        let steps = 1;
        if (state.mode === "pve") {
          const aiSide = opponentOf(state.humanSide);
          const lastMove = state.snapshot.lastMove;
          if (lastMove && lastMove.side === aiSide && state.snapshot.history.length >= 2) {
            steps = 2;
          }
        }

        const nextSnapshot = game.undo(steps);
        set({
          snapshot: nextSnapshot,
          selectedSquare: null,
          legalTargets: [],
          hintMove: null,
          hintInfo: {},
          hintElapsedMs: null,
          notice: null,
          aiInfo: {},
        });

        if (
          state.mode === "pve" &&
          nextSnapshot.status === "playing" &&
          nextSnapshot.currentTurn !== state.humanSide
        ) {
          void triggerAiTurnIfNeeded();
        }
      },

      resign() {
        const state = get();
        if (state.snapshot.status !== "playing") return;
        if (state.aiThinking || state.hintThinking) {
          searchGeneration += 1;
          engine.stop();
          set({ aiThinking: false, hintThinking: false, engineReady: false });
        }
        const resignSide = state.mode === "pve" ? state.humanSide : state.snapshot.currentTurn;
        const nextSnapshot = game.resign(resignSide);
        set({
          snapshot: nextSnapshot,
          selectedSquare: null,
          legalTargets: [],
          hintMove: null,
          hintInfo: {},
          hintElapsedMs: null,
          notice: null,
        });
      },

      agreeDraw() {
        const state = get();
        if (state.snapshot.status !== "playing") return;
        if (state.aiThinking || state.hintThinking) {
          searchGeneration += 1;
          engine.stop();
          set({ aiThinking: false, hintThinking: false, engineReady: false });
        }
        const nextSnapshot = game.agreeDraw();
        set({
          snapshot: nextSnapshot,
          selectedSquare: null,
          legalTargets: [],
          hintMove: null,
          hintInfo: {},
          hintElapsedMs: null,
          notice: null,
        });
      },

      toggleFlip() {
        set((s) => ({ flipped: !s.flipped }));
      },

      async loadFen(fen: string) {
        const prev = get();
        if (prev.aiThinking || prev.hintThinking) {
          searchGeneration += 1;
          engine.stop();
          set({ aiThinking: false, hintThinking: false, engineReady: false });
        } else {
          searchGeneration += 1;
        }

        try {
          const nextSnapshot = game.loadFen(fen);
          set({
            snapshot: nextSnapshot,
            selectedSquare: null,
            legalTargets: [],
            hintMove: null,
            hintThinking: false,
            hintInfo: {},
            hintElapsedMs: null,
            aiThinking: false,
            aiInfo: {},
            aiLastElapsedMs: null,
            engineError: null,
            notice: "已成功导入 FEN 局面。",
          });

          if (
            prev.mode === "pve" &&
            nextSnapshot.status === "playing" &&
            nextSnapshot.currentTurn !== prev.humanSide
          ) {
            await triggerAiTurnIfNeeded();
          }
          return true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          set({ notice: `FEN 导入失败：${msg}` });
          return false;
        }
      },

      async newGame(overrides = {}) {
        const prev = get();
        if (prev.aiThinking || prev.hintThinking) {
          searchGeneration += 1;
          engine.stop();
          set({ aiThinking: false, hintThinking: false, engineReady: false });
        } else {
          searchGeneration += 1;
        }

        const nextMode = overrides.mode ?? prev.mode;
        const nextHumanSide = overrides.humanSide ?? prev.humanSide;
        const nextDifficulty = overrides.difficulty ?? prev.difficulty;
        const nextFlipped = nextMode === "pve" ? nextHumanSide === "black" : false;

        const nextSnapshot = game.reset();

        set({
          mode: nextMode,
          humanSide: nextHumanSide,
          difficulty: nextDifficulty,
          flipped: nextFlipped,
          snapshot: nextSnapshot,
          selectedSquare: null,
          legalTargets: [],
          hintMove: null,
          hintThinking: false,
          hintInfo: {},
          hintElapsedMs: null,
          aiThinking: false,
          aiInfo: {},
          aiInfoSide: null,
          aiLastElapsedMs: null,
          notice: null,
          engineError: null,
        });

        if (nextMode === "pve" && nextHumanSide === "black") {
          await triggerAiTurnIfNeeded();
        }
      },

      setDifficulty(difficulty) {
        set({ difficulty });
      },

      setHintDifficulty(hintDifficulty) {
        set({ hintDifficulty });
      },

      setSoundEnabled(soundEnabled) {
        set({ soundEnabled });
      },

      setThemePreference(themePreference) {
        storage.setItem(THEME_STORAGE_KEY, themePreference);
        const resolved = resolveTheme(themePreference, getSystemPrefersDark());
        applyThemeToDocument(resolved);
        set({ themePreference, resolvedTheme: resolved });
      },

      syncSystemTheme(prefersDark) {
        const pref = get().themePreference;
        const resolved = resolveTheme(pref, prefersDark);
        applyThemeToDocument(resolved);
        set({ resolvedTheme: resolved });
      },

      setBoardTheme(boardTheme) {
        storage.setItem(BOARD_THEME_STORAGE_KEY, boardTheme);
        applyBoardThemeToDocument(boardTheme);
        set({ boardTheme });
      },

      clearNotice() {
        set({ notice: null });
      },
    };
  });
}

export const useGameStore = createGameStore();
