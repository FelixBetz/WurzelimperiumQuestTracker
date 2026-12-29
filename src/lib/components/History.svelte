<script>
  import { loadSibling, series as allSeries, progress, live } from '../data.js';
  import { fmt, fmtCompact } from '../format.js';
  import { levelForecast } from '../levels.js';
  import { settings } from '../store.js';
  import LineChart from './LineChart.svelte';

  // history.json vom Bot: ein Eintrag pro Tag (der letzte Lauf des Tages zählt).
  let days = $state(null);
  let error = $state(null);

  loadSibling('history.json')
    .then((h) => (days = h?.days ?? []))
    .catch((err) => (error = String(err)));

  // Erledigte Quests wie in der Kopfzeile: Reihen, die der Bot liest, aus dem jeweiligen Tag,
  // die übrigen (z. B. Erholungsgarten) aus progress.json.
  function questsDone(day) {
    return allSeries.reduce(
      (sum, s) => sum + Math.min(s.quests.length, Math.max(0, day.series?.[s.id] ?? progress[s.id] ?? 0)),
      0,
    );
  }

  // Saisonale Reise: nur die laufende Saison, jede neue beginnt wieder bei 0 Punkten.
  let season = $derived(live?.seasonPass?.season ?? days?.findLast((d) => d.season)?.season);

  // Stufen der Reise als Linien im Chart: Schritt aus stepFrom/stepTo des Live-Stands (alle Stufen gleich breit),
  // Gratis-Belohnungen mit Namen; liegen die Linien eng, bleiben nur diese und die nächste Stufe.
  let seasonLevels = $derived.by(() => {
    const sp = live?.seasonPass;
    const width = sp ? sp.stepTo - sp.stepFrom : 0;
    if (!(width > 0)) return [];
    const rewards = new Map((sp.freeRewards ?? []).map((r) => [r.step, r.reward]));
    return Array.from({ length: sp.steps }, (_, i) => i + 1)
      .map((step) => ({ step, value: sp.stepFrom + (step - sp.step) * width }))
      .filter((l) => l.value > 0)
      .map(({ step, value }) => ({
        value,
        label: `Stufe ${step}${rewards.has(step) ? ` · ${rewards.get(step)}` : ''}`,
        major: rewards.has(step),
      }));
  });

  // Kennzahlen mit eigener Achse statt einer Grafik mit zwei Skalen.
  let METRICS = $derived([
    { title: 'Quests erledigt', value: questsDone, format: (v) => fmt(Math.round(v)) },
    { title: 'Wurzeltaler', value: (d) => d.money, format: (v) => fmtCompact(v), average: 7 },
    { title: 'Punkte', value: (d) => d.points, format: (v) => fmtCompact(v) },
    {
      title: 'Reise-Punkte',
      value: (d) => (d.season && d.season === season ? d.seasonPoints : null),
      format: (v) => fmt(Math.round(v)),
      levels: seasonLevels,
    },
  ]);

  // Punkte: gestrichelt weiter bis zur Schwelle des nächsten Levels, je Zeitraum der Prognose eine Linie (wie in der
  // Kopfzeile); nur bis etwa 120 Tage voraus, sonst schrumpft der Verlauf auf einen Strich.
  const LOOK = {
    '1 Woche': { color: 'var(--accent)', dash: '6 5' },
    '2 Wochen': { color: 'var(--blue)', dash: '2 5' },
    '1 Monat': { color: 'var(--text)', dash: '12 5' },
  };
  let projection = $derived.by(() => {
    const f = live && days ? levelForecast(live.level, live.points, days) : null;
    const lines = (f?.by ?? []).filter((b) => b.days <= 120).map((b) => ({
      date: b.at.toLocaleDateString('sv-SE'),
      label: `${b.span} ~${b.at.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}`,
      ...LOOK[b.span],
    }));
    return lines.length ? { value: f.need, label: `Level ${f.level} ${f.name}`, lines } : null;
  });

  const points = (metric) =>
    (days ?? []).filter((d) => metric.value(d) != null).map((d) => ({ date: d.date, value: metric.value(d) }));

  // Zeitraum aller Charts; die Charts bekommen trotzdem alle Tage, damit der Mittelwert am Anfang voll rechnet.
  const RANGES = [
    { key: 'all', label: 'Alles' },
    { key: 'week', label: '1 Woche', days: 7 },
    { key: '1m', label: '1 Monat', months: 1 },
    { key: '3m', label: '3 Monate', months: 3 },
    { key: '6m', label: '6 Monate', months: 6 },
    { key: 'year', label: '1 Jahr', months: 12 },
  ];
  let from = $derived.by(() => {
    const r = RANGES.find((x) => x.key === $settings.chartRange);
    if (!r?.days && !r?.months) return null;
    const d = new Date();
    if (r.days) d.setDate(d.getDate() - (r.days - 1));
    else d.setMonth(d.getMonth() - r.months);
    return d.toLocaleDateString('sv-SE');
  });
  const visible = (metric) => points(metric).filter((p) => !from || p.date >= from);
