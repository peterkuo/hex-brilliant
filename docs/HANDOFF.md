# Handoff — `hex-brilliant` (六貫棋妙手大師)

- **狀態**：`v001` 首發本機開發與硬防線驗收完成，**待 GH 發布員單線建倉、推送、啟用 GitHub Pages 並投遞 `directory-queue`**。
- **核心技術**：`harbecke/HexHex` 18 層 64 通道 AlphaZero CNN（GNU GPL-3.0-or-later，純 JS Float32Array＋單檔離線 `offline.html`）＋ `HexBrilliant`（雙重虛橋、二線邊緣模板、遠距飛橋、階梯逃生、刺斷虛橋 `!!` 判定、多步編號虛影棋子＋虛線青色虛橋連線、魔術師／陪練 AI、6 組精選起手、名局 `!!` 專區與跳轉）。
- **驗證紀錄**：
  - `node tools/offline.mjs`：已重建單檔 `offline.html`
  - `node --test tools/verify.mjs tests/hex-brilliant.test.mjs`：全數 PASS（含零殘留 `hex-master` slug 回歸測試）
  - `node ../webapp-kit/tools/test-profile.mjs . --require-confirmed`：PASS
  - `node ../webapp-kit/tools/stability-lint.mjs . --strict`：0 error(s), 0 warn(s)
  - `node ../webapp-kit/tools/stability-smoke.mjs .`：8/8 gates PASS
  - 獨立唯讀評審團 2.1（Round 2 實看桌機／手機 5 張截圖與零殘留稽核）：**96 / 100 PASS**（0 P0、0 P1、0 P2）
- **下一步（交 GH 發布員）**：
  1. 建立公開倉 `peterkuo/hex-brilliant` 並推送 `main`
  2. 啟用 GitHub Pages（`https://peterkuo.github.io/hex-brilliant/`）
  3. 投遞 `directory-queue` 登記至 `webApps` 總目錄

## 2026-12-29 多語增量（v002）

補齊紅藍回合、連通方向與評估選項，避免改難度覆寫偏好。依 R234 r2 核對 18 語入口、德語與阿語切換及已存偏好，已重建 offline.html。verify、嚴格 lint、smoke 通過。由 v001 升至 v002。僅複驗此變動及直接影響，未重評整款。
