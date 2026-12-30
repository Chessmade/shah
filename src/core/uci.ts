/** Общение с движком по протоколу UCI. Способ связи (Worker или процесс) передаётся снаружи. */
import type { Color } from 'chess.js';
import type { Score } from './chances';

export interface Transport {
  send(command: string): void;
  onLine(handler: (line: string) => void): void;
  onError(handler: (error: Error) => void): void;
  close(): void;
}

export interface EngineResult {
  score: Score;
  /** Лучшая линия в записи e2e4. Первый ход и есть лучший. */
  pv: string[];
  depth: number;
}

export interface SearchRequest {
  startFen: string;
  /** Ходы от начальной позиции: движку нужна история, чтобы видеть повторения. */
  moves: string[];
  nodes: number;
  signal?: AbortSignal;
}

export interface Evaluator {
  search(request: SearchRequest): Promise<EngineResult>;
  /** Забыть всё, что считали раньше. */
  newGame(): Promise<void>;
}

export class AnalysisCancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'AnalysisCancelled';
  }
}

export function parseInfo(line: string, turn: Color): EngineResult | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  if (/ (lowerbound|upperbound) /.test(line)) return null;
  const score = / score (cp|mate) (-?\d+)/.exec(line);
  const depth = / depth (\d+)/.exec(line);
  if (!score || !depth) return null;
  const sign = turn === 'w' ? 1 : -1;
  const n = Number(score[2]) * sign;
  return {
    score: score[1] === 'cp' ? { cp: n } : { mate: n },
    depth: Number(depth[1]),
    pv: line.slice(line.indexOf(' pv ') + 4).trim().split(/\s+/),
  };
}

export class UciEngine implements Evaluator {
  private listener: ((line: string) => void) | null = null;
  private failed: Error | null = null;
  private onFail: ((e: Error) => void) | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private ready: Promise<void>;

  constructor(private readonly transport: Transport) {
    transport.onLine((line) => this.listener?.(line));
    transport.onError((error) => {
      this.failed = error;
      this.onFail?.(error);
    });
    this.ready = this.start();
    this.ready.catch(() => {});
  }

  get broken(): boolean {
    return this.failed !== null;
  }

  private waitFor(done: (line: string) => boolean, send: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.failed) return reject(this.failed);
      this.onFail = reject;
      this.listener = (line) => {
        if (!done(line)) return;
        this.listener = null;
        this.onFail = null;
        resolve();
      };
      send.forEach((c) => this.transport.send(c));
    });
  }

  private async start(): Promise<void> {
    await this.waitFor((l) => l === 'uciok', ['uci']);
    await this.waitFor((l) => l === 'readyok', ['setoption name Hash value 32', 'ucinewgame', 'isready']);
  }

  /** Ждёт загрузки движка. */
  whenReady(): Promise<void> {
    return this.ready;
  }

  /** Забыть прошлые позиции, чтобы новая партия считалась одинаково при каждом запуске. */
  newGame(): Promise<void> {
    const run = this.queue.then(async () => {
      await this.ready;
      await this.waitFor((l) => l === 'readyok', ['ucinewgame', 'isready']);
    });
    this.queue = run.catch(() => {});
    return run;
  }

  /** Запросы выполняются строго по очереди. */
  search(request: SearchRequest): Promise<EngineResult> {
    const run = this.queue.then(() => this.runSearch(request));
    this.queue = run.catch(() => {});
    return run;
  }

  private async runSearch({ startFen, moves, nodes, signal }: SearchRequest): Promise<EngineResult> {
    if (signal?.aborted) throw new AnalysisCancelled();
    await this.ready;
    if (signal?.aborted) throw new AnalysisCancelled();

    const startTurn = startFen.split(' ')[1] as Color;
    const turn: Color = moves.length % 2 === 0 ? startTurn : startTurn === 'w' ? 'b' : 'w';
    let best: EngineResult | null = null;
    const stop = () => this.transport.send('stop');
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const position = `position fen ${startFen}${moves.length ? ` moves ${moves.join(' ')}` : ''}`;
      await this.waitFor(
        (line) => {
          best = parseInfo(line, turn) ?? best;
          return line.startsWith('bestmove');
        },
        [position, `go nodes ${nodes}`],
      );
    } finally {
      signal?.removeEventListener('abort', stop);
    }
    if (signal?.aborted) throw new AnalysisCancelled();
    if (!best) throw new Error('engine returned no evaluation');
    return best;
  }

  close(): void {
    this.transport.close();
  }
}
