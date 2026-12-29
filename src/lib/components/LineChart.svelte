<script>
  // Eine Linie über die Zeit, eine Achse. points: [{ date: 'JJJJ-MM-TT', value }]; format: Zahl -> Text.
  // Hover: Fadenkreuz mit Punkt und Tooltip am nächsten Tag.
  // projection (optional): { value, label, lines: [{ date, label, color, dash }] }: Ziellinie mit Beschriftung (z. B.
  // Punkte fürs nächste Level) und je Eintrag in lines eine gestrichelte Verlängerung vom letzten Punkt bis dorthin,
  // mit Legende; color ist eine CSS-Farbe, dash das Strichmuster (stroke-dasharray).
  // average (optional): Tage für einen gleitenden Mittelwert als zweite Linie; jeder Punkt mittelt die Werte der
  // letzten average Kalendertage; am Anfang des Verlaufs über die Tage, die es schon gibt.
  // levels (optional): [{ value, label, major }] Schwellen als gepunktete Linien (z. B. Stufen der Saisonalen Reise):
  // die im Bereich der Werte und die nächste darüber, die den Bereich nach oben erweitert; wird es eng, nur major.
  // from (optional): 'JJJJ-MM-TT', gezeichnet werden nur die Tage ab da; der Mittelwert rechnet mit allen Punkten.
  let { points, title, format, projection = null, average = 0, levels = [], from = null } = $props();

  const DAY = 86_400_000;

  // Etwa die gezeichnete Breite, damit die Schrift im SVG ungefähr in Originalgröße erscheint.
  const W = 800;
  const H = 160;
  const PAD = { top: 12, right: 14, bottom: 24, left: 64 };

  let hover = $state(null);

  let geom = $derived.by(() => {
    const allXs = points.map((p) => new Date(p.date).getTime());
    const first = Math.min(...allXs);
    const vis = from ? points.filter((p) => p.date >= from) : points;
    const xs = vis.map((p) => new Date(p.date).getTime());
    const ys = vis.map((p) => p.value);
    // Mittelwert über die letzten average Kalendertage, auch mit Tagen vor from
    const avgs = vis.map((p, i) => {
      const start = xs[i] - (average - 1) * DAY;
      const window = average ? points.filter((_, j) => allXs[j] >= start && allXs[j] <= xs[i]) : [];
      const avg = window.length ? window.reduce((sum, q) => sum + q.value, 0) / window.length : null;
      // Tage, über die wirklich gemittelt wurde: am Anfang des Verlaufs weniger als average
      return { avg, avgDays: Math.round((xs[i] - Math.max(start, first)) / DAY) + 1 };
    });
    const avgYs = avgs.map((a) => a.avg).filter((v) => v != null);
    const lines = projection?.lines ?? [];
    const ends = lines.map((l) => l.date);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs, ...ends.map((d) => new Date(d).getTime()));
    const lo = Math.min(...ys, ...avgYs);
    const hi = Math.max(...ys, ...avgYs);
    const sorted = [...levels].sort((a, b) => a.value - b.value);
    const next = sorted.find((l) => l.value > hi);
    const shown = [...sorted.filter((l) => l.value >= lo && l.value <= hi), ...(next ? [next] : [])];
    let y0 = lo;
    let y1 = Math.max(hi, projection?.value ?? -Infinity, next?.value ?? -Infinity);
    if (y0 === y1) {
      y0 -= 1;
      y1 += 1;
    }
    const pad = (y1 - y0) * 0.08;
    y0 -= pad;
    y1 += pad;
    const sx = (x) => PAD.left + ((x - x0) / (x1 - x0 || 1)) * (W - PAD.left - PAD.right);
    const sy = (y) => PAD.top + (1 - (y - y0) / (y1 - y0)) * (H - PAD.top - PAD.bottom);
    const pts = vis.map((p, i) => {
      const { avg, avgDays } = avgs[i];
      return { ...p, avg, avgDays, px: sx(xs[i]), py: sy(p.value), ay: avg == null ? null : sy(avg) };
    });
    const ticks = [0, 0.5, 1].map((t) => y0 + pad + t * (y1 - y0 - 2 * pad));
    const proj = lines.map((l) => ({ ...l, px: sx(new Date(l.date).getTime()), py: sy(projection.value) }));
    // Liegen die Linien zu eng, bleiben nur die wichtigen (major) und die nächste; Beschriftung nur, wo sie nicht auf
    // der darunter liegenden steht
    const crowded = shown.some((l, i) => i > 0 && sy(shown[i - 1].value) - sy(l.value) < 18);
    let lastLabel = Infinity;
    const lvls = shown.filter((l) => !crowded || l.major || l === next).map((l) => {
      const py = sy(l.value);
      const label = lastLabel - py >= 16 ? l.label : null;
      if (label) lastLabel = py;
      return { ...l, py, label };
    });
    return {
      pts,
      proj,
      end: [vis.at(-1).date, ...ends].sort().at(-1),
      lvls,
      ticks: ticks.map((v) => ({ v, py: sy(v) })),
      line: pts.map((p) => `${p.px},${p.py}`).join(' '),
      avgLine: pts.filter((p) => p.ay != null).map((p) => `${p.px},${p.ay}`).join(' '),
    };
  });

  function onMove(event) {
    const svg = event.currentTarget;
    const x = ((event.clientX - svg.getBoundingClientRect().left) / svg.clientWidth) * W;
    let best = geom.pts[0];
    for (const p of geom.pts) if (Math.abs(p.px - x) < Math.abs(best.px - x)) best = p;
    hover = best;
  }

  const day = (d) => new Date(d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
</script>

<figure class="chart">
  <figcaption>
    {title}
    {#if geom.avgLine}<span class="legend"><span class="swatch"></span>Mittel über {average} Tage</span>{/if}
    {#each geom.proj as p (p.label)}
      <span class="legend">
        <svg class="key" viewBox="0 0 29 4" aria-hidden="true">
          <line class="key-line" x1="1" x2="28" y1="2" y2="2" style:stroke={p.color} style:stroke-dasharray={p.dash} />
        </svg>
        {p.label}
      </span>
    {/each}
  </figcaption>
  <div class="wrap">
    <svg
      viewBox="0 0 {W} {H}"
      role="img"
      aria-label="{title}: {geom.pts.length} Tage"
      onmousemove={onMove}
      onmouseleave={() => (hover = null)}
    >
      {#each geom.ticks as t (t.v)}
        <line class="grid" x1={PAD.left} x2={W - PAD.right} y1={t.py} y2={t.py} />
        <text class="ylabel" x={PAD.left - 8} y={t.py} dy="0.32em">{format(t.v)}</text>
      {/each}
      <text class="xlabel" x={PAD.left} y={H - 6}>{day(geom.pts[0].date)}</text>
      <text class="xlabel end" x={W - PAD.right} y={H - 6}>{day(geom.end)}</text>
      {#each geom.lvls as l (l.value)}
        <line class="goal" x1={PAD.left} x2={W - PAD.right} y1={l.py} y2={l.py} />
        {#if l.label}<text class="glabel" x={PAD.left + 6} y={l.py - 5}>{l.label}</text>{/if}
      {/each}
      {#if geom.proj.length}
        {@const last = geom.pts.at(-1)}
        {@const goal = geom.proj[0].py}
        <line class="goal" x1={PAD.left} x2={W - PAD.right} y1={goal} y2={goal} />
        <text class="glabel" x={PAD.left + 6} y={goal - 5}>{projection.label}</text>
        {#each geom.proj as p (p.label)}
          <line class="proj" x1={last.px} y1={last.py} x2={p.px} y2={p.py} style:stroke={p.color} style:stroke-dasharray={p.dash} />
          <circle class="pdot" cx={p.px} cy={p.py} r="4" style:stroke={p.color} />
        {/each}
      {/if}
      {#if geom.avgLine}
        <polyline class="avg" points={geom.avgLine} />
      {/if}
      <polyline class="line" points={geom.line} />
      {#if hover}
        <line class="cross" x1={hover.px} x2={hover.px} y1={PAD.top} y2={H - PAD.bottom} />
        <circle class="dot" cx={hover.px} cy={hover.py} r="4.5" />
      {:else}
        {@const last = geom.pts.at(-1)}
        <circle class="dot" cx={last.px} cy={last.py} r="4" />
      {/if}
      <!-- großes, unsichtbares Ziel für die Maus -->
      <rect x={PAD.left} y="0" width={W - PAD.left - PAD.right} height={H} fill="transparent" />
    </svg>
    {#if hover}
      <div class="tip" style:left="{(hover.px / W) * 100}%">
        <span class="tdate">{new Date(hover.date).toLocaleDateString('de-DE')}</span>
        <span class="tval">{format(hover.value)}</span>
        {#if hover.avg != null}<span class="tavg">Mittel {hover.avgDays} {hover.avgDays === 1 ? 'Tag' : 'Tage'}: {format(hover.avg)}</span>{/if}
      </div>
    {/if}
  </div>
</figure>

<style>
  .chart {
    margin: 0;
  }
  figcaption {
    font-size: 0.85rem;
    font-weight: 650;
    margin-bottom: 0.3rem;
  }
  .wrap {
    position: relative;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
    overflow: visible;
  }
  .grid {
    stroke: var(--border);
    stroke-width: 1;
  }
  .ylabel,
  .xlabel {
    fill: var(--muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .ylabel {
    text-anchor: end;
  }
  .xlabel.end {
    text-anchor: end;
  }
  .line {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .avg {
    fill: none;
    stroke: var(--muted);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .legend {
    display: inline-block;
    margin-left: 0.8rem;
    font-weight: 400;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .swatch {
    display: inline-block;
    width: 14px;
    height: 2px;
    margin-right: 0.3rem;
    vertical-align: middle;
    background: var(--muted);
  }
  .key {
    display: inline-block;
    width: 29px;
    height: 4px;
    margin-right: 0.15rem;
    vertical-align: middle;
  }
  .tavg {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .proj,
  .key-line {
    stroke-width: 2;
    stroke-linecap: round;
  }
  .goal {
    stroke: var(--muted);
    stroke-width: 1;
    stroke-dasharray: 2 4;
  }
  .glabel {
    fill: var(--muted);
    font-size: 11px;
  }
  .pdot {
    fill: var(--panel);
    stroke-width: 2;
  }
  .cross {
    stroke: var(--muted);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .dot {
    fill: var(--accent);
    stroke: var(--panel);
    stroke-width: 2;
  }
  .tip {
    position: absolute;
    top: 0;
    transform: translate(-50%, -110%);
    pointer-events: none;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow);
    padding: 0.25rem 0.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    white-space: nowrap;
    font-size: 0.78rem;
  }
  .tdate {
    color: var(--muted);
  }
  .tval {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
