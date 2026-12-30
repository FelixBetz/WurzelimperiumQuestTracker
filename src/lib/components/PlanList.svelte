<script>
  // Ein Anbauplan (Gärten oder Wassergarten): offene Quests zum Anklicken, die Aufträge (Questreihen, Pflanzen mit Menge) in ihrer Reihenfolge mit
  // Vorschau (plan.js) und die Pflanzen für die übrigen Felder
  import { tick } from 'svelte';
  import { fmt, fmtWhen } from '../format.js';
  import { findOrder } from '../note.js';
  import { addOrder, emptyFields, formatEntry, limitToPlant, moveTo, plantFirst, planRows, questOffers, splitPlan } from '../plan.js';
  import NumberInput from './NumberInput.svelte';
  import PlantChips from './PlantChips.svelte';
  import PlantPicker from './PlantPicker.svelte';

  // entries: wie in der Notiz ("Bonsai bis 68"); plants: zur Auswahl; series, garden: siehe plan.js; grown: wie die Pflanzen
  // von hier heißen; example: für das Eingabefeld; text: Beschriftung einer Pflanze; tasks: siehe plantTasks in plan.js
  let { id, entries, plants, series, garden, tasks = [], grown = 'Pflanzen aus den Gärten', example, text, onchange } = $props();

  const now = Date.now();
  const PARTS = ['im Wasser', 'am Rand'];
  // Reihen, die nie Pflanzen von hier brauchen, stehen nicht zur Auswahl
  let questNr = $derived(new Map(series.filter((s) => s.nr != null && (!garden || s.next || Object.keys(s.needs).length)).map((s) => [s.name, s.nr])));
  let offers = $derived(questOffers(series, garden, now));
  // Mengen gehen nur mit Pflanzen, die mehr bringen als eine
  let orderNames = $derived([...questNr.keys(), ...plants.filter((n) => (garden?.plants[n]?.[1] ?? 2) > 1)]);

  let plan = $derived(splitPlan(entries, series.map((s) => s.name)));
  let rows = $derived(planRows([...plan.orders, ...plan.rest], { series, garden, now }).slice(0, plan.orders.length));
  let empty = $derived(plan.rest.length && garden?.fields.length > 1 ? emptyFields(entries, { series, garden, now }) : []);
  let clickable = $derived(offers.filter((o) => !rows.some((r) => r.name === o.name)));
  let openTasks = $derived(
    tasks.filter((t) => garden?.plants[t.name] && orderNames.includes(t.name) && !rows.some((r) => r.name === t.name && r.toPlant >= t.count)),
  );

  const setOrders = (orders) => onchange([...orders, ...plan.rest]);
  const add = (name, limit = null) => setOrders(addOrder(plan.orders, { name, limit }));
  const plantNow = (name, count) => setOrders(plantFirst(plan.orders, { name, limit: limitToPlant(name, count, garden) }));
  const setLimit = (i, limit) => setOrders(plan.orders.with(i, formatEntry({ name: rows[i].name, limit })));
  const remove = (i) => setOrders(plan.orders.toSpliced(i, 1));
  const move = (from, gap) => setOrders(moveTo(plan.orders, from, gap));

  // Tippen: "bonsai 70", "34 zwiebel" (so viele anpflanzen), "basilikum bis 12000". Vorschläge: { name, limit, count (nur
  // beim Anpflanzen) }; "zwiebel 34" bietet beides an, vorn steht, was mit dem Regal von jetzt etwas bewirkt.
  const inStock = (name) => garden?.stock[name] ?? 0;
  function choices(query) {
    const { hits, limit, count } = findOrder(orderNames, query);
    return hits.flatMap((name) => {
      const until = count != null && limit == null ? [] : [{ name, limit }];
      if (count == null || questNr.has(name) || !garden?.plants[name]) return until;
      const plant = { name, count, limit: limitToPlant(name, count, garden) };
      return limit > inStock(name) ? [...until, plant] : [plant, ...until];
    });
  }
  // Ein Text als Antwort bleibt im Feld stehen: Da fehlt noch etwas.
  const isPast = (name, limit) => limit != null && limit < questNr.get(name);
  function typed({ name, limit, count }, query) {
    if (count) return void plantNow(name, count);
    if (isPast(name, limit)) return query;
    if (!questNr.has(name) && limit == null) return `${name} `;
    add(name, limit);
  }
  function typedText({ name, limit, count }) {
    if (count) return `${fmt(count)} ${name} anpflanzen (jetzt ${fmt(inStock(name))} im Regal, dann ${fmt(limit)})`;
    if (!questNr.has(name)) return limit == null ? `${name}: wie viele? Zahl dahinter` : `${name} bis ${fmt(limit)} im Regal`;
    if (isPast(name, limit)) return `📜 ${name} ist schon bei Quest ${questNr.get(name)}`;
    return `📜 ${name} ${limit == null ? `endlos, ab Quest ${questNr.get(name)}` : `bis Quest ${limit}`}`;
  }

  // Ziehen am Griff: gap = die Lücke, in die der Auftrag fällt (0 = ganz oben)
  let drag = $state(null); // { from, gap }
  let list = $state();
  let gap = $derived(drag && drag.gap !== drag.from && drag.gap !== drag.from + 1 ? drag.gap : null);
  function dragStart(e, i) {
    drag = { from: i, gap: i };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', rows[i].name);
    e.dataTransfer.setDragImage(e.currentTarget.closest('li'), 12, 12);
  }
  function dragOver(e, i) {
    if (!drag) return;
    e.preventDefault();
    const { top, height } = e.currentTarget.getBoundingClientRect();
    drag.gap = i + (e.clientY > top + height / 2 ? 1 : 0);
  }
  function drop(e) {
    if (!drag) return;
    e.preventDefault();
    move(drag.from, drag.gap);
    drag = null;
  }
  async function gripKey(e, i) {
    const to = i + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] ?? 0);
    if (to === i) return;
    e.preventDefault();
    if (to < 0 || to >= rows.length) return;
    move(i, to > i ? to + 1 : to);
    await tick();
    list.children[to].querySelector('.grip').focus();
  }

  const amounts = (needs) => Object.entries(needs ?? {}).map(([name, n]) => `${fmt(n)} ${name}`).join(', ');
  const STUCK = { level: 'noch nicht freigeschaltet', gain: 'lässt sich nicht vermehren', seeds: 'kein Saatgut' };
  function stuck({ name, why }) {
    const [, , , part, price] = garden.plants[name] ?? [];
    return STUCK[why] + (why === 'seeds' && part != null ? (price == null ? ', nicht im Shop' : garden.limit > 0 ? ', kostet mehr als das Kauflimit' : ', Kauflimit ist 0') : '');
  }
  function effort(o) {
    if (o.state === 'ready') return 'liegt im Regal';
    if (!garden) return '';
    if (o.at == null) return o.stuck?.length ? STUCK[o.stuck[0].why] : 'über 4 Monate';
    const days = Math.round((o.at - now) / 86400_000);
    return days < 1 ? 'unter 1 Tag' : days === 1 ? '1 Tag' : `${days} Tage`;
  }
  // In den nächsten zwei Tagen mit Uhrzeit, danach reicht der Tag
  const when = (at) =>
    at - now < 48 * 3600_000 ? fmtWhen(at, now) : `am ${new Date(at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })}`;
  function forecast(r) {
    if (r.stuck?.length) return r.stuck.map((s) => `${s.name}: ${stuck(s)}`).join(', ');
    return r.at == null ? 'dauert über 4 Monate' : `fertig etwa ${when(r.at)}`;
  }
  function handIn(r) {
    const others = amounts(r.others);
    if (others) return `Pflanzen liegen im Regal, dazu braucht sie noch ${others}`;
    return `alles im Regal, abgeben kannst du sie ${r.until ? `ab ${fmtWhen(r.until, now)}` : 'jetzt'}`;
  }
  function planting(r) {
    if (r.toPlant == null) return '';
    return r.toPlant ? `, noch ${fmt(r.toPlant)} anpflanzen` : ', genug gepflanzt';
  }
  function info(r) {
    const quest = r.kind === 'series' && r.nr != null ? `Quest ${r.nr}: ` : '';
    switch (r.state) {
      case 'unknown':
        return 'Keine Questreihe und keine Pflanze, die du schon anbauen kannst';
      case 'done':
        return r.nr == null ? 'Reihe ist fertig, wird übersprungen' : `Schon bei Quest ${r.nr}, wird übersprungen`;
      case 'later':
        return 'Steht schon weiter oben';
      case 'none':
        return `${quest}braucht keine ${grown}, ${r.next ? `erst wieder Quest ${r.next.nr} (${amounts(r.next.needs)})` : 'auch später nicht'}`;
      case 'ready':
        return r.kind === 'series' ? `${quest}${handIn(r)}` : 'So viele liegen schon im Regal';
      case 'blocked':
        return `${quest}fehlen ${amounts(r.missing)} · kommt in den nächsten 4 Monaten nicht dran`;
      default:
        return r.missing ? `${quest}fehlen ${amounts(r.missing)}${planting(r)} · ${forecast(r)}` : quest.replace(': ', '');
    }
  }
