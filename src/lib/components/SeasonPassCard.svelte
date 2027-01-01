<script>
  import { live } from "../data.js";
  import { fmt, fmtDuration, fmtUntil, fmtClock } from "../format.js";

  // Saisonale Reise aus dem Live-Stand (live.seasonPass): zwei Aufgaben am Tag bringen je 100 Punkte, die Punkte
  // führen über 30 Stufen. Der Bot holt die Belohnungen der Gratis-Route ab und bedient Wimps für Wimp-Aufgaben;
  // die Luxus-Route kauft er nie.
  const sp = live?.seasonPass ?? null;

  let now = $state(Date.now());
  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(t);
  });

  // Der Balken zeigt wie „Stufe x/y“ die ganze Reise, die angefangene Stufe anteilig
  const part = sp?.stepTo ? (sp.points - sp.stepFrom) / (sp.stepTo - sp.stepFrom) : 0;
  const pct = sp ? Math.min(100, Math.round(((sp.step + part) / sp.steps) * 100)) : 0;
  const day = (iso) => new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });

  // Prognose, wenn jede Aufgabe erledigt wird: die offenen zählen noch für heute, ab morgen kommen jeden Tag
  // perDay Punkte dazu (neue Aufgaben kurz nach Mitternacht). null: schon erreicht.
  const base = (sp?.points ?? 0) + (sp?.tasks ?? []).reduce((sum, t) => sum + (t.points ?? 0), 0);
  function reachedAt(points) {
    if (!sp?.perDay || points <= sp.points) return null;
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + (points <= base ? 0 : Math.ceil((points - base) / sp.perDay)));
    return date;
  }
  const rewards = (sp?.freeRewards ?? []).map((r) => ({ ...r, at: reachedAt(r.points) }));
  const next = rewards.find((r) => r.points > (sp?.points ?? 0));
  const last = rewards.at(-1);
  const end = sp?.endsAt ? new Date(sp.endsAt) : null;
  const spare = last?.at && end ? Math.floor((end - last.at) / 86_400_000) : null;
</script>

{#if sp}
  <section class="sp">
    <div class="head">
      <span class="name">🎟 Saisonale Reise{sp.theme ? ` (${sp.theme})` : ""}</span>
      <span class="state">
        {fmt(sp.points)} Punkte{sp.endsAt ? ` · endet am ${day(sp.endsAt)} (noch ${fmtDuration((new Date(sp.endsAt).getTime() - now) / 60000)})` : ""}
      </span>
      <span class="count">Stufe {sp.step}/{sp.steps}</span>
    </div>
    <div
      class="bar"
      title={sp.stepTo ? `${fmt(sp.points - sp.stepFrom)} von ${fmt(sp.stepTo - sp.stepFrom)} Punkten bis Stufe ${sp.step + 1}` : "letzte Stufe erreicht"}
    >
      <div class="fill" style="width:{pct}%"></div>
    </div>
    {#if sp.claimable?.length}
      <p class="warn">Gratis-Belohnung von Stufe {sp.claimable.join(", ")} wartet; der Bot holt sie beim nächsten Lauf ab.</p>
    {/if}
    {#if next}
      <p class="next">
        Nächste Gratis-Belohnung: <strong>{next.reward}</strong> auf Stufe {next.step}
        (noch {fmt(next.points - sp.points)} Punkte{next.at ? `, ~${day(next.at)}` : ""})
      </p>
    {/if}
    {#if last?.at}
      <p
        class="next"
        class:warn={spare < 0}
        title="Wenn jede Aufgabe erledigt wird: die offenen heute, danach {sp.perDay} Punkte am Tag"
      >
        Mit allen Aufgaben: letzte Gratis-Belohnung (Stufe {last.step}) ~{day(last.at)};
        {spare < 0 ? "reicht nicht mehr bis Saisonende" : `${spare} Tage Puffer bis Saisonende`}
      </p>
    {/if}
    {#if rewards.length}
      <details>
        <summary>Alle Gratis-Belohnungen</summary>
        <table>
          <tbody>
            {#each rewards as r (r.step)}
              <tr class:got={r.claimed}>
                <td class="num">Stufe {r.step}</td>
                <td class="num">{fmt(r.points)}</td>
                <td>{r.reward}</td>
                <td class="num">{r.claimed ? "✓ abgeholt" : r.at ? `~${day(r.at)}` : "erreicht"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </details>
    {/if}
    {#if sp.tasks?.length}
      <ul class="tasks">
        {#each sp.tasks as t, i (i)}
          <li>
            <span class="what">{t.text}</span>
            {#if t.done}<span class="done">{t.done}/{t.count}</span>{/if}
            <span class="who" class:hand={!t.bot}>{t.bot ? "macht der Bot" : "von Hand"}</span>
            <span class="until" title="Frist: {day(t.endsAt)} {fmtClock(t.endsAt)}">⏳ {fmtUntil(t.endsAt, now)}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="next">Keine offene Aufgabe; neue kommen täglich.</p>
    {/if}
  </section>
{/if}

<style>
  .sp {
    display: grid;
    gap: 0.4rem;
    margin-bottom: 1rem;
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .name {
    font-weight: 650;
    font-size: 0.95rem;
  }
  .state {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .count {
    margin-left: auto;
    color: var(--muted);
    font-size: 0.78rem;
    font-variant-numeric: tabular-nums;
  }
  .bar {
    height: 6px;
    border-radius: 999px;
    background: var(--panel-2);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--accent);
    border-radius: 999px;
  }
  .next,
  .warn {
    margin: 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .warn {
    color: var(--warn);
  }
  details {
    font-size: 0.85rem;
  }
  summary {
    cursor: pointer;
    color: var(--muted);
  }
  table {
    border-collapse: collapse;
    margin-top: 0.3rem;
  }
  td {
    padding: 0.15rem 0.8rem 0.15rem 0;
  }
  .num {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  tr.got {
    color: var(--muted);
  }
  .tasks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.25rem;
    font-size: 0.85rem;
  }
  .tasks li {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    flex-wrap: wrap;
  }
  .what {
    font-weight: 600;
  }
  .done {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .who {
    color: var(--accent-strong);
  }
  .who.hand {
    color: var(--warn);
  }
  .until {
    margin-left: auto;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
</style>
