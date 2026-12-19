/* global KuihuaFish, importScripts */
/**
 * Cross-platform Web Worker bridge for KuihuaFish (Pikafish WASM + CC0 Xiangqi NNUE).
 * Automatically detects WebAssembly SIMD128 and falls back to the MVP no-SIMD binary
 * on legacy WebViews/browsers, without requiring SharedArrayBuffer or COOP/COEP headers.
 */

const NNUE_FILENAME = "xiangqi-c07e94a5c7cb.nnue";

let engineModule = null;
const pendingCommands = [];

function detectSimd() {
  try {
    if (typeof WebAssembly === "undefined" || typeof WebAssembly.validate !== "function") {
      return false;
    }
    const probe = new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253,
      15, 253, 98, 11,
    ]);
    return WebAssembly.validate(probe);
  } catch {
    return false;
  }
}

async function fetchAndDecompressNet(netUrl) {
  const response = await fetch(netUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch NNUE weights (${response.status} ${response.statusText})`);
  }

  self.postMessage({ progress: 0.35 });

  if (typeof DecompressionStream !== "undefined") {
    const stream = response.body
      ? response.body.pipeThrough(new DecompressionStream("gzip"))
      : new Blob([await response.arrayBuffer()]).stream().pipeThrough(new DecompressionStream("gzip"));
    const decompressed = await new Response(stream).arrayBuffer();
    self.postMessage({ progress: 0.7 });
    return new Uint8Array(decompressed);
  }

  throw new Error("Current browser does not support DecompressionStream('gzip') for NNUE weights.");
}

async function bootstrap() {
  try {
    const useSimd = detectSimd();
    const scriptName = useSimd ? "kuihuafish.js" : "kuihuafish-nosimd.js";
    const backend = useSimd ? "pikafish-wasm-simd" : "pikafish-wasm-nosimd";

    const baseUrl = new URL(".", self.location.href).href;
    const netUrl = new URL("xiangqi-net.data", baseUrl).href;
    const scriptUrl = new URL(scriptName, baseUrl).href;

    self.postMessage({ progress: 0.15 });
    const nnueBytes = await fetchAndDecompressNet(netUrl);

    importScripts(scriptUrl);
    if (typeof KuihuaFish !== "function") {
      throw new Error(`Failed to load KuihuaFish factory from ${scriptName}`);
    }

    self.postMessage({ progress: 0.85 });

    const mod = await KuihuaFish({
      locateFile(path) {
        return new URL(path, baseUrl).href;
      },
      preRun: [
        (m) => {
          m.FS.writeFile(`/${NNUE_FILENAME}`, nnueBytes);
        },
      ],
    });

    mod.addMessageListener((line) => {
      self.postMessage({ output: String(line) });
    });

    engineModule = mod;

    while (pendingCommands.length > 0) {
      const cmd = pendingCommands.shift();
      if (typeof cmd === "string") {
        engineModule.postMessage(cmd);
      }
    }

    self.postMessage({ progress: 1, ready: true, backend });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ error: message });
  }
}

self.onmessage = (event) => {
  const cmd = event.data;
  if (typeof cmd !== "string") {
    return;
  }
  if (engineModule) {
    engineModule.postMessage(cmd);
  } else {
    pendingCommands.push(cmd);
  }
};

void bootstrap();
