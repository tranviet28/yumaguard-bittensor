import {
  auditMetagraph,
  simulateCounterfactualTempos,
  simulateDynamicTaoPool,
} from "./engine/yumaEngine.mjs";
import { getPreset } from "./engine/presets.mjs";
import { probeSubtensorNetwork } from "./engine/subtensorRpc.mjs";

const els = {
  networkSelect: document.getElementById("networkSelect"),
  refreshRpcBtn: document.getElementById("refreshRpcBtn"),
  rpcBadge: document.getElementById("rpcBadge"),
  presetSelect: document.getElementById("presetSelect"),
  kappaRange: document.getElementById("kappaRange"),
  kappaVal: document.getElementById("kappaVal"),
  sellRange: document.getElementById("sellRange"),
  sellVal: document.getElementById("sellVal"),
  inflowRange: document.getElementById("inflowRange"),
  inflowVal: document.getElementById("inflowVal"),
  exportJsonBtn: document.getElementById("exportJsonBtn"),
  kpiScore: document.getElementById("kpiScore"),
  kpiScoreHint: document.getElementById("kpiScoreHint"),
  kpiLeak: document.getElementById("kpiLeak"),
  kpiSlashHint: document.getElementById("kpiSlashHint"),
  kpiSaved: document.getElementById("kpiSaved"),
  kpiSavedHint: document.getElementById("kpiSavedHint"),
  kpiDtao: document.getElementById("kpiDtao"),
  kpiDtaoHint: document.getElementById("kpiDtaoHint"),
  simChartWrap: document.getElementById("simChartWrap"),
  dtaoChartWrap: document.getElementById("dtaoChartWrap"),
  recParamsBadge: document.getElementById("recParamsBadge"),
  findingsList: document.getElementById("findingsList"),
  validatorsTbody: document.querySelector("#validatorsTable tbody"),
  minersTbody: document.querySelector("#minersTable tbody"),
};

let latestBundle = null;

async function refreshRpcStatus() {
  els.rpcBadge.textContent = "Querying Subtensor RPC…";
  const status = await probeSubtensorNetwork(els.networkSelect.value);
  if (status.online) {
    els.rpcBadge.textContent = `● ${status.label} · Block #${status.blockNumber?.toLocaleString() ?? "--"} · spec v${
      status.specVersion ?? "--"
    } · ${status.latencyMs}ms`;
    els.rpcBadge.style.borderColor = "rgba(16,185,129,0.45)";
  } else {
    els.rpcBadge.textContent = `○ Offline Snapshot · Block #${status.blockNumber?.toLocaleString()}`;
    els.rpcBadge.style.borderColor = "rgba(245,158,11,0.45)";
  }
}