</script>

{#if openTasks.length}
  <div class="offers">
    <small>Saisonale Reise, ein Klick setzt die Aufgabe nach oben in den Plan.</small>
    {#each openTasks as t}
      <button title="{fmt(t.points)} Punkte" onclick={() => plantNow(t.name, t.count)}>+ {fmt(t.count)} {t.name} anpflanzen <span>bis {fmtWhen(t.endsAt, now)}</span></button>
    {/each}
  </div>
{/if}
{#if clickable.length}
  <div class="offers">
    <small>Offene Quests, ein Klick nimmt sie in den Plan. Dahinter: Dauer, wenn nur sie angebaut wird.</small>
    {#each clickable as o (o.name)}
      <!-- detail: Beim Doppelklick liegt schon der nächste Knopf unter der Maus -->
      <button title={amounts(o.missing)} onclick={(e) => e.detail < 2 && add(o.name)}>+ {o.name} {o.nr} <span>{effort(o)}</span></button>
    {/each}
  </div>
{/if}
<div class="typed">
  <PlantPicker
    {id}
    label="Auftrag tippen: Questreihe oder Pflanze mit Menge"
    placeholder="{clickable.length ? 'oder tippen' : 'Tippen'}: {example}"
    find={choices}
    text={typedText}
    onpick={typed}
  />
</div>

<ol bind:this={list} ondrop={drop} class:dragging={drag}>
  {#each rows as r, i}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Ablage beim Ziehen; mit den Tasten geht es am Griff) -->
    <li
      class:skipped={['done', 'later', 'blocked', 'none'].includes(r.state)}
      class:above={gap === i}
      class:below={gap === rows.length && i === rows.length - 1}
      ondragover={(e) => dragOver(e, i)}
    >
      <!-- kein <button>: Den lässt Firefox nicht ziehen -->
      <span
        class="grip"
        role="button"
        tabindex="0"
        draggable="true"
        title="Ziehen oder Pfeiltasten"
        aria-label="{r.name}, Platz {i + 1}: mit den Pfeiltasten verschieben"
        ondragstart={(e) => dragStart(e, i)}
        ondragend={() => (drag = null)}
        onkeydown={(e) => gripKey(e, i)}>⋮⋮</span
      >
      <span class="rank">{i + 1}</span>
      <span class="name">{r.name}</span>
      {#if r.kind === 'series'}
        <button
          class="mode"
          disabled={r.nr == null}
          title="Umschalten: endlos (alle Quests der Reihe) oder nur die offene. Bis zu einer anderen: oben z. B. „{r.name.toLowerCase()} {(r.nr ?? 1) + 3}“ tippen"
          onclick={() => setLimit(i, r.limit == null ? r.nr : null)}
          >{r.limit == null ? 'endlos' : r.limit === r.nr ? `nur Quest ${r.nr}` : `bis Quest ${r.limit}`}</button
        >
      {:else}
        <label class="limit">
          bis <NumberInput value={r.limit} aria-label="{r.name}: bis so viele im Regal liegen" onvalue={(v) => setLimit(i, v ?? 0)} />
        </label>
      {/if}
      <span class="buttons">
        <button class="arrow" disabled={i === 0} aria-label="{r.name} nach oben" onclick={() => move(i, i - 1)}>▲</button>
        <button class="arrow" disabled={i === rows.length - 1} aria-label="{r.name} nach unten" onclick={() => move(i, i + 2)}>▼</button>
        <button title="Entfernen" aria-label="{r.name} entfernen" onclick={() => remove(i)}>✕</button>
      </span>
      <small class:warn={r.state === 'unknown' || r.stuck?.length}>{info(r)}</small>
    </li>
  {:else}
    <li class="empty">Noch kein Auftrag: Alle Felder bekommen die Pflanzen darunter.</li>
  {/each}
</ol>

<div class="rest">
  <span title="Die nächste kommt dran, wenn das Regal von der davor leer ist">Übrige Felder füllen mit</span>
  <PlantChips
    id="{id}-rest"
    label="Pflanzen für die übrigen Felder"
    values={plan.rest}
    names={plants}
    {text}
    onchange={(rest) => onchange([...plan.orders, ...rest])}
  />
</div>
{#each empty as n, part}
  {#if n > 0}
    <small class="warn empty-fields">
      ⚠ {n === 1 ? '1 Feld' : `${n} Felder`} {PARTS[part]} {n === 1 ? 'bleibt' : 'bleiben'} leer: Von den Pflanzen dafür liegt zu wenig im
      Regal, und mehr kaufen kann der Bot nicht.
    </small>
  {/if}
{/each}

<style>
  .offers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin: 0.4rem 0 0.45rem;
  }
  .offers small {
    flex-basis: 100%;
  }
  .offers button {
    padding: 0.2rem 0.6rem;
    font-size: 0.85rem;
  }
  .offers button span {
    color: var(--muted);
    margin-left: 0.25rem;
  }
  .typed {
    position: relative; /* daran hängt die Liste der Suche */
    margin-top: 0.4rem;
    --picker-width: 22rem;
  }
  ol {
    list-style: none;
    margin: 0.4rem 0;
    padding: 0;
  }
  li {
    display: grid;
    grid-template-columns: auto 1.2rem minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 0 0.5rem;
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--border);
    font-size: 0.9rem;
  }
  .above {
    box-shadow: 0 -2px var(--accent);
  }
  .below {
    box-shadow: 0 2px var(--accent);
  }
  .empty {
    display: block;
    color: var(--muted);
  }
  .grip {
    padding: 0.1rem 0.3rem;
    color: var(--muted);
    cursor: grab;
    user-select: none;
    letter-spacing: -0.15em;
  }
  .grip:hover,
  .grip:focus-visible {
    color: var(--accent-strong);
  }
  .rank {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .skipped .name {
    font-weight: 400;
    color: var(--muted);
  }
  .mode {
    padding: 0.1rem 0.5rem;
    font-size: 0.8rem;
  }
  .limit {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--muted);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .limit :global(input) {
    width: 5.2rem;
  }
  .buttons {
    display: flex;
  }
  .buttons button {
    border: 0;
    background: none;
    color: var(--muted);
    padding: 0.2rem 0.4rem;
    line-height: 1.2;
  }
  .buttons button:hover:enabled {
    color: var(--accent-strong);
  }
  .arrow {
    display: none; /* mit der Maus zieht man am Griff */
  }
  small {
    grid-column: 3 / -1;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .warn {
    color: var(--warn);
  }
  .empty-fields {
    display: block;
    margin-top: 0.2rem;
  }
  .rest {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: 0.3rem 0.6rem;
    font-size: 0.9rem;
  }
  .rest > span {
    padding-top: 0.2rem;
  }
  @media (max-width: 480px) {
    .rest {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (pointer: coarse) {
    /* mit dem Finger: Pfeile statt Ziehen, größere Ziele */
    li {
      grid-template-columns: 1.2rem minmax(0, 1fr) auto auto;
    }
    small {
      grid-column: 2 / -1;
    }
    .grip {
      display: none;
    }
    .arrow {
      display: block;
    }
    .buttons button {
      padding: 0.45rem 0.5rem;
    }
    .offers button,
    .mode {
      padding: 0.35rem 0.6rem;
    }
  }
</style>
