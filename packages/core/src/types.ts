export const BOARD_COLS = 9;
export const BOARD_ROWS = 10;

export type Side = "red" | "black";

/**
 * Standard Xiangqi piece type codes aligned with Pikafish/Stockfish FEN:
 * - k: King / General (帅 / 将)
 * - a: Advisor (仕 / 士)
 * - b: Elephant / Bishop (相 / 象)
 * - n: Horse / Knight (马)
 * - r: Chariot / Rook (车)
 * - c: Cannon (炮)
 * - p: Soldier / Pawn (兵 / 卒)
 */
export type PieceType = "k" | "a" | "b" | "n" | "r" | "c" | "p";

export interface Piece {
  readonly side: Side;
  readonly type: PieceType;
}

/**
 * Board coordinate aligned 1:1 with Pikafish UCI `a0`..`i9`:
 * - col: 0..8 (a..i, left-to-right from Red's bottom perspective)
 * - row: 0..9 (0 = Red's bottom back rank, 9 = Black's top back rank)
 */
export interface Square {
  readonly col: number;
  readonly row: number;
}

export interface Move {
  readonly from: Square;
  readonly to: Square;
}

export interface MoveRecord {
  readonly moveNumber: number;
  readonly side: Side;
  readonly piece: Piece;
  readonly from: Square;
  readonly to: Square;
  readonly captured: Piece | null;
  readonly uci: string;
  readonly notation: string;
  readonly gaveCheck: boolean;
  readonly fenAfter: string;
}

export type GameMode = "pve" | "pvp";

export type GameStatus = "playing" | "red_win" | "black_win" | "draw";

export type EndReason =
  | "checkmate"
  | "stalemate"
  | "resign"
  | "draw_agreement"
  | "sixty_move_rule"
  | "insufficient_material"
  | "threefold_repetition";

export interface CapturedSummary {
  /** Pieces captured BY red (i.e., lost black pieces) */
  readonly byRed: ReadonlyArray<Piece>;
  /** Pieces captured BY black (i.e., lost red pieces) */
  readonly byBlack: ReadonlyArray<Piece>;
}

export interface GameSnapshot {
  /** Flattened 90-cell array indexed by row * 9 + col */
  readonly board: ReadonlyArray<Piece | null>;
  readonly initialFen: string;
  readonly fen: string;
  readonly currentTurn: Side;
  readonly status: GameStatus;
  readonly winner: Side | null;
  readonly endReason: EndReason | null;
  readonly inCheck: boolean;
  readonly halfmoveClock: number;
  readonly fullmoveNumber: number;
  readonly history: ReadonlyArray<MoveRecord>;
  readonly lastMove: MoveRecord | null;
  readonly captured: CapturedSummary;
}

export type PlayResult =
  | {
      readonly ok: true;
      readonly record: MoveRecord;
      readonly snapshot: GameSnapshot;
    }
  | {
      readonly ok: false;
      readonly code: "game_over" | "out_of_bounds" | "no_piece" | "wrong_turn" | "illegal_move";
      readonly message: string;
    };

export function opponentOf(side: Side): Side {
  return side === "red" ? "black" : "red";
}

export function pieceLabel(piece: Piece): string {
  const redMap: Record<PieceType, string> = {
    k: "帅",
    a: "仕",
    b: "相",
    n: "马",
    r: "车",
    c: "炮",
    p: "兵",
  };
  const blackMap: Record<PieceType, string> = {
    k: "将",
    a: "士",
    b: "象",
    n: "马",
    r: "车",
    c: "炮",
    p: "卒",
  };
  return piece.side === "red" ? redMap[piece.type] : blackMap[piece.type];
}

export function pieceValue(type: PieceType): number {
  switch (type) {
    case "r":
      return 9;
    case "c":
      return 4.5;
    case "n":
      return 4;
    case "a":
      return 2;
    case "b":
      return 2;
    case "p":
      return 1;
    case "k":
      return 0;
  }
}
