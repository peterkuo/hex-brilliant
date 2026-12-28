'use strict';

// Hex Brilliant AI Engine (GPL-3.0-or-later).
// Lv.1-5: calibrated instant HexLiteAI; Lv.6 & ◎ Evaluate: harbecke/HexHex 18-layer 64-channel AlphaZero CNN + MCTS,
// enhanced with Brilliant AI styles (normal / magician / sparring) and multi-ply ghost-stone PV rollout.
const HexAI = (() => {
  const Eng = typeof HexEngine !== 'undefined' ? HexEngine : require('./engine.js');
  const Lite = typeof HexLiteAI !== 'undefined' ? HexLiteAI : require('./lite-ai.js');
  const NN = typeof HexHexNN !== 'undefined' ? HexHexNN : require('./vendor/hexhex-nn.js');
  const Bril = typeof HexBrilliant !== 'undefined' ? HexBrilliant : (typeof require === 'function' ? require('./brilliant.js') : null);
  const { EMPTY, canSwap, boardHash } = Eng;

  function yieldSlice() {
    return new Promise(resolve => setTimeout(resolve, 0));
  }

  function buildSharpPrior(board, size, nnProbs) {
    const prior = new Float32Array(size * size);
    let maxP = 0;
    for (let i = 0; i < size * size; i++) {
      if (board[i] === EMPTY && nnProbs[i] > maxP) maxP = nnProbs[i];
    }
    for (let i = 0; i < size * size; i++) {
      if (board[i] === EMPTY) {
        const diff = nnProbs[i] - maxP;
        prior[i] = Math.exp(diff * 10);
      }
    }
    return { prior, maxP };
  }

  // Fast 2-4 ply tactical PV rollout for ghost-stone preview on top candidates
  function rolloutPV(st, firstIdx, maxPlies = 4) {
    const cap = Math.max(1, Math.min(4, Number(maxPlies) || 4));
    const pv = [{ idx: firstIdx, swap: false }];
    if (cap <= 1) return pv;
    const sim = Eng.cloneState(st);
    if (!Eng.applyMove(sim, { idx: firstIdx, swap: false })) return pv;
    for (let ply = 1; ply < cap && !sim.over; ply++) {
      const tac = Lite.findImmediateTactics(sim.board, sim.size, sim.turn);
      let nextIdx = -1;
      if (tac.winMoves.length > 0) {
        nextIdx = tac.winMoves[0];
      } else if (tac.blockMoves.length > 0) {
        nextIdx = tac.blockMoves[0];
      } else {
        const mv = Lite.chooseMove(sim, 3, { sims: 140, maxMs: 25, fixedNodes: true });
        if (mv && !mv.swap && Number.isInteger(mv.idx)) nextIdx = mv.idx;
      }
      if (nextIdx < 0 || !Eng.isLegalMove(sim, { idx: nextIdx, swap: false })) break;
      if (!Eng.applyMove(sim, { idx: nextIdx, swap: false })) break;
      pv.push({ idx: nextIdx, swap: false });
    }
    return pv;
  }

  function blendGrandmasterMove(st, nnProbs, tac, opts = {}) {
    const size = st.size;
    const player = st.turn;

    if (canSwap(st)) {
      let bestDirect = 0;
      for (let i = 0; i < size * size; i++) {
        if (st.board[i] === EMPTY && nnProbs[i] > bestDirect) bestDirect = nnProbs[i];
      }
      if (bestDirect < 0.48) return { swap: true, idx: -1 };
    }

    if (tac.blockMoves.length > 1) {
      tac.blockMoves.sort((a, b) => nnProbs[b] - nnProbs[a]);
      return { idx: tac.blockMoves[0], swap: false };
    }

    const { prior } = buildSharpPrior(st.board, size, nnProbs);
    const seed = (boardHash(st.board, size, player, st.swapped) ^ 0x517cc1b7) >>> 0;
    const mcts = Lite.runMCTS(st, {
      sims: opts.sims || 900,
      maxMs: opts.maxMs || 520,
      fixedNodes: true,
      seed,
      priorProbs: prior
    });

    let bestIdx = -1;
    let bestScore = -1e9;
    const mctsMap = new Map();
    for (const m of mcts.moves) mctsMap.set(m.idx, m.winProb);

    for (let i = 0; i < size * size; i++) {
      if (st.board[i] !== EMPTY) continue;
      const pNN = nnProbs[i];
      const pMC = mctsMap.has(i) ? mctsMap.get(i) : 0.5;
      const score = 0.78 * pNN + 0.22 * pMC;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return { idx: bestIdx, swap: false };
  }

  function chooseStyledMove(st, level, style, opts = {}) {
    if (!Bril || style === 'normal') return null;
    const tac = Lite.findImmediateTactics(st.board, st.size, st.turn);
    if (tac.winMoves.length > 0) return { idx: tac.winMoves[0], swap: false };
    if (tac.blockMoves.length === 1) return { idx: tac.blockMoves[0], swap: false };

    const cands = evaluateMoves(st, Math.min(6, Math.max(3, level)), {
      profile: 'fast',
      brilliantMode: style === 'magician' ? 'active' : 'prefer',
      ghostPlies: 2,
      opponentLevel: level
    });
    if (!cands || cands.length === 0) return null;

    const best = cands[0];
    const bestProb = best.rawWinProb || 0.5;

    if (style === 'magician') {
      const magic = cands.find(c => !c.swap && c.brilliant && (c.brilliant.isBrilliant || c.brilliant.badge === '◇') && (bestProb - (c.rawWinProb || 0)) <= 0.045);
      if (magic) return { idx: magic.idx, swap: false };
      return best.swap ? { swap: true, idx: -1 } : { idx: best.idx, swap: false };
    }

    if (style === 'sparring') {
      // Pick a sound move within 10% win-rate budget that maximizes tactical bridge/ladder tension
      let chosen = best;
      let maxTension = -1;
      for (const c of cands.slice(0, 5)) {
        if (c.swap) continue;
        if ((bestProb - (c.rawWinProb || 0)) > 0.10) continue;
        const sim = Eng.cloneState(st);
        if (!Eng.applyMove(sim, { idx: c.idx, swap: false })) continue;
        const tension = Bril.tacticalTension(Eng, sim);
        if (tension > maxTension) {
          maxTension = tension;
          chosen = c;
        }
      }
      return chosen.swap ? { swap: true, idx: -1 } : { idx: chosen.idx, swap: false };
    }
    return null;
  }

  function chooseGrandmaster11(st, opts = {}) {
    const size = st.size;
    const player = st.turn;

    const tac = Lite.findImmediateTactics(st.board, size, player);
    if (tac.winMoves.length > 0) return { idx: tac.winMoves[0], swap: false };
    if (tac.blockMoves.length === 1) return { idx: tac.blockMoves[0], swap: false };

    if (st.moves.length === 0 && !st.fromSetup && st.pieRule) {
      return { idx: 2 * size + 0, swap: false };
    }

    const nnProbs = NN.inferProbs(st.board, size, player, true);
    if (!nnProbs) {
      if (canSwap(st) && Lite.shouldSwapMove(size, st.moves[0].idx)) return { swap: true, idx: -1 };
      return Lite.chooseMove(st, 6, { sims: 5000, maxMs: 900, ...opts });
    }
    return blendGrandmasterMove(st, nnProbs, tac, opts);
  }

  async function chooseGrandmaster11Async(st, opts = {}) {
    const signal = opts.signal || null;
    if (signal && signal.aborted) return null;
    const size = st.size;
    const player = st.turn;

    const tac = Lite.findImmediateTactics(st.board, size, player);
    if (tac.winMoves.length > 0) return { idx: tac.winMoves[0], swap: false };
    if (tac.blockMoves.length === 1) return { idx: tac.blockMoves[0], swap: false };

    if (st.moves.length === 0 && !st.fromSetup && st.pieRule) {
      return { idx: 2 * size + 0, swap: false };
    }

    const nnProbs = typeof NN.inferProbsAsync === 'function'
      ? await NN.inferProbsAsync(st.board, size, player, true, signal)
      : NN.inferProbs(st.board, size, player, true);
    if (signal && signal.aborted) return null;
    if (!nnProbs) {
      if (canSwap(st) && Lite.shouldSwapMove(size, st.moves[0].idx)) return { swap: true, idx: -1 };
      await yieldSlice();
      if (signal && signal.aborted) return null;
      return Lite.chooseMove(st, 6, { sims: 5000, maxMs: 900, ...opts });
    }

    await yieldSlice();
    if (signal && signal.aborted) return null;
    return blendGrandmasterMove(st, nnProbs, tac, opts);
  }

  function chooseMove(st, level = 3, opts = {}) {
    const lv = Math.max(1, Math.min(6, Number(level) || 3));
    const style = Bril ? Bril.validAiStyle(opts.aiStyle || 'normal') : 'normal';
    if (style !== 'normal') {
      const styled = chooseStyledMove(st, lv, style, opts);
      if (styled) return styled;
    }
    if (lv <= 5) return Lite.chooseMove(st, lv, opts);
    if (st.size === 11 && NN.isReady()) {
      return chooseGrandmaster11(st, opts);
    }
    return Lite.chooseMove(st, 6, { sims: 5200, maxMs: 900, ...opts });
  }

  async function chooseMoveAsync(st, level = 3, opts = {}) {
    const signal = opts.signal || null;
    if (signal && signal.aborted) return null;
    const lv = Math.max(1, Math.min(6, Number(level) || 3));
    const style = Bril ? Bril.validAiStyle(opts.aiStyle || 'normal') : 'normal';
    if (style !== 'normal') {
      await yieldSlice();
      if (signal && signal.aborted) return null;
      const styled = chooseStyledMove(st, lv, style, opts);
      if (styled) return styled;
    }
    if (lv <= 5) {
      await yieldSlice();
      if (signal && signal.aborted) return null;
      return Lite.chooseMove(st, lv, opts);
    }
    if (st.size === 11 && NN.isReady()) {
      return chooseGrandmaster11Async(st, opts);
    }
    await yieldSlice();
    if (signal && signal.aborted) return null;
    return Lite.chooseMove(st, 6, { sims: 5200, maxMs: 900, ...opts });
  }

  function annotateBrilliant(st, list, opts = {}) {
    if (!Array.isArray(list) || list.length === 0) return [];
    const ghostPlies = opts.ghostPlies === undefined ? 4 : Math.max(0, Math.min(4, Number(opts.ghostPlies) || 0));
    const mode = opts.brilliantMode || 'prefer';
    const withPv = list.map((item, idx) => {
      if (item.swap || !Number.isInteger(item.idx) || item.idx < 0) return item;
      const pv = (ghostPlies > 0 && idx < 3) ? rolloutPV(st, item.idx, ghostPlies) : [{ idx: item.idx, swap: false }];
      return { ...item, pv };
    });
    if (!Bril) return withPv;
    return Bril.rankCandidates(Eng, st, withPv, { mode, ghostPlies });
  }

  function buildEvalListFromNN(st, nnProbs, tac, oppLevel, profile, opts = {}) {
    const size = st.size;
    const player = st.turn;
    const mustBlockSet = new Set(tac.blockMoves);

    let mctsMap = null;
    if (profile === 'ultra') {
      const { prior } = buildSharpPrior(st.board, size, nnProbs);
      const seed = (boardHash(st.board, size, player, st.swapped) ^ 0x517cc1b7) >>> 0;
      const mcts = Lite.runMCTS(st, {
        sims: opts.sims || 900,
        maxMs: opts.maxMs || 520,
        fixedNodes: true,
        seed,
        priorProbs: prior
      });
      mctsMap = new Map();
      for (const m of mcts.moves) mctsMap.set(m.idx, m.winProb);
    }

    let bestDirectProb = 0;
    const list = [];
    for (let i = 0; i < size * size; i++) {
      if (st.board[i] !== EMPTY) continue;
      let rawP = nnProbs[i];
      if (mctsMap) {
        const pMC = mctsMap.has(i) ? mctsMap.get(i) : 0.5;
        rawP = 0.78 * rawP + 0.22 * pMC;
      }
      if (rawP > bestDirectProb) bestDirectProb = rawP;
      if (mustBlockSet.size === 1 && !mustBlockSet.has(i)) rawP = Math.min(rawP, 0.02);
      const adj = Lite.applyOpponentWinRate(rawP, oppLevel);
      list.push({
        idx: i,
        swap: false,
        winRate: Math.round(Math.max(0, Math.min(100, adj * 100))),
        rawWinProb: rawP
      });
    }

    if (canSwap(st)) {
      const swapRaw = Math.max(0.05, Math.min(0.95, 1 - bestDirectProb));
      list.push({
        idx: -1,
        swap: true,
        winRate: Math.round(Math.max(0, Math.min(100, Lite.applyOpponentWinRate(swapRaw, oppLevel) * 100))),
        rawWinProb: swapRaw
      });
    }

    list.sort((a, b) => b.rawWinProb - a.rawWinProb);
    return annotateBrilliant(st, list.slice(0, 6), opts);
  }

  function evaluateMoves(st, level = 6, opts = {}) {
    if (st.over) return [];
    const oppLevel = opts.opponentLevel !== undefined ? opts.opponentLevel : 6;
    const profile = opts.profile || 'deep';
    if (st.size === 11 && NN.isReady()) {
      const size = st.size;
      const player = st.turn;
      const tac = Lite.findImmediateTactics(st.board, size, player);
      if (tac.winMoves.length > 0) {
        const wins = tac.winMoves.slice(0, 5).map(idx => ({ idx, swap: false, winRate: 100, rawWinProb: 1.0 }));
        return annotateBrilliant(st, wins, opts);
      }
      const nnProbs = NN.inferProbs(st.board, size, player, profile !== 'fast');
      if (nnProbs) {
        return buildEvalListFromNN(st, nnProbs, tac, oppLevel, profile, opts);
      }
    }
    const liteList = Lite.evaluateMoves(st, 6, opts);
    return annotateBrilliant(st, liteList, opts);
  }

  async function evaluateMovesAsync(st, level = 6, opts = {}) {
    const signal = opts.signal || null;
    if (st.over || (signal && signal.aborted)) return [];
    const oppLevel = opts.opponentLevel !== undefined ? opts.opponentLevel : 6;
    const profile = opts.profile || 'deep';
    if (st.size === 11 && NN.isReady()) {
      const size = st.size;
      const player = st.turn;
      const tac = Lite.findImmediateTactics(st.board, size, player);
      if (tac.winMoves.length > 0) {
        const wins = tac.winMoves.slice(0, 5).map(idx => ({ idx, swap: false, winRate: 100, rawWinProb: 1.0 }));
        return annotateBrilliant(st, wins, opts);
      }
      const nnProbs = typeof NN.inferProbsAsync === 'function'
        ? await NN.inferProbsAsync(st.board, size, player, profile !== 'fast', signal)
        : NN.inferProbs(st.board, size, player, profile !== 'fast');
      if (signal && signal.aborted) return null;
      if (nnProbs) {
        if (profile === 'ultra') {
          await yieldSlice();
          if (signal && signal.aborted) return null;
        }
        return buildEvalListFromNN(st, nnProbs, tac, oppLevel, profile, opts);
      }
    }
    await yieldSlice();
    if (signal && signal.aborted) return null;
    const liteList = Lite.evaluateMoves(st, 6, opts);
    return annotateBrilliant(st, liteList, opts);
  }

  return {
    LEVEL_CONFIG: Lite.LEVEL_CONFIG,
    OPP_ELO_DELTA: Lite.OPP_ELO_DELTA,
    shouldSwapMove: Lite.shouldSwapMove,
    findImmediateTactics: Lite.findImmediateTactics,
    findBridgeSaves: Lite.findBridgeSaves,
    applyOpponentWinRate: Lite.applyOpponentWinRate,
    chooseMove,
    chooseMoveAsync,
    evaluateMoves,
    evaluateMovesAsync
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HexAI;
