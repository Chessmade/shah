/** Тот же движок, что и на сайте, но запущенный отдельным процессом Node для тестов. */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { UciEngine } from '../src/core/uci';

const FILE = fileURLToPath(new URL('../public/engine/stockfish-19-lite-single.js', import.meta.url));

export function nodeEngine(): UciEngine {
  const child = spawn(process.execPath, [FILE], { stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = createInterface({ input: child.stdout });
  return new UciEngine({
    send: (command) => child.stdin.write(`${command}\n`),
    onLine: (handler) => lines.on('line', (l) => handler(l.trim())),
    onError: (handler) => child.on('error', handler),
    close: () => child.kill(),
  });
}
