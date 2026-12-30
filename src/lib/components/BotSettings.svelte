<script>
  import { live, planGarden, planPond, planSeries, pondSeries, stock } from '../data.js';
  import { FIELDS, GROUPS, changed, fromRun, isOff, toNote, warnings } from '../note.js';
  import { plantTasks, splitPlan } from '../plan.js';
  import { unsaved } from '../store.js';
  import NumberInput from './NumberInput.svelte';
  import PlanList from './PlanList.svelte';

  const names = Object.keys(stock.groups ?? {}).sort((a, b) => a.localeCompare(b, 'de'));
  const inGroup = (group) => names.filter((n) => stock.groups[n] === group);
  const plantable = (group, crops) => inGroup(group).filter((n) => crops?.plants[n] ?? !crops); // was sich pflanzen lässt
  const seriesNames = planSeries.map((s) => s.name);
  const known = [...names, ...seriesNames];
  const needs = Object.fromEntries(planSeries.map((s) => [s.name, Object.keys(s.needs)]));
  const WIDE = GROUPS.filter((g) => g.wide);
  const NARROW = GROUPS.filter((g) => !g.wide);
  const COLUMNS = [NARROW.slice(0, 3), NARROW.slice(3)];

  // Was der letzte Lauf aus der Notiz gelesen hat; ein neuer Lauf lädt die Seite neu (App.svelte)
  const before = live?.settings ? fromRun(live.settings, known) : null;
  const sorted = (entries) => Object.values(splitPlan(entries, seriesNames)).flat();
  const start = before && { ...before, plants: sorted(before.plants), aquaPlants: sorted(before.aquaPlants) };
  let values = $state(start);
  let copied = $state('');
  let noteBox = $state();
  let help = $state(''); // die Zeile, deren Erklärung offen ist

  let diff = $derived(values ? changed(before, values) : []);
  let note = $derived(values ? toNote(values) : '');
  let hints = $derived(values ? warnings(values, { money: live?.money, known, series: seriesNames, beePlants: live?.beePlants, needs }) : []);

  // Solange etwas geändert ist, lädt sich die Seite nach einem Lauf nicht neu (App.svelte)
  $effect(() => {
    unsaved.set(diff.length > 0);
    return () => unsaved.set(false);
  });

  function set(key, value) {
    values = { ...values, [key]: value };
    copied = '';
  }
  const tasksFor = (type, plants) => plantTasks(live?.seasonPass?.tasks, type, plants, Date.now());
  // Was PlanList über den Ort eines Anbauplans braucht
  let places = $derived({
    plants: {
      series: planSeries,
      garden: planGarden && { ...planGarden, limit: values?.gardenBuyLimit ?? 0 },
      plants: plantable('garden', live?.crops),
      tasks: tasksFor('plant', plantable('garden', live?.crops)),
      example: 'bonsai 70, 34 zwiebel',
      text: (name) => plantText(name, live?.crops),
    },
    aquaPlants: {
      series: pondSeries,
      garden: planPond && { ...planPond, limit: values?.aquaBuyLimit ?? 0 },
      plants: plantable('water', live?.aqua),
      tasks: tasksFor('waterplant', plantable('water', live?.aqua)),
      grown: 'Wasserpflanzen',
      example: 'mine 5, 20 rohrkolben',
      text: (name) => plantText(name, live?.aqua, ['Wasser, ', 'Rand, ']),
    },
  });
  function plantText(name, crops, parts = ['']) {
    const [, , , part, price] = crops?.plants[name] ?? [];
    if (part == null) return name;
    return `${name} (${parts[part]}${price == null ? 'nicht im Shop' : `${price.toLocaleString('de-DE')} wT`})`;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(note);
      copied = 'ok';
    } catch {
      noteBox?.select(); // ohne Zugriff auf die Zwischenablage: markiert, Strg+C genügt
      copied = 'select';
    }
  }
</script>

