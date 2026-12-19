import { getPiece } from "./board";
import {
  BOARD_COLS,
  BOARD_ROWS,
  type Move,
  type Piece,
  type PieceType,
  type Side,
  pieceLabel,
} from "./types";

const RED_NUMERALS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"] as const;
const BLACK_NUMERALS = ["", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

function fileNumberForSide(col: number, side: Side): number {
  // Red counts 1..9 from right (col=8) to left (col=0)
  // Black counts 1..9 from Black's right (col=0) to Black's left (col=8)
  return side === "red" ? BOARD_COLS - col : col + 1;
}

function formatNumberForSide(num: number, side: Side): string {
  const table = side === "red" ? RED_NUMERALS : BLACK_NUMERALS;
  return table[num] ?? String(num);
}

/**
 * Formats a Xiangqi move in standard Chinese vertical notation (中文纵线记谱法),
 * e.g., `炮二平五`, `马八进七`, `马8进7`, `前马进七`, `后车平四`, `中兵进一`.
 *
 * `boardBefore` MUST be the board state immediately BEFORE the move is applied.
 */
export function formatChineseNotation(
  boardBefore: ReadonlyArray<Piece | null>,
  move: Move,
): string {
  const piece = getPiece(boardBefore, move.from.col, move.from.row);
  if (!piece) {
    return "";
  }

  const { side, type } = piece;
  const label = pieceLabel(piece);
  const fromFile = fileNumberForSide(move.from.col, side);
  const toFile = fileNumberForSide(move.to.col, side);

  // Collect all friendly pieces of the same type on the same file, sorted front -> back
  const sameFileRows: number[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const candidate = getPiece(boardBefore, move.from.col, r);
    if (candidate && candidate.side === side && candidate.type === type) {
      sameFileRows.push(r);
    }
  }
  // Front = closer to enemy back rank (Red: higher row; Black: lower row)
  sameFileRows.sort((a, b) => (side === "red" ? b - a : a - b));

  let prefix: string;
  if (sameFileRows.length <= 1 || type === "a" || type === "b" || type === "k") {
    // Standard single-piece (or advisor/elephant, which are conventionally denoted with file)
    prefix = `${label}${formatNumberForSide(fromFile, side)}`;
  } else {
    const idx = sameFileRows.indexOf(move.from.row);
    // Check if another file ALSO has 2+ pawns of the same side (multi-file pawn disambiguation)
    let otherFileHasMultiPawns = false;
    if (type === "p") {
      for (let c = 0; c < BOARD_COLS; c++) {
        if (c === move.from.col) continue;
        let count = 0;
        for (let r = 0; r < BOARD_ROWS; r++) {
          const p = getPiece(boardBefore, c, r);
          if (p && p.side === side && p.type === "p") {
            count += 1;
          }
        }
        if (count >= 2) {
          otherFileHasMultiPawns = true;
          break;
        }
      }
    }

    if (sameFileRows.length === 2) {
      const posWord = idx === 0 ? "前" : "后";
      prefix = otherFileHasMultiPawns
        ? `${posWord}${formatNumberForSide(fromFile, side)}${label}`
        : `${posWord}${label}`;
    } else if (sameFileRows.length === 3) {
      const posWord = idx === 0 ? "前" : idx === 1 ? "中" : "后";
      prefix = otherFileHasMultiPawns
        ? `${posWord}${formatNumberForSide(fromFile, side)}${label}`
        : `${posWord}${label}`;
    } else {
      const ord = formatNumberForSide(idx + 1, side);
      prefix = otherFileHasMultiPawns
        ? `${ord}${formatNumberForSide(fromFile, side)}${label}`
        : `${ord}${label}`;
    }
  }

  const dr = move.to.row - move.from.row;
  const isDiagonalPiece: boolean = type === "n" || type === "b" || type === "a";

  let action: "进" | "退" | "平";
  let destNum: number;

  if (dr === 0) {
    action = "平";
    destNum = toFile;
  } else {
    const isForward = side === "red" ? dr > 0 : dr < 0;
    action = isForward ? "进" : "退";
    destNum = isDiagonalPiece ? toFile : Math.abs(dr);
  }

  return `${prefix}${action}${formatNumberForSide(destNum, side)}`;
}

export function isStraightPiece(type: PieceType): boolean {
  return type === "k" || type === "r" || type === "c" || type === "p";
}
