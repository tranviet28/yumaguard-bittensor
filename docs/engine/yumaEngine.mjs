/**
 * YumaGuard Core Mathematical Engine:
 *   1. Exact Bittensor Yuma Consensus (Stake-Weighted kappa-Clipping, Trust, Consensus, Incentive,
 *      Validator Trust `vtrust`, EMA Bonds, and Dividends).
 *   2. Hardened Incentive Defenses:
 *      - Commit-Reveal v3 (tempo-delayed encrypted weight reveal neutralizing 1-step weight copiers)
 *      - Liquid Alpha (`[alphaLow, alphaHigh]` consensus-adaptive bond acquisition/decay)
 *      - Canary Honeypot Challenge Verification (penalizing validators that fail deterministic probes)
 *   3. 4-Vector Adversarial Metagraph Auditor:
 *      - Weight-Copying Free-Rider Detection (cosine similarity + lagged consensus mimicking)
 *      - Miner-Validator Cabal / Collusion Clique Detection (out-of-consensus weight concentration)
 *      - Sybil Low-Entropy Miner Detection
 *      - Dynamic TAO (`dTAO`) Subnet Alpha-Pool Slippage & 30-Day Emission Sustainability Stress-Test
 */

const EPS = 1e-12;

export function normalizeVector(vec) {
  const clean = vec.map((v) => (Number.isFinite(v) && v > 0 ? Number(v) : 0));
  const sum = clean.reduce((acc, v) => acc + v, 0);
  if (sum <= EPS) {
    return clean.map(() => 0);
  }
  return clean.map((v) => v / sum);
}

export function normalizeRows(matrix) {
  return matrix.map((row) => normalizeVector(row));
}

export function cosineSimilarity(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na <= EPS || nb <= EPS) return 0;
  return dot / Math.sqrt(na * nb);
}

/**
 * Computes exact column-wise stake-weighted kappa-quantile consensus threshold C_j:
 * Largest weight threshold w such that validators assigning W_{ij} >= w hold >= kappa total stake.
 */
export function computeKappaConsensusVector(stakesNorm, weightsNorm, kappa = 0.5) {
  const numValidators = stakesNorm.length;
  const numMiners = weightsNorm[0]?.length || 0;
  const consensus = new Array(numMiners).fill(0);

  for (let j = 0; j < numMiners; j++) {
    const pairs = [];
    for (let i = 0; i < numValidators; i++) {
      pairs.push({ w: weightsNorm[i][j], s: stakesNorm[i] });
    }
    pairs.sort((a, b) => b.w - a.w);
    let cumStake = 0;
    let threshold = 0;
    for (const p of pairs) {
      cumStake += p.s;
      if (cumStake >= kappa - 1e-9) {
        threshold = p.w;
        break;
      }
    }
    consensus[j] = threshold;
  }
  return consensus;
}

/**
 * Runs one complete Bittensor Yuma Consensus epoch.
 *
 * @param {object} params
 * @param {number[]} params.stakes - Validator stakes (TAO / Alpha-weighted stake)
 * @param {number[][]} params.weights - Raw V x M validator-to-miner weight matrix
 * @param {number[][]} [params.prevBonds] - Previous V x M EMA bond matrix
 * @param {number} [params.kappa=0.5] - Consensus stake clipping quantile
 * @param {number} [params.bondsPenaltyBeta=0.65] - Out-of-consensus bond penalty factor (Commit-Reveal v3 / Yuma v2+)
 * @param {boolean} [params.liquidAlpha=false] - Enable consensus-adaptive Liquid Alpha bond rate
 * @param {number} [params.alphaFixed=0.10] - Standard fixed EMA bond learning rate
 * @param {number} [params.alphaLow=0.05] - Liquid Alpha lower bound
 * @param {number} [params.alphaHigh=0.35] - Liquid Alpha upper bound
 * @param {number[]} [params.canaryScores] - Optional per-validator canary challenge pass rates in [0, 1]
 * @param {number} [params.tempoEmissionTao=1.0] - Subnet TAO emission per tempo (default 1.0 TAO/tempo = 7200 blocks/day -> 20 tempos)
 */
