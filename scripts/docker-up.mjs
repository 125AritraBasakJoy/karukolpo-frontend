import { spawn } from 'node:child_process';
import os from 'node:os';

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

const extraArgs = process.argv.slice(2);
const lanIps = getLocalLanIps();

console.log('\n==================================================');
console.log('  Karukolpo Frontend (Docker + Caddy Production)');
console.log('--------------------------------------------------');
console.log('  Local:   http://localhost:4200');
for (const ip of lanIps) {
  console.log(`  Network: http://${ip}:4200`);
}
console.log('==================================================\n');

const proc = spawn('docker', ['compose', 'up', ...extraArgs], {
  stdio: 'inherit',
  env: { ...process.env, DOCKER_BUILDKIT: '1', COMPOSE_DOCKER_CLI_BUILD: '1' },
});

proc.on('exit', (code) => process.exit(code ?? 0));
