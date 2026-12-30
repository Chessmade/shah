/** Stockfish в отдельном потоке браузера: страница остаётся живой во время расчёта. */
import type { Transport } from './uci';

export function workerTransport(url: string): Transport {
  const worker = new Worker(url);
  return {
    send: (command) => worker.postMessage(command),
    onLine: (handler) =>
      worker.addEventListener('message', (e: MessageEvent) => {
        if (typeof e.data === 'string') e.data.split('\n').forEach((line) => handler(line.trim()));
      }),
    onError: (handler) =>
      worker.addEventListener('error', (e) => {
        e.preventDefault();
        handler(new Error(e.message || 'engine worker failed'));
      }),
    close: () => worker.terminate(),
  };
}
