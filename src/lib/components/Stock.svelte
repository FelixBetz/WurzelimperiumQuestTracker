<script>
  import {
    stock,
    stockGroup,
    stockDemand,
    stockUnitPrice,
    series,
    progress,
    currentQuest,
    openQuests,
    isLocked,
    harvestAt,
    harvests,
    harvestsByPlant,
    growing,
    planGarden,
    account,
    boosters,
    boosterState,
    park,
    parkRound,
    bonsai,
    bonsaiPerDay,
    mushrooms,
    live,
  } from '../data.js';
  import { settings } from '../store.js';
  import { fmt, fmtCompact, fmtUntil, fmtClock, fmtWhen, fmtDuration, fmtDurationShort } from '../format.js';

  // Uhr für die Ernte-Countdowns
  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(timer);
  });
  // Eine Zeile je Erntegruppe (Felder, die zusammen reif werden); ältere status.json ohne harvests: je Pflanze die
  // früheste Ernte mit allen Pflanzen dieser Sorte.
  const harvestList =
    harvests ??
    Object.entries(harvestAt)
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([name, at]) => ({ name, count: growing?.[name] ?? 0, at }));
  const plantList = harvestsByPlant(harvestList);
  let growingRows = $derived($settings.growingBy === 'plant' ? plantList : harvestList);

  const gardenList = (h) => (h.gardens ?? []).map((g) => `G${g}`).join(' ');
  // So viel kommt ins Regal; ohne die Pflanzen im Live-Stand (älterer Bot) unbekannt
  function harvestAmount(h) {
    const perPlant = planGarden?.plants[h.name]?.[1];
    return perPlant ? fmt(h.count * perPlant) : '–';
  }

  function batchTitle(b) {
    const plants = `${fmt(b.count)} ${b.count === 1 ? 'Pflanze' : 'Pflanzen'}`;
    return `${fmtWhen(b.at, now)}: ${plants}, Ertrag ${harvestAmount(b)}${b.gardens?.length ? ` (${gardenList(b)})` : ''}`;
  }

  function harvestTitle(h) {
    if (h.batches) return h.batches.map(batchTitle).join('\n');
    const lines = [`Erntereif ${fmtWhen(h.at, now)}`];
    if (h.from && fmtClock(h.from) !== fmtClock(h.at)) lines.push(`Erste Felder ab ${fmtClock(h.from)}`);
    if (h.gardens?.length) lines.push(`${h.gardens.length === 1 ? 'Garten' : 'Gärten'} ${h.gardens.join(', ')}`);
    return lines.join('\n');
  }

  // Wachstums-Dekos nach Garten, darin nach Bereitschaft
  let boosterRows = $derived(
    boosters
      .map((b) => ({ ...b, ...boosterState(b, now) }))
      .sort((a, b) => a.garden - b.garden || a.readyIn - b.readyIn),
  );

  function boosterTitle(b) {
    const base = `Garten ${b.garden}: spart ${b.reduction / 3600} h, danach ${b.cooldown / 3600} h Abklingzeit`;
    if (!b.ready) return `${base}\nWieder bereit um ${new Date(b.readyAt).toLocaleString('de-DE')}`;
    const needed = fmtDuration((b.needed ?? b.reduction) / 60);
    if (b.worthIt) return `${base}\nMindestens 90 % der ${b.plants} Pflanzen wachsen noch ${needed} oder länger`;
    if (!b.plants) return `${base}\nIm Garten wächst gerade nichts`;
    return `${base}\n90 % der Pflanzen wachsen noch mindestens ${fmtDuration(b.growLeft / 60)}; es lohnt ab ${needed}`;
  }

  // Stadtpark: einmal alle Dekos erneuern gegen die Einnahmen, bis sie ablaufen
  const round = parkRound(park);
  const parkTitle = park?.items
    .map((i) => `${i.count}× ${i.name}: ${fmt(i.cost)} wT, hält ${fmtDuration(i.duration / 60)}`)
    .join('\n');

  // Bonsais: Verdienst pro Tag im Schnitt der letzten Tage
  const perDay = bonsaiPerDay(bonsai);
  const oneDigit = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

  // Pilzzucht: der Pilz, der wächst, oder was zum Starten des nächsten fehlt
  const mushroom = mushrooms?.growing;
  const nextMushroom = mushrooms?.next;
  const mushroomsMissing = nextMushroom ? Math.max(0, nextMushroom.amount - nextMushroom.have) : 0;
  const sporesMissing = live?.levels?.mushrooms?.missing;
  const CARE = { water: 'Gegossen', light: 'Gewärmt', fertilize: 'Gedüngt' };

  // Karten je Gruppe; 'tank' ist der Honig, der noch im Bienengarten liegt und
  // erst abgefüllt werden muss (für Quests zählt nur das Regal).
  const GROUPS = [
    { key: 'garden', label: 'Garten', icon: '🌱' },
    { key: 'water', label: 'Wassergarten', icon: '💧' },
    { key: 'herb', label: 'Kräutergarten', icon: '🌿' },
    { key: 'honey', label: 'Honig im Regal', icon: '🍯' },
    { key: 'tank', label: 'Bienengarten, nicht abgefüllt', icon: '🐝' },
    { key: 'other', label: 'Sonstiges', icon: '📦' },
  ];

  let sortBy = $state('amount'); // 'name' | 'amount' | 'missing'
  let scope = $state('current'); // Bedarf aus 'current' = aktueller Quest je Reihe, 'open' = allen offenen
  let hideEmpty = $state(true);
  let onlyNeeded = $state(false);
  let query = $state('');
  let collapsed = $state({});

  const toRow = (group) => ([name, amount]) => ({ name, amount: Number(amount) || 0, group: group ?? stockGroup(name) });
  const shelf = Object.entries(stock.items).map(toRow());
  const tank = Object.entries(stock.honeyTank).map(toRow('tank'));
  const collator = new Intl.Collator('de', { sensitivity: 'base' });

  // Nur Quests aus Reihen, die freigeschaltet und mit dem Level erreichbar sind.
  let demand = $derived.by(() => {
    const lvl = $settings.level;
    const quests = [];
    for (const s of series) {
      if (isLocked(s) || (lvl != null && s.minLevel != null && s.minLevel > lvl)) continue;
      if (scope === 'current') {
        const q = currentQuest(s, progress);
        if (q) quests.push(q);
      } else {
        quests.push(...openQuests(s, progress));
      }
    }
    return stockDemand(quests);
  });

  // status: 'ok' reicht, 'partial' reicht teilweise, 'none' nichts da, null kein Bedarf
  function withDemand(r) {
    const d = r.group === 'tank' ? null : demand.get(r.name);
    const needed = d?.needed ?? 0;
    const missing = Math.max(0, needed - r.amount);
    const status = needed === 0 ? null : missing === 0 ? 'ok' : r.amount > 0 ? 'partial' : 'none';
    return { ...r, needed, quests: d?.quests ?? 0, missing, status };
  }

  function compare(a, b) {
    if (sortBy === 'name') return collator.compare(a.name, b.name);
    if (sortBy === 'missing') return b.missing - a.missing || b.needed - a.needed || collator.compare(a.name, b.name);
    return b.amount - a.amount || collator.compare(a.name, b.name);
  }

  let rows = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return [...shelf, ...tank]
      .map(withDemand)
      .filter((r) => !q || r.name.toLowerCase().includes(q))
      .filter((r) => !onlyNeeded || r.needed > 0)
      .filter((r) => !hideEmpty || r.amount > 0 || r.needed > 0)
      .sort(compare);
  });

  let cards = $derived(
    GROUPS.map((g) => {
      const list = rows.filter((r) => r.group === g.key);
      const max = Math.max(1, ...list.map((r) => r.amount));
      return { ...g, rows: list, max };
    }).filter((c) => c.rows.length),
  );

  // Zusammenfassung über das ganze Regal (ohne Suche), damit sie sich beim Filtern nicht ändert.
  let summary = $derived.by(() => {
    const out = { ok: 0, partial: 0, none: 0 };
    for (const r of shelf.map(withDemand)) if (r.status) out[r.status] += 1;
    return out;
  });

  // Was das Fehlende im Shop kosten würde; Gegenstände ohne Shop-Preis (z. B. Honig) zählen extra.
  let cost = $derived.by(() => {
    let total = 0;
    let unpriced = 0;
    for (const r of shelf.map(withDemand)) {
      if (!r.missing) continue;
      const price = stockUnitPrice(r.name);
      if (price == null) unpriced += 1;
      else total += price * r.missing;
    }
    return { total, unpriced };
  });
  let affordable = $derived(account?.money != null && account.money >= cost.total);

  // Logarithmisch, damit 17 Äpfel neben 428.100 Salat noch sichtbar sind.
  function barWidth(amount, max) {
    return amount > 0 ? Math.max(3, (Math.log10(amount + 1) / Math.log10(max + 1)) * 100) : 0;
  }

  function statusTitle(r) {
    const q = r.quests === 1 ? '1 Quest' : `${r.quests} Quests`;
    if (r.status === 'ok') return `Reicht für ${q} (${fmt(r.needed)} gebraucht)`;
    return `Für ${q} fehlen ${fmt(r.missing)} von ${fmt(r.needed)}`;
  }

  function toggle(key) {
    collapsed = { ...collapsed, [key]: !collapsed[key] };
  }

  const stand = stock.updatedAt ? new Date(stock.updatedAt).toLocaleString('de-DE') : null;
