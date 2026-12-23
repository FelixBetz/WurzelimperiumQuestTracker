<script>
  import { cooldowns } from '../data.js';
  import { fmtUntil, fmtClock } from '../format.js';

  // Hinweis, dass die nächste Quest einer Reihe noch abkühlt; ohne Cooldown erscheint nichts.
  // short: nur das Symbol (Seitenleiste), die Zeit steht im Tooltip.
  let { id, short = false } = $props();

  let now = $state(Date.now());
  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(t);
  });

  let cooldown = $derived(cooldowns[id]);
  let cooling = $derived(cooldown != null && new Date(cooldown.until).getTime() > now);
  let text = $derived.by(() => {
    if (!cooling) return '';
    const day = new Date(cooldown.until).toLocaleDateString('de-DE', { weekday: 'short' });
    return `offen ${cooldown.exact ? '' : 'spätestens '}${fmtUntil(cooldown.until, now)} (${day} ${fmtClock(cooldown.until)})`;
  });
  let title = $derived(
    cooldown?.exact
      ? `Cooldown: nächste Quest ${text}`
      : `Cooldown: nächste Quest ${text}; gerechnet ab dem Bot-Lauf, der die Abgabe bemerkt hat`,
  );
</script>

{#if cooling}
  <span class="cooldown" {title}>⏳{#if !short}&nbsp;{text}{/if}</span>
{/if}

<style>
  .cooldown {
    color: var(--warn, #e0a030);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
  }
</style>
