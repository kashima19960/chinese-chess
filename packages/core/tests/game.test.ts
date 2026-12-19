import { describe, expect, it } from "vitest";
import { INITIAL_FEN, XiangqiGame } from "../src/index";

describe("@xiangqi/core XiangqiGame state machine", () => {
  it("plays opening moves, tracks notation, captures, and undoes cleanly", () => {
    const game = new XiangqiGame();
    expect(game.getSnapshot().currentTurn).toBe("red");
    expect(game.getLegalMoves().length).toBe(44);

    // 1. 炮二平五 马8进7
    const r1 = game.playUci("h2e2");
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.record.notation).toBe("炮二平五");
      expect(r1.snapshot.currentTurn).toBe("black");
    }

    const r2 = game.playUci("h9g7");
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.record.notation).toBe("马8进7");
      expect(r2.snapshot.currentTurn).toBe("red");
      expect(r2.snapshot.fullmoveNumber).toBe(2);
    }

    // Undo 2 plies restores exact initial FEN
    const afterUndo = game.undo(2);
    expect(afterUndo.history.length).toBe(0);
    expect(afterUndo.fen).toBe(INITIAL_FEN);
  });

  it("detects checkmate (将死) and ends the game", () => {
    // Classic double-rook checkmate setup: Black king at e9, Red king at d0, Red rooks at d8 and a0 -> a0a9 delivers mate on row 9
    const game = new XiangqiGame("4k4/3R5/9/9/9/9/9/9/9/R2K5 w - - 0 1");
    const res = game.playUci("a0a9");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.record.gaveCheck).toBe(true);
      expect(res.snapshot.status).toBe("red_win");
      expect(res.snapshot.winner).toBe("red");
      expect(res.snapshot.endReason).toBe("checkmate");
    }
  });

  it("treats stalemate (困毙) as a LOSS for the trapped side per Xiangqi rules", () => {
    // Black king at d9 (col 3, row 9), NOT in check, but:
    // - e9 blocked by Red king at e0 (flying general on file e!)
    // - d8 blocked by Red rook at a8 (row 8 controlled!)
    // Red plays a7a8 to trap Black king in stalemate (not in check, zero legal moves)
    const game = new XiangqiGame("3k5/9/R8/9/9/9/9/9/9/4K4 w - - 0 1");
    const res = game.playUci("a7a8");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.snapshot.inCheck).toBe(false);
      expect(res.snapshot.status).toBe("red_win");
      expect(res.snapshot.winner).toBe("red");
      expect(res.snapshot.endReason).toBe("stalemate");
    }
  });

  it("declares draw on insufficient material (bare kings / advisors & elephants only)", () => {
    const game = new XiangqiGame("3ak4/9/9/9/9/9/9/9/9/4KA3 w - - 0 1");
    const snap = game.getSnapshot();
    expect(snap.status).toBe("draw");
    expect(snap.endReason).toBe("insufficient_material");
  });

  it("declares draw on 60-move no-capture rule (120 halfmoves)", () => {
    // Start at halfmoveClock = 119; one non-capture move reaches 120 -> draw
    const game = new XiangqiGame("3k5/9/9/9/9/9/9/9/9/R3K4 w - - 119 60");
    const res = game.playUci("a0a1");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.snapshot.status).toBe("draw");
      expect(res.snapshot.endReason).toBe("sixty_move_rule");
    }
  });

  it("supports resign, draw agreement, and captured piece tracking", () => {
    const game = new XiangqiGame();
    // Red cannon captures Black knight at h9 via h2h9 (jumping over h7 cannon)
    const cap = game.playUci("h2h9");
    expect(cap.ok).toBe(true);
    if (cap.ok) {
      expect(cap.record.captured).toEqual({ side: "black", type: "n" });
      expect(cap.snapshot.captured.byRed).toEqual([{ side: "black", type: "n" }]);
    }

    const resigned = game.resign("black");
    expect(resigned.status).toBe("red_win");
    expect(resigned.endReason).toBe("resign");

    game.reset();
    const drawn = game.agreeDraw();
    expect(drawn.status).toBe("draw");
    expect(drawn.endReason).toBe("draw_agreement");
  });
});
