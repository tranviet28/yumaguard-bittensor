# YumaGuard — Written Pitch & Incentive Mechanism Summary

**Event:** 2026 Bittensor Global Hackathon (`$17,000 USDC`)  
**Track:** Track 2 — Developer Tools & Infrastructure  
**Live Workbench:** `https://tranviet28.github.io/yumaguard-bittensor/`  
**Repository:** `https://github.com/tranviet28/yumaguard-bittensor`

---

## 1. Problem & Market Need (15% Rubric: Market Relevance & Commercial Potential)
Over 64 active Bittensor subnets compete for root and Dynamic TAO (`dTAO`) stake, yet subnet creators currently tune critical hyperparameters (`kappa`, `commit_reveal_weights_interval`, `liquid_alpha`, `bonds_penalty`) by trial-and-error on live emissions. A single free-riding weight copier holding `15–18%` subnet stake routinely siphons **`> 6.4 τ/day`** (`>$75,000/year` at market rates) from honest validators who pay real GPU inference verification costs, eroding validator participation and subnet security.

**YumaGuard** is an instant pre-deployment & continuous auditing workbench for:
- **Subnet Owners (64+ active subnets + new Track 1 builders):** Pre-flight test incentive mechanisms against 4 adversarial strategies and stress-test 30-day `dTAO` Alpha-pool liquidity before pushing `btcli sudo set` hyperparameter updates.
- **Institutional Validators & Liquid Staking Desks:** Detect weight-copying free-riders, cabal cliques, and `κ`-capture concentration across subnets in real time.

## 2. Incentive Mechanism & Adversarial Countermeasures (30% Rubric: Incentive Mechanism Design)
YumaGuard implements exact column-wise stake-weighted $\kappa$-quantile clipping ($C_j = \sup \{w : \sum_{i: W_{ij} \ge w} S_i \ge \kappa\}$) and proves three composable defenses:
1. **Commit-Reveal v3 (`conceal_period = 2` tempos):** Encrypts current-tempo validator weights so free-riders can only observe stale $t - 2$ distributions. As miner quality shifts across inference epochs, stale copied weights fall out of alignment with fresh consensus.
2. **Liquid Alpha (`[0.04, 0.35]`) + Excess-Weight Bond Penalty (`β = 0.75`):** Rewards early honest discovery of high-performing miners with accelerated bond accumulation (`α → 0.35`) while penalizing out-of-consensus cabal boosting (`W_{ij} - C_j > 0`).
3. **Deterministic Canary Honeypot Gate:** Injects synthetic known-answer challenges into miner evaluation batches; validators scoring `< 85%` canary fidelity suffer quadratic effective-stake damping, slashing free-rider dividends by **`-98.54%`** in our 20-tempo benchmark.

## 3. Suitability for Bittensor & Technical Execution (35% Combined Rubric)
- **100% Native to Subtensor & Yuma:** Directly queries `entrypoint-finney.opentensor.ai` (Mainnet) and `test.finney.opentensor.ai` (Testnet) via Substrate JSON-RPC (`CORS: *`) while running deterministic zero-dependency ES modules identically in Node.js CLI, CI pipelines (`node --test`), and the browser.
- **Verified Correctness:** `6/6` automated tests verify simplex conservation ($\sum I_j = 1, \sum D_i = 1$), minority cabal neutralization under $\kappa = 0.50$, `-98.54%` free-rider dividend reduction, `dTAO` constant-product monotonicity, and Substrate RPC header decoding.

## 4. Go-To-Market & Economic Sustainability (10% Rubric)
- **Open-Source CLI + Hosted Workbench (`MIT`):** Free CLI (`npx yumaguard audit --file metagraph.json`) drives immediate adoption among Track 1/3 subnet teams and CI/CD pipelines.
- **Pro Subnet Monitoring Tier:** Automated webhook & Telegram alerts per tempo for live subnet owners (`0.5 τ/month` per monitored `netuid`), creating a self-sustaining infrastructure business native to the Bittensor `dTAO` economy.
