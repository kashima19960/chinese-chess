import type { EngineBackendKind, EngineStatus, ThinkRequest, ThinkResult } from "./types";

export interface EngineTransport {
  sendCommand(command: string): void;
  onStdout(handler: (line: string) => void): void;
  onStderr(handler: (line: string) => void): void;
  onReady(handler: (info?: { backend?: EngineBackendKind }) => void): void;
  onProgress?(handler: (progress: number) => void): void;
  onError(handler: (error: Error) => void): void;
  terminate(): void;
}

export interface IXiangqiEngine {
  getStatus(): EngineStatus;
  init(): Promise<void>;
  think(request: ThinkRequest): Promise<ThinkResult>;
  stop(): void;
  dispose(): void;
}