export function runYumaEpoch({
  stakes,
  weights,
  prevBonds = null,
  kappa = 0.5,
  bondsPenaltyBeta = 0.0,
  liquidAlpha = false,
  alphaFixed = 0.1,
  alphaLow = 0.04,
  alphaHigh = 0.35,
  canaryScores = null,
  tempoEmissionTao = 3.6,
}) {
  const V = stakes.length;
  const M = weights[0]?.length || 0;
  if (V === 0 || M === 0) {
    throw new Error("Metagraph requires at least 1 validator and 1 miner");
  }

  // Apply canary challenge trust multiplier to effective stake if enabled
  const effectiveStakesRaw = stakes.map((s, i) => {
    const base = Math.max(0, Number(s) || 0);
    if (!canaryScores || typeof canaryScores[i] !== "number") return base;
    const score = Math.max(0, Math.min(1, canaryScores[i]));
    // Quadratic penalty below 0.85 accuracy slashes lazy/copier validators that skip real inference verification
    const factor = score >= 0.85 ? 1.0 : Math.pow(score / 0.85, 2.5);
    return base * factor;
  });

  const S = normalizeVector(effectiveStakesRaw);
  const W = normalizeRows(weights);
  const C = computeKappaConsensusVector(S, W, kappa);

  // Clipped weights W_bar_{ij} = min(W_{ij}, C_j)
  const Wbar = Array.from({ length: V }, (_, i) =>
    Array.from({ length: M }, (__, j) => Math.min(W[i][j], C[j]))
  );

  // Miner pre-ranks R_j = sum_i S_i * W_bar_{ij}, raw ranks = sum_i S_i * W_{ij}
  const preranks = new Array(M).fill(0);
  const rawRanks = new Array(M).fill(0);
  const supportStake = new Array(M).fill(0);

  for (let j = 0; j < M; j++) {
    for (let i = 0; i < V; i++) {
      preranks[j] += S[i] * Wbar[i][j];
      rawRanks[j] += S[i] * W[i][j];
      if (W[i][j] > EPS) {
        supportStake[j] += S[i];
      }
    }
  }

  const trust = preranks.map((pr, j) => (rawRanks[j] > EPS ? Math.min(1, pr / rawRanks[j]) : 0));
  const consensusGate = supportStake.map((st) => 1 / (1 + Math.exp(-12 * (st - kappa))));
  const incentive = normalizeVector(preranks);

  // Validator trust vtrust_i = sum_j W_bar_{ij} (equals 1.0 when 100% of validator's weights are within consensus)
  const vtrust = Wbar.map((row) => Math.min(1, row.reduce((a, b) => a + b, 0)));

  // Instantaneous penalized bond delta: deltaB_{ij} = S_i * (W_bar_{ij} - beta * max(0, W_{ij} - C_j))_+
  const instBondsRaw = Array.from({ length: V }, (_, i) =>
    Array.from({ length: M }, (__, j) => {
      const excess = Math.max(0, W[i][j] - C[j]);
      const penalized = Math.max(0, Wbar[i][j] - bondsPenaltyBeta * excess);
      return S[i] * penalized;
    })
  );

  // Column-normalize instantaneous bonds so sum_i deltaB_{ij} = 1 on active miner columns
  const instBonds = Array.from({ length: V }, () => new Array(M).fill(0));
  for (let j = 0; j < M; j++) {
    let colSum = 0;
    for (let i = 0; i < V; i++) colSum += instBondsRaw[i][j];
    if (colSum > EPS) {
      for (let i = 0; i < V; i++) instBonds[i][j] = instBondsRaw[i][j] / colSum;
    }
  }

  // EMA bond update with optional Liquid Alpha
  const maxC = Math.max(...C, EPS);
  const emaBondsRaw = Array.from({ length: V }, (_, i) =>
    Array.from({ length: M }, (__, j) => {
      const prev = prevBonds?.[i]?.[j] ?? instBonds[i][j];
      const alpha = liquidAlpha
        ? alphaLow + (alphaHigh - alphaLow) * Math.min(1, C[j] / maxC)
        : alphaFixed;
      return (1 - alpha) * prev + alpha * instBonds[i][j];
    })
  );

  // Column-normalize EMA bonds
  const bonds = Array.from({ length: V }, () => new Array(M).fill(0));
  for (let j = 0; j < M; j++) {
    let colSum = 0;
    for (let i = 0; i < V; i++) colSum += emaBondsRaw[i][j];
    if (colSum > EPS) {
      for (let i = 0; i < V; i++) bonds[i][j] = emaBondsRaw[i][j] / colSum;
    }
  }

  // Validator dividends D_i = sum_j B_{ij} * I_j
  const dividendsRaw = Array.from({ length: V }, (_, i) =>
    bonds[i].reduce((acc, bij, j) => acc + bij * incentive[j], 0)
  );
  const dividends = normalizeVector(dividendsRaw);

  // Standard 41% miner / 41% validator / 18% subnet owner TAO split
  const minerPoolTao = tempoEmissionTao * 0.41;
  const validatorPoolTao = tempoEmissionTao * 0.41;
  const ownerPoolTao = tempoEmissionTao * 0.18;

  return {
    stakesNorm: S,
    weightsNorm: W,
    clippedWeights: Wbar,
    consensusThreshold: C,
    consensusGate,
    trust,
    incentive,
    vtrust,
    bonds,
    dividends,
    minerTaoPerTempo: incentive.map((inc) => inc * minerPoolTao),
    validatorTaoPerTempo: dividends.map((div) => div * validatorPoolTao),
    ownerTaoPerTempo: ownerPoolTao,
  };
}