</script>

<div class="stock">
  <div class="controls">
    <input class="search" type="search" placeholder="Suchen …" bind:value={query} />
    <div class="seg" title="Sortierung in jeder Karte">
      <button class:on={sortBy === 'amount'} onclick={() => (sortBy = 'amount')}>Menge</button>
      <button class:on={sortBy === 'name'} onclick={() => (sortBy = 'name')}>Name</button>
      <button class:on={sortBy === 'missing'} onclick={() => (sortBy = 'missing')}>Fehlt</button>
    </div>
    <div class="seg" title="Welche Quests als Bedarf zählen">
      <button class:on={scope === 'current'} onclick={() => (scope = 'current')}>Aktuelle Quests</button>
      <button class:on={scope === 'open'} onclick={() => (scope = 'open')}>Alle offenen</button>
    </div>
  </div>
  <div class="controls">
    <label class="chk"><input type="checkbox" bind:checked={onlyNeeded} /> nur mit Quest-Bedarf</label>
    <label class="chk"><input type="checkbox" bind:checked={hideEmpty} /> leere ohne Bedarf ausblenden</label>
  </div>

  <p class="stats">
    <span class="pill ok">✓ {summary.ok} reichen</span>
    <span class="pill partial">◐ {summary.partial} teilweise</span>
    <span class="pill none">✗ {summary.none} fehlen</span>
    {#if cost.total > 0}
      <span
        class="pill cost"
        class:ok={affordable}
        title="Shop-Preis der fehlenden Mengen{cost.unpriced ? `; ${cost.unpriced} Gegenstände ohne Shop-Preis nicht mitgerechnet` : ''}{account?.money != null ? `\nKontostand: ${fmt(Math.round(account.money))} wT` : ''}"
      >
        🛒 Fehlendes ≈ {fmtCompact(cost.total)} wT{account?.money != null ? ` · Konto ${fmtCompact(account.money)} wT` : ''}
      </span>
    {/if}
    <span class="stand">
      {#if stock.live}Live-Stand {stand}{:else if stand}eingebauter Stand {stand}{:else}eingebauter Stand (ohne Bestand){/if}
    </span>
  </p>

  {#if cards.length === 0}
    <p class="empty">Nichts gefunden.</p>
  {:else}
    <div class="grid">
      {#if harvestList.length && !query && !onlyNeeded}
        <section class="card">
          <button class="head" onclick={() => toggle('growing')} aria-expanded={!collapsed.growing}>
            <span class="icon">🌾</span>
            <span class="label">Wächst gerade</span>
            <span class="count">{growingRows.length}</span>
            <span class="chev">{collapsed.growing ? '▸' : '▾'}</span>
          </button>
          {#if !collapsed.growing}
            <div class="by">
              <div class="seg">
                {#each [['harvest', 'Nach Ernte'], ['plant', 'Nach Pflanze']] as [key, label] (key)}
                  <button
                    class:on={$settings.growingBy === key}
                    aria-pressed={$settings.growingBy === key}
                    onclick={() => ($settings.growingBy = key)}>{label}</button
                  >
                {/each}
              </div>
            </div>
            <ul>
              <li class="grow cols">
                <span></span>
                <span></span>
                <span>Pflanzen</span>
                <span>Ertrag</span>
                <span>{$settings.growingBy === 'plant' ? 'erste reif' : 'reif'}</span>
              </li>
              {#each growingRows as h (`${h.name}:${h.at}`)}
                <li class="grow" title={harvestTitle(h)}>
                  <span class="name">{h.name}</span>
                  <span class="meta">{gardenList(h)}</span>
                  <span class="amount plants">{fmt(h.count)}</span>
                  <span class="amount">{harvestAmount(h)}</span>
                  <span class="need" class:ok={fmtUntil(h.at, now) === 'fertig'}>
                    {fmtUntil(h.at, now, fmtDurationShort)}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
      {#if boosterRows.length && !query && !onlyNeeded}
        <section class="card">
          <button class="head" onclick={() => toggle('boosters')} aria-expanded={!collapsed.boosters}>
            <span class="icon">✨</span>
            <span class="label">Wachstums-Dekos</span>
            <span class="count">{boosterRows.length}</span>
            <span class="chev">{collapsed.boosters ? '▸' : '▾'}</span>
          </button>
          {#if !collapsed.boosters}
            <ul>
              {#each boosterRows as b (`${b.garden}:${b.field}`)}
                <li class="boost" title={boosterTitle(b)}>
                  <span class="name">{b.name}</span>
                  <span class="meta">G{b.garden} · −{b.reduction / 3600} h</span>
                  <span class="need" class:ok={b.worthIt} class:partial={b.ready && !b.worthIt}>
                    {#if !b.ready}in {fmtDurationShort(b.readyIn / 60)}{:else if b.worthIt}bereit · lohnt{:else}bereit · warten{/if}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
      {#if round && !query && !onlyNeeded}
        <section class="card">
          <button class="head" onclick={() => toggle('park')} aria-expanded={!collapsed.park}>
            <span class="icon">🏞</span>
            <span class="label">Stadtpark erneuern</span>
            <span class="count">{park.items.reduce((n, i) => n + i.count, 0)}</span>
            <span class="chev">{collapsed.park ? '▸' : '▾'}</span>
          </button>
          {#if !collapsed.park}
            <ul>
              <li class="park" title={parkTitle}>
                <span class="name">Einmal alles erneuern</span>
                <span class="amount">−{fmt(park.cost)} wT</span>
              </li>
              <li class="park" title={`${fmt(park.hourly.money)} wT pro Stunde`}>
                <span class="name">Kasse in {fmtDuration(round.hours * 60)}</span>
                <span class="amount">+{fmt(round.income)} wT</span>
              </li>
              <li class="park total" title={`Die Kosten sind nach ${fmtDuration(round.paidAfter * 60)} wieder drin`}>
                <span class="name">{round.profit >= 0 ? 'Gewinn' : 'Verlust'}</span>
                <span class="amount">{fmt(Math.abs(round.profit))} wT</span>
              </li>
              <li class="park">
                <span class="name">Punkte dazu</span>
                <span class="amount">+{fmt(round.points)}</span>
              </li>
              {#each park.renewals as r (r.at)}
                <li class="park next" title={new Date(r.at).toLocaleString('de-DE')}>
                  <span class="name">
                    {fmtClock(r.at)}: {r.count} {r.count === 1 ? 'Deko' : 'Dekos'} ({fmtUntil(r.at, now)})
                  </span>
                  <span class="amount">−{fmt(r.cost)} wT</span>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
      {#if perDay && !query && !onlyNeeded}
        <section class="card">
          <button class="head" onclick={() => toggle('bonsai')} aria-expanded={!collapsed.bonsai}>
            <span class="icon">🌳</span>
            <span class="label">Bonsai pro Tag</span>
            <span class="count" title="Bonsais in Arbeit">{bonsai.slots}</span>
            <span class="chev">{collapsed.bonsai ? '▸' : '▾'}</span>
          </button>
          {#if !collapsed.bonsai}
            <ul>
              <li class="park" title={`Schnitt der letzten ${bonsai.days} vollen Tage; je Bonsai nach dem Kauf von Baum und Schale`}>
                <span class="name">{oneDigit.format(perDay.finished)} fertig zu je {fmt(Math.round(perDay.each))} wT</span>
                <span class="amount">+{fmt(Math.round(perDay.income))} wT</span>
              </li>
              <li class="park" title={`${fmt(bonsai.scissors.pack)} Scheren kosten ${fmt(bonsai.scissors.price)} wT`}>
                <span class="name">Scheren für {oneDigit.format(perDay.cuts)} Schnitte</span>
                <span class="amount">−{fmt(Math.round(perDay.scissors))} wT</span>
              </li>
              <li class="park total">
                <span class="name">{perDay.profit >= 0 ? 'Gewinn' : 'Verlust'}</span>
                <span class="amount">{fmt(Math.abs(Math.round(perDay.profit)))} wT</span>
              </li>
              <li class="park">
                <span class="name">Punkte dazu</span>
                <span class="amount">+{fmt(Math.round(perDay.points))}</span>
              </li>
              <li class="park next" title={`Der Bot kauft nach, wenn weniger als ${bonsai.scissors.buyBelow} da sind`}>
                <span class="name">Scheren: noch {fmt(bonsai.scissors.left)}, Nachkauf in etwa {Math.round(perDay.scissorDays)} Tagen</span>
                <span class="amount">−{fmt(bonsai.scissors.price)} wT</span>
              </li>
              {#each bonsai.done as d (d.slot)}
                <li class="park next" title={fmtUntil(d.at, now)}>
                  <span class="name">Platz {d.slot} fertig</span>
                  <span class="amount">{fmtWhen(d.at, now)}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
      {#if mushrooms && !query && !onlyNeeded}
        <section class="card">
          <button class="head" onclick={() => toggle('mushrooms')} aria-expanded={!collapsed.mushrooms}>
            <span class="icon">🍄</span>
            <span class="label">Pilzzucht</span>
            <span class="count">Level {mushrooms.level}</span>
            <span class="chev">{collapsed.mushrooms ? '▸' : '▾'}</span>
          </button>
          {#if !collapsed.mushrooms}
            <ul>
              {#if mushroom}
                <li class="park total" title={fmtUntil(mushroom.ripeAt, now)}>
                  <span class="name">Monster-{mushroom.name}</span>
                  <span class="amount">reif {fmtWhen(mushroom.ripeAt, now)}</span>
                </li>
                <li class="park" title={`Höchstens ${fmt(mushroom.maxSize)}. Er wächst nur durch Wasser, Wärme und Dünger.`}>
                  <span class="name">Größe</span>
                  <span class="amount">{fmt(mushroom.size)}</span>
                </li>
                <li class="park" title="So viel gäbe es bei der Ernte für die jetzige Größe">
                  <span class="name">Ernte bisher</span>
                  <span class="amount">+{fmt(mushroom.reward.money)} wT</span>
                </li>
                <li class="park">
                  <span class="name">Punkte dazu</span>
                  <span class="amount">+{fmt(mushroom.reward.points)}</span>
                </li>
                <li class="park">
                  <span class="name">Sporen dazu</span>
                  <span class="amount">+{fmt(mushroom.reward.spores)}</span>
                </li>
                {#each mushroom.care as c (c.kind)}
                  <li class="park next" title={fmtUntil(c.until, now)}>
                    <span class="name">{CARE[c.kind]}, wirkt bis</span>
                    <span class="amount">{fmtWhen(c.until, now)}</span>
                  </li>
                {/each}
              {:else if nextMushroom}
                <li class="park total">
                  <span class="name">Es wächst kein Pilz</span>
                  <span class="amount"></span>
                </li>
                <li class="park" title="Was die offenen Quests brauchen, hebt der Bot auf">
                  <span class="name">{nextMushroom.name} frei im Regal</span>
                  <span class="amount">{fmt(nextMushroom.have)} von {fmt(nextMushroom.amount)}</span>
                </li>
                {#if mushroomsMissing && nextMushroom.price}
                  <li class="park" title="Der Bot kauft sie nur, wenn das Limit für alle reicht (Einstellungen, „Kauft Pilze bis“)">
                    <span class="name">Der Rest im Shop</span>
                    <span class="amount">etwa {fmt(Math.ceil(mushroomsMissing * nextMushroom.price))} wT</span>
                  </li>
                {/if}
              {/if}
              <li class="park next" title="Sporen gibst du im Spiel aus: für das Level und für bessere Pflege">
                <span class="name">Sporen{sporesMissing ? `, bis Level ${mushrooms.level + 1} fehlen ${fmt(sporesMissing)}` : ''}</span>
                <span class="amount">{fmt(mushrooms.spores)}</span>
              </li>
            </ul>
          {/if}
        </section>
      {/if}
      {#each cards as c (c.key)}
        <section class="card">
          <button class="head" onclick={() => toggle(c.key)} aria-expanded={!collapsed[c.key]}>
            <span class="icon">{c.icon}</span>
            <span class="label">{c.label}</span>
            <span class="count">{c.rows.length}</span>
            <span class="chev">{collapsed[c.key] ? '▸' : '▾'}</span>
          </button>
          {#if !collapsed[c.key]}
            <ul>
              {#each c.rows as r (r.name)}
                <li class:empty-row={r.amount === 0}>
                  <span class="name">{r.name}</span>
                  <span class="bar"><span class="fill" style:width="{barWidth(r.amount, c.max)}%"></span></span>
                  <span class="amount">{fmt(r.amount)}</span>
                  {#if r.status}
                    <span class="need {r.status}" title={statusTitle(r)}>
                      {#if r.status === 'ok'}✓ {fmt(r.needed)}{:else}−{fmt(r.missing)}{/if}
                    </span>
                  {:else}
                    <span class="need"></span>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/each}
    </div>
  {/if}
</div>

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 1rem;
    margin-bottom: 0.6rem;
  }
  .search {
    flex: 1 1 200px;
    max-width: 320px;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
  }
  .seg {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: 9px;
    overflow: hidden;
  }
  .seg button {
    border: none;
    border-radius: 0;
    background: var(--panel);
    padding: 0.35rem 0.75rem;
    font-size: 0.85rem;
  }
  .seg button.on {
    background: var(--accent);
    color: #fff;
  }
  .chk {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--muted);
    font-size: 0.88rem;
  }
  .chk input {
    accent-color: var(--accent);
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    margin: 0.4rem 0 1rem;
    font-size: 0.85rem;
  }
  .pill {
    border-radius: 999px;
    padding: 0.1rem 0.6rem;
    font-weight: 600;
    border: 1px solid currentColor;
  }
  .stand {
    color: var(--muted);
    margin-left: 0.4rem;
  }
  .empty {
    color: var(--muted);
    padding: 2rem;
    text-align: center;
  }

  /* Spalten statt Grid: kurze Karten rutschen unter andere kurze, statt neben der langen Garten-Karte Platz zu lassen. */
  .grid {
    columns: 320px;
    column-gap: 1rem;
  }
  .card {
    break-inside: avoid;
    margin-bottom: 1rem;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.7rem 0.9rem;
    border: none;
    border-radius: 0;
    background: var(--panel-2);
    color: var(--text);
    text-align: left;
    cursor: pointer;
  }
  .icon {
    font-size: 1.15rem;
  }
  .label {
    font-weight: 700;
  }
  .count {
    font-size: 0.75rem;
    color: var(--muted);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0 0.45rem;
  }
  .chev {
    margin-left: auto;
    color: var(--muted);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0.3rem 0;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 70px 78px 84px;
    align-items: center;
    gap: 0.5rem;
    padding: 0.32rem 0.9rem;
    font-size: 0.9rem;
  }
  li.park {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  li.park.total {
    font-weight: 700;
  }
  li.park.next {
    color: var(--muted);
    font-size: 0.8rem;
  }
  li.boost {
    grid-template-columns: minmax(0, 1fr) 72px 96px;
  }
  .meta {
    font-size: 0.78rem;
    color: var(--muted);
    text-align: right;
    white-space: nowrap;
  }
  .need.partial {
    color: var(--warn);
  }
  li.grow {
    grid-template-columns: minmax(0, 1fr) auto 38px 46px 66px;
    column-gap: 0.5rem;
  }
  li.grow.cols {
    padding-block: 0.1rem 0.15rem;
    color: var(--muted);
    font-size: 0.72rem;
    justify-items: end;
    white-space: nowrap;
  }
  .amount.plants {
    color: inherit;
  }
  .by {
    padding: 0.45rem 0.9rem 0;
  }
  .by .seg button {
    padding: 0.15rem 0.6rem;
    font-size: 0.8rem;
  }
  .pill.cost {
    color: var(--warn);
  }
  .pill.cost.ok {
    color: var(--accent-strong);
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar {
    height: 6px;
    background: var(--panel-2);
    border-radius: 999px;
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, var(--accent), var(--accent-strong));
  }
  .amount {
    text-align: right;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--accent-strong);
  }
  li.empty-row .name,
  li.empty-row .amount {
    color: var(--muted);
    font-weight: 400;
  }
  .need {
    text-align: right;
    font-size: 0.78rem;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .need.ok,
  .pill.ok {
    color: var(--accent-strong);
  }
  .need.partial,
  .pill.partial {
    color: var(--warn);
  }
  .need.none,
  .pill.none {
    color: var(--danger);
  }

  @media (max-width: 520px) {
    li {
      grid-template-columns: minmax(0, 1fr) 50px 70px 74px;
      padding: 0.32rem 0.6rem;
    }
    .by {
      padding-inline: 0.6rem;
    }
  }
</style>
