# Hex Brilliant（六貫棋妙手大師）

Play online: https://peterkuo.github.io/hex-brilliant/

Standalone Brilliant Move edition of **Hex** (**GNU GPL-3.0-or-later**), powered by **`harbecke/HexHex` 18-layer, 64-channel AlphaZero CNN** (`vendor/hexhex-11.bin`, 1.27 MB Float16, zero external CDN dependencies) + MCTS tactical verification, plus `HexBrilliant` virtual-bridge / edge-template / ladder-escape `!!` detection, multi-ply translucent ghost stones & virtual-bridge connectors, Magician & Sparring AI styles, 6 curated setups, and tagged brilliant classics.

## Highlights
- **Lv.1–5**: Calibrated instant MCTS + RAVE + Virtual Bridge tiers (zero cold start).
- **Lv.6 & ◎ Evaluate**: Pure-JS Float32Array 18-layer HexHex CNN + MCTS verification, upgraded with `HexBrilliant` (`!!` / `◇` / `⚠` classifier, `off` / `prefer` / `active` / `romantic` modes, 0/2/4-ply ghost-stone & virtual-bridge connector previews).
- **AI Styles**: Standard, Magician (seeks `!!` virtual bridges & tactical shots), and Sparring (sets up high-tension bridge/ladder positions, optional progressive hints, switches to strongest defense once the player lands `!!`).
- **Curated Setups & Classics**: 6 built-in brilliant setups inside Endgame Setup and `!! Brilliant` filter & jump button in Study Mode.
- **Complete Offline Single File**: `offline.html` embeds the CNN weights inline for 100% offline play across 18 languages.
- **License**: GNU GPL-3.0-or-later (includes neural network weights derived from [harbecke/HexHex](https://github.com/harbecke/HexHex), GPL-3.0).

## Development & Verification
```sh
node tools/offline.mjs
node --test tools/verify.mjs tests/hex-brilliant.test.mjs
node tools/preview.mjs 4185
```
