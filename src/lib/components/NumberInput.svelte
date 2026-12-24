<script>
  // Zahlenfeld mit Tausenderpunkten; leer = null
  import { fmt } from '../format.js';

  let { value, onvalue, ...rest } = $props();

  const text = (v) => (v == null ? '' : fmt(v));
  function oninput(e) {
    // Die Punkte wandern beim Tippen: die Schreibmarke bleibt hinter derselben Ziffer
    const input = e.currentTarget;
    const after = input.value.slice(input.selectionEnd).replace(/\D/g, '').length;
    const digits = input.value.replace(/\D/g, '').slice(0, 9);
    const next = digits ? Number(digits) : null;
    onvalue(next);
    input.value = text(next);
    let pos = input.value.length;
    for (let left = after; left > 0 && pos > 0; pos--) if (/\d/.test(input.value[pos - 1])) left--;
    input.setSelectionRange(pos, pos);
  }
</script>

<input type="text" inputmode="numeric" value={text(value)} {oninput} {...rest} />

<style>
  input {
    width: 6.6rem;
    padding: 0.15rem 0.45rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
