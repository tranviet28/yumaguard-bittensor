import test from "node:test";
import assert from "node:assert/strict";

import {
  runYumaEpoch,
  auditMetagraph,
  simulateCounterfactualTempos,
  simulateDynamicTaoPool,
} from "../src/yumaEngine.mjs";
import { getPreset } from "../src/presets.mjs";
import { decodeHexBlockNumber, probeSubtensorNetwork } from "../src/subtensorRpc.mjs";

test("1. Yuma Consensus preserves stake, incentive, and dividend simplex conservation", () => {
  const preset = getPreset("sn64-clean-compute");
  const res = runYumaEpoch({
    stakes: preset.validators.map((v) => v.stake),
    weights: preset.weights,
    kappa: 0.5,
    liquidAlpha: true,
  });

  const sumStakes = res.stakesNorm.reduce((a, b) => a + b, 0);
  const sumInc = res.incentive.reduce((a, b) => a + b, 0);
  const sumDiv = res.dividends.reduce((a, b) => a + b, 0);

  assert.ok(Math.abs(sumStakes - 1.0) < 1e-9, `stakes sum ${sumStakes}`);
  assert.ok(Math.abs(sumInc - 1.0) < 1e-9, `incentive sum ${sumInc}`);
  assert.ok(Math.abs(sumDiv - 1.0) < 1e-9, `dividends sum ${sumDiv}`);
  // Highest-consensus miner UID 301 must earn strictly largest incentive share
  assert.ok(res.incentive[0] > res.incentive[1] && res.incentive[1] > res.incentive[2]);
});

test("2. kappa-Clipping blocks minority cabal validator from inflating colluding miner rewards", () => {
  const preset = getPreset("sn1-weight-copy");
  const res = runYumaEpoch({
    stakes: preset.validators.map((v) => v.stake),
    weights: preset.weights,
    kappa: 0.5,
    bondsPenaltyBeta: 0.75,
  });

  // Cabal validator is index 4 (54k / 495k = 10.9% stake < 50% kappa) pushing miner index 4 (weight 0.68 vs 0.01 consensus)
  assert.ok(res.consensusThreshold[4] <= 0.02, `expected kappa-clipped threshold <= 0.02, got ${res.consensusThreshold[4]}`);
  assert.ok(res.incentive[4] < 0.02, `cabal miner incentive must stay < 2%, got ${res.incentive[4]}`);
  assert.ok(res.vtrust[4] < 0.45, `cabal validator vtrust must drop sharply (< 0.45), got ${res.vtrust[4]}`);
});

test("3. Metagraph Auditor detects Weight-Copying Free-Rider, Cabal Clique, and Sybil Output Cloning", () => {
  const report = auditMetagraph(getPreset("sn1-weight-copy"));
  const categories = new Set(report.findings.map((f) => f.category));

  assert.ok(categories.has("WEIGHT_COPYING_FREE_RIDER"), "must detect GhostMirror FreeRider");
  assert.ok(categories.has("MINER_VALIDATOR_CABAL"), "must detect CabalBoost Validator");
  assert.ok(categories.has("SYBIL_OUTPUT_CLONING"), "must detect CloneProxy-101b duplicate fingerprint");
  assert.ok(report.leakedTaoPerDay > 2.0, `expected >2 TAO/day leaked, got ${report.leakedTaoPerDay}`);
  assert.ok(report.securityScore < 65, `compromised subnet score should be <65, got ${report.securityScore}`);

  const cleanReport = auditMetagraph(getPreset("sn64-clean-compute"));
  assert.equal(cleanReport.findings.length, 0);
  assert.equal(cleanReport.securityScore, 100);
});

test("4. Commit-Reveal v3 + Liquid Alpha + Canary Verification slashes Free-Rider dividends by >85%", () => {
  const sim = simulateCounterfactualTempos(getPreset("sn1-weight-copy"), 20, 42);
  assert.equal(sim.timeline.length, 20);
  assert.ok(
    sim.copierSlashPct >= 85.0,
    `expected >=85% free-rider dividend reduction, got ${sim.copierSlashPct}%`
  );
  assert.ok(sim.savedHonestValidatorTao > 3.5);
});

test("5. Dynamic TAO (dTAO) Constant-Product Subnet Pool responds monotonically to miner sell pressure", () => {
  const lowSell = simulateDynamicTaoPool({
    initialTaoReserve: 4000,
    initialAlphaReserve: 60000,
    dailyTaoInflow: 80,
    dailyAlphaEmission: 720,
    minerSellFraction: 0.25,
    days: 30,
  });
  const highSell = simulateDynamicTaoPool({
    initialTaoReserve: 4000,
    initialAlphaReserve: 60000,
    dailyTaoInflow: 80,
    dailyAlphaEmission: 720,
    minerSellFraction: 0.9,
    days: 30,
  });

  assert.equal(lowSell.series.length, 30);
  assert.ok(lowSell.finalPriceTao > highSell.finalPriceTao);
  assert.equal(lowSell.sustainable, true);
});

test("6. Subtensor RPC decoder & live/mocked Finney probe handle Substrate headers cleanly", async () => {
  assert.equal(decodeHexBlockNumber("0x6d1578"), 7148920);
  assert.equal(decodeHexBlockNumber("invalid"), null);

  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const map = {
      system_chain: "Bittensor",
      chain_getHeader: { number: "0x6d1578", parentHash: "0xabc123", stateRoot: "0xdef456" },
      chain_getFinalizedHead: "0x999888",
      state_getRuntimeVersion: { specName: "node-subtensor", specVersion: 256 },
    };
    return {
      ok: true,
      json: async () => ({ jsonrpc: "2.0", id: body.id, result: map[body.method] }),
    };
  };

  const probe = await probeSubtensorNetwork("finney", { fetchImpl: mockFetch });
  assert.equal(probe.online, true);
  assert.equal(probe.chain, "Bittensor");
  assert.equal(probe.blockNumber, 7148920);
  assert.equal(probe.specVersion, 256);
});
