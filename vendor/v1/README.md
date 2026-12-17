# Vendored browser dependencies

These files are served on the app origin and pinned for the v1 vendor release. The application does not contact these upstream download URLs at runtime. License notices are in each subfolder. The hashes identify the exact browser files.

| Path | Upstream | SHA-256 |
|---|---|---|
| `ocr/tesseract.min.js` | https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js | `a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8` |
| `ocr/worker.min.js` | https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js | `aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc` |
| `core/tesseract-core-lstm.wasm.js` | https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js | `8f04aa0cc81e7bde33f80e92fa01a7a665f0b4884d098acf5de9c7104a11dfaa` |
| `core/tesseract-core-simd-lstm.wasm.js` | https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js | `ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf` |
| `lang/ara.traineddata.gz` | https://tessdata.projectnaptha.com/4.0.0_fast/ara.traineddata.gz | `cfdec92af6c72289984b03dfe5e03d25f7fee591733081aa6f40761f3f5884cf` |
| `lang/eng.traineddata.gz` | https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz | `18c1ac52b75e35d44735fb6c2a60acfaf23033524653200738e98f0243edb75b` |
| `excel/exceljs.min.js` | https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js | `7e49da68588e250dbb8bba190d2caa8ab3787cc0284bda1d8b2f805c4df742c9` |
| `word/mammoth.browser.min.js` | https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js | `deb07bf230d1cb3e190bc5adc6743f35c6531b6571d1e5469b24f452a7f0f4ab` |
| `pdf/pdf.min.mjs` | https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs | `27fc2a057a00f92a4334ad06e17dbd7259912954e9fb7f76400bcca5fd190a9c` |
| `pdf/pdf.worker.min.mjs` | https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs | `1baa1844c89c80a5b2797c916e75ab29254be46d8e9cb53cb6364d7aad84be36` |
