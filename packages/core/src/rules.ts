import { cloneBoard, getPiece, isInBounds, setPiece } from "./board";
import {
  BOARD_COLS,
  BOARD_ROWS,
  type Move,
  type Piece,
  type Side,
  type Square,
  opponentOf,
} from "./types";

function isInPalace(col: number, row: number, side: Side): boolean {
  if (col < 3 || col > 5) {
    return false;
  }
  return side === "red" ? row >= 0 && row <= 2 : row >= 7 && row <= 9;
}

function isOnOwnSide(row: number, side: Side): boolean {
  return side === "red" ? row >= 0 && row <= 4 : row >= 5 && row <= 9;
}

function hasCrossedRiver(row: number, side: Side): boolean {
  return side === "red" ? row >= 5 : row <= 4;
}

export function findKingSquare(board: ReadonlyArray<Piece | null>, side: Side): Square | null {
  const rowStart = side === "red" ? 0 : 7;
  const rowEnd = side === "red" ? 2 : 9;
  for (let row = rowStart; row <= rowEnd; row++) {
    for (let col = 3; col <= 5; col++) {
      const piece = getPiece(board, col, row);
      if (piece && piece.side === side && piece.type === "k") {
        return { col, row };
      }
    }
  }
  // Fallback full scan for non-standard FEN positions
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const piece = getPiece(board, col, row);
      if (piece && piece.side === side && piece.type === "k") {
        return { col, row };
      }
    }
  }
  return null;
}

/**
 * Checks whether the Red General and Black General face each other directly
 * on the same file with no intervening pieces (将帅照面 / Flying General).
 */
export function areKingsFacing(board: ReadonlyArray<Piece | null>): boolean {
  const redKing = findKingSquare(board, "red");
  const blackKing = findKingSquare(board, "black");
  if (!redKing || !blackKing || redKing.col !== blackKing.col) {
    return false;
  }
  const minRow = Math.min(redKing.row, blackKing.row);
  const maxRow = Math.max(redKing.row, blackKing.row);
  for (let row = minRow + 1; row < maxRow; row++) {
    if (getPiece(board, redKing.col, row) !== null) {
      return false;
    }
  }
  return true;
}

/**
 * Generates pseudo-legal target squares for a single piece (does NOT filter self-check).
 */
