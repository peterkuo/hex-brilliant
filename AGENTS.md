# hex-brilliant 專案規則

- 語言：使用繁體中文（台灣）。
- 授權：**GNU GPL-3.0-or-later**（內含 `harbecke/HexHex` 18 層 64 通道 AlphaZero CNN 權重 `vendor/hexhex-11.bin`）。
- 獨立專案：派生自 `hex-master`，**嚴禁殘留 `hex-master` slug**（含 `config.js`、`site.js` GoatCounter、`versions.js` 歷史檔名、`sw.js`、`manifest.webmanifest`、`.webapp-kit`、`tools/history.mjs`、`tools/directory-names.mjs`、`tools/verify.mjs`、`docs/RIGHTS.md`、`.github/workflows/verify.yml`），由 `tests/hex-brilliant.test.mjs` 鎖死回歸測試。
- 主列介面與 `hex-master` 一致（無額外堆疊按鈕），妙手評估選單收於 `#evalSlot` 內且僅在開啟評估時顯示；AI 棋風／虛影步數／陪練提示收於設定與開新局；6 組精選起手收於擺殘局；名局 `!!` 專區與跳轉收於名局打譜。
- 每次修改程式碼後必須重建單檔 `node tools/offline.mjs`，並通過 `node --test tools/verify.mjs tests/hex-brilliant.test.mjs`、`stability-lint --strict` 與 `stability-smoke`。
