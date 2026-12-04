<script>
  import { yearQuest } from "../data.js";
  import { fmtUntil } from "../format.js";
  import QuestCard from "./QuestCard.svelte";

  // Jahresquestreihe im Wurzeltal: Monate erledigt, und die Quest dieses Monats mit Regal, Abgegebenem und
  // Restkosten. Nur zum Ansehen; abgeben musst du selbst.
  let now = $state(Date.now());
  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(t);
  });

  let y = yearQuest;
  let pct = $derived(y ? Math.round((y.done / y.total) * 100) : 0);
</script>

{#if y}
  <section class="year">
    <div class="head">
      <span class="name">📅 Jahresquestreihe {y.year ?? ""}</span>
      <span class="state">
        {#if y.quest}
          Quest des Monats offen · endet {fmtUntil(y.endsAt, now)}
        {:else if y.done === y.total}
          alle {y.total} erledigt
        {:else}
          Quest des Monats erledigt
        {/if}
      </span>
      <span class="count">{y.done}/{y.total}</span>
    </div>
    <div class="months" title={y.mainReward ? `Hauptgewinn: ${y.mainReward}` : ""}>
      {#each y.months as m (m.nr)}
        <span class="m" class:done={m.done} class:now={m.nr === y.current && !m.done} class:missed={!m.done && m.nr < y.current}
          title={`${m.month}: ${m.done ? "erledigt" : m.nr === y.current ? "offen" : m.nr < y.current ? "verpasst" : "kommt noch"}`}
          >{m.month}</span
        >
      {/each}
      <span class="pct">{pct}%</span>
    </div>
    {#if y.quest}
      <QuestCard quest={y.quest} current={true} />
    {/if}
  </section>
{/if}

<style>
  .year {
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
    color: var(--accent-strong);
    font-size: 0.85rem;
  }
  .count {
    margin-left: auto;
    color: var(--muted);
    font-size: 0.78rem;
    font-variant-numeric: tabular-nums;
  }
  .months {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    align-items: center;
  }
  .m {
    font-size: 0.72rem;
    padding: 0.1rem 0.4rem;
    border-radius: 999px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .m.done {
    background: var(--accent);
    color: #fff;
  }
  .m.now {
    outline: 2px solid var(--accent);
    color: var(--text);
  }
  .m.missed {
    color: var(--warn);
    text-decoration: line-through;
  }
  .pct {
    color: var(--muted);
    font-size: 0.75rem;
    margin-left: 0.3rem;
  }
</style>
