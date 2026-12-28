'use strict';

// Hex Brilliant Move Classifier, Multi-Ply Ghost-Stone + Virtual-Bridge Preview,
// Tactical Tension Heuristic (for Sparring AI), Curated Brilliant Setups, and Collection.
const HexBrilliant = (() => {
  const COLLECTION_KEY = 'hex-brilliant.collection';
  const AI_STYLES = ['normal', 'magician', 'sparring'];
  const EVAL_MODES = ['off', 'prefer', 'active', 'romantic'];

  function validAiStyle(v) {
    return AI_STYLES.includes(v) ? v : 'normal';
  }

  function validEvalMode(v) {
    return EVAL_MODES.includes(v) ? v : 'prefer';
  }

  function analyzeHexTactics(E, st, idx) {
    const out = {
      makesWin: false,
      newBridges: 0,
      bridgeLinks: [],
      isEdgeTemplate: false,
      isDoubleBridge: false,
      isQuietLeap: false,
      cutsOppBridge: false,
      savesOwnBridge: false,
      ownAdj: 0,
      oppAdj: 0
    };
    if (!st || st.over || !Number.isInteger(idx) || idx < 0 || idx >= st.size * st.size) return out;
    if (st.board[idx] !== E.EMPTY) return out;

    const size = st.size;
    const me = st.turn;
    const opp = E.opponent(me);
    const board = new Uint8Array(st.board);
    const nbrs = E.getNeighbors(size)[idx];
    const bridges = E.getBridges(size)[idx];

    for (let k = 0; k < nbrs.length; k++) {
      const v = board[nbrs[k]];
      if (v === me) out.ownAdj++;
      else if (v === opp) out.oppAdj++;
    }

    // Check if this cell saves an intruded own 2-bridge or cuts an opponent 2-bridge
    const allBridges = E.getBridges(size);
    for (let k = 0; k < nbrs.length; k++) {
      const a = nbrs[k];
      if (board[a] !== me && board[a] !== opp) continue;
      const side = board[a];
      const blist = allBridges[a];
      for (let b = 0; b < blist.length; b++) {
        const br = blist[b];
        if (board[br.target] !== side) continue;
        if (br.c1 === idx || br.c2 === idx) {
          const other = br.c1 === idx ? br.c2 : br.c1;
          if (side === me && board[other] === opp) out.savesOwnBridge = true;
          if (side === opp && board[other] === E.EMPTY) out.cutsOppBridge = true;
        }
      }
    }

    // Place stone temporarily to check win, new 2-bridges, and 2nd-row edge templates
    board[idx] = me;
    out.makesWin = E.checkWinnerUF(board, size, me);

    for (let b = 0; b < bridges.length; b++) {
      const br = bridges[b];
      if (board[br.target] === me && board[br.c1] === E.EMPTY && board[br.c2] === E.EMPTY) {
        out.newBridges++;
        out.bridgeLinks.push({ from: idx, to: br.target, c1: br.c1, c2: br.c2 });
      }
    }

    // 2nd-row / 2nd-col Edge Template (guaranteed virtual connection to home edge)
    const r = (idx / size) | 0;
    const c = idx - r * size;
    if (me === E.RED) {
      if (r === 1 && c + 1 < size && board[c] === E.EMPTY && board[c + 1] === E.EMPTY) {
        out.isEdgeTemplate = true;
      }
      if (r === size - 2 && c - 1 >= 0 && board[(size - 1) * size + (c - 1)] === E.EMPTY && board[(size - 1) * size + c] === E.EMPTY) {
        out.isEdgeTemplate = true;
      }
    } else {
      if (c === 1 && r + 1 < size && board[r * size] === E.EMPTY && board[(r + 1) * size] === E.EMPTY) {
        out.isEdgeTemplate = true;
      }
      if (c === size - 2 && r - 1 >= 0 && board[(r - 1) * size + (size - 1)] === E.EMPTY && board[r * size + (size - 1)] === E.EMPTY) {
        out.isEdgeTemplate = true;
      }
    }

    out.isDoubleBridge = (out.newBridges >= 2) || (out.newBridges >= 1 && out.isEdgeTemplate);
    out.isQuietLeap = out.ownAdj === 0 && (out.newBridges >= 1 || out.isEdgeTemplate || out.oppAdj === 0);
    return out;
  }

  // Build multi-ply ghost-stone preview along PV [{ idx, swap }, ...].
  function buildGhostPath(E, st, pvMoves, maxPlies = 4, brilliantPlyIdx = 0) {
    const cap = Math.max(0, Math.min(4, Number(maxPlies) || 0));
    if (cap === 0 || !Array.isArray(pvMoves) || pvMoves.length === 0) return [];
    const sim = E.cloneState(st);
    const steps = [];
    for (let i = 0; i < pvMoves.length && steps.length < cap; i++) {
      const m = pvMoves[i];
      if (!m || m.swap || !Number.isInteger(m.idx) || sim.over) break;
      const player = sim.turn;
      if (!E.isLegalMove(sim, m)) break;
      const rec = E.applyMove(sim, m);
      if (!rec) break;
      steps.push({
        ply: steps.length + 1,
        idx: m.idx,
        player,
        isBrilliant: steps.length === brilliantPlyIdx
      });
    }
    return steps;
  }

  // Classify a candidate move for Hex brilliance (!! / ◇ / ⚠).
  function classifyCandidate(E, st, cand, allCands, opts = {}) {
    const mode = validEvalMode(opts.mode || 'prefer');
    if (!cand || cand.swap || !Number.isInteger(cand.idx) || cand.idx < 0) {
      return { isBrilliant: false, badge: '', tag: '', score: 0, ghostPath: [], bridgeLinks: [], tactics: null };
    }

    const best = allCands[0] || cand;
    const second = allCands.find(x => !x.swap && x.idx !== cand.idx) || null;
    const bestProb = Number.isFinite(best.rawWinProb) ? best.rawWinProb : ((best.winRate || 50) / 100);
    const candProb = Number.isFinite(cand.rawWinProb) ? cand.rawWinProb : ((cand.winRate || 50) / 100);
    const secondProb = second ? (Number.isFinite(second.rawWinProb) ? second.rawWinProb : ((second.winRate || 50) / 100)) : Math.max(0, candProb - 0.08);

    const winLossPct = Math.max(0, (bestProb - candProb) * 100);
    const winGapPct = (candProb - secondProb) * 100;
    const tactics = cand.tactics || analyzeHexTactics(E, st, cand.idx);
    const pv = Array.isArray(cand.pv) && cand.pv.length > 0 ? cand.pv : [{ idx: cand.idx, swap: false }];
    const ghostPlies = opts.ghostPlies === undefined ? 4 : opts.ghostPlies;

    const isTop = (cand.idx === best.idx) || (winLossPct <= 2.5);

    let tag = '';
    let badge = '';
    let isBrilliant = false;
    let score = 0;

    if (isTop && !tactics.makesWin) {
      if (tactics.isDoubleBridge && (candProb >= 0.45 || winGapPct >= 5)) {
        tag = 'double_bridge_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 99;
      } else if (tactics.isQuietLeap && (tactics.newBridges >= 1 || tactics.isEdgeTemplate) && (candProb >= 0.45 || winGapPct >= 4)) {
        tag = 'quiet_bridge_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 97;
      } else if (tactics.isEdgeTemplate && (candProb >= 0.48 || winGapPct >= 5)) {
        tag = 'edge_template_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 95;
      } else if (tactics.isQuietLeap && winGapPct >= 8) {
        tag = 'ladder_escape_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 94;
      } else if (tactics.cutsOppBridge && (winGapPct >= 6 || candProb >= 0.55)) {
        tag = 'bridge_cut_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 93;
      } else if (tactics.savesOwnBridge && winGapPct >= 10) {
        tag = 'only_defense_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 92;
      } else if (winGapPct >= 16) {
        tag = 'only_defense_brilliant';
        badge = '!!';
        isBrilliant = true;
        score = 90;
      }
    }

    // Active / Romantic setup modes (strict safety floor — never ignore immediate opponent win)
    if (!isBrilliant && !tactics.makesWin && (mode === 'active' || mode === 'romantic')) {
      const maxWinLoss = mode === 'romantic' ? 14 : 6;
      const throwsWin = bestProb >= 0.78 && candProb < 0.50;
      const deadLoss = candProb <= 0.16;
      const hasSpark = tactics.newBridges >= 1 || tactics.isEdgeTemplate || tactics.isQuietLeap || tactics.cutsOppBridge;

      if (!throwsWin && !deadLoss && winLossPct <= maxWinLoss && hasSpark) {
        if (mode === 'romantic' && winLossPct > 6) {
          tag = 'romantic_risk';
          badge = '⚠';
          score = 72 - winLossPct;
        } else {
          tag = 'tactical_setup';
          badge = '◇';
          score = 80 - winLossPct;
        }
      }
    }

    const showGhost = isBrilliant || badge === '◇' || badge === '⚠' || (cand.idx === best.idx && pv.length > 1);
    const ghostPath = showGhost ? buildGhostPath(E, st, pv, ghostPlies, 0) : [];

    return {
      isBrilliant,
      badge,
      tag,
      score: Math.round(score),
      winLossPct: Math.round(winLossPct),
      winGapPct: Math.round(winGapPct),
      ghostPath,
      bridgeLinks: tactics.bridgeLinks,
      tactics
    };
  }

  function rankCandidates(E, st, cands, opts = {}) {
    const mode = validEvalMode(opts.mode || 'prefer');
    if (!Array.isArray(cands) || cands.length === 0) return [];
    const bestKey = cands[0].swap ? 'swap' : String(cands[0].idx);

    const enriched = cands.map(c => {
      const brilliant = mode === 'off'
        ? {
            isBrilliant: false,
            badge: '',
            tag: '',
            score: 0,
            ghostPath: !c.swap && String(c.idx) === bestKey && Array.isArray(c.pv) && c.pv.length > 1
              ? buildGhostPath(E, st, c.pv, opts.ghostPlies === undefined ? 4 : opts.ghostPlies, -1)
              : [],
            bridgeLinks: [],
            tactics: null
          }
        : classifyCandidate(E, st, c, cands, opts);
      return { ...c, brilliant };
    });

    if (mode === 'off') {
      for (const c of enriched) c.isObjectiveBest = (c.swap ? 'swap' : String(c.idx)) === bestKey;
      return enriched;
    }

    const ordered = enriched.slice().sort((a, b) => {
      const aPri = a.brilliant.isBrilliant ? 3 : (a.brilliant.badge === '◇' ? 2 : (a.brilliant.badge === '⚠' ? 1 : 0));
      const bPri = b.brilliant.isBrilliant ? 3 : (b.brilliant.badge === '◇' ? 2 : (b.brilliant.badge === '⚠' ? 1 : 0));
      if (mode === 'prefer') {
        if ((aPri === 3) !== (bPri === 3)) return bPri - aPri;
      } else if (mode === 'active' || mode === 'romantic') {
        if (aPri !== bPri) return bPri - aPri;
      }
      return (b.rawWinProb || 0) - (a.rawWinProb || 0);
    });

    for (const c of ordered) c.isObjectiveBest = (c.swap ? 'swap' : String(c.idx)) === bestKey;
    return ordered;
  }

  // Tactical tension metric for Sparring AI (prefers positions rich in bridge & ladder possibilities)
  function tacticalTension(E, st) {
    const size = st.size;
    const bridges = E.getBridges(size);
    let score = 0;
    for (let i = 0; i < size * size; i++) {
      const v = st.board[i];
      if (v === E.EMPTY) continue;
      const blist = bridges[i];
      for (let b = 0; b < blist.length; b++) {
        const br = blist[b];
        if (br.target > i && st.board[br.target] === v && st.board[br.c1] === E.EMPTY && st.board[br.c2] === E.EMPTY) {
          score += 3;
        }
      }
    }
    return score;
  }

  // Curated Brilliant Hex Setups (inside Endgame Setup bar)
  const BRILLIANT_SETUPS = [
    {
      id: 'setup-11-double-bridge',
      size: 11,
      turn: 1,
      red: ['g4', 'e8', 'g2'],
      blue: ['d6', 'h5', 'd8', 'h4'],
      hintMove: 'f6',
      title: {
        en: '!! Double Virtual Bridge Fork (11x11 · f6)',
        'zh-TW': '!! 雙重虛橋一子雙連（11×11 · f6）',
        'zh-CN': '!! 双重虚桥一子双连（11×11 · f6）',
        ja: '!! ダブル仮想ブリッジの妙手（11×11 · f6）'
      }
    },
    {
      id: 'setup-11-edge-template',
      size: 11,
      turn: 1,
      red: ['f4', 'e6', 'd8'],
      blue: ['d5', 'g4', 'e7', 'f7'],
      hintMove: 'g2',
      title: {
        en: '!! 2nd-Row Edge Template Leap (11x11 · g2)',
        'zh-TW': '!! 二線邊緣模板飛橋（11×11 · g2）',
        'zh-CN': '!! 二线边缘模板飞桥（11×11 · g2）',
        ja: '!! 2線エッジテンプレート飛躍（11×11 · g2）'
      }
    },
    {
      id: 'setup-11-ladder-escape',
      size: 11,
      turn: 1,
      red: ['e5', 'f5', 'g5', 'e7'],
      blue: ['d6', 'e6', 'f6', 'g6', 'h5'],
      hintMove: 'h3',
      title: {
        en: '!! Remote Ladder Escape (11x11 · h3)',
        'zh-TW': '!! 遠端階梯反殺逃生手（11×11 · h3）',
        'zh-CN': '!! 远端阶梯反杀逃生手（11×11 · h3）',
        ja: '!! 遠隔ラダー脱出の妙手（11×11 · h3）'
      }
    },
    {
      id: 'setup-9-bridge-cut',
      size: 9,
      turn: 2,
      red: ['e3', 'd5', 'e7'],
      blue: ['c5', 'f4', 'g4'],
      hintMove: 'e4',
      title: {
        en: '!! Bridge Intrusion & Counter (9x9 · e4)',
        'zh-TW': '!! 刺斷虛橋兼反連（9×9 · e4）',
        'zh-CN': '!! 刺断虚桥兼反连（9×9 · e4）',
        ja: '!! ブリッジ割り込み反撃（9×9 · e4）'
      }
    },
    {
      id: 'setup-9-central-leap',
      size: 9,
      turn: 1,
      red: ['e2', 'd6', 'e8'],
      blue: ['c5', 'f5', 'd4', 'f6'],
      hintMove: 'e4',
      title: {
        en: '!! Quiet Central Bridge Leap (9x9 · e4)',
        'zh-TW': '!! 中腹無聲虛橋飛躍（9×9 · e4）',
        'zh-CN': '!! 中腹无声虚桥飞跃（9×9 · e4）',
        ja: '!! 中央の静かなブリッジ飛躍（9×9 · e4）'
      }
    },
    {
      id: 'setup-7-double-threat',
      size: 7,
      turn: 1,
      red: ['d2', 'c6'],
      blue: ['b4', 'e3', 'd5'],
      hintMove: 'd4',
      title: {
        en: '!! 7x7 Double-Bridge Lock (d4)',
        'zh-TW': '!! 7×7 雙橋鎖定必勝（d4）',
        'zh-CN': '!! 7×7 双桥锁定必胜（d4）',
        ja: '!! 7×7 ダブルブリッジ必勝（d4）'
      }
    }
  ];

  function buildSetupState(E, setup) {
    const st = E.createState({ size: setup.size || 11, pieRule: false, turn: setup.turn || E.RED, fromSetup: true });
    for (const c of (setup.red || [])) {
      const idx = E.coordToCell(c, st.size);
      if (idx >= 0) st.board[idx] = E.RED;
    }
    for (const c of (setup.blue || [])) {
      const idx = E.coordToCell(c, st.size);
      if (idx >= 0) st.board[idx] = E.BLUE;
    }
    return st;
  }

  // Persistence for user's brilliant-move collection (isolated cleanly for history archives)
  function loadCollection() {
    try {
      const raw = localStorage.getItem(COLLECTION_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCollectionEntry(entry) {
    try {
      const list = loadCollection();
      const key = `${entry.coord || ''}|${entry.tag || ''}|${entry.size || 11}`;
      if (!list.some(x => `${x.coord || ''}|${x.tag || ''}|${x.size || 11}` === key)) {
        list.unshift({ ...entry, ts: Date.now() });
        if (list.length > 50) list.length = 50;
        localStorage.setItem(COLLECTION_KEY, JSON.stringify(list));
      }
      return list.length;
    } catch {
      return 0;
    }
  }

  return {
    AI_STYLES,
    EVAL_MODES,
    BRILLIANT_SETUPS,
    validAiStyle,
    validEvalMode,
    analyzeHexTactics,
    buildGhostPath,
    classifyCandidate,
    rankCandidates,
    tacticalTension,
    buildSetupState,
    loadCollection,
    saveCollectionEntry
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HexBrilliant;
