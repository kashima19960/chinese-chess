import {
  BOARD_COLS,
  BOARD_ROWS,
  type Move,
  type Piece,
  type PieceType,
  type Side,
  type Square,
} from "./types";

export const INITIAL_FEN = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";

export type MutableBoard = Array<Piece | null>;

export interface ParsedFen {
  readonly board: MutableBoard;
  readonly turn: Side;
  readonly halfmoveClock: number;
  readonly fullmoveNumber: number;
}

export function squareIndex(col: number, row: number): number {
  return row * BOARD_COLS + col;
}

export function isInBounds(col: number, row: number): boolean {
  return col >= 0 && col < BOARD_COLS && row >= 0 && row < BOARD_ROWS;
}

export function getPiece(
  board: ReadonlyArray<Piece | null>,
  col: number,
  row: number,
): Piece | null {
  if (!isInBounds(col, row)) {
    return null;
  }
  return board[squareIndex(col, row)] ?? null;
}

export function setPiece(board: MutableBoard, col: number, row: number, piece: Piece | null): void {
  if (!isInBounds(col, row)) {
    return;
  }
  board[squareIndex(col, row)] = piece;
}

export function cloneBoard(board: ReadonlyArray<Piece | null>): MutableBoard {
  return board.slice();
}

export function createEmptyBoard(): MutableBoard {
  return new Array<Piece | null>(BOARD_COLS * BOARD_ROWS).fill(null);
}

const CHAR_TO_PIECE_TYPE: Record<string, PieceType> = {
  k: "k",
  a: "a",
  b: "b",
  e: "b", // common external FEN alias for elephant
  n: "n",
  h: "n", // common external FEN alias for horse
  r: "r",
  c: "c",
  p: "p",
};

export function pieceToFenChar(piece: Piece): string {
  return piece.side === "red" ? piece.type.toUpperCase() : piece.type;
}

export function parseFen(fen: string): ParsedFen {
  const trimmed = fen.trim();
  if (!trimmed) {
    throw new Error("FEN string is empty.");
  }

  const parts = trimmed.split(/\s+/);
  const placement = parts[0];
  if (!placement) {
    throw new Error("Invalid FEN: missing piece placement.");
  }

  const ranks = placement.split("/");
  if (ranks.length !== BOARD_ROWS) {
    throw new Error(`Invalid FEN: expected ${BOARD_ROWS} ranks, got ${ranks.length}.`);
  }

  const board = createEmptyBoard();
  for (let rankIdx = 0; rankIdx < BOARD_ROWS; rankIdx++) {
    const rankStr = ranks[rankIdx] ?? "";
    const row = BOARD_ROWS - 1 - rankIdx; // FEN rank 0 is row 9 (Black's back rank)
    let col = 0;

    for (let i = 0; i < rankStr.length; i++) {
      const ch = rankStr[i] ?? "";
      if (ch >= "1" && ch <= "9") {
        col += Number.parseInt(ch, 10);
      } else {
        const lower = ch.toLowerCase();
        const type = CHAR_TO_PIECE_TYPE[lower];
        if (!type) {
          throw new Error(`Invalid FEN piece character "${ch}" at rank ${rankIdx}.`);
        }
        if (col >= BOARD_COLS) {
          throw new Error(`Invalid FEN: rank ${rankIdx} exceeds ${BOARD_COLS} files.`);
        }
        const side: Side = ch === ch.toUpperCase() ? "red" : "black";
        setPiece(board, col, row, { side, type });
        col += 1;
      }
    }

    if (col !== BOARD_COLS) {
      throw new Error(`Invalid FEN: rank ${rankIdx} has ${col} files instead of ${BOARD_COLS}.`);
    }
  }

  const turnToken = (parts[1] ?? "w").toLowerCase();
  let turn: Side;
  if (turnToken === "w" || turnToken === "r") {
    turn = "red";
  } else if (turnToken === "b") {
    turn = "black";
  } else {
    throw new Error(`Invalid FEN turn token "${turnToken}".`);
  }

  const halfmoveClock = parts[4] !== undefined ? Number.parseInt(parts[4], 10) : 0;
  const fullmoveNumber = parts[5] !== undefined ? Number.parseInt(parts[5], 10) : 1;

  if (!Number.isFinite(halfmoveClock) || halfmoveClock < 0) {
    throw new Error(`Invalid FEN halfmove clock "${parts[4]}".`);
  }
  if (!Number.isFinite(fullmoveNumber) || fullmoveNumber < 1) {
    throw new Error(`Invalid FEN fullmove number "${parts[5]}".`);
  }

  return {
    board,
    turn,
    halfmoveClock,
    fullmoveNumber,
  };
}

export function serializeBoardPlacement(board: ReadonlyArray<Piece | null>): string {
  const rankStrings: string[] = [];
  for (let row = BOARD_ROWS - 1; row >= 0; row--) {
    let rank = "";
    let emptyCount = 0;
    for (let col = 0; col < BOARD_COLS; col++) {
      const piece = getPiece(board, col, row);
      if (!piece) {
        emptyCount += 1;
      } else {
        if (emptyCount > 0) {
          rank += String(emptyCount);
          emptyCount = 0;
        }
        rank += pieceToFenChar(piece);
      }
    }
    if (emptyCount > 0) {
      rank += String(emptyCount);
    }
    rankStrings.push(rank);
  }
  return rankStrings.join("/");
}

export function serializeFen(
  board: ReadonlyArray<Piece | null>,
  turn: Side,
  halfmoveClock = 0,
  fullmoveNumber = 1,
): string {
  const placement = serializeBoardPlacement(board);
  const sideToken = turn === "red" ? "w" : "b";
  return `${placement} ${sideToken} - - ${halfmoveClock} ${fullmoveNumber}`;
}

export function positionKey(board: ReadonlyArray<Piece | null>, turn: Side): string {
  return `${serializeBoardPlacement(board)} ${turn === "red" ? "w" : "b"}`;
}

export function squareToUci(sq: Square): string {
  return `${String.fromCharCode(97 + sq.col)}${sq.row}`;
}

export function uciToSquare(token: string): Square | null {
  if (token.length !== 2) {
    return null;
  }
  const col = token.charCodeAt(0) - 97;
  const row = Number.parseInt(token[1] ?? "", 10);
  if (!Number.isInteger(row) || !isInBounds(col, row)) {
    return null;
  }
  return { col, row };
}

export function moveToUci(move: Move): string {
  return `${squareToUci(move.from)}${squareToUci(move.to)}`;
}

export function uciToMove(uci: string): Move | null {
  const clean = uci.trim().toLowerCase();
  if (clean.length !== 4) {
    return null;
  }
  const from = uciToSquare(clean.slice(0, 2));
  const to = uciToSquare(clean.slice(2, 4));
  if (!from || !to) {
    return null;
  }
  return { from, to };
}

export function squaresEqual(a: Square | null | undefined, b: Square | null | undefined): boolean {
  if (!a || !b) {
    return false;
  }
  return a.col === b.col && a.row === b.row;
}
