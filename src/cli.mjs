#!/usr/bin/env node
import fs from "node:fs";
import { probeSubtensorNetwork } from "./subtensorRpc.mjs";
import { getPreset, SUBNET_PRESETS } from "./presets.mjs";
import {
  auditMetagraph,
  simulateCounterfactualTempos,
  simulateDynamicTaoPool,
} from "./yumaEngine.mjs";

function parseArgs(argv) {
  const args = { cmd: argv[2] || "audit", flags: {} };
  for (let i = 3; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith("--")) {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args.flags[key] = next;
        i++;
      } else {
        args.flags[key] = true;
      }
    }
  }
  return args;
}

function loadScenario(flags) {
  if (flags.file) {
    return JSON.parse(fs.readFileSync(flags.file, "utf8"));
  }
  return getPreset(flags.preset || "sn1-weight-copy");
}

async function main() {
  const { cmd, flags } = parseArgs(process.argv);

  if (cmd === "presets") {
    console.log(JSON.stringify(Object.keys(SUBNET_PRESETS), null, 2));
    return;
  }

  if (cmd === "rpc") {
    const net = flags.network || "finney";
    const status = await probeSubtensorNetwork(net);
    console.log(JSON.stringify(status, null, 2));
    return;
  }

  const scenario = loadScenario(flags);

  if (cmd === "audit") {
    const report = auditMetagraph(scenario);
    if (flags.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    console.log(`=== YumaGuard Incentive & Security Audit: ${report.subnetName} ===`);
    console.log(
      `Security Score: ${report.securityScore}/100 | Free-Rider Dividend Leakage: ${report.leakedTaoPerDay} TAO/day | Findings: ${report.findings.length}`
    );
    for (const f of report.findings) {
      console.log(`  [${f.severity}] ${f.id} (${f.category}): ${f.summary}`);
      console.log(`     -> Fix: ${f.mitigation}`);
    }
    return;
  }

  if (cmd === "simulate") {
    const tempos = Number.parseInt(flags.tempos || "20", 10);
    const sim = simulateCounterfactualTempos(scenario, tempos, 42);
    console.log(`=== YumaGuard ${tempos}-Tempo Counterfactual Defense Benchmark (${scenario.name}) ===`);
    console.log(`  Legacy Copier Dividends   : ${sim.cumCopierLegacyTao} TAO`);
    console.log(`  Hardened Copier Dividends : ${sim.cumCopierHardenedTao} TAO`);
    console.log(`  Honest Validator TAO Saved: +${sim.savedHonestValidatorTao} TAO (-${sim.copierSlashPct}% free-rider slash!)`);
    console.log(`  Cabal Miner Emissions     : Legacy ${sim.cumCabalMinerLegacyTao} TAO -> Hardened ${sim.cumCabalMinerHardenedTao} TAO`);
    return;
  }

  if (cmd === "dtao") {
    const pool = simulateDynamicTaoPool(scenario.dtaoDefaults || {});
    console.log(JSON.stringify(pool, null, 2));
    return;
  }

  console.error(`Unknown command: ${cmd}. Supported: audit | simulate | rpc | dtao | presets`);
  process.exitCode = 1;
}

main();