{#snippet row(f)}
  {@const off = isOff(f, values)}
  <div class="row" class:off class:diff={diff.includes(f.key)}>
    <div class="text">
      <label for="set-{f.key}">{f.label}</label>
      {#if f.help}
        <button
          class="help"
          title={f.help}
          aria-label="Erklärung zu {f.label}"
          aria-expanded={help === f.key}
          onclick={() => (help = help === f.key ? '' : f.key)}>?</button
        >
      {/if}
    </div>
    {#if f.type === 'bool'}
      <input
        id="set-{f.key}"
        class="switch"
        type="checkbox"
        role="switch"
        checked={values[f.key]}
        onchange={(e) => set(f.key, e.currentTarget.checked)}
      />
    {:else if f.type === 'num'}
      <span class="num">
        <NumberInput
          id="set-{f.key}"
          disabled={off}
          placeholder={f.def == null ? 'aus' : ''}
          value={values[f.key]}
          onvalue={(v) => set(f.key, v)}
        />
        {#if f.unit}<span class="unit">{f.unit}</span>{/if}
      </span>
    {:else}
      <select id="set-{f.key}" value={values[f.key]} onchange={(e) => set(f.key, Number(e.currentTarget.value))}>
        {#each f.options as [value, text]}<option {value}>{text}</option>{/each}
      </select>
    {/if}
    {#if help === f.key}<small>{f.help}</small>{/if}
    {#each hints.filter((h) => h.key === f.key) as h}<small class="hint">⚠ {h.text}</small>{/each}
  </div>
{/snippet}

{#if !values}
  <p class="msg">
    {live ? 'Der Bot hat seine Einstellungen noch nicht gemeldet; nach dem nächsten Lauf stehen sie hier.' : 'Der Bot-Server ist nicht erreichbar.'}
    Ohne sie erzeugt die Seite keine Notiz, damit sie nichts überschreibt.
  </p>
{:else}
  <p class="msg">
    Stand vom Lauf am {new Date(live.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}. Hier ändern, die Notiz kopieren
    und im Spiel einfügen.
  </p>

  <div class="cols">
    <div class="form">
      {#each WIDE as g (g.title)}
        {@const plan = g.fields.find((f) => f.type === 'plan')}
        {@const off = isOff(plan, values)}
        <section class="wide" class:diff={diff.includes(plan.key)}>
          <h3>{g.title}</h3>
          {#if g.fields.length > 1}
            <div class="rows">
              {#each g.fields.filter((f) => f !== plan) as f (f.key)}{@render row(f)}{/each}
            </div>
          {/if}
          <div class:off inert={off}>
            <small>{plan.help}</small>
            <PlanList id="set-{plan.key}" entries={values[plan.key]} {...places[plan.key]} onchange={(list) => set(plan.key, list)} />
          </div>
          {#each hints.filter((h) => h.key === plan.key) as h}<small class="hint">⚠ {h.text}</small>{/each}
        </section>
      {/each}
      {#each COLUMNS as groups}
        <div>
          {#each groups as g (g.title)}
            <section>
              {#if g.fields.length > 1}<h3>{g.title}</h3>{/if}
              {#each g.fields as f (f.key)}{@render row(f)}{/each}
            </section>
          {/each}
        </div>
      {/each}
    </div>

    <aside>
      <div class="head">
        <h3>Notiz</h3>
        {#if diff.length}<button onclick={() => { values = start; copied = ''; }}>Zurücksetzen</button>{/if}
        <button class="primary" onclick={copy}>{copied === 'ok' ? '✓ Kopiert' : 'Kopieren'}</button>
      </div>
      <textarea bind:this={noteBox} readonly rows={note.split('\n').length + 1} aria-label="Erzeugte Notiz" value={note}></textarea>
      {#if copied === 'select'}<small class="hint">Automatisch kopieren geht hier nicht: Der Text ist markiert, drück Strg+C.</small>{/if}
      <p class="state">
        {#if diff.length}
          Geändert: {FIELDS.filter((f) => diff.includes(f.key)).map((f) => f.label).join(', ')}
        {:else}
          Keine Änderung gegenüber dem letzten Lauf.
        {/if}
      </p>
      <small>
        Im Spiel die Notiz öffnen, alles ersetzen (Strg+A, Strg+V) und speichern. Eigene Zeilen, die hier nicht vorkommen (z.&nbsp;B.
        <code>stock.min:</code>), musst du selbst behalten. Zeilen mit dem Standardwert fehlen mit Absicht.
      </small>
    </aside>
  </div>
{/if}

<style>
  .msg {
    color: var(--muted);
    font-size: 0.85rem;
    margin: -0.5rem 0 0.7rem;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 17.5rem;
    gap: 0.7rem;
    align-items: start;
  }
  .form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: 0.7rem;
    align-items: start;
  }
  .form > div {
    display: grid;
    gap: 0.7rem;
  }
  section,
  aside {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 0.5rem 0.75rem;
    min-width: 0;
  }
  aside {
    position: sticky;
    top: 195px; /* unter der Kopfzeile, auch wenn sie drei Zeilen hat */
  }
  h3 {
    font-size: 0.95rem;
    margin: 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .wide.diff {
    box-shadow: inset 3px 0 var(--accent), var(--shadow);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.15rem 0.6rem;
    flex-wrap: wrap;
    min-height: 2rem;
    padding: 0.12rem 0.4rem;
    margin: 0 -0.4rem;
    border-left: 3px solid transparent;
    font-size: 0.9rem;
  }
  .row.diff {
    border-left-color: var(--accent);
    background: var(--accent-soft);
  }
  .off {
    opacity: 0.55;
  }
  .rows {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: 0 1.6rem;
    margin-bottom: 0.2rem;
  }
  .text {
    flex: 1 1 0;
    min-width: 0;
  }
  .help {
    width: 1.15rem;
    height: 1.15rem;
    margin-left: 0.2rem;
    padding: 0;
    border-radius: 50%;
    color: var(--muted);
    font-size: 0.7rem;
    line-height: 1;
    vertical-align: 0.1em;
  }
  .help[aria-expanded='true'] {
    color: var(--accent-strong);
    border-color: var(--accent);
  }
  small {
    display: block;
    flex-basis: 100%;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .hint {
    color: var(--warn);
  }
  .num {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  .unit {
    color: var(--muted);
    font-size: 0.8rem;
  }
  select {
    font: inherit;
    color: var(--text);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.15rem 0.35rem;
    max-width: 100%;
  }
  .switch {
    appearance: none;
    flex: none;
    width: 2.2rem;
    height: 1.25rem;
    margin: 0;
    border-radius: 999px;
    background: var(--border);
    position: relative;
    cursor: pointer;
    transition: background 0.12s;
  }
  .switch::after {
    content: '';
    position: absolute;
    top: 0.175rem;
    left: 0.175rem;
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.12s;
  }
  .switch:checked {
    background: var(--accent);
  }
  .switch:checked::after {
    transform: translateX(0.95rem);
  }
  .switch:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: 2px;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
  }
  .head h3 {
    margin-right: auto;
  }
  .head button {
    padding: 0.2rem 0.6rem;
    font-size: 0.85rem;
  }
  textarea {
    width: 100%;
    resize: vertical;
    field-sizing: content; /* so hoch wie der Text, auch bei umgebrochenen Zeilen */
    font: 0.75rem/1.45 ui-monospace, Consolas, monospace;
    color: var(--text);
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.4rem;
  }
  .state {
    font-size: 0.82rem;
    color: var(--muted);
    margin: 0.2rem 0 0.4rem;
  }
  @media (max-width: 1000px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      position: static;
    }
  }
  @media (pointer: coarse) {
    /* mit dem Finger: größere Ziele */
    .row {
      min-height: 2.5rem;
    }
    .help {
      width: 1.6rem;
      height: 1.6rem;
    }
  }
</style>
