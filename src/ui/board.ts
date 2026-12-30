/** Доска: рисует позицию, стрелки и принимает ходы касанием, перетаскиванием. */
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { h } from './dom';
import { pieceSvg } from './pieces';

export interface Arrow {
  from: string;
  to: string;
  tone: 'bad' | 'good' | 'threat';
}

export interface BoardState {
  fen: string;
  orientation: Color;
  lastMove?: { from: string; to: string } | null;
  arrows?: Arrow[];
  /** Поля, на которые стоит посмотреть: цель вилки, фигура под боем. */
  marks?: string[];
  /** Если задано, ходы принимаются за сторону, чья очередь. */
  onMove?: ((uci: string) => void) | null;
  label: string;
}

interface Sprite {
  el: HTMLElement;
  key: string;
  square: string;
}

export class BoardView {
  readonly el: HTMLElement;
  private squares = new Map<string, HTMLElement>();
  private sprites: Sprite[] = [];
  private pieceLayer = h('div', { class: 'pieces' });
  private arrowLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private state: BoardState | null = null;
  private chess = new Chess();
  private selected: string | null = null;
  private drag: { sprite: Sprite; x: number; y: number; moved: boolean; wasSelected: boolean } | null = null;
  private promo: HTMLElement | null = null;

  constructor() {
    const grid = h('div', { class: 'squares' });
    for (let i = 0; i < 64; i++) {
      grid.append(h('div', { class: `sq ${(i + (i >> 3)) % 2 ? 'dark' : 'light'}` }));
    }
    this.arrowLayer.setAttribute('viewBox', '0 0 8 8');
    this.arrowLayer.setAttribute('class', 'arrows');
    this.arrowLayer.setAttribute('aria-hidden', 'true');
    this.el = h('div', { class: 'board', role: 'img' }, grid, this.pieceLayer);
    this.el.append(this.arrowLayer);
    this.el.addEventListener('pointerdown', (e) => this.onDown(e));
    this.el.addEventListener('pointermove', (e) => this.onDragMove(e));
    this.el.addEventListener('pointerup', (e) => this.onUp(e));
    this.el.addEventListener('pointercancel', () => this.endDrag());
  }

  set(state: BoardState): void {
    const turned = this.state?.orientation !== state.orientation;
    const changed = this.state?.fen !== state.fen;
    if (turned || changed || !state.onMove) this.clearSelection();
    this.endDrag();
    this.closePromotion();
    this.state = state;
    this.chess = new Chess(state.fen);
    if (turned) this.layoutSquares(state.orientation);
    this.el.setAttribute('aria-label', state.label);
    this.el.classList.toggle('interactive', Boolean(state.onMove));
    this.placePieces(turned);
    this.paint();
    this.drawArrows(state.arrows ?? []);
  }

  private position(square: string): [number, number] {
    const x = square.charCodeAt(0) - 97;
    const y = 8 - Number(square[1]);
    return this.state?.orientation === 'b' ? [7 - x, 7 - y] : [x, y];
  }

  private layoutSquares(orientation: Color): void {
    this.squares.clear();
    const cells = this.el.querySelectorAll<HTMLElement>('.sq');
    cells.forEach((cell, i) => {
      const col = i % 8;
      const row = i >> 3;
      const file = String.fromCharCode(97 + (orientation === 'w' ? col : 7 - col));
      const rank = orientation === 'w' ? 8 - row : row + 1;
      this.squares.set(`${file}${rank}`, cell);
      cell.replaceChildren(
        ...(row === 7 ? [h('span', { class: 'coord file' }, file)] : []),
        ...(col === 0 ? [h('span', { class: 'coord rank' }, rank)] : []),
      );
    });
  }

  private placePieces(instant: boolean): void {
    const wanted = this.chess.board().flat().filter((c) => c !== null);
    const free = [...this.sprites];
    const next: Sprite[] = [];
    const take = (test: (s: Sprite) => boolean) => {
      const i = free.findIndex(test);
      return i < 0 ? null : free.splice(i, 1)[0];
    };
    // Сначала фигуры, которые стоят на месте, потом те, что переехали.
    const moved: typeof wanted = [];
    for (const p of wanted) {
      const same = take((s) => s.key === p.color + p.type && s.square === p.square);
      if (same) next.push(same);
      else moved.push(p);
    }
    for (const p of moved) {
      const key = p.color + p.type;
      let sprite = take((s) => s.key === key);
      if (sprite) {
        sprite.square = p.square;
      } else {
        const el = h('div', { class: 'piece', html: pieceSvg(p.type, p.color) });
        this.pieceLayer.append(el);
        sprite = { el, key, square: p.square };
      }
      next.push(sprite);
    }
    free.forEach((s) => s.el.remove());
    this.sprites = next;
    this.pieceLayer.classList.toggle('instant', instant);
    next.forEach((s) => this.settle(s));
  }

