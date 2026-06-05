// 极简 SVG 图表（零外部依赖，离线安全）。
// 目前提供分组柱状图：每个分类两根柱（进/出）。
const NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
}

function niceCeil(v) {
  if (v <= 5) return 5;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  return Math.ceil(v / mag) * mag;
}

// container: DOM 节点；data: [{label, in, out}]；opts: {height}
export function groupedBarChart(container, data, opts = {}) {
  if (!container) return;
  container.innerHTML = '';

  if (!data || !data.length) {
    container.innerHTML = '<div class="chart-empty">暂无数据</div>';
    return;
  }

  const height = opts.height || 220;
  const W = 800;
  const padL = 34, padR = 12, padT = 12, padB = 26;
  const plotW = W - padL - padR;
  const plotH = height - padT - padB;

  const max = Math.max(1, ...data.map((d) => Math.max(d.in, d.out)));
  const niceMax = niceCeil(max);

  const svg = svgEl('svg', { class: 'chart-svg', viewBox: `0 0 ${W} ${height}`, preserveAspectRatio: 'none' });

  // 网格 + y 刻度
  for (let i = 0; i <= 4; i++) {
    const y = padT + plotH * (i / 4);
    svg.appendChild(svgEl('line', { class: 'grid-line', x1: padL, y1: y, x2: W - padR, y2: y }));
    svg.appendChild(svgEl('text', { x: padL - 6, y: y + 3, 'text-anchor': 'end' }, String(Math.round(niceMax * (1 - i / 4)))));
  }

  const n = data.length;
  const slot = plotW / n;
  const barW = Math.max(3, Math.min(14, slot * 0.32));
  const gap = 3;
  const labelStep = n <= 12 ? 1 : Math.ceil(n / 12);

  data.forEach((d, i) => {
    const cx = padL + slot * i + slot / 2;
    const hIn = (d.in / niceMax) * plotH;
    const hOut = (d.out / niceMax) * plotH;

    const rIn = svgEl('rect', { class: 'bar', x: cx - barW - gap / 2, y: padT + plotH - hIn, width: barW, height: Math.max(0, hIn), rx: 2 });
    rIn.style.fill = 'var(--success)';
    rIn.appendChild(svgEl('title', null, `${d.label} 进 ${d.in}`));
    svg.appendChild(rIn);

    const rOut = svgEl('rect', { class: 'bar', x: cx + gap / 2, y: padT + plotH - hOut, width: barW, height: Math.max(0, hOut), rx: 2 });
    rOut.style.fill = 'var(--danger)';
    rOut.appendChild(svgEl('title', null, `${d.label} 出 ${d.out}`));
    svg.appendChild(rOut);

    if (i % labelStep === 0) {
      svg.appendChild(svgEl('text', { x: cx, y: height - 8, 'text-anchor': 'middle' }, d.label));
    }
  });

  container.appendChild(svg);
}
