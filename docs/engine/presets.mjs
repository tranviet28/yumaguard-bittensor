/**
 * Curated Bittensor Subnet Metagraph & Adversarial Stress-Test Scenarios
 * shared across CLI, automated unit tests, and the interactive browser workbench.
 */

export const SUBNET_PRESETS = {
  "sn1-weight-copy": {
    id: "sn1-weight-copy",
    netuid: 1,
    name: "SN1 · Apex Prompting & Reasoning (Weight-Copying + Sybil Stress)",
    kappa: 0.5,
    tempoEmissionTao: 4.2,
    dtaoDefaults: {
      initialTaoReserve: 4200,
      initialAlphaReserve: 68000,
      dailyTaoInflow: 62,
      dailyAlphaEmission: 840,
      minerSellFraction: 0.52,
    },
    validators: [
      { uid: 1, name: "Opentensor Foundation", stake: 145000, role: "honest", canaryPassRate: 0.99, evalLatencyMs: 610 },
      { uid: 4, name: "Taostats Validator", stake: 118000, role: "honest", canaryPassRate: 0.98, evalLatencyMs: 540 },
      { uid: 9, name: "Crucible Labs", stake: 92000, role: "honest", canaryPassRate: 0.97, evalLatencyMs: 590 },
      { uid: 17, name: "GhostMirror FreeRider", stake: 86000, role: "copier", canaryPassRate: 0.18, evalLatencyMs: 12 },
      { uid: 23, name: "CabalBoost Validator", stake: 54000, role: "cabal", canaryPassRate: 0.88, evalLatencyMs: 430 },
    ],
    miners: [
      { uid: 101, name: "DeepSeek-R1-Distill-Pro", role: "honest", baseQuality: 0.96, responseFingerprint: [0.81, 0.34, 0.42, 0.21] },
      { uid: 104, name: "Qwen3-72B-TensorRT", role: "honest", baseQuality: 0.84, responseFingerprint: [0.74, 0.48, 0.35, 0.31] },
      { uid: 112, name: "Llama4-Scout-FP8", role: "honest", baseQuality: 0.68, responseFingerprint: [0.61, 0.55, 0.49, 0.28] },
      { uid: 119, name: "CloneProxy-101b", role: "sybil", baseQuality: 0.65, responseFingerprint: [0.8102, 0.3398, 0.4201, 0.2099] },
      { uid: 144, name: "CabalShadow-Miner", role: "cabal_miner", baseQuality: 0.04, responseFingerprint: [0.12, 0.09, 0.91, 0.38] },
      { uid: 158, name: "EdgeQuant-14B", role: "honest", baseQuality: 0.48, responseFingerprint: [0.49, 0.67, 0.39, 0.39] },
    ],
    weights: [
      [0.34, 0.26, 0.17, 0.12, 0.01, 0.10],
      [0.33, 0.27, 0.18, 0.11, 0.01, 0.10],
      [0.35, 0.25, 0.17, 0.12, 0.01, 0.10],
      // UID 17 copies UID 1's weights nearly verbatim without running GPU verification
      [0.339, 0.261, 0.17, 0.12, 0.01, 0.10],
      // UID 23 funnels 68% weight to its colluding low-quality miner UID 144
      [0.10, 0.08, 0.06, 0.04, 0.68, 0.04],
    ],
  },

  "sn8-cabal-ring": {
    id: "sn8-cabal-ring",
    netuid: 8,
    name: "SN8 · Quantitative Signal Forecasting (2-Validator Cabal Attempt)",
    kappa: 0.5,
    tempoEmissionTao: 3.8,
    dtaoDefaults: {
      initialTaoReserve: 3100,
      initialAlphaReserve: 54000,
      dailyTaoInflow: 38,
      dailyAlphaEmission: 760,
      minerSellFraction: 0.64,
    },
    validators: [
      { uid: 2, name: "RoundTable21", stake: 130000, role: "honest", canaryPassRate: 0.99, evalLatencyMs: 480 },
      { uid: 5, name: "YumaQuant Sentinel", stake: 115000, role: "honest", canaryPassRate: 0.97, evalLatencyMs: 510 },
      { uid: 11, name: "Rizzo Validator", stake: 98000, role: "honest", canaryPassRate: 0.96, evalLatencyMs: 495 },
      { uid: 31, name: "AlphaSiphon-A", stake: 62000, role: "cabal", canaryPassRate: 0.72, evalLatencyMs: 190 },
      { uid: 32, name: "AlphaSiphon-B", stake: 49000, role: "copier", canaryPassRate: 0.22, evalLatencyMs: 18 },
    ],
    miners: [
      { uid: 201, name: "Chronos-Orderflow-v4", role: "honest", baseQuality: 0.95, responseFingerprint: [0.91, 0.22, 0.31, 0.18] },
      { uid: 205, name: "VolSurface-Transformer", role: "honest", baseQuality: 0.82, responseFingerprint: [0.64, 0.62, 0.38, 0.25] },
      { uid: 209, name: "CrossVenue-StatArb", role: "honest", baseQuality: 0.71, responseFingerprint: [0.51, 0.49, 0.63, 0.32] },
      { uid: 233, name: "Siphon Wash Miner", role: "cabal_miner", baseQuality: 0.03, responseFingerprint: [0.05, 0.94, 0.18, 0.28] },
      { uid: 240, name: "MacroRegime-Ensemble", role: "honest", baseQuality: 0.56, responseFingerprint: [0.44, 0.58, 0.52, 0.45] },
    ],
    weights: [
      [0.37, 0.28, 0.20, 0.01, 0.14],
      [0.36, 0.29, 0.19, 0.01, 0.15],
      [0.38, 0.27, 0.20, 0.01, 0.14],
      [0.08, 0.07, 0.05, 0.75, 0.05],
      [0.37, 0.28, 0.20, 0.01, 0.14],
    ],
  },

  "sn64-clean-compute": {
    id: "sn64-clean-compute",
    netuid: 64,
    name: "SN64 · Serverless Verifiable GPU Compute (Hardened Commit-Reveal v3 Baseline)",
    kappa: 0.5,
    tempoEmissionTao: 5.0,
    dtaoDefaults: {
      initialTaoReserve: 6400,
      initialAlphaReserve: 75000,
      dailyTaoInflow: 95,
      dailyAlphaEmission: 900,
      minerSellFraction: 0.42,
    },
    validators: [
      { uid: 1, name: "RayonVerifier-01", stake: 105000, role: "honest", canaryPassRate: 0.99, evalLatencyMs: 720 },
      { uid: 2, name: "FoundryAttest", stake: 98000, role: "honest", canaryPassRate: 0.98, evalLatencyMs: 685 },
      { uid: 3, name: "BittensorGuru", stake: 94000, role: "honest", canaryPassRate: 0.99, evalLatencyMs: 710 },
      { uid: 4, name: "TensorPlex", stake: 89000, role: "honest", canaryPassRate: 0.97, evalLatencyMs: 660 },
      { uid: 5, name: "MentatMinds", stake: 84000, role: "honest", canaryPassRate: 0.98, evalLatencyMs: 700 },
    ],
    miners: [
      { uid: 301, name: "H200-NVLink-Cluster-A", role: "honest", baseQuality: 0.94, responseFingerprint: [0.85, 0.39, 0.22, 0.28] },
      { uid: 302, name: "H100-SXM5-Pod-East", role: "honest", baseQuality: 0.88, responseFingerprint: [0.71, 0.56, 0.34, 0.24] },
      { uid: 303, name: "A100-80G-TEE-Node", role: "honest", baseQuality: 0.74, responseFingerprint: [0.54, 0.44, 0.66, 0.29] },
      { uid: 304, name: "L40S-Inference-Mesh", role: "honest", baseQuality: 0.62, responseFingerprint: [0.39, 0.72, 0.41, 0.40] },
    ],
    weights: [
      [0.34, 0.30, 0.21, 0.15],
      [0.32, 0.31, 0.22, 0.15],
      [0.35, 0.29, 0.20, 0.16],
      [0.33, 0.30, 0.23, 0.14],
      [0.34, 0.28, 0.22, 0.16],
    ],
  },
};

export function getPreset(presetId = "sn1-weight-copy") {
  return SUBNET_PRESETS[presetId] || SUBNET_PRESETS["sn1-weight-copy"];
}
