import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';

function run(name, args, cwd) {
  const command = isWin ? 'cmd.exe' : 'npm';
  const commandArgs = isWin ? ['/c', 'npm.cmd', ...args] : args;
  const child = spawn(command, commandArgs, {
    cwd,
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

const server = run('server', ['run', 'dev'], path.join(rootDir, 'server'));
const client = run('client', ['run', 'dev'], path.join(rootDir, 'client'));

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
