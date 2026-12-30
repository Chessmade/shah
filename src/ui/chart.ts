/** График шансов выбранной стороны по ходу партии. */
import { h } from './dom';

export interface ChartPoint {
  chances: number;
  label: string;
}

export interface ChartProps {
  points: ChartPoint[];
  current: number;
  mistakes: { ply: number; name: string }[];
  ariaLabel: string;
  onPick: (index: number) => void;
}

const HEIGHT = 132;
const PAD = { left: 34, right: 10, top: 12, bottom: 12 };

export function chart(props: ChartProps): { el: HTMLElement; setCurrent: (i: number) => void } {
  const { points, mistakes } = props;
  const holder = h('div', { class: 'chart', role: 'img', 'aria-label': props.ariaLabel });
  const tip = h('div', { class: 'chart-tip', hidden: true });
  let current = props.current;
  let width = 0;

  const x = (i: number) => PAD.left + (i / Math.max(1, points.length - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / 100) * (HEIGHT - PAD.top - PAD.bottom);

  function draw(): void {
    if (width === 0) return;
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.chances).toFixed(1)}`).join('');
    const area = `${line}L${x(points.length - 1).toFixed(1)} ${y(0)}L${x(0)} ${y(0)}Z`;
    const grid = [100, 50, 0]
      .map(
        (v) =>
          `<line class="grid${v === 50 ? ' mid' : ''}" x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(v)}" y2="${y(v)}"/>` +
          `<text class="tick" x="${PAD.left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`,
      )
      .join('');
    const dots = mistakes
      .map((m, i) => {
        const px = x(m.ply + 1);
        const py = y(points[m.ply + 1].chances);
        return `<g class="dot"><circle cx="${px}" cy="${py}" r="8.5"/><text x="${px}" y="${py + 4}" text-anchor="middle">${i + 1}</text></g>`;
      })
      .join('');
    const cx = x(current);
    const svg =
      `<svg width="${width}" height="${HEIGHT}" aria-hidden="true">${grid}` +
      `<path class="area" d="${area}"/><path class="curve" d="${line}"/>` +
      `<line class="now" x1="${cx}" x2="${cx}" y1="${PAD.top}" y2="${HEIGHT - PAD.bottom}"/>${dots}` +
      `<circle class="here" cx="${cx}" cy="${y(points[current].chances)}" r="4.5"/></svg>`;
    holder.querySelector('svg')?.remove();
    holder.insertAdjacentHTML('afterbegin', svg);
  }

  const indexAt = (e: PointerEvent) => {
    const box = holder.getBoundingClientRect();
    const t = (e.clientX - box.left - PAD.left) / (width - PAD.left - PAD.right);
    return Math.round(Math.max(0, Math.min(1, t)) * (points.length - 1));
  };
  const showTip = (i: number) => {
    const mistake = mistakes.find((m) => m.ply + 1 === i);
    tip.textContent = `${points[i].label} · ${Math.round(points[i].chances)}%${mistake ? ` · ${mistake.name}` : ''}`;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.max(half, Math.min(width - half, x(i)))}px`;
  };

  holder.addEventListener('pointermove', (e) => {
    const i = indexAt(e);
    showTip(i);
    if (e.buttons === 1 && i !== current) props.onPick(i);
  });
  holder.addEventListener('pointerleave', () => (tip.hidden = true));
  holder.addEventListener('pointerdown', (e) => props.onPick(indexAt(e)));
  holder.append(tip);

  new ResizeObserver(() => {
    width = holder.clientWidth;
    draw();
  }).observe(holder);

  return {
    el: holder,
    setCurrent(i) {
      current = i;
      draw();
    },
  };
}
