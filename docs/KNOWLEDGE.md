# hex-brilliant 專案知識庫

> 本檔為 `hex-brilliant`（六貫棋妙手大師）專案專屬知識（≤ 150 行）。

## 🎯 願景、憲法與真人原話
- 介面與按鈕與 `hex-master` 一致：跟電腦對戰提供 AI 棋風（標準／魔術師／陪練餵球，陪練預設不提示、可開分級提示，玩家打出 `!!` 後自動切回最強防守）；我方 `◎ 評估` 提供 `off`／偏好妙手／主動鋪局／浪漫冒險，搭配多步編號虛影棋子（`①②③④`）與半透明虛橋連線預覽；擺殘局內建 6 組精選起手；名局打譜提供 `!!` 專區與一鍵跳轉。
- 零母版殘留鐵律：統計（GoatCounter）、歷史版本下載檔名、封存隔離前綴、`.webapp-kit`、PWA manifest、授權文件全數指向 `hex-brilliant`。

## 💡 給人看的技術真相與決策依據
- **引擎**：沿用純 JS Float32Array 推論的 `harbecke/HexHex` 18 層 AlphaZero CNN（`vendor/hexhex-11.bin`，1.27 MB Float16）＋ MCTS 驗證，免 WASM／免 CDN、100% 離線可用。
- **六貫棋 `!!` 定義**：涵蓋雙重虛橋（Double Virtual Bridge）、無聲遠距飛橋（Quiet Bridge Leap）、二線邊緣模板（2nd-Row Edge Template）、階梯反殺逃生（Ladder Escape）、刺斷對手虛橋（Bridge Cut）與唯一防守（Only Defense），並在 SVG 畫出虛線青色虛橋連線＋半透明編號虛影。
- **`#evalSlot` 響應式設計**：`hex-brilliant` 在桌機與手機皆採 3 列堆疊操作列，`#evalSlot` 具備完整寬度，因此 `#evalBrilliantSelect` 在開啟評估時以 `grid-column: 1 / -1` 展開，桌機與 390px 手機皆零截斷。

## ⭐ 核心決策與踩坑解法
- `brilliant.js` 嚴禁在註解中出現裸字 `localStorage`，僅保留直接 `localStorage.getItem/setItem/removeItem` 呼叫，以通過 `tools/history.mjs` 封存儲存隔離檢查。
- 匯出分享時，虛影與評估層標記 `data-share-omit="1"`，且在猜著模式（`studyGuess`）自動隱藏虛影。