  private settle(s: Sprite): void {
    const [x, y] = this.position(s.square);
    s.el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  }

  private paint(): void {
    const { lastMove, marks = [] } = this.state!;
    const targets = this.selected
      ? this.chess.moves({ square: this.selected as Square, verbose: true }).map((m) => m.to as string)
      : [];
    const checked = this.chess.inCheck()
      ? (this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0] as string)
      : null;
    this.squares.forEach((cell, sq) => {
      cell.classList.toggle('last', lastMove?.from === sq || lastMove?.to === sq);
      cell.classList.toggle('mark', marks.includes(sq));
      cell.classList.toggle('check', checked === sq);
      cell.classList.toggle('selected', this.selected === sq);
      cell.classList.toggle('target', targets.includes(sq));
      cell.classList.toggle('occupied', targets.includes(sq) && Boolean(this.chess.get(sq as Square)));
    });
  }

  private drawArrows(arrows: Arrow[]): void {
    this.arrowLayer.innerHTML = arrows
      .map(({ from, to, tone }) => {
        const [x1, y1] = this.position(from);
        const [x2, y2] = this.position(to);
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const s = 0.3;
        const e = len - 0.1;
        const neck = e - 0.42;
        const d = `M${s} -.09H${neck}V-.27L${e} 0L${neck} .27V.09H${s}Z`;
        return `<path class="arrow ${tone}" d="${d}" transform="translate(${x1 + 0.5} ${y1 + 0.5}) rotate(${angle})"/>`;
      })
      .join('');
  }

  // ——— Ходы ———

  private squareAt(e: PointerEvent): string | null {
    const box = this.el.querySelector('.squares')!.getBoundingClientRect();
    let x = Math.floor(((e.clientX - box.left) / box.width) * 8);
    let y = Math.floor(((e.clientY - box.top) / box.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    if (this.state?.orientation === 'b') [x, y] = [7 - x, 7 - y];
    return String.fromCharCode(97 + x) + (8 - y);
  }

  private onDown(e: PointerEvent): void {
    if (!this.state?.onMove || this.promo || e.button !== 0) return;
    const square = this.squareAt(e);
    if (!square) return;
    e.preventDefault();
    if (this.selected && this.tryMove(this.selected, square)) return;
    const piece = this.chess.get(square as Square);
    if (piece?.color !== this.chess.turn()) {
      this.clearSelection();
      return;
    }
    const wasSelected = this.selected === square;
    this.selected = square;
    this.paint();
    const sprite = this.sprites.find((s) => s.square === square);
    if (sprite) {
      this.drag = { sprite, x: e.clientX, y: e.clientY, moved: false, wasSelected };
      this.el.setPointerCapture(e.pointerId);
    }
  }

  private onDragMove(e: PointerEvent): void {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    if (!this.drag.moved && Math.hypot(dx, dy) < 6) return;
    this.drag.moved = true;
    const { sprite } = this.drag;
    const [x, y] = this.position(sprite.square);
    sprite.el.classList.add('dragging');
    sprite.el.style.transform = `translate(calc(${x * 100}% + ${dx}px), calc(${y * 100}% + ${dy}px))`;
  }

  private onUp(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag) return;
    this.endDrag();
    if (drag.moved) {
      const to = this.squareAt(e);
      if (to && to !== drag.sprite.square) this.tryMove(drag.sprite.square, to);
    } else if (drag.wasSelected) {
      this.clearSelection();
    }
  }

  private endDrag(): void {
    if (!this.drag) return;
    this.drag.sprite.el.classList.remove('dragging');
    this.settle(this.drag.sprite);
    this.drag = null;
  }

  private tryMove(from: string, to: string): boolean {
    const options = this.chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
    if (options.length === 0) return false;
    this.clearSelection();
    if (options[0].promotion) this.askPromotion(from, to);
    else this.state?.onMove?.(from + to);
    return true;
  }

  private askPromotion(from: string, to: string): void {
    const color = this.chess.turn();
    const [x] = this.position(to);
    const pick = (p: PieceSymbol) => {
      this.closePromotion();
      this.state?.onMove?.(from + to + p);
    };
    this.promo = h(
      'div',
      { class: 'promotion', style: `--file:${Math.min(Math.max(x, 1.5), 5.5) - 1.5}` },
      (['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) =>
        h('button', { type: 'button', 'aria-label': p.toUpperCase(), html: pieceSvg(p, color), onclick: () => pick(p) }),
      ),
    );
    this.promo.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.append(this.promo);
    this.promo.querySelector('button')?.focus();
  }

  private closePromotion(): void {
    this.promo?.remove();
    this.promo = null;
  }

  private clearSelection(): void {
    this.selected = null;
    if (this.state) this.paint();
  }
}
