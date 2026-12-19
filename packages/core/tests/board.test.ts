import { describe, expect, it } from "vitest";
import {
  INITIAL_FEN,
  getPiece,
  moveToUci,
  parseFen,
  serializeFen,
  squareToUci,
  uciToMove,
  uciToSquare,
} from "../src/index";

describe("@xiangqi/core board & FEN utilities", () => {
  it("parses and round-trips the standard initial Xiangqi FEN", () => {
    const parsed = parseFen(INITIAL_FEN);
    expect(parsed.turn).toBe("red");
    expect(parsed.halfmoveClock).toBe(0);
    expect(parsed.fullmoveNumber).toBe(1);

    // Red General at e0, Black General at e9
    expect(getPiece(parsed.board, 4, 0)).toEqual({ side: "red", type: "k" });
    expect(getPiece(parsed.board, 4, 9)).toEqual({ side: "black", type: "k" });
    // Red cannons at b2 and h2
    expect(getPiece(parsed.board, 1, 2)).toEqual({ side: "red", type: "c" });
    expect(getPiece(parsed.board, 7, 2)).toEqual({ side: "red", type: "c" });
    // Black cannons at b7 and h7
    expect(getPiece(parsed.board, 1, 7)).toEqual({ side: "black", type: "c" });
    expect(getPiece(parsed.board, 7, 7)).toEqual({ side: "black", type: "c" });

    expect(
      serializeFen(parsed.board, parsed.turn, parsed.halfmoveClock, parsed.fullmoveNumber),
    ).toBe(INITIAL_FEN);
  });

  it("supports external FEN piece aliases (e/E for elephant, h/H for horse, r for red turn)", () => {
    const aliasFen = "rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR r - - 0 1";
    const parsed = parseFen(aliasFen);
    expect(parsed.turn).toBe("red");
    expect(serializeFen(parsed.board, parsed.turn)).toBe(INITIAL_FEN);
  });

  it("rejects malformed FEN strings", () => {
    expect(() => parseFen("")).toThrow();
    expect(() => parseFen("9/9/9 w - - 0 1")).toThrow();
    expect(() => parseFen("10/9/9/9/9/9/9/9/9/9 w - - 0 1")).toThrow();
  });

  it("converts squares and moves to/from Pikafish UCI coordinates (a0..i9)", () => {
    expect(squareToUci({ col: 0, row: 0 })).toBe("a0");
    expect(squareToUci({ col: 8, row: 9 })).toBe("i9");
    expect(uciToSquare("h2")).toEqual({ col: 7, row: 2 });
    expect(uciToSquare("z9")).toBeNull();
    expect(uciToSquare("a")).toBeNull();

    const move = uciToMove("h2e2");
    expect(move).toEqual({ from: { col: 7, row: 2 }, to: { col: 4, row: 2 } });
    expect(move ? moveToUci(move) : "").toBe("h2e2");
    expect(uciToMove("invalid")).toBeNull();
  });
});
