# VanPhongMastery — Luyện LaTeX Học Thuật

Ứng dụng web luyện tập cá nhân cho phân mục **LaTeX** (Vite + React + TypeScript + Tailwind CSS + KaTeX + CodeMirror 6 + PDF.js + Vitest). Không sử dụng API AI/Gemini và không nhúng API key vào client.

## Chạy cục bộ & kiểm thử

```bash
npm install
npm run dev      # Chạy dev server tại http://localhost:3000
npm test         # Chạy toàn bộ Vitest unit tests
npm run build    # Build bản production vào dist/
```

## Cấu trúc thư mục chính

- `src/ui/pixel/`: Bộ giao diện pixel chủ đề Văn phòng thuần CSS/SVG (`OfficeScene`, `MonitorView` mini-OS, `PixelButton`, `PixelModal`, `PixelProgressBar`, `PixelIcon` 19 icon, ...). Xem đầy đủ tại `/#/ui-kit` hoặc `/ui-kit`.
- `src/core/storage/`: Interface `ProgressStore { get, set, list }`, bản `LocalStorageProgressStore`, `ActivityResult` và `exportImport.ts` (xuất/nhập JSON).
- `src/core/latex/`: `normalizeMathAST` so sánh công thức theo parse tree KaTeX (fallback MathML, bỏ khoảng trắng).
- `src/features/learn/`: Tab **Học** (L1–L6, mở khóa dần ≥80%, thanh tiến độ `DepthGauge`).
- `src/features/practice/`: Tab **Ôn tập** (bố cục compiler, WPM, diff ký tự, 3 chế độ: từng câu / 60s / đoạn dài).
- `src/features/compiler/`: Tab **Compiler** (CodeMirror 6, Web Worker `LatexCompiler.compile`, adapter BusyTeX/SwiftLaTeX + fallback cục bộ, PDF.js, Error Panel nhảy tới dòng, Raw Log, nhiều tệp).
- `src/content/latex/lessons/*.json`: Dữ liệu bài học L1–L6.
- `src/content/latex/practice/*.json`: 44 công thức (`formulas.json`) + 10 đoạn dài nhiều dòng (`passages.json`).

## Cách thêm bài học hoặc đề gõ mới

1. **Thêm bài học**: Mở `src/content/latex/lessons/l1.json` .. `l6.json`, thêm phần tử vào mảng `lessons` theo schema `{ id, level, title, summary, blocks[] }` (`text` | `code` | `mathDemo` | `tryIt`).
2. **Thêm đề gõ**: Thêm đối tượng vào `src/content/latex/practice/formulas.json` (`kind: "math"`) hoặc `passages.json` (`kind: "passage"`, `multiline: true`) theo schema `{ id, level, kind, title, target, answers[], difficulty }`.
3. Chạy `npm test` để xác thực toàn bộ JSON và AST KaTeX.

## WASM LaTeX Compiler & yêu cầu triển khai

- Engine ưu tiên: **BusyTeX (TeXlyre, TeX Live 2026)** qua `BusyTexWasmAdapter` (có thể thay bằng `SwiftLatexWasmAdapter` qua interface `LatexCompiler`).
- Khi chạy WASM đa luồng thực tế (`SharedArrayBuffer`), máy chủ cần bật header:
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: require-corp`
  - `Access-Control-Allow-Origin` cho gói `.wasm` và tài nguyên TeX Live nếu host khác miền.
- Nếu trình duyệt chưa bật COOP/COEP hoặc chưa gắn tệp `/wasm/busytex/busytex.wasm`, Web Worker tự động chuyển sang trình biên dịch đa lượt nội bộ (`LocalFallbackCompiler` + KaTeX + PDF-1.4/PDF.js) và hiển thị rõ giới hạn trên giao diện.
