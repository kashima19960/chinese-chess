import { describe, expect, it } from "vitest";
import { INITIAL_FEN, formatChineseNotation, parseFen, uciToMove } from "../src/index";

describe("@xiangqi/core Chinese vertical notation (中文纵线记谱)", () => {
  it("formats standard Red and Black opening moves accurately", () => {
    const start = parseFen(INITIAL_FEN).board;

    const m1 = uciToMove("h2e2");
    expect(m1 && formatChineseNotation(start, m1)).toBe("炮二平五");

    const m2 = uciToMove("b0c2");
    expect(m2 && formatChineseNotation(start, m2)).toBe("马八进七");

    const m3 = uciToMove("g3g4");
    expect(m3 && formatChineseNotation(start, m3)).toBe("兵三进一");

    const m4 = uciToMove("h9g7");
    expect(m4 && formatChineseNotation(start, m4)).toBe("马8进7");

    const m5 = uciToMove("b7e7");
    expect(m5 && formatChineseNotation(start, m5)).toBe("炮2平5");

    const m6 = uciToMove("c6c5");
    expect(m6 && formatChineseNotation(start, m6)).toBe("卒3进1");
  });

  it("disambiguates two friendly pieces of the same type on the same file (前/后)", () => {
    // Two Red knights on col 1 (八路): row 5 (front) and row 2 (back)
    const { board } = parseFen("4k4/9/9/9/1N7/9/9/1N7/9/4K4 w - - 0 1");
    const frontMove = uciToMove("b5c7");
    const backMove = uciToMove("b2c4");
    expect(frontMove && formatChineseNotation(board, frontMove)).toBe("前马进七");
    expect(backMove && formatChineseNotation(board, backMove)).toBe("后马进七");
  });

  it("disambiguates three friendly pawns on the same file (前/中/后)", () => {
    // Three Red pawns on col 4 (五路): row 7, row 6, row 5
    const { board } = parseFen("3k5/9/4P4/4P4/4P4/9/9/9/9/4K4 w - - 0 1");
    const front = uciToMove("e7e8");
    const mid = uciToMove("e6d6");
    const back = uciToMove("e5f5");
    expect(front && formatChineseNotation(board, front)).toBe("前兵进一");
    expect(mid && formatChineseNotation(board, mid)).toBe("中兵平六");
    expect(back && formatChineseNotation(board, back)).toBe("后兵平四");
  });
});
