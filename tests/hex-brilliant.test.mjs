import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const E = req('../engine.js');
const B = req('../brilliant.js');
const AI = req('../ai.js');
const Classics = req('../classics.js');
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('Zero residual hex-master slug across active runtime, config & tooling files', () => {
  const files = [
    'config.js', 'site.js', 'versions.js', 'sw.js', 'manifest.webmanifest',
    '.webapp-kit', 'index.html', 'app.js', 'ai.js', 'brilliant.js',
    'tools/history.mjs', 'tools/directory-names.mjs', 'tools/offline.mjs',
    'tools/verify.mjs', 'docs/RIGHTS.md', '.github/workflows/verify.yml'
  ];
  for (const f of files) {
    assert.doesNotMatch(read(f), /hex-master/i, `Residual hex-master found in ${f}`);
  }
  assert.match(read('versions.js'), /hex-brilliant-/);
  assert.match(read('site.js'), /\/hex-brilliant\//);
});

test('HexBrilliant detects Double Virtual Bridge, 2nd-row Edge Template, and Bridge Cut', () => {
  const sDb = B.BRILLIANT_SETUPS.find(s => s.id === 'setup-11-double-bridge');
  const st1 = B.buildSetupState(E, sDb);
  const f6 = E.coordToCell('f6', 11);
  const tac1 = B.analyzeHexTactics(E, st1, f6);
  assert.equal(tac1.isDoubleBridge, true, 'f6 should form a double virtual bridge');
  assert.ok(tac1.bridgeLinks.length >= 2, 'f6 should return >=2 bridgeLinks');

  const cls1 = B.classifyCandidate(E, st1, {
    idx: f6, swap: false, winRate: 88, rawWinProb: 0.88, pv: [{ idx: f6, swap: false }]
  }, [
    { idx: f6, swap: false, winRate: 88, rawWinProb: 0.88 },
    { idx: 0, swap: false, winRate: 52, rawWinProb: 0.52 }
  ], { mode: 'prefer', ghostPlies: 4 });
  assert.equal(cls1.isBrilliant, true);
  assert.equal(cls1.badge, '!!');
  assert.equal(cls1.tag, 'double_bridge_brilliant');

  const sEdge = B.BRILLIANT_SETUPS.find(s => s.id === 'setup-11-edge-template');
  const st2 = B.buildSetupState(E, sEdge);
  const g2 = E.coordToCell('g2', 11);
  const tac2 = B.analyzeHexTactics(E, st2, g2);
  assert.equal(tac2.isEdgeTemplate, true, 'g2 should be detected as 2nd-row edge template');

  const sCut = B.BRILLIANT_SETUPS.find(s => s.id === 'setup-9-bridge-cut');
  const st3 = B.buildSetupState(E, sCut);
  const e4 = E.coordToCell('e4', 9);
  const tac3 = B.analyzeHexTactics(E, st3, e4);
  assert.equal(tac3.cutsOppBridge, true, 'e4 should be detected as cutting opponent 2-bridge');
});

test('HexBrilliant curated setups are all valid playing states with legal hint moves', () => {
  assert.ok(B.BRILLIANT_SETUPS.length >= 6);
  for (const s of B.BRILLIANT_SETUPS) {
    const st = B.buildSetupState(E, s);
    assert.ok(st && !st.over, `${s.id} should be playing state`);
    if (s.hintMove) {
      const idx = E.coordToCell(s.hintMove, st.size);
      assert.ok(idx >= 0, `${s.id} invalid hintMove`);
      assert.equal(E.isLegalMove(st, { idx, swap: false }), true, `${s.id} hintMove ${s.hintMove} illegal`);
    }
  }
});

test('HexBrilliant ghost path tracks multi-ply sequence cleanly', () => {
  const st = E.createState({ size: 7, pieRule: false });
  const pv = [
    { idx: E.coordToCell('d4', 7), swap: false },
    { idx: E.coordToCell('c4', 7), swap: false },
    { idx: E.coordToCell('e3', 7), swap: false },
    { idx: E.coordToCell('d5', 7), swap: false }
  ];
  const path = B.buildGhostPath(E, st, pv, 4, 0);
  assert.equal(path.length, 4);
  assert.equal(path[0].ply, 1);
  assert.equal(path[0].isBrilliant, true);
  assert.equal(path[3].ply, 4);
  assert.equal(B.buildGhostPath(E, st, pv, 0, 0).length, 0);
});

test('HexAI evaluateMovesAsync returns annotated brilliant fields and supports AI styles', async () => {
  const sDb = B.BRILLIANT_SETUPS.find(s => s.id === 'setup-11-double-bridge');
  const st = B.buildSetupState(E, sDb);
  const list = await AI.evaluateMovesAsync(st, 6, { profile: 'fast', brilliantMode: 'prefer', ghostPlies: 4 });
  assert.ok(Array.isArray(list) && list.length > 0);
  assert.ok(list[0].brilliant && typeof list[0].brilliant.isBrilliant === 'boolean');
  assert.ok(Array.isArray(list[0].brilliant.ghostPath));

  const mvMag = AI.chooseMove(E.cloneState(st), 3, { aiStyle: 'magician' });
  const mvSpar = AI.chooseMove(E.cloneState(st), 3, { aiStyle: 'sparring' });
  assert.ok(mvMag && E.isLegalMove(st, mvMag));
  assert.ok(mvSpar && E.isLegalMove(st, mvSpar));
});

test('HexClassics includes tagged brilliantPlies in bounds and brilliant category', () => {
  assert.ok(Classics.categories().includes('brilliant'));
  const all = Classics.getAll();
  const tagged = all.filter(it => Array.isArray(it.brilliantPlies) && it.brilliantPlies.length > 0);
  assert.ok(tagged.length >= 5);
  for (const it of tagged) {
    for (const p of it.brilliantPlies) {
      assert.ok(p >= 1 && p <= it.moves.length, `${it.id} brilliantPly ${p} out of bounds`);
    }
  }
});
