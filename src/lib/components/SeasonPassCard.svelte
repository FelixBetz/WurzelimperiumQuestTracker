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

  const pct = sp?.stepTo ? Math.round(((sp.points - sp.stepFrom) / (sp.stepTo - sp.stepFrom)) * 100) : 100;
  const day = (iso) => new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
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
    {#if sp.nextFree}
      <p class="next">
        Nächste Gratis-Belohnung: <strong>{sp.nextFree.reward}</strong> auf Stufe {sp.nextFree.step}
        (noch {fmt(sp.nextFree.points - sp.points)} Punkte)
      </p>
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
    font-size: 0.85rem;
    color: var(--muted);
  }
  .warn {
    color: var(--warn);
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