/**
 * Audits a subnet metagraph snapshot for 4 real-world Bittensor incentive attacks:
 *   1. Free-Riding Weight Copying
 *   2. Miner-Validator Collusion / Cabal Clique
 *   3. Low-Entropy Sybil Miner Duplication
 *   4. Stake Centralization & kappa-Capture Risk
 */
export function auditMetagraph(scenario) {
  const {
    validators,
    miners,
    weights,
    prevAnchorWeights = null,
    kappa = 0.5,
    tempoEmissionTao = 3.6,
  } = scenario;

  const stakes = validators.map((v) => v.stake);
  const canaryScores = validators.map((v) => v.canaryPassRate ?? 1.0);
  const epoch = runYumaEpoch({
    stakes,
    weights,
    kappa,
    tempoEmissionTao,
  });

  const W = epoch.weightsNorm;
  const C = epoch.consensusThreshold;
  const findings = [];

  // Identify honest top-stake anchor vector (or previous tempo consensus vector)
  let topAnchorIdx = 0;
  for (let i = 1; i < validators.length; i++) {
    if (validators[i].stake > validators[topAnchorIdx].stake) topAnchorIdx = i;
  }
  const refVec = prevAnchorWeights ? normalizeVector(prevAnchorWeights) : W[topAnchorIdx];

  // 1. Free-Riding Weight Copier Detection
  let leakedTaoPerDay = 0;
  validators.forEach((val, i) => {
    if (i === topAnchorIdx && !prevAnchorWeights) return;
    const simToAnchor = cosineSimilarity(W[i], refVec);
    const canary = val.canaryPassRate ?? 1.0;
    const evalLatencyMs = val.evalLatencyMs ?? 450;
    if (simToAnchor >= 0.985 && (canary < 0.75 || evalLatencyMs < 40)) {
      const dailyDivTao = epoch.validatorTaoPerTempo[i] * 20;
      leakedTaoPerDay += dailyDivTao;
      findings.push({
        id: `YG-COPY-${val.uid}`,
        severity: "CRITICAL",
        category: "WEIGHT_COPYING_FREE_RIDER",
        actorUid: val.uid,
        actorName: val.name,
        cosineToConsensus: Number(simToAnchor.toFixed(4)),
        canaryPassRate: canary,
        leakedTaoPerDay: Number(dailyDivTao.toFixed(4)),
        summary: `Validator ${val.name} (UID ${val.uid}) mirrors anchor weights (cos=${simToAnchor.toFixed(
          4
        )}) while failing independent canary verification (${Math.round(
          canary * 100
        )}%), siphoning ${dailyDivTao.toFixed(3)} TAO/day in unearned dividends.`,
        mitigation: "Enable Commit-Reveal v3 (conceal_period >= 2 tempos) + Canary Honeypot stake-weighting.",
      });
    }
  });

  // 2. Miner-Validator Collusion / Cabal Ring Detection
  validators.forEach((val, i) => {
    let cabalMass = 0;
    const boostedMiners = [];
    for (let j = 0; j < miners.length; j++) {
      const w = W[i][j];
      const c = C[j];
      if (w >= 0.22 && w > Math.max(c * 3.5, c + 0.18)) {
        cabalMass += w - c;
        boostedMiners.push({
          uid: miners[j].uid,
          name: miners[j].name,
          assignedWeight: Number(w.toFixed(3)),
          consensusWeight: Number(c.toFixed(3)),
        });
      }
    }
    if (cabalMass >= 0.25 && boostedMiners.length > 0) {
      findings.push({
        id: `YG-CABAL-${val.uid}`,
        severity: epoch.stakesNorm[i] >= 0.2 ? "HIGH" : "MEDIUM",
        category: "MINER_VALIDATOR_CABAL",
        actorUid: val.uid,
        actorName: val.name,
        outOfConsensusMass: Number(cabalMass.toFixed(4)),
        vtrust: Number(epoch.vtrust[i].toFixed(4)),
        targetMiners: boostedMiners,
        summary: `Validator ${val.name} (UID ${val.uid}) concentrates ${(cabalMass * 100).toFixed(
          1
        )}% excess weight onto ${boostedMiners
          .map((m) => `${m.name} (UID ${m.uid})`)
          .join(", ")} above kappa-consensus (vtrust dropped to ${epoch.vtrust[i].toFixed(3)}).`,
        mitigation: `Keep kappa >= 0.50 and set bondsPenaltyBeta >= 0.65 with Liquid Alpha [0.04, 0.35].`,
      });
    }
  });

  // 3. Sybil Duplicate Output Detection among Miners
  for (let a = 0; a < miners.length; a++) {
    for (let b = a + 1; b < miners.length; b++) {
      const fpA = miners[a].responseFingerprint;
      const fpB = miners[b].responseFingerprint;
      if (Array.isArray(fpA) && Array.isArray(fpB)) {
        const sim = cosineSimilarity(fpA, fpB);
        if (sim >= 0.996) {
          findings.push({
            id: `YG-SYBIL-${miners[a].uid}-${miners[b].uid}`,
            severity: "MEDIUM",
            category: "SYBIL_OUTPUT_CLONING",
            actorUid: miners[b].uid,
            actorName: `${miners[a].name} <-> ${miners[b].name}`,
            outputCosine: Number(sim.toFixed(5)),
            summary: `Miners ${miners[a].name} (UID ${miners[a].uid}) and ${miners[b].name} (UID ${miners[b].uid}) emit near-identical inference vectors (cos=${sim.toFixed(
              5
            )}) to split incentive emissions.`,
            mitigation: "Apply pairwise similarity deduplication penalty sorted by earliest block registration.",
          });
        }
      }
    }
  }

  // 4. Stake Centralization / kappa-Capture Risk
  const sortedStakes = [...epoch.stakesNorm].sort((a, b) => b - a);
  const top2Stake = (sortedStakes[0] || 0) + (sortedStakes[1] || 0);
  if (top2Stake >= kappa) {
    findings.push({
      id: "YG-KAPPA-CONCENTRATION",
      severity: top2Stake >= 0.65 ? "HIGH" : "LOW",
      category: "KAPPA_CAPTURE_CONCENTRATION",
      top2StakeShare: Number(top2Stake.toFixed(4)),
      kappa,
      summary: `Top 2 validators control ${(top2Stake * 100).toFixed(
        1
      )}% of active stake (>= kappa ${(kappa * 100).toFixed(
        0
      )}%), allowing a 2-entity coalition to shift consensus clipping thresholds.`,
      mitigation: "Monitor Nakamoto coefficient and enforce commit-reveal + external ground-truth canary scoring.",
    });
  }

  // Overall Subnet Security Score [0..100]
  let deduction = 0;
  for (const f of findings) {
    if (f.severity === "CRITICAL") deduction += 28;
    else if (f.severity === "HIGH") deduction += 16;
    else if (f.severity === "MEDIUM") deduction += 9;
    else deduction += 4;
  }
  const securityScore = Math.max(8, Math.min(100, 100 - deduction));

  return {
    subnetName: scenario.name,
    netuid: scenario.netuid,
    securityScore,
    leakedTaoPerDay: Number(leakedTaoPerDay.toFixed(4)),
    findings,
    epoch,
    recommendedParams: {
      commitRevealV3: true,
      concealPeriodTempos: 2,
      liquidAlpha: true,
      alphaLow: 0.04,
      alphaHigh: 0.35,
      bondsPenaltyBeta: 0.7,
      kappa: 0.5,
    },
  };
}

