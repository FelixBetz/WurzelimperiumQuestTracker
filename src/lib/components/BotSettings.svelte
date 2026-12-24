<script>
  import { live, stock } from '../data.js';
  import { AQUA_SHOP, FIELDS, GROUPS, changed, fromRun, toNote, warnings } from '../note.js';
  import { fmt } from '../format.js';
  import { unsaved } from '../store.js';

  const names = Object.keys(stock.groups ?? {}).sort((a, b) => a.localeCompare(b, 'de'));
  const inGroup = (group) => names.filter((n) => stock.groups[n] === group);

  // Was der letzte Lauf aus der Notiz gelesen hat; ein neuer Lauf lädt die Seite neu (App.svelte)
  const before = live?.settings ? fromRun(live.settings, names) : null;
  let values = $state(before && { ...before });
  let copied = $state('');
  let noteBox = $state();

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
  function setPlant(f, i, name) {
    const list = [...values[f.key]];
    if (name) list[i] = name;
    else list.splice(i, 1);
    set(f.key, list);
  }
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
    So hat der Bot die Notiz beim Lauf am {new Date(live.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} gelesen. Die Seite ändert nichts selbst: Stell alles ein,
    kopiere die Notiz und füge sie im Spiel ein.
  </p>

  <div class="cols">
    <div class="form">
      {#each GROUPS as g (g.title)}
        <section>
          <h3>{g.title}</h3>
          {#each g.fields as f (f.key)}
            {@const off = f.needs && !values[f.needs]}
            <div class="row" class:off class:diff={diff.includes(f.key)}>
              <div class="text">
                <label for="set-{f.key}">{f.label}</label>
                {#if f.help}<small>{f.help}</small>{/if}
                {#each hints.filter((h) => h.key === f.key) as h}<small class="hint">⚠ {h.text}</small>{/each}
              </div>
              <div class="input">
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
                {:else if f.type === 'choice'}
                  <select id="set-{f.key}" value={values[f.key]} onchange={(e) => set(f.key, Number(e.currentTarget.value))}>
                    {#each f.options as [value, text]}<option {value}>{text}</option>{/each}
                  </select>
                {:else}
                  <div class="plants">
                    {#each { length: values[f.key].length + 1 } as _, i}
                      {@const name = values[f.key][i] ?? ''}
                      <div class="plant">
                        <select
                          id={i ? undefined : `set-${f.key}`}
                          aria-label="{f.label} {i + 1}"
                          disabled={off}
                          value={name}
                          onchange={(e) => setPlant(f, i, e.currentTarget.value)}
                        >
                          <option value="">{name ? '✕ entfernen' : '+ Pflanze'}</option>
                          {#if name && !inGroup(f.group).includes(name)}<option value={name}>{name}</option>{/if}
                          {#each inGroup(f.group) as n (n)}
                            <option value={n} disabled={n !== name && values[f.key].includes(n)}>{plantLabel(f, n)}</option>
                          {/each}
                        </select>
                        <button
                          class="up"
                          class:none={!i || !name}
                          disabled={off || !i || !name}
                          title="Eins nach oben"
                          aria-label="{name || 'Pflanze'} eins nach oben"
                          onclick={() => moveUp(f, i)}>↑</button
                        >
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            </div>
          {/each}
        </section>
      {/each}
    </div>

    <aside>
      <h3>Notiz</h3>
      <textarea bind:this={noteBox} readonly rows={note.split('\n').length + 1} aria-label="Erzeugte Notiz" value={note}></textarea>
      <p class="state">
        {#if diff.length}
          Geändert: {FIELDS.filter((f) => diff.includes(f.key)).map((f) => f.label).join(', ')}
        {:else}
          Keine Änderung gegenüber dem letzten Lauf.
        {/if}
      </p>
      <div class="buttons">
        <button class="primary" onclick={copy}>{copied === 'ok' ? '✓ Kopiert' : 'Kopieren'}</button>
        <button disabled={!diff.length} onclick={() => { values = { ...before }; copied = ''; }}>Zurücksetzen</button>
      </div>
      {#if copied === 'select'}<p class="hint">Automatisch kopieren geht hier nicht: Der Text ist markiert, drück Strg+C.</p>{/if}
      <ol>
        <li>Im Spiel die Notiz öffnen und alles markieren (Strg+A).</li>
        <li>Einfügen (Strg+V) und speichern.</li>
        <li>Die Zeilen unter der Trennlinie schreibt der Bot beim nächsten Lauf neu.</li>
      </ol>
      <small>
        Zeilen mit dem Standardwert fehlen, der Bot braucht sie nicht. Eigene Zeilen, die hier nicht vorkommen (z.&nbsp;B.
        <code>stock.min:</code>), musst du selbst behalten.
      </small>
    </aside>
  </div>
{/if}

<style>
  .msg {
    color: var(--muted);
    margin: 0 0 1rem;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 1.1rem;
    align-items: start;
  }
  section,
  aside {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 0.8rem 1rem;
  }
  section + section {
    margin-top: 0.8rem;
  }
  aside {
    position: sticky;
    top: 90px;
  }
  h3 {
    font-size: 1rem;
    margin-bottom: 0.4rem;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.4rem 1rem;
    flex-wrap: wrap;
    padding: 0.45rem 0.5rem;
    margin: 0 -0.5rem;
    border-left: 3px solid transparent;
  }
  .row.diff {
    border-left-color: var(--accent);
    background: var(--accent-soft);
  }
  .row.off {
    opacity: 0.55;
  }
  .text {
    flex: 1 1 200px;
    min-width: 0;
  }
  small {
    display: block;
    color: var(--muted);
    font-size: 0.8rem;
  }
  .hint {
    color: var(--warn);
  }
  .input {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .input input[type='text'] {
    width: 8rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .unit {
    color: var(--muted);
    font-size: 0.85rem;
  }
  select {
    font: inherit;
    color: var(--text);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.3rem 0.45rem;
    max-width: 100%;
  }
  .plants {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
    width: 17.5rem;
    max-width: 100%;
  }
  .plant {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.3rem;
  }
  .up {
    padding: 0.2rem 0.55rem;
  }
  .up.none {
    visibility: hidden;
  }
  .switch {
    appearance: none;
    width: 2.6rem;
    height: 1.45rem;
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
    top: 0.2rem;
    left: 0.2rem;
    width: 1.05rem;
    height: 1.05rem;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.12s;
  }
  .switch:checked {
    background: var(--accent);
  }
  .switch:checked::after {
    transform: translateX(1.15rem);
  }
  .switch:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: 2px;
  }
  textarea {
    width: 100%;
    resize: vertical;
    field-sizing: content; /* so hoch wie der Text, auch bei umgebrochenen Zeilen */
    font: 0.8rem/1.5 ui-monospace, Consolas, monospace;
    color: var(--text);
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.5rem;
  }
  .state {
    font-size: 0.85rem;
    color: var(--muted);
    margin: 0.4rem 0 0.6rem;
  }
  .buttons {
    display: flex;
    gap: 0.5rem;
  }
  ol {
    padding-left: 1.2rem;
    font-size: 0.85rem;
  }
  @media (max-width: 860px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      position: static;
    }
  }
</style>
