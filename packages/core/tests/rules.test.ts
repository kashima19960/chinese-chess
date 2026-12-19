import { describe, expect, it } from "vitest";
import {
  INITIAL_FEN,
  areKingsFacing,
  cloneBoard,
  getAllLegalMoves,
  getLegalMovesForSquare,
  isInCheck,
  moveToUci,
  parseFen,
  setPiece,
  uciToMove,
} from "../src/index";

describe("@xiangqi/core move generation & rules", () => {
  it("matches canonical Xiangqi perft(1) = 44 and perft(2) = 1920 from starting position", () => {
    const parsed = parseFen(INITIAL_FEN);
    const redMoves = getAllLegalMoves(parsed.board, "red");
    expect(redMoves.length).toBe(44);

    let perft2 = 0;
    for (const m of redMoves) {
      const next = cloneBoard(parsed.board);
      const piece = next[m.from.row * 9 + m.from.col] ?? null;
      setPiece(next, m.from.col, m.from.row, null);
      setPiece(next, m.to.col, m.to.row, piece);
      perft2 += getAllLegalMoves(next, "black").length;
    }
    expect(perft2).toBe(1920);
  });

  it("enforces horse leg blocking (蹩马腿)", () => {
    // Red knight at e4, blocked on north (e5) and east (f4)
    const { board } = parseFen("4k4/9/9/9/4p4/4Np3/9/9/9/4K4 w - - 0 1");
    const moves = getLegalMovesForSquare(board, { col: 4, row: 4 }, "red").map(moveToUci);
    // North (d6, f6) blocked by e5; East (g5, g3) blocked by f4
    expect(moves).not.toContain("e4d6");
    expect(moves).not.toContain("e4f6");
    expect(moves).not.toContain("e4g5");
    expect(moves).not.toContain("e4g3");
    // South (d2, f2) and West (c5, c3) remain legal
    expect(moves).toContain("e4d2");
    expect(moves).toContain("e4f2");
    expect(moves).toContain("e4c5");
    expect(moves).toContain("e4c3");
  });

  it("enforces elephant eye blocking (塞象眼) and river boundary", () => {
    // Red elephant at c4 (on river bank), eye at b3 blocked by pawn; cannot cross to row 6
    const { board } = parseFen("4k4/9/9/9/9/2B6/1P7/9/9/4K4 w - - 0 1");
    const moves = getLegalMovesForSquare(board, { col: 2, row: 4 }, "red").map(moveToUci);
    // Can only retreat to e2 (a2 is blocked by b3; a6/e6 cross river)
    expect(moves).toEqual(["c4e2"]);
  });

  it("enforces cannon screen capture (隔山打牛) and non-jumping movement", () => {
    // Red cannon at e2, screen at e4, enemy rook at e7, another enemy rook at e8
    const { board } = parseFen("3k5/4r4/4r4/9/9/4P4/9/4C4/9/4K4 w - - 0 1");
    const moves = getLegalMovesForSquare(board, { col: 4, row: 2 }, "red").map(moveToUci);
    // Can move to e3 (empty), jump over e4 to capture e7, CANNOT jump to e8, CANNOT capture e4
    expect(moves).toContain("e2e3");
    expect(moves).toContain("e2e7");
    expect(moves).not.toContain("e2e4");
    expect(moves).not.toContain("e2e5");
    expect(moves).not.toContain("e2e8");
  });

  it("enforces pawn movement before and after crossing the river", () => {
    // Red pawn at a4 (not crossed) vs Red pawn at e5 (crossed)
    const { board } = parseFen("3k5/9/9/9/4P4/P8/9/9/9/4K4 w - - 0 1");
    const beforeRiver = getLegalMovesForSquare(board, { col: 0, row: 4 }, "red").map(moveToUci);
    expect(beforeRiver).toEqual(["a4a5"]);

    const afterRiver = getLegalMovesForSquare(board, { col: 4, row: 5 }, "red").map(moveToUci);
    expect(afterRiver.sort()).toEqual(["e5d5", "e5e6", "e5f5"]);
  });

  it("forbids flying general (将帅照面) and pinned piece moves exposing the king", () => {
    // Black king at e9, Red king at e0, Red rook at e5 is the ONLY piece between them
    const { board } = parseFen("4k4/9/9/9/4R4/9/9/9/9/4K4 w - - 0 1");
    expect(areKingsFacing(board)).toBe(false);
    const rookMoves = getLegalMovesForSquare(board, { col: 4, row: 5 }, "red").map(moveToUci);
    // Rook cannot move off file e because kings would face each other
    expect(rookMoves.every((uci) => uci.startsWith("e5e"))).toBe(true);
    expect(rookMoves).not.toContain("e5d5");

    // Red king cannot step off and back onto facing file if unprotected
    const { board: board2 } = parseFen("4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1");
    const kingMoves = getLegalMovesForSquare(board2, { col: 3, row: 0 }, "red").map(moveToUci);
    expect(kingMoves).not.toContain("d0e0");
    expect(kingMoves).toContain("d0d1");
  });

  it("detects check from rook, cannon, knight, and crossed pawn", () => {
    // Rook check
    expect(isInCheck(parseFen("4k4/9/9/9/9/9/9/9/9/r3K4 w - - 0 1").board, "red")).toBe(true);
    // Knight check (black knight at d2 attacks e0 if d1 is empty)
    expect(isInCheck(parseFen("3k5/9/9/9/9/9/9/3n5/9/4K4 w - - 0 1").board, "red")).toBe(true);
    // Knight blocked by leg at d1
    expect(isInCheck(parseFen("3k5/9/9/9/9/9/9/3n5/3P5/4K4 w - - 0 1").board, "red")).toBe(false);
    // Pawn check sideways
    expect(isInCheck(parseFen("3k5/9/9/9/9/9/9/9/9/3pK4 w - - 0 1").board, "red")).toBe(true);
    // Cannon check with 1 screen
    expect(isInCheck(parseFen("3k5/9/9/9/9/9/9/4c4/4P4/4K4 w - - 0 1").board, "red")).toBe(true);
    // Verify uci helper sanity
    expect(uciToMove("h2e2")).not.toBeNull();
  });
});
