import { spawn } from 'node:child_process';

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const api = spawn(process.execPath, ['--watch', 'apps/api/src/index.js'], { stdio: 'inherit' });
const web = spawn(npmCommand, ['run', 'dev', '--workspace', '@ease-c/web'], { stdio: 'inherit' });

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  api.kill('SIGTERM');
  web.kill('SIGTERM');
  process.exit(code);
}

api.on('exit', (code) => stop(code ?? 0));
web.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
