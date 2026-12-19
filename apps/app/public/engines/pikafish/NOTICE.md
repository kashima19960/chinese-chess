# Bundled Xiangqi AI Engine Notice

This directory bundles precompiled WebAssembly binaries and the neural network evaluation file from **`xiaokuihua-engine-xiangqi@1.0.1`** (**KuihuaFish**, a modified **Pikafish 2026-09-06** with the **Fairy-Stockfish Xiangqi NNUE**).

## Upstream Attribution & Licenses

- **Search Engine (Pikafish / KuihuaFish)**:
  - Upstream Pikafish: https://github.com/official-pikafish/Pikafish (`Pikafish-2026-09-06`)
  - WASM distribution: `xiaokuihua-engine-xiangqi@1.0.1`
  - License: **GNU General Public License v3.0 or later (GPL-3.0-or-later)** — see `COPYING.md` and `SOURCE.md`.
- **NNUE Evaluation Network (`xiangqi-net.data` -> `xiangqi-c07e94a5c7cb.nnue`)**:
  - Trained by the Pikafish developers for Fairy-Stockfish Xiangqi (`xiangqi-c07e94a5c7cb`)
  - License: **CC0 1.0 Universal (Public Domain Dedication)** — see `NNUE-LICENSE.md`.

## Included Files & SHA-256 Checksums

| File | Variant | SHA-256 |
| :--- | :--- | :--- |
| `kuihuafish.js` | Single-threaded SIMD128 glue | `74220b156203f440e944fe971693118253e59fce07a0773cd87e80076247751b` |
| `kuihuafish.wasm` | Single-threaded SIMD128 binary | `2c79621472145b8319b5ea455a875a4ca8a8292c09bf4e89c2c5061fb6f29e39` |
| `kuihuafish-nosimd.js` | Single-threaded MVP fallback glue | `2c3d23c2b74bda1c7beebc0938a041a5397f365c1769b23300695aca3cecbfb6` |
| `kuihuafish-nosimd.wasm` | Single-threaded MVP fallback binary | `5c1aba46639d99aedb15153e0e99b05298ad1c6f56b4a45025a8c5ce3d1ad5b6` |
| `kuihuafish-mt.js` | Multi-threaded pthreads + SIMD glue | `f14a678f5735eaaece3e9c5f65489ccc71450e24fb6efa4c3cb9564c23216b02` |
| `kuihuafish-mt.wasm` | Multi-threaded pthreads + SIMD binary | `1c44404eb852c58ed28a6cd6e1f8cbe9b17f820786c89103396341dde8bce0ae` |
| `xiangqi-net.data` | Gzip-compressed CC0 NNUE network | `a3c55b1f3276062b48b919a6a32212100d47a5de788a749d29d39fe1bf3fea28` |
| `pikafish-worker.js` | Cross-platform Web Worker UCI bridge | Maintained by this repository (GPL-3.0) |