/**
 * Deterministic PRNG (Mulberry32) so multi-tempo simulations are 100% reproducible in tests & UI.
 */
export function createRng(seed = 20261208) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Multi-Tempo (default 20 tempos = 1 full Bittensor day) Counterfactual Simulation:
 * Compares:
 *   A) Legacy Subnet (No Commit-Reveal, Fixed Alpha=0.10, No Bond Penalty, No Canary Verification)
 *   B) YumaGuard Hardened Subnet (Commit-Reveal v3 conceal=2 tempos + Liquid Alpha [0.04,0.35] +
 *      Bond Excess Penalty beta=0.75 + Canary Honeypot Trust Gate)
 * under dynamic miner quality drift (so stale copied weights from t - 2 miss top-performing miners!).
 */
export function simulateCounterfactualTempos(scenario, numTempos = 20, seed = 42) {
  const rng = createRng(seed);
  const V = scenario.validators.length;
  const M = scenario.miners.length;
  const stakes = scenario.validators.map((v) => v.stake);
  const canaryScores = scenario.validators.map((v) => v.canaryPassRate ?? 1.0);
  const copierIndices = new Set(
    scenario.validators
      .map((v, idx) => (v.role === "copier" ? idx : -1))
      .filter((idx) => idx >= 0)
  );
  const cabalIndices = new Set(
    scenario.validators
      .map((v, idx) => (v.role === "cabal" ? idx : -1))
      .filter((idx) => idx >= 0)
  );

  let bondsLegacy = null;
  let bondsHardened = null;
  const historyConsensus = [];
  const timeline = [];

  let cumCopierLegacyTao = 0;
  let cumCopierHardenedTao = 0;
  let cumCabalMinerLegacyTao = 0;
  let cumCabalMinerHardenedTao = 0;

  const cabalMinerIdx = scenario.miners.findIndex((m) => m.role === "cabal_miner");

  for (let t = 0; t < numTempos; t++) {
    // True miner quality evolves every tempo (simulating real inference benchmark tasks & new model checkpoints)
    const trueQuality = scenario.miners.map((m, j) => {
      if (m.role === "cabal_miner") return 0.015;
      const base = m.baseQuality ?? (M - j) / M;
      const wave = 0.45 * Math.sin(0.85 * t + j * 1.3) + 0.15 * (rng() - 0.5);
      return Math.max(0.02, base + wave);
    });
    const trueQualityNorm = normalizeVector(trueQuality);

    // Honest validators noisy-observe trueQuality at tempo t
    const weightsLegacy = [];
    const weightsHardened = [];

    for (let i = 0; i < V; i++) {
      if (copierIndices.has(i)) {
        // Under Legacy (no Commit-Reveal): copier copies current/1-block-lagged on-chain consensus almost perfectly!
        const legacyCopy =
          historyConsensus.length > 0
            ? trueQualityNorm.map((q, j) => 0.92 * q + 0.08 * historyConsensus[historyConsensus.length - 1][j])
            : [...trueQualityNorm];
        weightsLegacy.push(normalizeVector(legacyCopy));

        // Under Commit-Reveal v3 (conceal=2 tempos): weights from t and t-1 are still encrypted!
        // Copier can ONLY see stale weights from t-2 (or uniform guess during first 2 tempos), missing quality shifts!
        const staleVec =
          historyConsensus.length >= 2
            ? historyConsensus[historyConsensus.length - 2]
            : new Array(M).fill(1 / M);
        weightsHardened.push(normalizeVector(staleVec));
      } else if (cabalIndices.has(i)) {
        const cabalRow = trueQualityNorm.map((q, j) =>
          j === cabalMinerIdx ? 0.72 : q * 0.28
        );
        weightsLegacy.push(normalizeVector(cabalRow));
        weightsHardened.push(normalizeVector(cabalRow));
      } else {
        const honestRow = trueQualityNorm.map((q) => Math.max(0.005, q * (0.94 + 0.12 * rng())));
        weightsLegacy.push(normalizeVector(honestRow));
        weightsHardened.push(normalizeVector(honestRow));
      }
    }

    const resLegacy = runYumaEpoch({
      stakes,
      weights: weightsLegacy,
      prevBonds: bondsLegacy,
      kappa: scenario.kappa ?? 0.5,
      bondsPenaltyBeta: 0.0,
      liquidAlpha: false,
      alphaFixed: 0.1,
      canaryScores: null,
      tempoEmissionTao: scenario.tempoEmissionTao ?? 3.6,
    });
    bondsLegacy = resLegacy.bonds;

    const resHardened = runYumaEpoch({
      stakes,
      weights: weightsHardened,
      prevBonds: bondsHardened,
      kappa: scenario.kappa ?? 0.5,
      bondsPenaltyBeta: 0.75,
      liquidAlpha: true,
      alphaLow: 0.04,
      alphaHigh: 0.35,
      canaryScores,
      tempoEmissionTao: scenario.tempoEmissionTao ?? 3.6,
    });
    bondsHardened = resHardened.bonds;
    historyConsensus.push(resHardened.consensusThreshold);

    let stepCopierLeg = 0;
    let stepCopierHard = 0;
    for (const ci of copierIndices) {
      stepCopierLeg += resLegacy.validatorTaoPerTempo[ci];
      stepCopierHard += resHardened.validatorTaoPerTempo[ci];
    }
    cumCopierLegacyTao += stepCopierLeg;
    cumCopierHardenedTao += stepCopierHard;

    const stepCabalLeg = cabalMinerIdx >= 0 ? resLegacy.minerTaoPerTempo[cabalMinerIdx] : 0;
    const stepCabalHard = cabalMinerIdx >= 0 ? resHardened.minerTaoPerTempo[cabalMinerIdx] : 0;
    cumCabalMinerLegacyTao += stepCabalLeg;
    cumCabalMinerHardenedTao += stepCabalHard;

    timeline.push({
      tempo: t + 1,
      copierTaoLegacy: Number(stepCopierLeg.toFixed(4)),
      copierTaoHardened: Number(stepCopierHard.toFixed(4)),
      cumCopierLegacyTao: Number(cumCopierLegacyTao.toFixed(4)),
      cumCopierHardenedTao: Number(cumCopierHardenedTao.toFixed(4)),
      honestAlignmentLegacy: Number(cosineSimilarity(resLegacy.incentive, trueQualityNorm).toFixed(4)),
      honestAlignmentHardened: Number(cosineSimilarity(resHardened.incentive, trueQualityNorm).toFixed(4)),
    });
  }

  const copierSlashPct =
    cumCopierLegacyTao > EPS
      ? ((cumCopierLegacyTao - cumCopierHardenedTao) / cumCopierLegacyTao) * 100
      : 0;

  return {
    numTempos,
    cumCopierLegacyTao: Number(cumCopierLegacyTao.toFixed(4)),
    cumCopierHardenedTao: Number(cumCopierHardenedTao.toFixed(4)),
    savedHonestValidatorTao: Number((cumCopierLegacyTao - cumCopierHardenedTao).toFixed(4)),
    copierSlashPct: Number(copierSlashPct.toFixed(2)),
    cumCabalMinerLegacyTao: Number(cumCabalMinerLegacyTao.toFixed(4)),
    cumCabalMinerHardenedTao: Number(cumCabalMinerHardenedTao.toFixed(4)),
    timeline,
  };
}

