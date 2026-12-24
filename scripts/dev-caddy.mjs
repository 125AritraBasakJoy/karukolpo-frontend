import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

function findCaddyBinary() {
  const candidates = [
    'caddy',
    path.join(os.homedir(), '.local', 'bin', 'caddy'),
    '/usr/local/bin/caddy',
  ];

  for (const candidate of candidates) {
    if (candidate.includes(path.sep) && !existsSync(candidate)) {
      continue;
    }
    const probe = spawnSync(candidate, ['version'], { stdio: 'ignore' });
    if (probe.status === 0) {
      return candidate;
    }
  }
  return null;
}

function getLocalLanIps() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return ips;
}

function waitForPort(port, host, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tryConnect = () => {
      const socket = net.createConnection({ port, host });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - start >= timeoutMs) {
          reject(new Error(`Timed out waiting for ${host}:${port}`));
          return;
        }
        setTimeout(tryConnect, 250);
      });
    };
    tryConnect();
  });
}

const caddyBin = findCaddyBinary();
if (!caddyBin) {
  console.error('\n[dev-caddy] Error: "caddy" binary not found on PATH or ~/.local/bin/caddy.');
  console.error('Install Caddy for your OS:');
  console.error('  Linux (Ubuntu/Debian): sudo apt install -y caddy');
  console.error('  macOS:                 brew install caddy');
  console.error('  Windows:               winget install CaddyServer.Caddy');
  console.error('Or run Angular directly without Caddy: npm run start:ng\n');
  process.exit(1);
}

const ngCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const ngProc = spawn(
  ngCmd,
  ['ng', 'serve', '--host', '127.0.0.1', '--port', '4201', '--allowed-hosts', 'all'],
  { stdio: 'inherit' }
);

let caddyProc = null;
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!ngProc.killed) ngProc.kill('SIGTERM');
  if (caddyProc && !caddyProc.killed) caddyProc.kill('SIGTERM');
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
ngProc.on('exit', (code) => shutdown(code ?? 0));

try {
  await waitForPort(4201, '127.0.0.1');
  if (shuttingDown) process.exit(0);

  const lanIps = getLocalLanIps();
  console.log('\n==================================================');
  console.log('  Karukolpo Frontend (Caddy Reverse Proxy :4200)');
  console.log('--------------------------------------------------');
  console.log('  Local:   http://localhost:4200');
  for (const ip of lanIps) {
    console.log(`  Network: http://${ip}:4200`);
  }
  console.log('  Upstream Angular Dev Server: http://127.0.0.1:4201');
  console.log('==================================================\n');

  caddyProc = spawn(
    caddyBin,
    ['run', '--config', 'Caddyfile', '--adapter', 'caddyfile'],
    { stdio: 'inherit' }
  );
  caddyProc.on('exit', (code) => shutdown(code ?? 0));
} catch (err) {
  console.error(`[dev-caddy] ${err.message}`);
  shutdown(1);
}
