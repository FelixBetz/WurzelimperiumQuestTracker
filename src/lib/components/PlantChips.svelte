<script>
  // Pflanzen in ihrer Reihenfolge, die erste zuerst: entfernen, nach vorn schieben, weitere suchen
  import PlantPicker from './PlantPicker.svelte';

  let { id, label, values, names, text = (name) => name, disabled = false, onchange } = $props(); // names: zur Auswahl

  function moveUp(i) {
    const list = [...values];
    [list[i - 1], list[i]] = [list[i], list[i - 1]];
    onchange(list);
  }
</script>

<div class="plants">
  {#each values as name, i}
    <span class="plant" title={text(name)}>
      {#if i}
        <button class="move" {disabled} title="Eins nach vorn" aria-label="{name} eins nach vorn" onclick={() => moveUp(i)}>‹</button>
      {/if}
      <span>{name}</span>
      <button {disabled} title="Entfernen" aria-label="{name} entfernen" onclick={() => onchange(values.filter((_, k) => k !== i))}>✕</button>
    </span>
  {/each}
  <PlantPicker
    {id}
    label="{label}: suchen und hinzufügen"
    names={names.filter((n) => !values.includes(n))}
    {text}
    {disabled}
    onpick={(name) => onchange([...values, name])}
  />
</div>

<style>
  .plants {
    position: relative; /* daran hängt die Liste der Suche */
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    padding-bottom: 0.2rem;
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
  button {
    border: 0;
    background: none;
    color: var(--muted);
    padding: 0.15rem 0.35rem;
    line-height: 1.3;
  }
  .move {
    font-size: 1.2rem;
    line-height: 0.9;
  }
  button:hover:enabled {
    color: var(--accent-strong);
  }
  @media (pointer: coarse) {
    button {
      padding: 0.35rem 0.6rem;
    }
  }
</style>
