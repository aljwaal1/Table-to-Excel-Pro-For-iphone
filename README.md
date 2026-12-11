# الجداول الذكية Pro

The GitHub Pages entry point is unchanged: open the project root in Safari. The app provides image OCR, text-PDF and DOCX extraction, manual text/TSV/CSV input, editable preview, and Excel/CSV export. Imports run in the browser; the optional processing engines are downloaded from pinned CDN URLs. Scanned PDFs need image input. Verify OCR and imported layouts before use, especially documents with merged cells. The manual editor and CSV don’t require these engines.

Use Safari → Share → Add to Home Screen. After the shell is cached, manual editing and CSV export work offline. The table is not saved automatically; export it before closing. There is no background notification service.

Browser regression: serve the directory from a local HTTP server, install Playwright, then run `URL=http://127.0.0.1:8000 CHROMIUM=/path/to/chromium node tests/mobile.cjs`. Set `XLSX_SCRIPT` to a local copy of the same pinned XLSX browser build to avoid a CDN dependency during the test.