export function generatePseudoTargets(
  board: ReadonlyArray<Piece | null>,
  from: Square,
  piece: Piece,
): Square[] {
  const targets: Square[] = [];
  const { col, row } = from;
  const { side, type } = piece;

  const pushIfCapturableOrEmpty = (tc: number, tr: number) => {
    if (!isInBounds(tc, tr)) {
      return;
    }
    const target = getPiece(board, tc, tr);
    if (!target || target.side !== side) {
      targets.push({ col: tc, row: tr });
    }
  };

  switch (type) {
    case "k": {
      const dirs: ReadonlyArray<readonly [number, number]> = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ];
      for (const [dc, dr] of dirs) {
        const tc = col + dc;
        const tr = row + dr;
        if (isInPalace(tc, tr, side)) {
          pushIfCapturableOrEmpty(tc, tr);
        }
      }
      break;
    }

    case "a": {
      const dirs: ReadonlyArray<readonly [number, number]> = [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ];
      for (const [dc, dr] of dirs) {
        const tc = col + dc;
        const tr = row + dr;
        if (isInPalace(tc, tr, side)) {
          pushIfCapturableOrEmpty(tc, tr);
        }
      }
      break;
    }

    case "b": {
      const dirs: ReadonlyArray<readonly [number, number]> = [
        [2, 2],
        [2, -2],
        [-2, 2],
        [-2, -2],
      ];
      for (const [dc, dr] of dirs) {
        const tc = col + dc;
        const tr = row + dr;
        if (!isInBounds(tc, tr) || !isOnOwnSide(tr, side)) {
          continue;
        }
        // Elephant eye (象眼) must be empty
        const eyeCol = col + dc / 2;
        const eyeRow = row + dr / 2;
        if (getPiece(board, eyeCol, eyeRow) !== null) {
          continue;
        }
        pushIfCapturableOrEmpty(tc, tr);
      }
      break;
    }

    case "n": {
      const steps: ReadonlyArray<readonly [number, number, number, number]> = [
        // [dc, dr, legDc, legDr]
        [1, 2, 0, 1],
        [-1, 2, 0, 1],
        [1, -2, 0, -1],
        [-1, -2, 0, -1],
        [2, 1, 1, 0],
        [2, -1, 1, 0],
        [-2, 1, -1, 0],
        [-2, -1, -1, 0],
      ];
      for (const [dc, dr, legDc, legDr] of steps) {
        const tc = col + dc;
        const tr = row + dr;
        if (!isInBounds(tc, tr)) {
          continue;
        }
        // Horse leg (马腿) must be empty
        if (getPiece(board, col + legDc, row + legDr) !== null) {
          continue;
        }
        pushIfCapturableOrEmpty(tc, tr);
      }
      break;
    }

    case "r": {
      const dirs: ReadonlyArray<readonly [number, number]> = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ];
      for (const [dc, dr] of dirs) {
        let tc = col + dc;
        let tr = row + dr;
        while (isInBounds(tc, tr)) {
          const occupant = getPiece(board, tc, tr);
          if (!occupant) {
            targets.push({ col: tc, row: tr });
          } else {
            if (occupant.side !== side) {
              targets.push({ col: tc, row: tr });
            }
            break;
          }
          tc += dc;
          tr += dr;
        }
      }
      break;
    }

    case "c": {
      const dirs: ReadonlyArray<readonly [number, number]> = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ];
      for (const [dc, dr] of dirs) {
        let tc = col + dc;
        let tr = row + dr;
        let jumped = false;
        while (isInBounds(tc, tr)) {
          const occupant = getPiece(board, tc, tr);
          if (!jumped) {
            if (!occupant) {
              targets.push({ col: tc, row: tr });
            } else {
              jumped = true;
            }
          } else if (occupant) {
            if (occupant.side !== side) {
              targets.push({ col: tc, row: tr });
            }
            break;
          }
          tc += dc;
          tr += dr;
        }
      }
      break;
    }

    case "p": {
      const forwardDr = side === "red" ? 1 : -1;
      pushIfCapturableOrEmpty(col, row + forwardDr);
      if (hasCrossedRiver(row, side)) {
        pushIfCapturableOrEmpty(col - 1, row);
        pushIfCapturableOrEmpty(col + 1, row);
      }
      break;
    }
  }

  return targets;
}

/**
 * Checks whether `side`'s king is currently under attack by `opponentOf(side)`
 * (including direct flying-general threat).
 */
