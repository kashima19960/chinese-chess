import {
  INITIAL_FEN,
  type MutableBoard,
  cloneBoard,
  getPiece,
  isInBounds,
  moveToUci,
  parseFen,
  positionKey,
  serializeFen,
  setPiece,
  squaresEqual,
  uciToMove,
} from "./board";
import { formatChineseNotation } from "./notation";
import {
  getAllLegalMoves,
  getLegalMovesForSquare,
  hasInsufficientMaterial,
  isInCheck,
} from "./rules";
import {
  type CapturedSummary,
  type EndReason,
  type GameSnapshot,
  type GameStatus,
  type Move,
  type MoveRecord,
  type Piece,
  type PlayResult,
  type Side,
  type Square,
  opponentOf,
} from "./types";

interface InternalUndoEntry {
  readonly record: MoveRecord;
  readonly prevHalfmoveClock: number;
  readonly prevFullmoveNumber: number;
  readonly prevPosKey: string;
}

const SIXTY_MOVE_HALF_PLIES = 120;

export class XiangqiGame {
  private initialFen: string = INITIAL_FEN;
  private board: MutableBoard = [];
  private currentTurn: Side = "red";
  private halfmoveClock = 0;
  private fullmoveNumber = 1;
  private status: GameStatus = "playing";
  private winner: Side | null = null;
  private endReason: EndReason | null = null;
  private history: InternalUndoEntry[] = [];
  private positionCounts = new Map<string, number>();

  constructor(initialFen: string = INITIAL_FEN) {
    this.loadFen(initialFen);
  }

  public loadFen(fen: string): GameSnapshot {
    const parsed = parseFen(fen);
    this.initialFen = serializeFen(
      parsed.board,
      parsed.turn,
      parsed.halfmoveClock,
      parsed.fullmoveNumber,
    );
    this.board = cloneBoard(parsed.board);
    this.currentTurn = parsed.turn;
    this.halfmoveClock = parsed.halfmoveClock;
    this.fullmoveNumber = parsed.fullmoveNumber;
    this.history = [];
    this.positionCounts.clear();
    this.status = "playing";
    this.winner = null;
    this.endReason = null;

    const key = positionKey(this.board, this.currentTurn);
    this.positionCounts.set(key, 1);

    this.evaluateTerminalState();
    return this.getSnapshot();
  }

  public reset(): GameSnapshot {
    return this.loadFen(INITIAL_FEN);
  }

  public getLegalMoves(from?: Square): Move[] {
    if (this.status !== "playing") {
      return [];
    }
    if (from) {
      return getLegalMovesForSquare(this.board, from, this.currentTurn);
    }
    return getAllLegalMoves(this.board, this.currentTurn);
  }

  public play(from: Square, to: Square): PlayResult {
    if (this.status !== "playing") {
      return {
        ok: false,
        code: "game_over",
        message: "当前对局已结束。",
      };
    }

    if (!isInBounds(from.col, from.row) || !isInBounds(to.col, to.row)) {
      return {
        ok: false,
        code: "out_of_bounds",
        message: "落点超出中国象棋 9×10 棋盘范围。",
      };
    }

    const piece = getPiece(this.board, from.col, from.row);
    if (!piece) {
      return {
        ok: false,
        code: "no_piece",
        message: "起始位置没有棋子。",
      };
    }

    if (piece.side !== this.currentTurn) {
      return {
        ok: false,
        code: "wrong_turn",
        message: "当前不是该阵营行棋回合。",
      };
    }

    const legalMoves = getLegalMovesForSquare(this.board, from, this.currentTurn);
    const matched = legalMoves.some((m) => squaresEqual(m.to, to));
    if (!matched) {
      return {
        ok: false,
        code: "illegal_move",
        message: "该走法不符合中国象棋规则（或会导致己方被将军/将帅照面）。",
      };
    }

    const boardBefore = cloneBoard(this.board);
    const captured = getPiece(this.board, to.col, to.row);
    const notation = formatChineseNotation(boardBefore, { from, to });
    const uci = moveToUci({ from, to });

    const prevHalfmoveClock = this.halfmoveClock;
    const prevFullmoveNumber = this.fullmoveNumber;
    const prevPosKey = positionKey(this.board, this.currentTurn);

    // Apply move
    setPiece(this.board, from.col, from.row, null);
    setPiece(this.board, to.col, to.row, piece);

    const movedSide = this.currentTurn;
    const nextTurn = opponentOf(movedSide);
    this.currentTurn = nextTurn;
    this.halfmoveClock = captured ? 0 : this.halfmoveClock + 1;
    if (movedSide === "black") {
      this.fullmoveNumber += 1;
    }

    const gaveCheck = isInCheck(this.board, nextTurn);
    const fenAfter = serializeFen(
      this.board,
      this.currentTurn,
      this.halfmoveClock,
      this.fullmoveNumber,
    );

    const nextKey = positionKey(this.board, this.currentTurn);
    this.positionCounts.set(nextKey, (this.positionCounts.get(nextKey) ?? 0) + 1);

    const record: MoveRecord = {
      moveNumber: this.history.length + 1,
      side: movedSide,
      piece,
      from,
      to,
      captured,
      uci,
      notation,
      gaveCheck,
      fenAfter,
    };

    this.history.push({
      record,
      prevHalfmoveClock,
      prevFullmoveNumber,
      prevPosKey,
    });

    this.evaluateTerminalState();

    return {
      ok: true,
      record,
      snapshot: this.getSnapshot(),
    };
  }

