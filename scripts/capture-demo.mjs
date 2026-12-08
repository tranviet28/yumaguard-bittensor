import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DOCS_DIR = path.join(ROOT, "docs");
const DEMO_DIR = path.join(ROOT, "demo");
const TMP_PROFILE = "D:\\kiem_tien_ai\\du an\\.cache\\tmp\\chrome-yumaguard";
const CHROME_PATH =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function startServer() {
  return http.createServer((req, res) => {
    const u = new URL(req.url || "/", "http://127.0.0.1");
    let rel = decodeURIComponent(u.pathname);
    if (rel === "/") rel = "/index.html";
    const full = path.resolve(DOCS_DIR, "." + rel);
    if (!full.startsWith(DOCS_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
    res.end(fs.readFileSync(full));
  });
}

function runChrome(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(CHROME_PATH, args, { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d.toString()));
    p.on("error", reject);
    p.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`Chrome exit ${code}: ${err.slice(-300)}`))
    );
  });
}

async function main() {
  fs.mkdirSync(DEMO_DIR, { recursive: true });
  fs.mkdirSync(TMP_PROFILE, { recursive: true });

  const srv = startServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();
  const base = `http://127.0.0.1:${port}`;

  const shots = [
    { file: "01-sn1-adversarial-audit.png", url: `${base}/index.html?preset=sn1-weight-copy&network=finney` },
    { file: "02-sn8-cabal-forensics.png", url: `${base}/index.html?preset=sn8-cabal-ring&network=testnet` },
    { file: "03-sn64-hardened-baseline.png", url: `${base}/index.html?preset=sn64-clean-compute&network=finney` },
  ];

  try {
    for (const s of shots) {
      const out = path.join(DEMO_DIR, s.file);
      await runChrome([
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--window-size=1280,720",
        "--virtual-time-budget=4500",
        `--user-data-dir=${TMP_PROFILE}`,
        `--screenshot=${out}`,
        s.url,
      ]);
      console.log(`Captured ${s.file} (${fs.statSync(out).size} bytes)`);
    }
  } finally {
    await new Promise((r) => srv.close(r));
  }

  // Encode 24s 1280x720 H.264 walkthrough MP4 if ffmpeg is available
  const mp4Out = path.join(DEMO_DIR, "yumaguard-demo.mp4");
  const s1 = path.join(DEMO_DIR, "01-sn1-adversarial-audit.png");
  const s2 = path.join(DEMO_DIR, "02-sn8-cabal-forensics.png");
  const s3 = path.join(DEMO_DIR, "03-sn64-hardened-baseline.png");

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-loop", "1", "-t", "8", "-i", s1,
      "-loop", "1", "-t", "8", "-i", s2,
      "-loop", "1", "-t", "8", "-i", s3,
      "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0,format=yuv420p[v]",
      "-map", "[v]",
      "-r", "24",
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      mp4Out,
    ],
    { stdio: "inherit" }
  );
  console.log(`Encoded ${mp4Out} (${fs.statSync(mp4Out).size} bytes)`);
}

main();
