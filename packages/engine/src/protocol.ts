import { INITIAL_FEN } from "@xiangqi/core";
import type { DifficultyProfile, EngineThinkingInfo } from "./types";

export type ParsedUciLine =
  | { readonly kind: "uciok" }
  | { readonly kind: "readyok" }
  | { readonly kind: "id"; readonly field: "name" | "author"; readonly value: string }
  | { readonly kind: "option"; readonly name: string }
  | { readonly kind: "info"; readonly info: EngineThinkingInfo }
  | {
      readonly kind: "bestmove";
      readonly uci: string;
      readonly ponder?: string;
    }
  | { readonly kind: "unknown"; readonly raw: string };

export function formatPositionCommand(initialFen: string, uciMoves: ReadonlyArray<string>): string {
  const base =
    initialFen.trim() === INITIAL_FEN ? "position startpos" : `position fen ${initialFen.trim()}`;
  if (uciMoves.length === 0) {
    return base;
  }
  return `${base} moves ${uciMoves.join(" ")}`;
}

export function formatGoCommand(profile: DifficultyProfile): string {
  const parts = ["go", "depth", String(profile.maxDepth)];
  if (profile.maxNodes !== undefined) {
    parts.push("nodes", String(profile.maxNodes));
  }
  parts.push("movetime", String(profile.movetimeMs));
  return parts.join(" ");
}

export function parseUciLine(rawLine: string): ParsedUciLine {
  const line = rawLine.trim();
  if (!line) {
    return { kind: "unknown", raw: rawLine };
  }

  if (line === "uciok") {
    return { kind: "uciok" };
  }
  if (line === "readyok") {
    return { kind: "readyok" };
  }

  if (line.startsWith("id name ")) {
    return { kind: "id", field: "name", value: line.slice("id name ".length).trim() };
  }
  if (line.startsWith("id author ")) {
    return { kind: "id", field: "author", value: line.slice("id author ".length).trim() };
  }

  if (line.startsWith("option name ")) {
    const rest = line.slice("option name ".length);
    const typeIdx = rest.indexOf(" type ");
    const name = (typeIdx >= 0 ? rest.slice(0, typeIdx) : rest).trim();
    return { kind: "option", name };
  }

  if (line.startsWith("bestmove ")) {
    const tokens = line.split(/\s+/);
    const uci = tokens[1] ?? "";
    const ponderIdx = tokens.indexOf("ponder");
    const ponder = ponderIdx >= 0 ? tokens[ponderIdx + 1] : undefined;
    return { kind: "bestmove", uci, ponder };
  }

  if (line.startsWith("info ")) {
    const tokens = line.split(/\s+/);
    const info: EngineThinkingInfo = {};

    for (let i = 1; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok === "string") {
        info.message = tokens.slice(i + 1).join(" ");
        break;
      }
      if (tok === "pv") {
        info.pv = tokens.slice(i + 1);
        break;
      }
      if (tok === "depth" && i + 1 < tokens.length) {
        const val = Number.parseInt(tokens[i + 1] ?? "", 10);
        if (Number.isFinite(val)) info.depth = val;
        i += 1;
      } else if (tok === "seldepth" && i + 1 < tokens.length) {
        const val = Number.parseInt(tokens[i + 1] ?? "", 10);
        if (Number.isFinite(val)) info.seldepth = val;
        i += 1;
      } else if (tok === "nodes" && i + 1 < tokens.length) {
        const val = Number.parseInt(tokens[i + 1] ?? "", 10);
        if (Number.isFinite(val)) info.nodes = val;
        i += 1;
      } else if (tok === "nps" && i + 1 < tokens.length) {
        const val = Number.parseInt(tokens[i + 1] ?? "", 10);
        if (Number.isFinite(val)) info.nps = val;
        i += 1;
      } else if (tok === "score" && i + 2 < tokens.length) {
        const scoreKind = tokens[i + 1];
        const scoreVal = Number.parseInt(tokens[i + 2] ?? "", 10);
        if (Number.isFinite(scoreVal)) {
          if (scoreKind === "cp") {
            info.scoreCp = scoreVal;
            info.scoreMate = undefined;
          } else if (scoreKind === "mate") {
            info.scoreMate = scoreVal;
            info.scoreCp = undefined;
          }
        }
        i += 2;
      }
    }

    return { kind: "info", info };
  }

  return { kind: "unknown", raw: rawLine };
}
