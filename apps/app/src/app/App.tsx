import { type MoveRecord, type Side, pieceLabel, pieceValue } from "@xiangqi/core";
import { DIFFICULTY_PROFILES, type EngineDifficulty } from "@xiangqi/engine";
import { BOARD_THEMES, type ThemePreference, watchSystemTheme } from "@xiangqi/platform";
import { useEffect, useMemo, useState } from "react";
import { XiangqiBoard } from "../components/XiangqiBoard";
import { useGameStore } from "../stores/useGameStore";

const THEME_OPTIONS: ReadonlyArray<{ id: ThemePreference; label: string }> = [
  { id: "system", label: "跟随系统" },
  { id: "light", label: "浅色" },
  { id: "dark", label: "深色" },
];

const DIFFICULTY_LIST: ReadonlyArray<EngineDifficulty> = ["easy", "medium", "hard", "master"];

function formatScoreFromRedPerspective(
  scoreCp: number | undefined,
  scoreMate: number | undefined,
  side: Side | null,
): string {
  const sign = side === "black" ? -1 : 1;
  if (scoreMate !== undefined) {
    const redMate = scoreMate * sign;
    return redMate > 0 ? `红 ${redMate} 步杀` : `黑 ${Math.abs(redMate)} 步杀`;
  }
  if (scoreCp !== undefined) {
    const redCp = scoreCp * sign;
    if (Math.abs(redCp) < 15) return "均势 0.0";
    const pawns = (Math.abs(redCp) / 100).toFixed(1);
    return redCp > 0 ? `红优 +${pawns}` : `黑优 -${pawns}`;
  }
  return "-";
}

interface MovePairRow {
  readonly round: number;
  readonly red?: MoveRecord;
  readonly black?: MoveRecord;
}