</script>

<section class="panel">
  <div class="head">
    <h3>Verlauf</h3>
    <div class="seg" title="Zeitraum der Charts">
      {#each RANGES as r (r.key)}
        <button
          class:on={$settings.chartRange === r.key}
          onclick={() => settings.update((s) => ({ ...s, chartRange: r.key }))}>{r.label}</button
        >
      {/each}
    </div>
    <label class="chk" title="Prognose fürs nächste Level in der Kopfzeile und gestrichelt im Punkte-Chart">
      <input
        type="checkbox"
        checked={$settings.showForecast}
        onchange={(e) => settings.update((s) => ({ ...s, showForecast: e.currentTarget.checked }))}
      />
      Level-Prognose zeigen
    </label>
  </div>
  {#if error}
    <p class="note">Verlauf nicht erreichbar ({error}).</p>
  {:else if days === null}
    <p class="note">Lade …</p>
  {:else if days.length < 2}
    <p class="note">
      Der Verlauf beginnt {days.length ? `am ${new Date(days[0].date).toLocaleDateString('de-DE')}` : 'mit dem nächsten Lauf'};
      ab dem zweiten Tag erscheinen hier Linien.
    </p>
  {:else}
    <div class="grid">
      {#each METRICS as m (m.title)}
        {#if visible(m).length >= 2}
          <LineChart
            points={points(m)}
            {from}
            title={m.title}
            format={m.format}
            average={m.average ?? 0}
            levels={m.levels ?? []}
            projection={m.title === 'Punkte' && $settings.showForecast ? projection : null}
          />
        {/if}
      {/each}
    </div>
    <details>
      <summary>Als Tabelle</summary>
      <table>
        <thead>
          <tr><th>Tag</th><th class="num">Quests</th><th class="num">Wurzeltaler</th><th class="num">Punkte</th><th class="num">Level</th></tr>
        </thead>
        <tbody>
          {#each [...days].reverse() as d (d.date)}
            <tr>
              <td>{new Date(d.date).toLocaleDateString('de-DE')}</td>
              <td class="num">{fmt(questsDone(d))}</td>
              <td class="num">{fmt(Math.round(d.money ?? 0))}</td>
              <td class="num">{fmt(d.points ?? 0)}</td>
              <td class="num">{d.level ?? ''}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </details>
  {/if}
</section>

<style>
  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 1rem 1.1rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    margin-bottom: 0.8rem;
  }
  h3 {
    font-size: 1rem;
  }
  .seg {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: 9px;
    overflow: hidden;
  }
  .seg button {
    border: none;
    border-radius: 0;
    background: var(--panel);
    padding: 0.3rem 0.65rem;
    font-size: 0.82rem;
  }
  .seg button.on {
    background: var(--accent);
    color: #fff;
  }
  .chk {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--muted);
    font-size: 0.85rem;
  }
  .chk input {
    accent-color: var(--accent);
  }
  .note {
    color: var(--muted);
    font-size: 0.9rem;
  }
  /* untereinander: in Spalten würde die SVG-Schrift zu klein */
  .grid {
    display: grid;
    gap: 1.2rem;
  }
  details {
    margin-top: 1rem;
    font-size: 0.85rem;
  }
  summary {
    cursor: pointer;
    color: var(--muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 0.5rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.5rem;
    border-bottom: 1px solid var(--border);
  }
  th {
    color: var(--muted);
    font-weight: 650;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
