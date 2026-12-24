<script>
  import { live, stock } from '../data.js';
  import { AQUA_SHOP, FIELDS, GROUPS, changed, fromRun, toNote, warnings } from '../note.js';
  import { fmt } from '../format.js';
  import { unsaved } from '../store.js';

  const names = Object.keys(stock.groups ?? {}).sort((a, b) => a.localeCompare(b, 'de'));
  const inGroup = (group) => names.filter((n) => stock.groups[n] === group);
  const COLUMNS = [GROUPS.slice(0, 3), GROUPS.slice(3)];

  // Was der letzte Lauf aus der Notiz gelesen hat; ein neuer Lauf lädt die Seite neu (App.svelte)
  const before = live?.settings ? fromRun(live.settings, names) : null;
  let values = $state(before && { ...before });
  let copied = $state('');
  let noteBox = $state();
  let help = $state(''); // die Zeile, deren Erklärung offen ist

  let diff = $derived(values ? changed(before, values) : []);
  let note = $derived(values ? toNote(values) : '');
  let hints = $derived(values ? warnings(values, { money: live?.money, known: names }) : []);

  // Solange etwas geändert ist, lädt sich die Seite nach einem Lauf nicht neu (App.svelte)
  $effect(() => {
    unsaved.set(diff.length > 0);
    return () => unsaved.set(false);
  });

  function set(key, value) {
    values = { ...values, [key]: value };
    copied = '';
  }
  function addPlant(f, select) {
    set(f.key, [...values[f.key], select.value]);
    select.value = '';
  }
  const removePlant = (f, i) => set(f.key, values[f.key].filter((_, k) => k !== i));
  function moveUp(f, i) {
    const list = [...values[f.key]];
    [list[i - 1], list[i]] = [list[i], list[i - 1]];
    set(f.key, list);
  }
  const numText = (value) => (value == null ? '' : fmt(value));
  function setNumber(f, input) {
    // Die Punkte wandern beim Tippen: die Schreibmarke bleibt hinter derselben Ziffer
    const after = input.value.slice(input.selectionEnd).replace(/\D/g, '').length;
    const digits = input.value.replace(/\D/g, '').slice(0, 9);
    const value = digits ? Number(digits) : null;
    set(f.key, value);
    input.value = numText(value);
    let pos = input.value.length;
    for (let left = after; left > 0 && pos > 0; pos--) if (/\d/.test(input.value[pos - 1])) left--;
    input.setSelectionRange(pos, pos);
  }
  function plantLabel(f, name) {
    if (f.group !== 'water') return name;
    return AQUA_SHOP[name] ? `${name} (${fmt(AQUA_SHOP[name])} wT)` : `${name} (nicht im Shop)`;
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
      {#each COLUMNS as groups}
        <div>
          {#each groups as g (g.title)}
            <section>
              {#if g.fields.length > 1}<h3>{g.title}</h3>{/if}
              {#each g.fields as f (f.key)}
                {@const off = f.needs && !values[f.needs]}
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
                      <input
                        id="set-{f.key}"
                        type="text"
                        inputmode="numeric"
                        disabled={off}
                        placeholder={f.def == null ? 'aus' : ''}
                        value={numText(values[f.key])}
                        oninput={(e) => setNumber(f, e.currentTarget)}
                      />
                      {#if f.unit}<span class="unit">{f.unit}</span>{/if}
                    </span>
                  {:else if f.type === 'choice'}
                    <select id="set-{f.key}" value={values[f.key]} onchange={(e) => set(f.key, Number(e.currentTarget.value))}>
                      {#each f.options as [value, text]}<option {value}>{text}</option>{/each}
                    </select>
                  {:else}
                    <div class="plants">
                      {#each values[f.key] as name, i}
                        <span class="plant" title={plantLabel(f, name)}>
                          {#if i}
                            <button class="move" disabled={off} title="Eins nach vorn" aria-label="{name} eins nach vorn" onclick={() => moveUp(f, i)}>‹</button>
                          {/if}
                          <span>{name}</span>
                          <button disabled={off} title="Entfernen" aria-label="{name} entfernen" onclick={() => removePlant(f, i)}>✕</button>
                        </span>
                      {/each}
                      <select id="set-{f.key}" aria-label="{f.label}: hinzufügen" disabled={off} value="" onchange={(e) => addPlant(f, e.currentTarget)}>
                        <option value="">+ Pflanze</option>
                        {#each inGroup(f.group).filter((n) => !values[f.key].includes(n)) as n (n)}
                          <option value={n}>{plantLabel(f, n)}</option>
                        {/each}
                      </select>
                    </div>
                  {/if}
                  {#if help === f.key}<small>{f.help}</small>{/if}
                  {#each hints.filter((h) => h.key === f.key) as h}<small class="hint">⚠ {h.text}</small>{/each}
                </div>
              {/each}
            </section>
          {/each}
        </div>
      {/each}
    </div>

    <aside>
      <div class="head">
        <h3>Notiz</h3>
        {#if diff.length}<button onclick={() => { values = { ...before }; copied = ''; }}>Zurücksetzen</button>{/if}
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
  .row.off {
    opacity: 0.55;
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
  .num input {
    width: 6.6rem;
    padding: 0.15rem 0.45rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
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
  .plants {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    padding-bottom: 0.2rem;
  }
  .plants select {
    width: 6.3rem;
  }
  .plant {
    display: inline-flex;
    align-items: center;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0 0.1rem;
  }
  .plant > span {
    padding: 0 0.2rem 0 0.35rem;
  }
  .plant button {
    border: 0;
    background: none;
    color: var(--muted);
    padding: 0.15rem 0.35rem;
    line-height: 1.3;
  }
  .plant .move {
    font-size: 1.2rem;
    line-height: 0.9;
  }
  .plant button:hover:enabled {
    color: var(--accent-strong);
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
    .plant button {
      padding: 0.35rem 0.6rem;
    }
    .plants select {
      padding: 0.35rem;
    }
  }
</style>
