<script>
  // Suchfeld mit Vorschlägen: tippen, mit den Pfeiltasten oder der Maus wählen; danach ist es bereit für die nächste
  import { findPlants } from '../note.js';

  // find(Eingabe) liefert die Vorschläge (Namen oder Objekte), text(Vorschlag, Eingabe) ihre Beschriftung. Gibt onpick(Vorschlag, Eingabe) einen
  // Text zurück, bleibt er im Feld stehen: Da fehlt noch etwas.
  let {
    id,
    label,
    names = [],
    find = (query) => findPlants(names, query),
    text = (name) => name,
    placeholder = '+ Pflanze suchen',
    disabled = false,
    onpick,
  } = $props();

  let query = $state('');
  let open = $state(false);
  let active = $state(-1); // der markierte Vorschlag, Enter nimmt ihn; ohne Eingabe erst nach einer Pfeiltaste
  let list = $state();
  let hits = $derived(find(query));

  function show() {
    open = true;
    active = query.trim() ? 0 : -1;
  }
  // Ragt die Liste unten aus dem Fenster, rückt die Seite nach
  $effect(() => list?.scrollIntoView({ block: 'nearest' }));
  function close() {
    open = false;
    query = '';
  }
  function pick(name) {
    const left = onpick(name, query);
    if (left == null) return close();
    query = left;
    active = 0;
  }
  function mark(i) {
    active = Math.max(0, Math.min(i, hits.length - 1));
    list?.children[active]?.scrollIntoView({ block: 'nearest' });
  }
  function onkeydown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (open) mark(active + (e.key === 'ArrowDown' ? 1 : -1));
      else show();
    } else if (e.key === 'Enter' && open) {
      if (hits[active]) pick(hits[active]);
    } else if (e.key === 'Escape' && open) close();
    else return;
    e.preventDefault();
  }
</script>

<div class="picker">
  <input
    {id}
    type="text"
    role="combobox"
    {placeholder}
    autocomplete="off"
    spellcheck="false"
    aria-label={label}
    aria-autocomplete="list"
    aria-expanded={open}
    aria-controls="{id}-list"
    aria-activedescendant={open && hits[active] ? `${id}-${active}` : undefined}
    {disabled}
    bind:value={query}
    oninput={show}
    onclick={() => open || show()}
    onblur={close}
    {onkeydown}
  />
  {#if open}
    <!-- mousedown: ein Klick in die Liste nimmt dem Suchfeld nicht den Fokus (sonst wäre sie vor dem Klick zu) -->
    <ul id="{id}-list" role="listbox" aria-label={label} bind:this={list} onmousedown={(e) => e.preventDefault()}>
      {#each hits as name, i (name)}
        <!-- svelte-ignore a11y_click_events_have_key_events (die Tasten behandelt das Suchfeld) -->
        <li id="{id}-{i}" role="option" aria-selected={i === active} onclick={() => pick(name)}>{text(name, query)}</li>
      {:else}
        <li class="none" role="option" aria-selected="false" aria-disabled="true">Nichts gefunden</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .picker {
    flex: 1 1 9rem;
    max-width: var(--picker-width, 14rem);
  }
  input {
    width: 100%;
    padding: 0.15rem 0.45rem;
  }
  ul {
    /* so breit wie das Element darum mit position: relative, sonst ragt sie am Handy aus dem Bild */
    position: absolute;
    z-index: 5; /* über den Karten darunter, unter der Kopfzeile */
    top: 100%;
    left: 0;
    right: 0;
    max-height: 13rem;
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-margin-bottom: 0.5rem;
    margin: 0;
    padding: 0.2rem;
    list-style: none;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 7px;
    box-shadow: var(--shadow);
  }
  li {
    padding: 0.2rem 0.45rem;
    border-radius: 5px;
    cursor: pointer;
  }
  li:hover {
    background: var(--panel-2);
  }
  li[aria-selected='true'] {
    background: var(--accent-soft);
    color: var(--accent-strong);
  }
  .none {
    color: var(--muted);
    cursor: default;
  }
  @media (pointer: coarse) {
    input {
      padding: 0.35rem 0.5rem;
    }
    li {
      padding: 0.5rem 0.6rem;
    }
  }
</style>
