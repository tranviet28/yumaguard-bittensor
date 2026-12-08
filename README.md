# YumaGuard (`yumaguard-bittensor`) — Bittensor Subnet Incentive Simulator, Commit-Reveal v3 Forensics & Dynamic TAO (`dTAO`) Stress-Tester

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)

Built for the **2026 Bittensor Global Hackathon** (**Track 2: Developer Tools & Infrastructure** — `$17,000 USDC` Prize Pool).

- **Live Interactive Web Workbench (Connected Live to Finney Mainnet & Testnet RPC):** `https://tranviet28.github.io/yumaguard-bittensor/`
- **720p Product Walkthrough Video:** [`demo/yumaguard-demo.mp4`](demo/yumaguard-demo.mp4)
- **Go-To-Market & Incentive Design Pitch:** [`PITCH.md`](PITCH.md)

![YumaGuard Live Workbench](demo/01-sn1-adversarial-audit.png)

---

## Core Problem Solved for Bittensor Subnet Owners & Validators

Launching and maintaining a resilient Bittensor subnet under **Yuma Consensus** and **Dynamic TAO (`dTAO`)** faces three acute economic threats:
1. **Free-Riding Weight Copiers (`YG-COPY`):** Lazy validators mirror on-chain anchor weights without running expensive GPU inference evaluation, siphoning **15–25% of validator dividends** (`> 6.4 τ/day` on high-emission subnets).
2. **Miner–Validator Collusion Cliques (`YG-CABAL`) & Sybil Cloning (`YG-SYBIL`):** Minority validator cabals attempt to funnel out-of-consensus weights to colluding miners, while Sybil miners duplicate inference outputs to split emissions.
3. **Dynamic TAO (`dTAO`) Alpha-Pool Drain:** Misconfigured emission schedules and miner sell pressure destabilize subnet `τ / α` constant-product pools before organic staker demand matures.

**YumaGuard** gives subnet architects and validator operators a **zero-dependency CLI + Live Browser Workbench** that connects directly to **Bittensor Finney Mainnet (`entrypoint-finney.opentensor.ai`)** and **Finney Testnet (`test.finney.opentensor.ai`)**, audits metagraph weight matrices across 4 adversarial vectors, and runs **20-tempo counterfactual simulations** + **30-day `dTAO` pool stress tests** before deploying hyperparameter changes on-chain.

---

## Key Capabilities

1. **Exact Yuma Consensus + Hardened Counterfactual Engine (`src/yumaEngine.mjs`)**
   - Stake-weighted **$\kappa$-quantile consensus clipping** (`computeKappaConsensusVector`), miner `trust`, `consensusGate`, `incentive`, validator `vtrust`, and column-normalized EMA `bonds` + `dividends`.
   - **Commit-Reveal v3 (`conceal_period = 2` tempos) + Liquid Alpha (`[0.04, 0.35]`) + Excess-Weight Bond Penalty (`β = 0.75`) + Deterministic Canary Honeypot Trust Gate**: Quantitatively verified to slash free-riding weight-copier dividends by **`-98.54%`** (`6.4929 τ → 0.0951 τ` over 20 tempos, recovering **`+6.3978 τ`** for honest GPU validators).
2. **4-Vector Adversarial Metagraph Forensics (`auditMetagraph`)**
   - Detects **Weight-Copying Free-Riders** (`cos ≥ 0.985` + failed canary / ultra-low latency), **Miner–Validator Cabal Rings**, **Sybil Output Cloning** (`cos ≥ 0.996`), and **$\kappa$-Capture Stake Concentration**.
3. **30-Day Dynamic TAO (`dTAO`) Constant-Product Alpha-Pool Simulator (`simulateDynamicTaoPool`)**
   - Models `τ × α = k` subnet reserve curves under configurable daily staker `τ` inflows and miner `α` sell fractions (`15%–90%`).
4. **Live Subtensor JSON-RPC Telemetry (`src/subtensorRpc.mjs`)**
   - Direct browser & CLI Substrate JSON-RPC probes (`system_chain`, `chain_getHeader`, `chain_getFinalizedHead`, `state_getRuntimeVersion`) against Finney Mainnet (`specVersion 498`, block `#9,675,487+`) and Testnet.

---

## Quick Start & CLI Usage (Node.js 20+, Zero External Runtime Dependencies)

```bash
# 1. Run automated unit test suite (6/6 mathematical & RPC tests)
npm test

# 2. Audit a subnet metagraph preset (or custom --file metagraph.json)
npm run audit
node src/cli.mjs audit --preset sn8-cabal-ring

# 3. Run 20-tempo counterfactual benchmark (Legacy Yuma vs Commit-Reveal v3 + Liquid Alpha)
npm run simulate

# 4. Query live Bittensor Finney Mainnet or Testnet Subtensor RPC
npm run rpc
node src/cli.mjs rpc --network testnet
```

---

## Disclosure of Pre-Existing Work
100% of **YumaGuard** (`src/`, `docs/`, `tests/`, `PITCH.md`, and `demo/`) was written from scratch specifically during the **2026 Bittensor Global Hackathon** window (`December 2026`). Zero pre-existing code was reused.
