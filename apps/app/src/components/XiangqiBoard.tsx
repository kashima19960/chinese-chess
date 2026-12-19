import {
  BOARD_COLS,
  BOARD_ROWS,
  type GameSnapshot,
  type Square,
  findKingSquare,
  getPiece,
  pieceLabel,
  squaresEqual,
} from "@xiangqi/core";
import type { ResolvedTheme } from "@xiangqi/platform";
import { useMemo } from "react";
import type { HintSuggestion } from "../stores/useGameStore";

interface XiangqiBoardProps {
  snapshot: GameSnapshot;
  resolvedTheme: ResolvedTheme;
  flipped: boolean;
  disabled: boolean;
  selectedSquare: Square | null;
  legalTargets: ReadonlyArray<Square>;
  hintMove: HintSuggestion | null;
  onSquareClick: (col: number, row: number) => void;
}

const CELL = 56;
const MARGIN_X = 48;
const MARGIN_Y = 54;
const VIEW_WIDTH = MARGIN_X * 2 + CELL * (BOARD_COLS - 1);
const VIEW_HEIGHT = MARGIN_Y * 2 + CELL * (BOARD_ROWS - 1);

const ROW_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const COL_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
const INNER_COL_INDICES = [1, 2, 3, 4, 5, 6, 7] as const;

const RED_FILE_LABELS = ["九", "八", "七", "六", "五", "四", "三", "二", "一"] as const;
const BLACK_FILE_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

const MARKER_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  // Cannons
  [1, 2],
  [7, 2],
  [1, 7],
  [7, 7],
  // Red pawns
  [0, 3],
  [2, 3],
  [4, 3],
  [6, 3],
  [8, 3],
  // Black pawns
  [0, 6],
  [2, 6],
  [4, 6],
  [6, 6],
  [8, 6],
];

function renderCornerBrackets(cx: number, cy: number, half: number, len: number, color: string) {
  return (
    <g stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none">
      <path
        d={`M ${cx - half} ${cy - half + len} L ${cx - half} ${cy - half} L ${cx - half + len} ${cy - half}`}
      />
      <path
        d={`M ${cx + half - len} ${cy - half} L ${cx + half} ${cy - half} L ${cx + half} ${cy - half + len}`}
      />
      <path
        d={`M ${cx - half} ${cy + half - len} L ${cx - half} ${cy + half} L ${cx - half + len} ${cy + half}`}
      />
      <path
        d={`M ${cx + half - len} ${cy + half} L ${cx + half} ${cy + half} L ${cx + half} ${cy + half - len}`}
      />
    </g>
  );
}