function renderDualLineSvg(pointsA, pointsB, yLabel) {
  const W = 580;
  const H = 210;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const maxY = Math.max(...pointsA, ...pointsB, 0.1) * 1.08;
  const n = Math.max(pointsA.length, 2);

  const toXY = (arr) =>
    arr
      .map((v, i) => {
        const x = padL + (i / (n - 1)) * (W - padL - padR);
        const y = padT + (1 - v / maxY) * (H - padT - padB);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${yLabel}">
    <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#233252" />
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#233252" />
    <text x="8" y="${padT + 10}" fill="#8ea0c0" font-size="11">${maxY.toFixed(2)} τ</text>
    <text x="8" y="${H - padB}" fill="#8ea0c0" font-size="11">0.0 τ</text>
    <text x="${padL}" y="${H - 8}" fill="#8ea0c0" font-size="11">Tempo 1</text>
    <text x="${W - 70}" y="${H - 8}" fill="#8ea0c0" font-size="11">Tempo ${n}</text>
    <polyline fill="none" stroke="#f43f5e" stroke-width="2.6" points="${toXY(pointsA)}" />
    <polyline fill="none" stroke="#22d3ee" stroke-width="2.6" points="${toXY(pointsB)}" />
  </svg>`;
}

function renderSingleCurveSvg(values) {
  const W = 580;
  const H = 210;
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const minV = Math.min(...values) * 0.96;
  const maxV = Math.max(...values) * 1.04;
  const span = Math.max(maxV - minV, 1e-5);
  const n = Math.max(values.length, 2);

  const poly = values
    .map((v, i) => {
      const x = padL + (i / (n - 1)) * (W - padL - padR);
      const y = padT + (1 - (v - minV) / span) * (H - padT - padB);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="dTAO Alpha Price">
    <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#233252" />
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#233252" />
    <text x="6" y="${padT + 10}" fill="#8ea0c0" font-size="11">${maxV.toFixed(4)} τ</text>
    <text x="6" y="${H - padB}" fill="#8ea0c0" font-size="11">${minV.toFixed(4)} τ</text>
    <text x="${padL}" y="${H - 8}" fill="#8ea0c0" font-size="11">Day 1</text>
    <text x="${W - 60}" y="${H - 8}" fill="#8ea0c0" font-size="11">Day ${n}</text>
    <polyline fill="none" stroke="#10b981" stroke-width="2.6" points="${poly}" />
  </svg>`;
}

function renderAll() {
  const base = getPreset(els.presetSelect.value);
  const kappa = Number.parseFloat(els.kappaRange.value);
  const sellFrac = Number.parseFloat(els.sellRange.value);
  const inflowTao = Number.parseFloat(els.inflowRange.value);

  els.kappaVal.textContent = kappa.toFixed(2);
  els.sellVal.textContent = `${Math.round(sellFrac * 100)}%`;
  els.inflowVal.textContent = `${inflowTao} τ`;

  const scenario = { ...base, kappa };
  const audit = auditMetagraph(scenario);
  const sim = simulateCounterfactualTempos(scenario, 20, 42);
  const dtao = simulateDynamicTaoPool({
    ...base.dtaoDefaults,
    minerSellFraction: sellFrac,
    dailyTaoInflow: inflowTao,
    days: 30,
  });

  latestBundle = { generatedAt: new Date().toISOString(), audit, simulation20Tempos: sim, dtao30Days: dtao };

  els.kpiScore.textContent = `${audit.securityScore} / 100`;
  els.kpiScore.style.color = audit.securityScore >= 85 ? "#10b981" : audit.securityScore >= 60 ? "#f59e0b" : "#f43f5e";
  els.kpiScoreHint.textContent = `${audit.findings.length} active adversarial finding(s)`;

  els.kpiLeak.textContent = `${audit.leakedTaoPerDay.toFixed(2)} τ / day`;
  els.kpiSlashHint.textContent =
    sim.copierSlashPct > 0
      ? `Slashed by -${sim.copierSlashPct.toFixed(1)}% with Commit-Reveal v3`
      : "Zero free-rider copier detected";

  els.kpiSaved.textContent = `+${sim.savedHonestValidatorTao.toFixed(2)} τ`;
  els.kpiSavedHint.textContent = `Legacy ${sim.cumCopierLegacyTao.toFixed(2)} τ → Hardened ${sim.cumCopierHardenedTao.toFixed(2)} τ`;

  const sign = dtao.priceDriftPct >= 0 ? "+" : "";
  els.kpiDtao.textContent = `${sign}${dtao.priceDriftPct.toFixed(1)}%`;
  els.kpiDtao.style.color = dtao.sustainable ? "#10b981" : "#f43f5e";
  els.kpiDtaoHint.textContent = `${dtao.initialPriceTao.toFixed(4)} τ → ${dtao.finalPriceTao.toFixed(4)} τ (${
    dtao.sustainable ? "Sustainable" : "High Sell-Drain"
  })`;

  els.simChartWrap.innerHTML = renderDualLineSvg(
    sim.timeline.map((r) => r.cumCopierLegacyTao),
    sim.timeline.map((r) => r.cumCopierHardenedTao),
    "Cumulative Free-Rider Copier Dividends"
  );
  els.dtaoChartWrap.innerHTML = renderSingleCurveSvg(dtao.series.map((s) => s.spotPriceTao));

  const rp = audit.recommendedParams;
  els.recParamsBadge.textContent = `commit_reveal_v3=ON (conceal=${rp.concealPeriodTempos}T) · liquid_alpha=[${rp.alphaLow}, ${rp.alphaHigh}] · beta=${rp.bondsPenaltyBeta} · kappa=${kappa.toFixed(2)}`;

  if (audit.findings.length === 0) {
    els.findingsList.innerHTML = `<div class="finding-item CLEAN">
      <div class="finding-title">✓ Clean Metagraph Consensus — Zero Collusion, Weight-Copying, or Sybil Cloning Detected</div>
      <div class="finding-fix">All validators demonstrate independent canary verification and tight κ-consensus alignment.</div>
    </div>`;
  } else {
    els.findingsList.innerHTML = audit.findings
      .map(
        (f) => `<div class="finding-item ${f.severity}">
        <div class="finding-title">[${f.severity}] ${f.id} · ${f.category}</div>
        <div>${f.summary}</div>
        <div class="finding-fix">Recommended Mitigation: ${f.mitigation}</div>
      </div>`
      )
      .join("");
  }

  els.validatorsTbody.innerHTML = scenario.validators
    .map((v, i) => {
      const vt = audit.epoch.vtrust[i];
      const divPct = audit.epoch.dividends[i] * 100;
      const tau = audit.epoch.validatorTaoPerTempo[i];
      return `<tr>
        <td>${v.uid}</td>
        <td>${v.name}<span class="role-tag role-${v.role}">${v.role}</span></td>
        <td>${v.stake.toLocaleString()}</td>
        <td>${Math.round((v.canaryPassRate ?? 1) * 100)}%</td>
        <td>${vt.toFixed(3)}</td>
        <td>${divPct.toFixed(1)}%</td>
        <td>${tau.toFixed(4)} τ</td>
      </tr>`;
    })
    .join("");

  els.minersTbody.innerHTML = scenario.miners
    .map((m, j) => {
      const cj = audit.epoch.consensusThreshold[j];
      const tr = audit.epoch.trust[j];
      const incPct = audit.epoch.incentive[j] * 100;
      const tau = audit.epoch.minerTaoPerTempo[j];
      return `<tr>
        <td>${m.uid}</td>
        <td>${m.name}<span class="role-tag role-${m.role}">${m.role}</span></td>
        <td>${cj.toFixed(3)}</td>
        <td>${tr.toFixed(3)}</td>
        <td>${incPct.toFixed(1)}%</td>
        <td>${tau.toFixed(4)} τ</td>
      </tr>`;
    })
    .join("");
}

els.presetSelect.addEventListener("change", () => {
  const p = getPreset(els.presetSelect.value);
  els.kappaRange.value = String(p.kappa);
  els.sellRange.value = String(p.dtaoDefaults.minerSellFraction);
  els.inflowRange.value = String(p.dtaoDefaults.dailyTaoInflow);
  renderAll();
});

for (const ctrl of [els.kappaRange, els.sellRange, els.inflowRange]) {
  ctrl.addEventListener("input", renderAll);
}

els.refreshRpcBtn.addEventListener("click", refreshRpcStatus);
els.networkSelect.addEventListener("change", refreshRpcStatus);

els.exportJsonBtn.addEventListener("click", () => {
  if (!latestBundle) return;
  const blob = new Blob([JSON.stringify(latestBundle, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `yumaguard-audit-${els.presetSelect.value}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

const qp = new URLSearchParams(window.location.search);
if (qp.get("preset") && els.presetSelect.querySelector(`option[value="${qp.get("preset")}"]`)) {
  els.presetSelect.value = qp.get("preset");
  const p = getPreset(els.presetSelect.value);
  els.kappaRange.value = String(p.kappa);
  els.sellRange.value = String(p.dtaoDefaults.minerSellFraction);
  els.inflowRange.value = String(p.dtaoDefaults.dailyTaoInflow);
}
if (qp.get("network") && els.networkSelect.querySelector(`option[value="${qp.get("network")}"]`)) {
  els.networkSelect.value = qp.get("network");
}
renderAll();
refreshRpcStatus();
