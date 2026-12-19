export type RuntimeTarget = "web" | "desktop" | "mobile";

export interface RuntimeInfo {
  readonly target: RuntimeTarget;
  readonly isTauri: boolean;
  readonly crossOriginIsolated: boolean;
  readonly sharedArrayBuffer: boolean;
  readonly wasmSimd: boolean;
}

/**
 * Minimal valid WASM module containing a single v128.const SIMD instruction.
 * Returns true if the current JS runtime supports WebAssembly SIMD128.
 */
export function supportsWasmSimd(): boolean {
  try {
    if (typeof WebAssembly === "undefined" || typeof WebAssembly.validate !== "function") {
      return false;
    }
    const simdProbe = new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253,
      15, 253, 98, 11,
    ]);
    return WebAssembly.validate(simdProbe);
  } catch {
    return false;
  }
}

export function detectRuntime(): RuntimeInfo {
  const g = globalThis as unknown as {
    window?: Window & { __TAURI_INTERNALS__?: unknown; __TAURI__?: unknown };
    navigator?: Navigator;
    crossOriginIsolated?: boolean;
    SharedArrayBuffer?: unknown;
  };

  const isTauri = Boolean(g.window?.__TAURI_INTERNALS__ || g.window?.__TAURI__);
  const ua = g.navigator?.userAgent ?? "";
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  let target: RuntimeTarget = "web";
  if (isTauri) {
    target = isMobileUa ? "mobile" : "desktop";
  } else if (isMobileUa) {
    target = "mobile";
  }

  const crossOriginIsolated = Boolean(g.crossOriginIsolated);
  const sharedArrayBuffer = typeof g.SharedArrayBuffer !== "undefined" && crossOriginIsolated;

  return {
    target,
    isTauri,
    crossOriginIsolated,
    sharedArrayBuffer,
    wasmSimd: supportsWasmSimd(),
  };
}