export function isInCheck(board: ReadonlyArray<Piece | null>, side: Side): boolean {
  const kingSq = findKingSquare(board, side);
  if (!kingSq) {
    return false;
  }

  if (areKingsFacing(board)) {
    return true;
  }

  const enemy = opponentOf(side);
  const { col: kc, row: kr } = kingSq;

  // 1. Orthogonal rays: Rook (0 pieces between) and Cannon (1 piece between)
  const orthoDirs: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  for (const [dc, dr] of orthoDirs) {
    let tc = kc + dc;
    let tr = kr + dr;
    let blockers = 0;
    while (isInBounds(tc, tr)) {
      const occupant = getPiece(board, tc, tr);
      if (occupant) {
        if (blockers === 0) {
          if (occupant.side === enemy && occupant.type === "r") {
            return true;
          }
          blockers = 1;
        } else {
          if (occupant.side === enemy && occupant.type === "c") {
            return true;
          }
          break;
        }
      }
      tc += dc;
      tr += dr;
    }
  }

  // 2. Enemy Knights attacking kingSq (reverse leg check: leg is diagonally adjacent to kingSq)
  const knightAttacks: ReadonlyArray<readonly [number, number, number, number]> = [
    // [knightDc, knightDr, legDcFromKing, legDrFromKing]
    [1, 2, 1, 1],
    [-1, 2, -1, 1],
    [1, -2, 1, -1],
    [-1, -2, -1, -1],
    [2, 1, 1, 1],
    [2, -1, 1, -1],
    [-2, 1, -1, 1],
    [-2, -1, -1, -1],
  ];
  for (const [ndc, ndr, ldc, ldr] of knightAttacks) {
    const nc = kc + ndc;
    const nr = kr + ndr;
    if (!isInBounds(nc, nr)) {
      continue;
    }
    const piece = getPiece(board, nc, nr);
    if (piece && piece.side === enemy && piece.type === "n") {
      // Wait: verify leg from knight's perspective!
      // Knight at (nc, nr) jumps (-ndc, -ndr) to (kc, kr).
      // If |ndc| === 2, knight's leg is (nc - ndc/2, nr) = (kc + ndc/2, nr) = (kc + ldc, kr + ldr).
      // Wait: if ndc=2, ndr=1: nc=kc+2, nr=kr+1 -> knight leg is (nc-1, nr) = (kc+1, kr+1)! Matches!
      // If ndc=1, ndr=2: nc=kc+1, nr=kr+2 -> knight leg is (nc, nr-1) = (kc+1, kr+1)! Matches!
      if (getPiece(board, kc + ldc, kr + ldr) === null) {
        return true;
      }
    }
  }

  // 3. Enemy Pawns attacking kingSq
  // Enemy pawn attacks forward (red pawns move +1 so they stand at kr-1; black pawns move -1 so they stand at kr+1)
  // and sideways if they have crossed the river (any enemy pawn adjacent to our palace has already crossed the river!).
  const enemyPawnFromRow = enemy === "red" ? kr - 1 : kr + 1;
  const pawnCandidates: ReadonlyArray<readonly [number, number]> = [
    [kc, enemyPawnFromRow],
    [kc - 1, kr],
    [kc + 1, kr],
  ];
  for (const [pc, pr] of pawnCandidates) {
    const piece = getPiece(board, pc, pr);
    if (piece && piece.side === enemy && piece.type === "p") {
      // Sideways attack is only valid if enemy pawn has crossed the river
      if (pr === kr && !hasCrossedRiver(pr, enemy)) {
        continue;
      }
      return true;
    }
  }

  return false;
}

/**
 * Generates all strictly legal moves for a piece at `from` (filters out self-check & flying general).
 */
export function getLegalMovesForSquare(
  board: ReadonlyArray<Piece | null>,
  from: Square,
  side: Side,
): Move[] {
  const piece = getPiece(board, from.col, from.row);
  if (!piece || piece.side !== side) {
    return [];
  }

  const pseudoTargets = generatePseudoTargets(board, from, piece);
  const legal: Move[] = [];

  for (const to of pseudoTargets) {
    const nextBoard = cloneBoard(board);
    setPiece(nextBoard, from.col, from.row, null);
    setPiece(nextBoard, to.col, to.row, piece);

    if (!areKingsFacing(nextBoard) && !isInCheck(nextBoard, side)) {
      legal.push({ from, to });
    }
  }

  return legal;
}

/**
 * Generates all strictly legal moves for `side` across the entire board.
 */
export function getAllLegalMoves(board: ReadonlyArray<Piece | null>, side: Side): Move[] {
  const moves: Move[] = [];
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const piece = getPiece(board, col, row);
      if (piece && piece.side === side) {
        const pieceMoves = getLegalMovesForSquare(board, { col, row }, side);
        for (const m of pieceMoves) {
          moves.push(m);
        }
      }
    }
  }
  return moves;
}

/**
 * Returns true if neither side possesses any attacking piece (r, c, n, p),
 * making checkmate impossible (e.g., bare kings or only advisors/elephants).
 */
export function hasInsufficientMaterial(board: ReadonlyArray<Piece | null>): boolean {
  for (let i = 0; i < board.length; i++) {
    const p = board[i];
    if (!p) continue;
    if (p.type === "r" || p.type === "c" || p.type === "n" || p.type === "p") {
      return false;
    }
  }
  return true;
}