export function XiangqiBoard({
  snapshot,
  resolvedTheme,
  flipped,
  disabled,
  selectedSquare,
  legalTargets,
  hintMove,
  onSquareClick,
}: XiangqiBoardProps) {
  const isDark = resolvedTheme === "dark";

  const toVisual = (col: number, row: number) => {
    const vCol = flipped ? BOARD_COLS - 1 - col : col;
    const vRow = flipped ? row : BOARD_ROWS - 1 - row;
    return {
      x: MARGIN_X + vCol * CELL,
      y: MARGIN_Y + vRow * CELL,
    };
  };

  const legalKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const sq of legalTargets) {
      set.add(`${sq.col},${sq.row}`);
    }
    return set;
  }, [legalTargets]);

  const checkedKingSq = useMemo(() => {
    if (!snapshot.inCheck) return null;
    return findKingSquare(snapshot.board, snapshot.currentTurn);
  }, [snapshot.board, snapshot.currentTurn, snapshot.inCheck]);

  const topLabels = flipped ? [...RED_FILE_LABELS].reverse() : BLACK_FILE_LABELS;
  const bottomLabels = flipped ? [...BLACK_FILE_LABELS].reverse() : RED_FILE_LABELS;

  const leftX = MARGIN_X;
  const rightX = MARGIN_X + (BOARD_COLS - 1) * CELL;
  const topY = MARGIN_Y;
  const bottomY = MARGIN_Y + (BOARD_ROWS - 1) * CELL;
  const riverTopY = MARGIN_Y + 4 * CELL;
  const riverBottomY = MARGIN_Y + 5 * CELL;
  const riverCenterY = (riverTopY + riverBottomY) / 2;

  const hintFromPos = hintMove ? toVisual(hintMove.from.col, hintMove.from.row) : null;
  const hintToPos = hintMove ? toVisual(hintMove.to.col, hintMove.to.row) : null;

  return (
    <div className="board-wrapper">
      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className={`board-svg ${disabled ? "disabled" : ""}`}
        role="img"
        aria-label="中国象棋棋盘"
      >
        <defs>
          <linearGradient id="xq-board-surface" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--board-surface-start)" />
            <stop offset="100%" stopColor="var(--board-surface-end)" />
          </linearGradient>

          <radialGradient id="xq-piece-red-disc" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="var(--piece-red-bg-start)" />
            <stop offset="68%" stopColor="var(--piece-red-bg-mid)" />
            <stop offset="100%" stopColor="var(--piece-red-bg-end)" />
          </radialGradient>

          <radialGradient id="xq-piece-black-disc" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="var(--piece-black-bg-start)" />
            <stop offset="68%" stopColor="var(--piece-black-bg-mid)" />
            <stop offset="100%" stopColor="var(--piece-black-bg-end)" />
          </radialGradient>

          <filter id="xq-piece-shadow" x="-22%" y="-22%" width="144%" height="144%">
            <feDropShadow
              dx="1.2"
              dy="2.4"
              stdDeviation="2.1"
              floodColor={isDark ? "#000000" : "#2d1a09"}
              floodOpacity={isDark ? 0.72 : 0.36}
            />
          </filter>

          <marker
            id="xq-hint-arrow"
            markerWidth="9"
            markerHeight="9"
            refX="7"
            refY="4.5"
            orient="auto"
          >
            <path d="M 0 1 L 8 4.5 L 0 8 z" fill="var(--hint-ring)" />
          </marker>
        </defs>

        {/* Outer board body */}
        <rect
          x="0"
          y="0"
          width={VIEW_WIDTH}
          height={VIEW_HEIGHT}
          rx="10"
          fill="url(#xq-board-surface)"
        />

        {/* Decorative outer double frame */}
        <rect
          x={leftX - 8}
          y={topY - 8}
          width={rightX - leftX + 16}
          height={bottomY - topY + 16}
          fill="none"
          stroke="var(--board-grid)"
          strokeWidth="2.8"
          rx="2"
        />

        {/* Coordinate file labels */}
        <g fill="var(--board-coord)" fontSize="13" fontWeight="700">
          {topLabels.map((lbl, idx) => (
            <text
              key={`top-${lbl}`}
              x={MARGIN_X + idx * CELL}
              y={22}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {lbl}
            </text>
          ))}
          {bottomLabels.map((lbl, idx) => (
            <text
              key={`bottom-${lbl}`}
              x={MARGIN_X + idx * CELL}
              y={VIEW_HEIGHT - 20}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {lbl}
            </text>
          ))}
        </g>

        {/* Horizontal grid lines */}
        <g stroke="var(--board-grid)" strokeWidth="1.35">
          {ROW_INDICES.map((r) => {
            const y = MARGIN_Y + r * CELL;
            return (
              <line
                key={`h-${r}`}
                x1={leftX}
                y1={y}
                x2={rightX}
                y2={y}
                strokeWidth={r === 0 || r === BOARD_ROWS - 1 ? 1.9 : 1.35}
              />
            );
          })}
        </g>

        {/* Vertical grid lines (outer full-height, inner split across Chu River) */}
        <g stroke="var(--board-grid)" strokeWidth="1.35">
          <line x1={leftX} y1={topY} x2={leftX} y2={bottomY} strokeWidth="1.9" />
          <line x1={rightX} y1={topY} x2={rightX} y2={bottomY} strokeWidth="1.9" />
          {INNER_COL_INDICES.map((c) => {
            const x = MARGIN_X + c * CELL;
            return (
              <g key={`v-${c}`}>
                <line x1={x} y1={topY} x2={x} y2={riverTopY} />
                <line x1={x} y1={riverBottomY} x2={x} y2={bottomY} />
              </g>
            );
          })}
        </g>

        {/* Palace diagonal X lines (Top & Bottom) */}
        <g stroke="var(--board-grid)" strokeWidth="1.35">
          {/* Top palace */}
          <line x1={MARGIN_X + 3 * CELL} y1={topY} x2={MARGIN_X + 5 * CELL} y2={topY + 2 * CELL} />
          <line x1={MARGIN_X + 5 * CELL} y1={topY} x2={MARGIN_X + 3 * CELL} y2={topY + 2 * CELL} />
          {/* Bottom palace */}
          <line
            x1={MARGIN_X + 3 * CELL}
            y1={bottomY - 2 * CELL}
            x2={MARGIN_X + 5 * CELL}
            y2={bottomY}
          />
          <line
            x1={MARGIN_X + 5 * CELL}
            y1={bottomY - 2 * CELL}
            x2={MARGIN_X + 3 * CELL}
            y2={bottomY}
          />
        </g>

        {/* Chu River & Han Border calligraphy */}
        <g
          fill="var(--board-river-text)"
          fontSize="26"
          fontWeight="700"
          className="river-calligraphy"
        >
          <text
            x={MARGIN_X + 2 * CELL}
            y={riverCenterY + 1}
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {flipped ? "漢 界" : "楚 河"}
          </text>
          <text
            x={MARGIN_X + 6 * CELL}
            y={riverCenterY + 1}
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {flipped ? "楚 河" : "漢 界"}
          </text>
        </g>

        {/* Cannon & Soldier position L-marks */}
        <g stroke="var(--board-grid)" strokeWidth="1.4" fill="none">
          {MARKER_POSITIONS.map(([col, row]) => {
            const { x, y } = toVisual(col, row);
            const g = 5;
            const len = 8;
            const drawLeft = col > 0;
            const drawRight = col < BOARD_COLS - 1;
            const vCol = flipped ? BOARD_COLS - 1 - col : col;
            const leftSideOk = flipped ? drawRight : drawLeft;
            const rightSideOk = flipped ? drawLeft : drawRight;
            return (
              <g key={`mark-${col}-${row}-${vCol}`}>
                {leftSideOk && (
                  <>
                    <path
                      d={`M ${x - g - len} ${y - g} L ${x - g} ${y - g} L ${x - g} ${y - g - len}`}
                    />
                    <path
                      d={`M ${x - g - len} ${y + g} L ${x - g} ${y + g} L ${x - g} ${y + g + len}`}
                    />
                  </>
                )}
                {rightSideOk && (
                  <>
                    <path
                      d={`M ${x + g + len} ${y - g} L ${x + g} ${y - g} L ${x + g} ${y - g - len}`}
                    />
                    <path
                      d={`M ${x + g + len} ${y + g} L ${x + g} ${y + g} L ${x + g} ${y + g + len}`}
                    />
                  </>
                )}
              </g>
            );
          })}
        </g>

        {/* Last move from/to corner brackets */}
        {snapshot.lastMove && (
          <g style={{ pointerEvents: "none" }}>
            {(() => {
              const fromP = toVisual(snapshot.lastMove.from.col, snapshot.lastMove.from.row);
              const toP = toVisual(snapshot.lastMove.to.col, snapshot.lastMove.to.row);
              return (
                <>
                  {renderCornerBrackets(fromP.x, fromP.y, CELL * 0.42, 9, "var(--last-move-from)")}
                  {renderCornerBrackets(toP.x, toP.y, CELL * 0.46, 10, "var(--last-move-to)")}
                </>
              );
            })()}
          </g>
        )}

        {/* Interactive squares & pieces */}
        {ROW_INDICES.map((row) =>
          COL_INDICES.map((col) => {
            const { x: cx, y: cy } = toVisual(col, row);
            const piece = getPiece(snapshot.board, col, row);
            const isSelected = squaresEqual(selectedSquare, { col, row });
            const isLegalTarget = legalKeySet.has(`${col},${row}`);
            const isCheckedKing = squaresEqual(checkedKingSq, { col, row });
            const isClickable =
              !disabled &&
              (isLegalTarget || (piece !== null && piece.side === snapshot.currentTurn));

            return (
              <g
                key={`sq-${col}-${row}`}
                data-testid={`sq-${col}-${row}`}
                data-piece={piece ? `${piece.side}-${piece.type}` : "empty"}
                data-selected={isSelected ? "true" : undefined}
                data-legal={isLegalTarget ? "true" : undefined}
                style={{ cursor: isClickable ? "pointer" : "default" }}
                onClick={() => {
                  if (!disabled) {
                    onSquareClick(col, row);
                  }
                }}
                onKeyDown={(event) => {
                  if ((event.key === "Enter" || event.key === " ") && !disabled) {
                    event.preventDefault();
                    onSquareClick(col, row);
                  }
                }}
              >
                {/* Full-cell invisible hit area */}
                <rect
                  x={cx - CELL / 2}
                  y={cy - CELL / 2}
                  width={CELL}
                  height={CELL}
                  fill="transparent"
                />

                {/* Checked king pulsing crimson aura */}
                {isCheckedKing && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={CELL * 0.48}
                    fill="rgba(220, 38, 38, 0.22)"
                    stroke="#ef4444"
                    strokeWidth="3.2"
                    className="check-pulse"
                  />
                )}

                {/* Piece Disc */}
                {piece && (
                  <g
                    filter="url(#xq-piece-shadow)"
                    transform={isSelected ? "translate(0, -2.5)" : undefined}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={CELL * 0.43}
                      fill={
                        piece.side === "red"
                          ? "url(#xq-piece-red-disc)"
                          : "url(#xq-piece-black-disc)"
                      }
                      stroke={
                        isSelected
                          ? "var(--select-ring)"
                          : piece.side === "red"
                            ? "var(--piece-red-border)"
                            : "var(--piece-black-border)"
                      }
                      strokeWidth={isSelected ? 3 : 1.9}
                    />
                    {/* Traditional double engraved inner circle */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={CELL * 0.365}
                      fill="none"
                      stroke={
                        piece.side === "red" ? "var(--piece-red-ring)" : "var(--piece-black-ring)"
                      }
                      strokeWidth="1.25"
                    />
                    <text
                      x={cx}
                      y={cy + 1.5}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize="24"
                      fontWeight="800"
                      className="piece-glyph"
                      fill={
                        piece.side === "red" ? "var(--piece-red-ink)" : "var(--piece-black-ink)"
                      }
                      style={{ pointerEvents: "none", userSelect: "none" }}
                    >
                      {pieceLabel(piece)}
                    </text>
                  </g>
                )}

                {/* Legal target indicator: dot for empty square, dashed capture ring for enemy piece */}
                {isLegalTarget && !piece && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={7.5}
                    fill="var(--legal-dot)"
                    stroke="var(--legal-dot-ring)"
                    strokeWidth="2"
                    style={{ pointerEvents: "none" }}
                  />
                )}
                {isLegalTarget && piece && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={CELL * 0.46}
                    fill="rgba(220, 38, 38, 0.12)"
                    stroke="var(--capture-ring)"
                    strokeWidth="3"
                    strokeDasharray="6 3"
                    style={{ pointerEvents: "none" }}
                  />
                )}
              </g>
            );
          }),
        )}

        {/* AI Hint recommended move arrow overlay */}
        {hintMove && hintFromPos && hintToPos && (
          <g
            className="hint-overlay"
            data-testid="board-hint-arrow"
            style={{ pointerEvents: "none" }}
          >
            <circle
              cx={hintFromPos.x}
              cy={hintFromPos.y}
              r={CELL * 0.45}
              fill="var(--hint-fill)"
              stroke="var(--hint-ring)"
              strokeWidth="2.6"
              strokeDasharray="5 3"
            />
            <line
              x1={hintFromPos.x}
              y1={hintFromPos.y}
              x2={hintToPos.x}
              y2={hintToPos.y}
              stroke="var(--hint-ring)"
              strokeWidth="4"
              strokeDasharray="7 4"
              strokeLinecap="round"
              markerEnd="url(#xq-hint-arrow)"
              opacity="0.92"
            />
            <circle
              cx={hintToPos.x}
              cy={hintToPos.y}
              r={CELL * 0.44}
              fill="var(--hint-fill)"
              stroke="var(--hint-ring)"
              strokeWidth="2.8"
            />
            <g transform={`translate(${hintToPos.x + 17}, ${hintToPos.y - 19})`}>
              <circle r="10.5" fill="var(--hint-ring)" />
              <text
                x="0"
                y="1"
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                fontWeight="800"
                fill="#ffffff"
              >
                荐
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