/**
 * Dynamic TAO (`dTAO`) Constant-Product Subnet Pool (`tauReserve * alphaReserve = k`)
 * Emission & Miner Sell-Pressure Sustainability Simulator (30 days = 600 tempos).
 */
export function simulateDynamicTaoPool({
  initialTaoReserve = 2500,
  initialAlphaReserve = 50000,
  dailyTaoInflow = 45,
  dailyAlphaEmission = 720,
  minerSellFraction = 0.55,
  days = 30,
}) {
  let tau = Number(initialTaoReserve);
  let alpha = Number(initialAlphaReserve);
  const initialPrice = tau / alpha;
  const series = [];

  for (let d = 1; d <= days; d++) {
    // Organic staker TAO inflow buys Subnet Alpha via constant-product AMM
    const kBeforeBuy = tau * alpha;
    tau += dailyTaoInflow;
    alpha = kBeforeBuy / tau;

    // Daily Alpha minted into circulation; miners sell `minerSellFraction` back into pool
    const alphaSold = dailyAlphaEmission * Math.max(0, Math.min(1, minerSellFraction));
    const kBeforeSell = tau * alpha;
    alpha += alphaSold;
    const newTau = kBeforeSell / alpha;
    const minerExtractedTao = tau - newTau;
    tau = newTau;

    const spotPriceTao = tau / alpha;
    series.push({
      day: d,
      tauReserve: Number(tau.toFixed(2)),
      alphaReserve: Number(alpha.toFixed(2)),
      spotPriceTao: Number(spotPriceTao.toFixed(6)),
      priceChangePct: Number((((spotPriceTao - initialPrice) / initialPrice) * 100).toFixed(2)),
      minerExtractedTao: Number(minerExtractedTao.toFixed(3)),
    });
  }

  const finalSpot = series[series.length - 1]?.spotPriceTao ?? initialPrice;
  const priceDriftPct = ((finalSpot - initialPrice) / initialPrice) * 100;
  return {
    initialPriceTao: Number(initialPrice.toFixed(6)),
    finalPriceTao: Number(finalSpot.toFixed(6)),
    priceDriftPct: Number(priceDriftPct.toFixed(2)),
    sustainable: priceDriftPct >= -15,
    series,
  };
}
