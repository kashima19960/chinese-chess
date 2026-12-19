import type { IXiangqiEngine } from "./interface";
import type { EngineStatus, ThinkRequest, ThinkResult } from "./types";

/**
 * Reserved adapter slot for future desktop native Pikafish binary execution
 * via Tauri v2 Sidecar (`tauri-plugin-shell` / child process stdio UCI bridge).
 */
export class NativeSidecarAdapter implements IXiangqiEngine {
  private readonly status: EngineStatus = {
    ready: false,
    thinking: false,
    backend: "pikafish-native-sidecar",
    loadingProgress: 0,
    engineName: "Pikafish Native Sidecar (reserved)",
    error: null,
  };

  public getStatus(): EngineStatus {
    return { ...this.status };
  }

  public async init(): Promise<void> {
    throw new Error(
      "NativeSidecarAdapter is a reserved desktop extension; use PikafishWasmEngine for cross-platform execution.",
    );
  }

  public async think(_request: ThinkRequest): Promise<ThinkResult> {
    throw new Error("NativeSidecarAdapter is not enabled in this build.");
  }

  public stop(): void {
    // no-op
  }

  public dispose(): void {
    // no-op
  }
}
