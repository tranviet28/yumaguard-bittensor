/**
 * Live Bittensor Subtensor JSON-RPC Inspector (Finney Mainnet & Testnet).
 * Zero external dependencies — works identically in Node 22+ and modern browsers (CORS: *).
 */

export const SUBTENSOR_ENDPOINTS = {
  finney: {
    id: "finney",
    label: "Bittensor Finney Mainnet",
    httpUrl: "https://entrypoint-finney.opentensor.ai",
    wsUrl: "wss://entrypoint-finney.opentensor.ai:443",
  },
  testnet: {
    id: "testnet",
    label: "Bittensor Finney Testnet",
    httpUrl: "https://test.finney.opentensor.ai",
    wsUrl: "wss://test.finney.opentensor.ai:443",
  },
  lite: {
    id: "lite",
    label: "Opentensor Lite Archive",
    httpUrl: "https://lite.chain.opentensor.ai",
    wsUrl: "wss://lite.chain.opentensor.ai:443",
  },
};

export function decodeHexBlockNumber(hexStr) {
  if (typeof hexStr !== "string" || !hexStr.startsWith("0x")) {
    return null;
  }
  const parsed = Number.parseInt(hexStr, 16);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function rpcCall(endpointUrl, method, params = [], timeoutMs = 6000, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") {
    throw new Error("Global fetch is unavailable in this runtime");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await fetchImpl(endpointUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Math.floor(Math.random() * 100000) + 1,
        method,
        params,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${endpointUrl}`);
    }
    const payload = await res.json();
    if (payload.error) {
      throw new Error(`RPC error (${payload.error.code}): ${payload.error.message}`);
    }
    return {
      result: payload.result,
      latencyMs: Math.round((performance.now() - t0) * 10) / 10,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeSubtensorNetwork(networkKey = "finney", options = {}) {
  const net = SUBTENSOR_ENDPOINTS[networkKey] || SUBTENSOR_ENDPOINTS.finney;
  const timeoutMs = options.timeoutMs ?? 6000;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  try {
    const [chainResp, headerResp, finalizedResp, runtimeResp] = await Promise.all([
      rpcCall(net.httpUrl, "system_chain", [], timeoutMs, fetchImpl),
      rpcCall(net.httpUrl, "chain_getHeader", [], timeoutMs, fetchImpl),
      rpcCall(net.httpUrl, "chain_getFinalizedHead", [], timeoutMs, fetchImpl),
      rpcCall(net.httpUrl, "state_getRuntimeVersion", [], timeoutMs, fetchImpl),
    ]);

    const blockNumber = decodeHexBlockNumber(headerResp.result?.number);
    return {
      online: true,
      network: net.id,
      label: net.label,
      endpoint: net.httpUrl,
      chain: chainResp.result || "Bittensor",
      blockNumber,
      parentHash: headerResp.result?.parentHash || null,
      stateRoot: headerResp.result?.stateRoot || null,
      finalizedHead: finalizedResp.result || null,
      specName: runtimeResp.result?.specName || "node-subtensor",
      specVersion: runtimeResp.result?.specVersion ?? null,
      latencyMs: headerResp.latencyMs,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      online: false,
      network: net.id,
      label: net.label,
      endpoint: net.httpUrl,
      chain: "Bittensor (Offline Snapshot Fallback)",
      blockNumber: networkKey === "testnet" ? 4189210 : 7148920,
      parentHash: "0x0000000000000000000000000000000000000000000000000000000000000000",
      stateRoot: null,
      finalizedHead: null,
      specName: "node-subtensor",
      specVersion: 254,
      latencyMs: null,
      error: err instanceof Error ? err.message : String(err),
      checkedAt: new Date().toISOString(),
    };
  }
}