  public playUci(uci: string): PlayResult {
    const move = uciToMove(uci);
    if (!move) {
      return {
        ok: false,
        code: "out_of_bounds",
        message: `无效的 UCI 走法坐标: ${uci}`,
      };
    }
    return this.play(move.from, move.to);
  }

  public undo(steps = 1): GameSnapshot {
    const count = Math.min(Math.max(0, Math.floor(steps)), this.history.length);
    for (let i = 0; i < count; i++) {
      const last = this.history.pop();
      if (!last) break;

      const currentKey = positionKey(this.board, this.currentTurn);
      const existingCount = this.positionCounts.get(currentKey) ?? 0;
      if (existingCount <= 1) {
        this.positionCounts.delete(currentKey);
      } else {
        this.positionCounts.set(currentKey, existingCount - 1);
      }

      const { record } = last;
      setPiece(this.board, record.from.col, record.from.row, record.piece);
      setPiece(this.board, record.to.col, record.to.row, record.captured);

      this.currentTurn = record.side;
      this.halfmoveClock = last.prevHalfmoveClock;
      this.fullmoveNumber = last.prevFullmoveNumber;
    }

    this.status = "playing";
    this.winner = null;
    this.endReason = null;
    this.evaluateTerminalState();

    return this.getSnapshot();
  }

  public resign(side: Side): GameSnapshot {
    if (this.status !== "playing") {
      return this.getSnapshot();
    }
    const winSide = opponentOf(side);
    this.winner = winSide;
    this.status = winSide === "red" ? "red_win" : "black_win";
    this.endReason = "resign";
    return this.getSnapshot();
  }

  public agreeDraw(): GameSnapshot {
    if (this.status !== "playing") {
      return this.getSnapshot();
    }
    this.winner = null;
    this.status = "draw";
    this.endReason = "draw_agreement";
    return this.getSnapshot();
  }

  public getCapturedPieces(): CapturedSummary {
    const byRed: Piece[] = [];
    const byBlack: Piece[] = [];
    for (const entry of this.history) {
      const cap = entry.record.captured;
      if (!cap) continue;
      if (entry.record.side === "red") {
        byRed.push(cap);
      } else {
        byBlack.push(cap);
      }
    }
    return { byRed, byBlack };
  }

  public getSnapshot(): GameSnapshot {
    const historyRecords = this.history.map((e) => e.record);
    const lastMove =
      historyRecords.length > 0 ? (historyRecords[historyRecords.length - 1] ?? null) : null;

    return {
      board: cloneBoard(this.board),
      initialFen: this.initialFen,
      fen: serializeFen(this.board, this.currentTurn, this.halfmoveClock, this.fullmoveNumber),
      currentTurn: this.currentTurn,
      status: this.status,
      winner: this.winner,
      endReason: this.endReason,
      inCheck: isInCheck(this.board, this.currentTurn),
      halfmoveClock: this.halfmoveClock,
      fullmoveNumber: this.fullmoveNumber,
      history: historyRecords,
      lastMove,
      captured: this.getCapturedPieces(),
    };
  }

  private evaluateTerminalState(): void {
    const legalMoves = getAllLegalMoves(this.board, this.currentTurn);
    const currentlyInCheck = isInCheck(this.board, this.currentTurn);

    // In Chinese Chess (Xiangqi), having NO legal moves is ALWAYS a loss for the side to move
    // (checkmate if in check, stalemate / 困毙 if not in check).
    if (legalMoves.length === 0) {
      const winSide = opponentOf(this.currentTurn);
      this.winner = winSide;
      this.status = winSide === "red" ? "red_win" : "black_win";
      this.endReason = currentlyInCheck ? "checkmate" : "stalemate";
      return;
    }

    if (hasInsufficientMaterial(this.board)) {
      this.winner = null;
      this.status = "draw";
      this.endReason = "insufficient_material";
      return;
    }

    if (this.halfmoveClock >= SIXTY_MOVE_HALF_PLIES) {
      this.winner = null;
      this.status = "draw";
      this.endReason = "sixty_move_rule";
      return;
    }

    const currentKey = positionKey(this.board, this.currentTurn);
    if ((this.positionCounts.get(currentKey) ?? 0) >= 3) {
      this.winner = null;
      this.status = "draw";
      this.endReason = "threefold_repetition";
    }
  }
}