export function App() {
  const {
    runtime,
    mode,
    humanSide,
    difficulty,
    hintDifficulty,
    flipped,
    snapshot,
    selectedSquare,
    legalTargets,
    hintMove,
    hintThinking,
    hintInfo,
    hintElapsedMs,
    soundEnabled,
    themePreference,
    resolvedTheme,
    boardTheme,
    engineReady,
    engineInitializing,
    aiThinking,
    aiInfo,
    aiInfoSide,
    aiLastElapsedMs,
    engineError,
    notice,
    initEngine,
    clickSquare,
    requestHint,
    applyHint,
    undo,
    resign,
    agreeDraw,
    toggleFlip,
    loadFen,
    newGame,
    setDifficulty,
    setHintDifficulty,
    setSoundEnabled,
    setThemePreference,
    syncSystemTheme,
    setBoardTheme,
  } = useGameStore();

  const [fenInput, setFenInput] = useState("");
  const [fenPanelOpen, setFenPanelOpen] = useState(false);

  useEffect(() => {
    void initEngine();
  }, [initEngine]);

  useEffect(() => {
    return watchSystemTheme((prefersDark) => {
      syncSystemTheme(prefersDark);
    });
  }, [syncSystemTheme]);

  const boardDisabled =
    snapshot.status !== "playing" ||
    hintThinking ||
    (mode === "pve" && (aiThinking || snapshot.currentTurn !== humanSide));

  const canRequestHint =
    snapshot.status === "playing" &&
    !aiThinking &&
    !hintThinking &&
    (mode === "pvp" || snapshot.currentTurn === humanSide);

  const movePairs = useMemo<MovePairRow[]>(() => {
    const rows: MovePairRow[] = [];
    for (const rec of snapshot.history) {
      if (rec.side === "red") {
        rows.push({ round: rows.length + 1, red: rec });
      } else {
        const last = rows[rows.length - 1];
        if (last && !last.black) {
          rows[rows.length - 1] = { ...last, black: rec };
        } else {
          rows.push({ round: rows.length + 1, black: rec });
        }
      }
    }
    return rows;
  }, [snapshot.history]);

  const materialBalance = useMemo(() => {
    const redCapturedValue = snapshot.captured.byRed.reduce(
      (sum, p) => sum + pieceValue(p.type),
      0,
    );
    const blackCapturedValue = snapshot.captured.byBlack.reduce(
      (sum, p) => sum + pieceValue(p.type),
      0,
    );
    return redCapturedValue - blackCapturedValue;
  }, [snapshot.captured]);

  const renderStatusText = () => {
    if (snapshot.status === "red_win") {
      if (snapshot.endReason === "resign") return "黑方认输，红方获胜！";
      if (snapshot.endReason === "stalemate") return "黑方困毙无子可动，红方获胜！";
      return "红方将死绝杀，红方获胜！";
    }
    if (snapshot.status === "black_win") {
      if (snapshot.endReason === "resign") return "红方认输，黑方获胜！";
      if (snapshot.endReason === "stalemate") return "红方困毙无子可动，黑方获胜！";
      return "黑方将死绝杀，黑方获胜！";
    }
    if (snapshot.status === "draw") {
      if (snapshot.endReason === "sixty_move_rule") return "连续 60 回合无吃子，自然限着判和！";
      if (snapshot.endReason === "insufficient_material") return "双方均无进攻子力，本局和棋！";
      if (snapshot.endReason === "threefold_repetition") return "局面三次重复，本局和棋！";
      return "双方协议和棋！";
    }
    if (hintThinking) {
      return `Pikafish 正在计算推荐着法（${DIFFICULTY_PROFILES[hintDifficulty].label}强度）...`;
    }
    if (mode === "pve" && aiThinking) {
      return "Pikafish AI 正在思考应手...";
    }

    const turnLabel = snapshot.currentTurn === "red" ? "红方回合" : "黑方回合";
    const checkSuffix = snapshot.inCheck ? " · 将军！" : "";
    if (mode === "pve") {
      return snapshot.currentTurn === humanSide
        ? `轮到您走棋（${turnLabel}${checkSuffix}）`
        : `AI 回合（${turnLabel}${checkSuffix}）`;
    }
    return `本地双人 · ${turnLabel}${checkSuffix}`;
  };

  const platformLabel =
    runtime.target === "desktop"
      ? "Desktop (Tauri)"
      : runtime.target === "mobile"
        ? "Mobile"
        : "Web";

  const handleCopyFen = async () => {
    try {
      await navigator.clipboard?.writeText(snapshot.fen);
      useGameStore.setState({ notice: "当前局面 FEN 已复制到剪贴板。" });
    } catch {
      setFenInput(snapshot.fen);
      setFenPanelOpen(true);
    }
  };

  const handleImportFen = async () => {
    if (!fenInput.trim()) return;
    const ok = await loadFen(fenInput);
    if (ok) {
      setFenPanelOpen(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-group">
          <div className="brand-seal" aria-hidden="true">
            帥
          </div>
          <div>
            <h1 className="brand-title">Chinese Chess 中国象棋</h1>
            <p className="brand-subtitle">
              三端通用 ({platformLabel}) · Pikafish / KuihuaFish 开源 NNUE 引擎 · GPL-3.0
            </p>
          </div>
        </div>

        <div className="header-controls">
          <div className="segmented" aria-label="棋盘风格">
            {BOARD_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`board-theme-${t.id}`}
                className={boardTheme === t.id ? "active" : ""}
                title={t.description}
                onClick={() => setBoardTheme(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="segmented" aria-label="明暗主题切换">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`theme-${opt.id}`}
                className={themePreference === opt.id ? "active" : ""}
                onClick={() => setThemePreference(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="main-grid">
        <section className="board-card">
          <div
            className={`status-banner ${
              snapshot.status !== "playing"
                ? "winner"
                : snapshot.inCheck
                  ? "check"
                  : engineError
                    ? "error"
                    : ""
            }`}
            data-testid="game-status"
          >
            <span className="turn-indicator">
              <span
                className={`side-pill ${
                  snapshot.winner
                    ? snapshot.winner
                    : snapshot.currentTurn === "red"
                      ? "red"
                      : "black"
                }`}
              >
                {snapshot.winner === "red"
                  ? "红"
                  : snapshot.winner === "black"
                    ? "黑"
                    : snapshot.currentTurn === "red"
                      ? "红"
                      : "黑"}
              </span>
              {renderStatusText()}
            </span>
            <span className="badge" data-testid="move-count">
              第 {snapshot.history.length} 步
            </span>
          </div>

          {notice && (
            <div className="toast-notice" role="alert" data-testid="game-notice">
              {notice}
            </div>
          )}

          {engineError && (
            <div className="toast-notice error" role="alert" data-testid="engine-error">
              {engineError}
            </div>
          )}

          <XiangqiBoard
            snapshot={snapshot}
            resolvedTheme={resolvedTheme}
            flipped={flipped}
            disabled={boardDisabled}
            selectedSquare={selectedSquare}
            legalTargets={legalTargets}
            hintMove={hintMove}
            onSquareClick={(col, row) => {
              void clickSquare(col, row);
            }}
          />

          <div className="captured-bar" data-testid="captured-bar">
            <div className="captured-row">
              <span className="captured-label red">红方吃子</span>
              <div className="captured-pieces">
                {snapshot.captured.byRed.length === 0 ? (
                  <span className="muted-dash">无</span>
                ) : (
                  snapshot.captured.byRed.map((p, idx) => (
                    <span key={`cap-r-${p.type}-${idx}`} className="mini-piece black">
                      {pieceLabel(p)}
                    </span>
                  ))
                )}
              </div>
              {materialBalance > 0 && <span className="material-diff red">+{materialBalance}</span>}
            </div>
            <div className="captured-row">
              <span className="captured-label black">黑方吃子</span>
              <div className="captured-pieces">
                {snapshot.captured.byBlack.length === 0 ? (
                  <span className="muted-dash">无</span>
                ) : (
                  snapshot.captured.byBlack.map((p, idx) => (
                    <span key={`cap-b-${p.type}-${idx}`} className="mini-piece red">
                      {pieceLabel(p)}
                    </span>
                  ))
                )}
              </div>
              {materialBalance < 0 && (
                <span className="material-diff black">+{Math.abs(materialBalance)}</span>
              )}
            </div>
          </div>
        </section>

        <aside className="side-panel">
          <div className="panel-card">
            <h2 className="panel-title">
              对局控制
              <span
                className={`badge ${aiThinking || hintThinking ? "thinking" : engineReady ? "ready" : ""}`}
                data-testid="engine-badge"
              >
                {hintThinking
                  ? "提示分析中"
                  : aiThinking
                    ? "Pikafish 思考中"
                    : engineReady
                      ? "Pikafish 就绪"
                      : engineInitializing
                        ? "加载 NNUE 中..."
                        : "未初始化"}
              </span>
            </h2>

            <div className="field-group">
              <span className="field-label">对战模式</span>
              <div className="btn-row">
                <button
                  type="button"
                  data-testid="mode-pve"
                  className={`btn ${mode === "pve" ? "active" : ""}`}
                  onClick={() => void newGame({ mode: "pve" })}
                >
                  人机对战 (AI)
                </button>
                <button
                  type="button"
                  data-testid="mode-pvp"
                  className={`btn ${mode === "pvp" ? "active" : ""}`}
                  onClick={() => void newGame({ mode: "pvp" })}
                >
                  本地双人
                </button>
              </div>
            </div>

            {mode === "pve" && (
              <>
                <div className="field-group">
                  <span className="field-label">玩家执子</span>
                  <div className="btn-row">
                    <button
                      type="button"
                      data-testid="side-red"
                      className={`btn ${humanSide === "red" ? "active" : ""}`}
                      onClick={() => void newGame({ humanSide: "red" })}
                    >
                      执红先手
                    </button>
                    <button
                      type="button"
                      data-testid="side-black"
                      className={`btn ${humanSide === "black" ? "active" : ""}`}
                      onClick={() => void newGame({ humanSide: "black" })}
                    >
                      执黑后手
                    </button>
                  </div>
                </div>

                <div className="field-group">
                  <span className="field-label">AI 难度（Pikafish NNUE）</span>
                  <div className="btn-row-4">
                    {DIFFICULTY_LIST.map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        data-testid={`diff-${diff}`}
                        className={`btn ${difficulty === diff ? "active" : ""}`}
                        onClick={() => setDifficulty(diff)}
                      >
                        {DIFFICULTY_PROFILES[diff].label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="btn-row-3">
              <button
                type="button"
                data-testid="btn-undo"
                className="btn"
                disabled={
                  snapshot.history.length === 0 ||
                  (mode === "pve" && humanSide === "black" && snapshot.history.length <= 1)
                }
                onClick={() => undo()}
              >
                悔棋
              </button>
              <button
                type="button"
                data-testid="btn-flip"
                className="btn"
                onClick={() => toggleFlip()}
              >
                翻转棋盘
              </button>
              <button
                type="button"
                data-testid="btn-restart"
                className="btn primary"
                onClick={() => void newGame()}
              >
                新对局
              </button>
            </div>

            <div className="btn-row" style={{ marginTop: 8 }}>
              <button
                type="button"
                data-testid="btn-resign"
                className="btn danger"
                disabled={snapshot.status !== "playing"}
                onClick={() => resign()}
              >
                认输
              </button>
              {mode === "pvp" && (
                <button
                  type="button"
                  data-testid="btn-draw"
                  className="btn"
                  disabled={snapshot.status !== "playing"}
                  onClick={() => agreeDraw()}
                >
                  协议和棋
                </button>
              )}
            </div>
          </div>

          <div className="panel-card">
            <h2 className="panel-title">
              AI 走法提示
              <span className="badge" data-testid="hint-strength-badge">
                {DIFFICULTY_PROFILES[hintDifficulty].label}强度
              </span>
            </h2>

            <div className="field-group">
              <span className="field-label">提示强度选择</span>
              <div className="btn-row-4">
                {DIFFICULTY_LIST.map((diff) => (
                  <button
                    key={`hint-${diff}`}
                    type="button"
                    data-testid={`hint-diff-${diff}`}
                    className={`btn ${hintDifficulty === diff ? "active" : ""}`}
                    disabled={hintThinking}
                    onClick={() => setHintDifficulty(diff)}
                  >
                    {DIFFICULTY_PROFILES[diff].label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              data-testid="btn-hint"
              className="btn primary full-width"
              disabled={!canRequestHint}
              onClick={() => void requestHint()}
            >
              {hintThinking ? "Pikafish 正在分析最佳着法..." : "获取 AI 提示"}
            </button>

            {hintMove && (
              <div className="hint-result-box" data-testid="hint-result">
                <div className="hint-result-meta">
                  <span className="hint-result-coord">
                    推荐着法：{hintMove.notation} ({hintMove.uci})
                  </span>
                  <span className="hint-result-detail">
                    强度：{DIFFICULTY_PROFILES[hintDifficulty].label}
                    {hintInfo.depth !== undefined ? ` · 深度 ${hintInfo.depth}` : ""}
                    {hintElapsedMs !== null ? ` · ${hintElapsedMs}ms` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="btn-apply-hint"
                  className="btn primary"
                  disabled={boardDisabled}
                  onClick={() => void applyHint()}
                >
                  采纳走法
                </button>
              </div>
            )}
          </div>

          {mode === "pve" && (
            <div className="panel-card">
              <h2 className="panel-title">Pikafish 引擎分析</h2>
              <div className="engine-stats">
                <div className="stat-box">
                  <span className="stat-value" data-testid="stat-depth">
                    {aiInfo.depth ?? "-"}
                  </span>
                  <span className="stat-label">搜索深度</span>
                </div>
                <div className="stat-box">
                  <span className="stat-value" data-testid="stat-score">
                    {formatScoreFromRedPerspective(aiInfo.scoreCp, aiInfo.scoreMate, aiInfoSide)}
                  </span>
                  <span className="stat-label">局面评估</span>
                </div>
                <div className="stat-box">
                  <span className="stat-value" data-testid="stat-time">
                    {aiLastElapsedMs !== null ? `${aiLastElapsedMs}ms` : "-"}
                  </span>
                  <span className="stat-label">上步耗时</span>
                </div>
              </div>
            </div>
          )}

          <div className="panel-card">
            <h2 className="panel-title">
              中文棋谱
              <span className="badge">{snapshot.history.length} 步</span>
            </h2>
            {movePairs.length === 0 ? (
              <p className="brand-subtitle" style={{ margin: 0 }}>
                尚未行棋，点击红方棋子查看可落点并开始对局。
              </p>
            ) : (
              <div className="history-table" data-testid="history-list">
                {movePairs.map((pair) => (
                  <div key={`round-${pair.round}`} className="history-row">
                    <span className="round-num">{pair.round}.</span>
                    <span
                      className={`move-cell red ${
                        pair.red && snapshot.lastMove?.moveNumber === pair.red.moveNumber
                          ? "latest"
                          : ""
                      }`}
                    >
                      {pair.red ? `${pair.red.notation}${pair.red.gaveCheck ? "将" : ""}` : ""}
                    </span>
                    <span
                      className={`move-cell black ${
                        pair.black && snapshot.lastMove?.moveNumber === pair.black.moveNumber
                          ? "latest"
                          : ""
                      }`}
                    >
                      {pair.black
                        ? `${pair.black.notation}${pair.black.gaveCheck ? "将" : ""}`
                        : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel-card">
            <h2 className="panel-title">音效与 FEN 残局</h2>
            <label className="toggle-row">
              <span>象棋木质音效（落子 / 吃子 / 将军）</span>
              <input
                type="checkbox"
                data-testid="toggle-sound"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
              />
            </label>
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button
                type="button"
                data-testid="btn-copy-fen"
                className="btn"
                onClick={() => void handleCopyFen()}
              >
                复制 FEN
              </button>
              <button
                type="button"
                data-testid="btn-toggle-fen"
                className="btn"
                onClick={() => {
                  setFenInput(snapshot.fen);
                  setFenPanelOpen((v) => !v);
                }}
              >
                {fenPanelOpen ? "收起导入" : "导入 FEN 残局"}
              </button>
            </div>
            {fenPanelOpen && (
              <div className="fen-box">
                <textarea
                  rows={2}
                  data-testid="fen-input"
                  value={fenInput}
                  onChange={(e) => setFenInput(e.target.value)}
                  placeholder="粘贴中国象棋 FEN 字符串..."
                />
                <button
                  type="button"
                  data-testid="btn-apply-fen"
                  className="btn primary full-width"
                  onClick={() => void handleImportFen()}
                >
                  载入该局面
                </button>
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
