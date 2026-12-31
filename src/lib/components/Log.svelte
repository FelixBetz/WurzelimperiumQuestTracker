<script>
  import { loadSibling, seriesById } from '../data.js';
  import { fmt, fmtDelta, fmtClock, fmtDuration } from '../format.js';

  // Protokoll vom Bot, eine Datei je Tag (log/JJJJ-MM-TT.json): pro Lauf ein Eintrag „bot“ (was der Bot
  // geändert hat) und, wenn sich seit dem letzten Lauf etwas getan hat, einer „outside“ (von Hand im Browser
  // oder durchs Spiel selbst). log/index.json nennt die Tage mit ihren Zahlen; geladen wird ein Tag erst,
  // wenn er aufgeklappt ist.
  let index = $state(null); // [{date, bot, outside, quests: {bot, outside}}], neuester Tag zuerst
  let error = $state(null);
  let loaded = $state({}); // date -> Einträge (neueste zuerst) | 'loading' | {error}
  let source = $state('all'); // 'all' | 'bot' | 'outside'
  let onlyQuests = $state(false);
  let onlyProblems = $state(false);
  // Zeitraum: Zahl der Tage mit heute, 'all' oder 'custom' (from bis to). Geladen wird nur, was darin liegt.
  const PERIODS = [
    ['1', 'Heute'],
    ['3', '3 Tage'],
    ['7', '7 Tage'],
    ['14', '14 Tage'],
    ['30', '30 Tage'],
    ['all', 'Alles'],
    ['custom', 'Von … bis …'],
  ];
  const DEFAULT_PERIOD = '7';
  let period = $state(DEFAULT_PERIOD);
  let from = $state('');
  let to = $state('');
  let topic = $state(''); // Bereich: Schlüssel aus STEPS, '' = alle
  let query = $state('');
  let needle = $derived(query.trim().toLowerCase());
  // Diese Filter brauchen den Inhalt der Tage; der Index kennt nur Quelle und Quests
  let deep = $derived(!!topic || onlyProblems || !!needle);

  function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toLocaleDateString('sv-SE'); // JJJJ-MM-TT in Ortszeit
  }

  function choosePeriod(value) {
    if (value === 'custom' && !from) {
      from = daysAgo(6);
      to = daysAgo(0);
    }
    period = value;
  }

  let inPeriod = $derived.by(() => {
    if (period === 'all') return () => true;
    if (period === 'custom') return (date) => (!from || date >= from) && (!to || date <= to);
    const first = daysAgo(Number(period) - 1);
    return (date) => date >= first;
  });

  function resetFilters() {
    period = DEFAULT_PERIOD;
    from = '';
    to = '';
    source = 'all';
    onlyQuests = false;
    onlyProblems = false;
    topic = '';
    query = '';
  }
  let view = $state('runs'); // 'runs' = jeder Eintrag einzeln | 'day' = je Tag ein Eintrag für Bot und Außerhalb
  let expanded = $state({});
  // Tage auf- und zuklappen; ohne eigene Wahl ist nur der neueste Tag offen
  let dayOpen = $state({});
  // „Alles aus-/einklappen“: gilt für Tage und Einträge, bis man einzelne wieder umschaltet (null = Standard oben)
  let allOpen = $state(null);

  function setAll(open) {
    dayOpen = {};
    expanded = {};
    allOpen = open;
  }

  loadSibling('log/index.json')
    .then((log) => (index = log?.days ?? []))
    .catch((err) => (error = String(err)));

  function loadDay(date) {
    loaded[date] = 'loading';
    loadSibling(`log/${date}.json`)
      .then((day) => (loaded[date] = [...(day?.entries ?? [])].reverse()))
      .catch((err) => (loaded[date] = { error: String(err) }));
  }

  const STOCK_PREVIEW = 8;

  function matches(e) {
    if (source !== 'all' && e.source !== source) return false;
    return !onlyQuests || !!(e.changes.series || e.changes.level);
  }

  const isHit = (text) => !!needle && text.toLowerCase().includes(needle);

  function hasProblem(e) {
    return !!e.failed || (e.actions?.problems?.length ?? 0) > 0;
  }

  // Suche: Meldungen, Waren und Questreihen
  function found(e) {
    const messages = [...(e.messages ?? []), ...(e.steps ?? []).flatMap((s) => s.messages ?? [])];
    return (
      messages.some((m) => isHit(m.text)) ||
      [...Object.keys(e.changes.stock ?? {}), ...Object.keys(e.changes.honeyTank ?? {})].some(isHit) ||
      Object.keys(e.changes.series ?? {}).some((id) => isHit(seriesName(id)))
    );
  }

  // Nur der Teil eines Laufs, der zum gewählten Bereich gehört; null, wenn dort nichts passiert ist
  function narrow(e) {
    const step = e.steps?.find((s) => s.key === topic && (s.changes || s.messages || s.error || s.infinity));
    if (!step) return null;
    const problems = (step.messages ?? []).filter((m) => m.level !== 'info').map((m) => m.text);
    return {
      ...e,
      failed: !!step.error,
      seconds: null,
      changes: step.changes ?? {},
      actions: { ...e.actions, problems: [...new Set(problems)] },
      steps: [step],
      messages: null,
      settings: null,
    };
  }

  function filterEntries(all) {
    let list = all.filter(matches);
    if (topic) list = list.map(narrow).filter(Boolean);
    if (onlyProblems) list = list.filter(hasProblem);
    return needle ? list.filter(found) : list;
  }

  // Zahl der passenden Einträge eines Tages aus dem Index, ohne den Tag zu laden
  function indexCount(d) {
    const sources = source === 'all' ? ['bot', 'outside'] : [source];
    return sources.reduce((n, s) => n + ((onlyQuests ? d.quests?.[s] : d[s]) ?? 0), 0);
  }

  let days = $derived.by(() => {
    if (!index) return [];
    const out = [];
    for (const d of index) {
      if (!inPeriod(d.date)) continue;
      const count = indexCount(d);
      if (count === 0) continue;
      const all = loaded[d.date];
      const filtered = Array.isArray(all) ? filterEntries(all) : null;
      if (deep && filtered?.length === 0) continue;
      const entries = filtered && view === 'day' ? dayTotals(filtered) : filtered;
      const label = new Date(`${d.date}T12:00:00`).toLocaleDateString('de-DE', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: d.date.slice(0, 4) === daysAgo(0).slice(0, 4) ? undefined : 'numeric',
      });
      out.push({ date: d.date, label, count: filtered?.length ?? (deep ? null : count), entries, state: all });
    }
    return out;
  });

  let hits = $derived(days.reduce((n, d) => n + (d.count ?? 0), 0));
  let loading = $derived(days.some((d) => d.count === null && !d.state?.error));
  let missingDays = $derived(deep ? days.filter((d) => d.state?.error).map((d) => d.date) : []);

  // ohne eigene Wahl ist der neueste Tag offen, beim Filtern nach Inhalt die ersten 7 mit Treffern
  function isDayOpen(d, i) {
    return dayOpen[d.date] ?? allOpen ?? (i < (deep ? 7 : 1));
  }

  // aufgeklappte Tage nachladen, beim Filtern nach Inhalt alle im Zeitraum; höchstens MAX_LOADING auf einmal,
  // jeder fertige Tag stößt den nächsten an
  const MAX_LOADING = 6;
  $effect(() => {
    const free = MAX_LOADING - Object.values(loaded).filter((state) => state === 'loading').length;
    const missing = days.filter((d, i) => (deep || isDayOpen(d, i)) && d.state === undefined);
    for (const d of missing.slice(0, Math.max(0, free))) loadDay(d.date);
  });

  // Tagesansicht: alle Einträge eines Tages je Quelle zu einem zusammengefasst. Zahlen werden summiert (Geld,
  // Punkte, Bestand, Aktionen), Quests, Level und Reise-Stufe gehen vom ersten Stand des Tages zum letzten.
  // entries: neueste zuerst, wie geladen.
  function dayTotals(entries) {
    const add = (into, from) => {
      for (const [k, v] of Object.entries(from ?? {})) if (typeof v === 'number') into[k] = (into[k] ?? 0) + v;
    };
    const span = (into, k, pair) => {
      if (pair) into[k] = [into[k]?.[0] ?? pair[0], pair[1]];
    };
    const out = [];
    for (const src of ['bot', 'outside']) {
      const list = entries.filter((e) => e.source === src).reverse(); // ältester zuerst
      if (!list.length) continue;
      const changes = { stock: {}, honeyTank: {}, series: {} };
      const actions = { problems: [] };
      for (const e of list) {
        const c = e.changes ?? {};
        add(changes, { money: c.money, points: c.points, coins: c.coins, seasonPoints: c.seasonPoints });
        add(changes.stock, c.stock);
        add(changes.honeyTank, c.honeyTank);
        for (const [id, pair] of Object.entries(c.series ?? {})) span(changes.series, id, pair);
        span(changes, 'level', c.level);
        span(changes, 'seasonStep', c.seasonStep);
        add(actions, e.actions);
        for (const p of e.actions?.problems ?? []) if (!actions.problems.includes(p)) actions.problems.push(p);
      }
      for (const k of ['money', 'points', 'coins', 'seasonPoints']) if (changes[k]) changes[k] = Math.round(changes[k] * 100) / 100;
      for (const map of [changes.stock, changes.honeyTank]) for (const k of Object.keys(map)) if (!map[k]) delete map[k];
      out.push({
        source: src,
        day: true,
        time: list.at(-1).time,
        since: list[0].since ?? list[0].time,
        count: list.length,
        failed: list.filter((e) => e.failed).length,
        seconds: list.reduce((s, e) => s + (e.seconds ?? 0), 0),
        changes,
        actions,
      });
    }
    return out;
  }

  function seriesName(id) {
    return seriesById.get(id)?.name ?? id;
  }

  // Bestand: erst Treffer der Suche, dann die größten Änderungen
  function stockList(e) {
    return Object.entries(e.changes.stock ?? {}).sort(
      (a, b) => isHit(b[0]) - isHit(a[0]) || Math.abs(b[1]) - Math.abs(a[1]),
    );
  }

  // Honigtank der Imkerei (Honig, der noch nicht ins Regal abgefüllt ist), ebenso sortiert
  function tankList(changes) {
    return Object.entries(changes?.honeyTank ?? {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  }

  function key(e) {
    return `${e.day ? 'day:' : ''}${e.source}:${e.time}`;
  }

  // Was der Bot laut seinen Meldungen getan hat (actions aus dem Protokoll), als Chips.
  // Symbol je Kennzeichen, das der Bot an seine Meldungen hängt (tag); dasselbe Symbol steht am Chip
  // und in den Details an jeder Zeile, die zu diesem Chip beiträgt.
  const TAG_ICON = {
    planted: '🌱',
    watered: '💧',
    weeded: '🧹',
    park: '🏞',
    parkRenewed: '🔄',
    bonsaiFinished: '🌳',
    branchesCut: '✂',
    boosted: '✨',
    scissorsBought: '🛒',
    wimpsDeclined: '🙅',
    wimpsServed: '🤝',
    seasonRewards: '🎟',
    snowball: '❄',
    mine: '⛏',
    birds: '🐦',
    mushrooms: '🍄',
    problem: '⚠',
  };

  // Zu welchem Bereich (STEPS) die Chips eines Kennzeichens gehören; „problem“ gibt es überall
  const TAG_STEP = {
    planted: 'plant',
    watered: 'water',
    weeded: 'weeds',
    park: 'park',
    parkRenewed: 'park',
    bonsaiFinished: 'bonsai',
    branchesCut: 'bonsai',
    scissorsBought: 'bonsai',
    boosted: 'boosters',
    wimpsDeclined: 'wimps',
    wimpsServed: 'wimps',
    seasonRewards: 'seasonpass',
    snowball: 'snowball',
    mine: 'mine',
    birds: 'birds',
    mushrooms: 'mushrooms',
  };

  const FROM_MESSAGES = 'Aus den Meldungen des Bots in diesem Lauf';

  // Schritte eines Laufs (steps aus dem Protokoll; nur die, in denen etwas passiert ist), in der Reihenfolge von daily.py
  const STEPS = {
    weeds: ['🧹', 'Unkraut'],
    harvest: ['🌾', 'Ernte'],
    plant: ['🌱', 'Anbau'],
    water: ['💧', 'Gießen'],
    museum: ['🏛', 'Museum'],
    bees: ['🐝', 'Bienen'],
    park: ['🏞', 'Park'],
    wimps: ['🙅', 'Wimps'],
    decogardens: ['🎭', 'Deko-Gärten'],
    bonuses: ['🎁', 'Boni'],
    bonsai: ['🌳', 'Bonsai'],
    infinity: ['♾', 'Infinity-Quest'],
    seasonpass: ['🎟', 'Saisonale Reise'],
    snowball: ['❄', 'Schneeballschlacht'],
    mine: ['⛏', 'Mine'],
    birds: ['🐦', 'Vogelpost'],
    mushrooms: ['🍄', 'Pilzzucht'],
    minigames: ['🎲', 'Minispiele'],
    boosters: ['✨', 'Wachstums-Dekos'],
  };

  function stepInfo(s) {
    const [icon, label] = STEPS[s.key] ?? ['•', s.key];
    return { icon, label };
  }

  function fmtMs(ms) {
    return ms >= 1000 ? `${(ms / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s` : `${ms} ms`;
  }

  // Erklärung, die sich aus Schritt und Einstellungen ergibt
  function stepNote(e, s) {
    // nur wenn eine Quest offen war und das Geld unter der Grenze lag (der Bot prüft beides)
    if (s.key === 'infinity' && s.infinity) {
      return `Quest ${s.infinity.quest} offen, aber übersprungen: Kontostand ${fmt(Math.round(s.infinity.money))} wT liegt unter der Grenze von ${fmt(s.infinity.limit)} wT (infinityQuestLimit in der Notiz)`;
    }
    if (s.key === 'park' && e.actions?.parkRenewed && s.changes?.money != null) {
      const cost = s.changes.money - (e.actions.parkMoney ?? 0);
      if (cost < 0) return `Erneuern von ${fmt(e.actions.parkRenewed)} Park-Dekos: ${fmtDelta(cost)} wT (Kasse ${fmtDelta(e.actions.parkMoney ?? 0)} wT)`;
    }
    return '';
  }

  // Was der Lauf aus der Notiz gelesen hat
  function settingsText(st) {
    const bees = { 1: '2 h', 2: '8 h', 3: '24 h' }[st.bees] ?? 'aus';
    return [
      st.stopped ? 'isStop an' : null,
      `Pflanzen: ${(st.plants ?? []).join(', ') || '-'}${st.gardenBuyLimit > 0 ? `, kauft bis ${fmt(st.gardenBuyLimit)} wT` : ''}`,
      `Park ${st.park ? 'an' : 'aus'}`,
      `Bienen ${bees}${st.beeSwitch ? ', Stöcke umstellen' : ''}`,
      `Minispiele ${st.minigames ? 'an' : 'aus'}`,
      st.boosters != null ? `Wachstums-Dekos ${st.boosters ? 'an' : 'aus'}` : null,
      st.infinityLimit != null ? `Infinity ab ${fmt(st.infinityLimit)} wT` : 'infinityLimit' in st ? 'Infinity aus' : null,
      st.wimpDeclineAbove > 0 ? `Wimps über ${fmt(st.wimpDeclineAbove)} wT ablehnen` : null,
      st.seasonPass === false ? 'Saisonale Reise aus' : null,
      st.snowball === false ? 'Schneeballschlacht aus' : null,
      st.mine === false ? 'Mine aus' : st.mineBuyLimit != null ? `Mine kauft bis ${fmt(st.mineBuyLimit)} wT Futter` : null,
      st.birds === false ? 'Vogelpost aus' : st.birdBuyLimit != null ? `Vogelpost kauft bis ${fmt(st.birdBuyLimit)} wT Pflanzen` : null,
      st.mushrooms === false ? 'Pilzzucht aus' : st.mushroomBuyLimit != null ? `Pilzzucht kauft bis ${fmt(st.mushroomBuyLimit)} wT Pilze` : null,
      st.aqua == null ? null : st.aqua ? `Wassergarten: ${(st.aquaPlants ?? []).join(', ')}, kauft bis ${fmt(st.aquaBuyLimit)} wT` : 'Wassergarten pflanzt nicht',
      st.bonsaiCutLevel != null ? `Bonsai-Stufe ${st.bonsaiCutLevel} (${(st.bonsaiPrices ?? []).join(', ')})` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function toggle(e, open) {
    if (window.getSelection()?.toString()) return; // markierter Text soll die Karte nicht zuklappen
    expanded = { ...expanded, [key(e)]: !open };
  }

  // Was der Bot laut seinen Meldungen getan hat (actions aus dem Protokoll), als Chips mit Herkunft im Tooltip.
  function actionChips(a) {
    if (!a) return [];
    const chips = [];
    const n = (v) => fmt(v);
    const add = (tag, text, source, cls) => (!topic || tag === 'problem' || TAG_STEP[tag] === topic) && chips.push({ text: `${TAG_ICON[tag]} ${text}`, title: `${FROM_MESSAGES}: ${source}`, cls });
    if (a.planted) add('planted', `${n(a.planted)} gepflanzt`, '„Im Garten … wurden … Pflanzen gepflanzt“, über alle Gärten summiert');
    if (a.watered) add('watered', `${n(a.watered)} gegossen`, '„Im Garten … wurden … Pflanzen gegossen“, über alle Gärten summiert');
    if (a.weeded) add('weeded', `${n(a.weeded)} Unkraut`, '„… Felder von Unkraut befreit“, über alle Gärten summiert');
    if (a.parkMoney || a.parkPoints || a.parkParkpoints) {
      add(
        'park',
        `Park +${n(a.parkMoney ?? 0)} wT`,
        `Parkkasse eingesammelt („Collected: …“): ${n(a.parkMoney ?? 0)} wT, ${n(a.parkPoints ?? 0)} Punkte, ${n(a.parkParkpoints ?? 0)} Parkpunkte`,
      );
    }
    if (a.parkRenewed) add('parkRenewed', `${n(a.parkRenewed)} erneuert`, 'abgelaufene Park-Dekos neu gekauft („Renewed … Items“); kostet Wurzeltaler');
    if (a.bonsaiFinished) add('bonsaiFinished', `${n(a.bonsaiFinished)} Bonsai fertig`, '„Finish Bonsai in slot …“');
    if (a.boosted) add('boosted', `${n(a.boosted)} Deko${a.boosted > 1 ? 's' : ''}`, 'Wachstums-Dekos ausgelöst („Booster … ausgelöst“)');
    if (a.branchesCut) add('branchesCut', `${n(a.branchesCut)} Äste`, 'Bonsai-Äste geschnitten („Cut branch …“)');
    if (a.wimpsDeclined) add('wimpsDeclined', `${n(a.wimpsDeclined)} Wimp${a.wimpsDeclined > 1 ? 's' : ''} abgelehnt`, '„Wimp abgelehnt: …“, Angebot über wimpDeclineAbove aus der Notiz');
    if (a.wimpsServed) add('wimpsServed', `${n(a.wimpsServed)} Wimp${a.wimpsServed > 1 ? 's' : ''} bedient`, '„Wimp bedient (Saisonale Reise): …“, für eine Aufgabe der Saisonalen Reise');
    if (a.seasonRewards) add('seasonRewards', `${n(a.seasonRewards)} Reise-Belohnung${a.seasonRewards > 1 ? 'en' : ''}`, '„Saisonale Reise: Stufe … abgeholt“, Gratis-Route');
    if (a.snowballsMade) add('snowball', `${n(a.snowballsMade)} Schneeb${a.snowballsMade > 1 ? 'älle' : 'all'} geformt`, '„Schneeballschlacht: … Eis-Schneebälle geformt“');
    if (a.snowballsThrown) {
      add(
        'snowball',
        `${n(a.snowballsThrown)} Wurf${a.snowballsThrown > 1 ? 'e' : ''} · ${n(a.snowPoints ?? 0)} Punkte`,
        '„Schneeballschlacht: Zwerg … getroffen, … Punkte“, Würfe gezählt und Punkte summiert',
      );
    }
    if (a.gnomesFrozen) add('snowball', `${n(a.gnomesFrozen)} Zwerg${a.gnomesFrozen > 1 ? 'e' : ''} eingefroren`, '„Schneeballschlacht: Zwerg … eingefroren“');
    if (a.mineCollected) {
      add('mine', `${n(a.mineCollected)} abgeholt · ${n(a.minePoints ?? 0)} Minenhelme`, '„Mine: … abgeholt (Ebene … Feld …), … Minenhelme“');
    }
    if (a.mineDigs) add('mine', `${n(a.mineDigs)} Abbau${a.mineDigs > 1 ? 'e' : ''} gestartet`, '„Mine: … baut … ab“');
    if (a.mineEnergy) {
      add(
        'mine',
        `+${n(a.mineEnergy)} Energie gefüttert${a.mineFoodMoney ? ` (${n(a.mineFoodMoney)} wT Einkauf)` : ''}`,
        '„Mine: … mit …× … gefüttert (+… Energie)“; Einkauf: „(gekauft für … wT)“',
      );
    }
    if (a.jewelsMade) add('mine', `${n(a.jewelsMade)} Schmuck fertig · ${n(a.jewelMoney ?? 0)} wT`, '„Mine: … fertig: … wT, … Punkte, … Minenhelme“');
    if (a.jewelsStarted) add('mine', `${n(a.jewelsStarted)} Schmuck gestartet`, '„Mine: … gestartet (… h)“');
    if (a.mineLayers) add('mine', 'Maulwurf gräbt neue Ebene', '„Mine: Maulwurf gräbt Ebene … (… h)“');
    if (a.pickaxesBought) add('mine', `${n(a.pickaxesBought)} Spitzhacke${a.pickaxesBought > 1 ? 'n' : ''} gekauft`, '„Mine: … gekauft (… wT)“');
    if (a.birdJobs) {
      add(
        'birds',
        `${n(a.birdJobs)} ${a.birdJobs > 1 ? 'Aufträge' : 'Auftrag'} · ${n(a.birdMoney ?? 0)} wT · ${n(a.birdFeathers ?? 0)} Federn`,
        '„Vogelpost: Auftrag abgeholt: … wT, … Punkte, … Federn, … XP“',
      );
    }
    if (a.birdsSent) add('birds', `${n(a.birdsSent)} ${a.birdsSent > 1 ? 'Vögel' : 'Vogel'} losgeschickt`, '„Vogelpost: Vogel aus Haus … fliegt mit …“');
    if (a.birdSpent) add('birds', `${n(a.birdSpent)} wT Einkauf`, '„Vogelpost: … gekauft für … wT“: Pflanzen und neue Vögel');
    if (a.mushroomsHarvested) {
      add(
        'mushrooms',
        `Pilz geerntet · ${n(a.mushroomPoints ?? 0)} Punkte · ${n(a.mushroomMoney ?? 0)} wT · ${n(a.mushroomSpores ?? 0)} Sporen`,
        '„Pilzzucht: … geerntet: Größe …, … Punkte, … wT, … Sporen“',
      );
    }
    if (a.mushroomsStarted) add('mushrooms', 'Pilz gestartet', '„Pilzzucht: … gestartet mit …“');
    if (a.mushroomCare) add('mushrooms', `${n(a.mushroomCare)}× gepflegt · ${n(a.mushroomCareMoney)} wT`, '„Pilzzucht: … gegossen, gewärmt oder gedüngt für … wT“');
    if (a.mushroomSpent) add('mushrooms', `${n(a.mushroomSpent)} wT Einkauf`, '„Pilzzucht: … gekauft für … wT“: Pilze zum Starten');
    if (a.scissorsBought) add('scissorsBought', `${n(a.scissorsBought)} Scheren gekauft`, '„Rebuying … normal scissors“');
    if (a.problems?.length) {
      add(
        'problem',
        `${a.problems.length} ${a.problems.length === 1 ? 'Hinweis' : 'Hinweise'}`,
        `Warnungen und Fehler:\n${a.problems.join('\n')}`,
        'warn',
      );
    }
    return chips;
  }

  // Herkunft der übrigen Chips: kein Text vom Bot, sondern der Vergleich zweier Spielstände
  function compareTitle(e, what) {
    if (e.day) {
      const n = `${e.count} ${e.source === 'bot' ? (e.count === 1 ? 'Lauf' : 'Läufe') : e.count === 1 ? 'Eintrag' : 'Einträge'}`;
      return `${what}: Summe über ${n} des Tages (${fmtClock(e.since)} bis ${fmtClock(e.time)})`;
    }
    return e.source === 'bot'
      ? `${what}: Spielstand am Ende des Laufs verglichen mit dem Stand direkt nach dem Login`
      : `${what}: Spielstand beim Login verglichen mit dem Ende des letzten Laufs (seit ${fmtClock(e.since)}), also von Hand oder durchs Spiel`;
  }
</script>

<div class="log">
  <div class="controls">
    <div class="seg">
      <button class:on={source === 'all'} onclick={() => (source = 'all')}>Alle</button>
      <button class:on={source === 'bot'} onclick={() => (source = 'bot')}>🤖 Bot</button>
      <button class:on={source === 'outside'} onclick={() => (source = 'outside')}>✋ Außerhalb</button>
    </div>
    <div class="seg" title="Jeden Lauf einzeln oder je Tag zusammengefasst">
      <button class:on={view === 'runs'} onclick={() => (view = 'runs')}>Läufe</button>
      <button class:on={view === 'day'} onclick={() => (view = 'day')}>Tag</button>
    </div>
    <select value={period} onchange={(ev) => choosePeriod(ev.currentTarget.value)} aria-label="Zeitraum" title="Zeitraum; ältere Tage werden nachgeladen">
      {#each PERIODS as [id, label] (id)}
        <option value={id}>🗓 {label}</option>
      {/each}
    </select>
    {#if period === 'custom'}
      <span class="range">
        <input type="date" bind:value={from} min={index?.at(-1)?.date} max={to || daysAgo(0)} aria-label="von" />
        bis
        <input type="date" bind:value={to} min={from || index?.at(-1)?.date} max={daysAgo(0)} aria-label="bis" />
      </span>
    {/if}
    <select bind:value={topic} aria-label="Bereich" title="Nur Läufe, in denen in diesem Bereich etwas passiert ist">
      <option value="">Alle Bereiche</option>
      {#each Object.entries(STEPS) as [id, [icon, label]] (id)}
        <option value={id}>{icon} {label}</option>
      {/each}
    </select>
    <input type="search" bind:value={query} placeholder="Suchen: Ware, Meldung, Quest" aria-label="Protokoll durchsuchen" />
    <label class="chk"><input type="checkbox" bind:checked={onlyQuests} /> nur Quests und Level</label>
    <label class="chk"><input type="checkbox" bind:checked={onlyProblems} /> nur Hinweise und Fehler</label>
    <div class="seg" title="Alle Tage und Einträge auf- oder zuklappen">
      <button class:on={allOpen === true} onclick={() => setAll(true)}>▾ Alles ausklappen</button>
      <button class:on={allOpen === false} onclick={() => setAll(false)}>▸ Alles einklappen</button>
    </div>
  </div>
  {#if deep || onlyQuests || source !== 'all' || period !== DEFAULT_PERIOD}
    <p class="result" aria-live="polite">
      {fmt(hits)} {hits === 1 ? 'Eintrag passt' : 'Einträge passen'}{loading ? ', lade weitere Tage …' : ''}
      {#if missingDays.length}
        <span class="fail">⚠ {missingDays.length} {missingDays.length === 1 ? 'Tag' : 'Tage'} nicht geladen</span>
        <button onclick={() => missingDays.forEach((date) => delete loaded[date])}>Nochmal</button>
      {/if}
      <button onclick={resetFilters}>Filter zurücksetzen</button>
    </p>
  {/if}
  <p class="hint">
    🤖 <b>Bot</b>: was ein Lauf geändert hat (Ernte, Anbau, Käufe, Quests) und was er laut seinen Meldungen getan hat
    (gepflanzt, gegossen, Park, Hinweise). ✋ <b>Außerhalb</b>: was sich zwischen zwei Läufen geändert hat, also von
    Hand im Browser (oder durchs Spiel selbst). Ohne eigene Wahl die letzten 7 Tage, ältere lädt der <b>Zeitraum</b>
    nach. <b>Tag</b> fasst die Einträge eines Tages je
    Quelle zusammen: Zahlen summiert, Quests und Level vom ersten bis zum letzten Stand. Mit einem <b>Bereich</b> zeigt
    jeder Lauf nur, was dort passiert ist.
  </p>

  {#if error}
    <p class="empty">Protokoll nicht erreichbar ({error}).</p>
  {:else if index === null}
    <p class="empty">Lade …</p>
  {:else if days.length === 0}
    <p class="empty">{index.length ? 'Kein Eintrag passt zu den Filtern.' : 'Noch keine Einträge.'}</p>
  {:else}
    {#each days as d, i (d.date)}
      {@const dayIsOpen = isDayOpen(d, i)}
      <button class="day" onclick={() => (dayOpen = { ...dayOpen, [d.date]: !dayIsOpen })} aria-expanded={dayIsOpen}>
        <span class="chev">{dayIsOpen ? '▾' : '▸'}</span>
        {d.label}
        <span class="count">{d.count === null ? (d.state?.error ? '⚠' : '…') : `${d.count} ${d.count === 1 ? 'Eintrag' : 'Einträge'}`}</span>
      </button>
      {#if dayIsOpen && d.state?.error}
        <p class="empty">Tag nicht geladen ({d.state.error}). <button class="retry" onclick={() => loadDay(d.date)}>Nochmal</button></p>
      {:else if dayIsOpen && !d.entries}
        <p class="empty">Lade …</p>
      {:else if dayIsOpen}
      <ul>
        {#each d.entries as e, j (key(e))}
          {@const stock = stockList(e)}
          <!-- ohne eigene Wahl ist der neueste Eintrag der Ansicht aufgeklappt -->
          {@const open = expanded[key(e)] ?? allOpen ?? (i === 0 && j === 0)}
          {@const details =
            (e.messages?.length ?? 0) > 0 || (e.steps?.length ?? 0) > 0 || !!e.settings || stock.length > STOCK_PREVIEW}
          <!-- ein Klick irgendwo auf die Karte klappt sie auf oder zu; role="button" wird nur gesetzt, wenn es etwas zum
               Aufklappen gibt, das erkennt die Prüfung nicht -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <li
            class={e.source}
            class:clickable={details}
            class:failed={e.failed}
            onclick={() => details && toggle(e, open)}
            onkeydown={(ev) => details && (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), toggle(e, open))}
            tabindex={details ? 0 : undefined}
            role={details ? 'button' : undefined}
            aria-expanded={details ? !!open : undefined}
          >
            <div class="when">
              {#if e.day}
              <span class="time">{e.source === 'bot' ? '🤖 Bot' : '✋ Außerhalb'}</span>
              <span class="src" title="{fmtClock(e.since)} bis {fmtClock(e.time)}">
                {e.count} {e.source === 'bot' ? (e.count === 1 ? 'Lauf' : 'Läufe') : e.count === 1 ? 'Eintrag' : 'Einträge'}{#if e.seconds}<span
                    class="dur"
                    title="Dauer aller Läufe zusammen (ohne Login und das Auslesen des Spielstands)"
                  >{` · ${e.seconds < 120 ? `${e.seconds} s` : fmtDuration(e.seconds / 60)}`}</span>{/if}
              </span>
              {#if e.failed}<span class="src fail">⚠ {e.failed} mit Fehler</span>{/if}
              {:else}
              <span class="time">{fmtClock(e.time)}</span>
              <span class="src" title={e.since ? `seit ${fmtClock(e.since)}` : ''}>
                {e.source === 'bot' ? '🤖 Bot' : '✋ Außerhalb'}{#if e.seconds}<span
                    class="dur"
                    title="Dauer des Laufs: vom Ende des Logins bis zum letzten Schritt (Login und das Auslesen des Spielstands danach zählen nicht mit)"
                  >{` · ${e.seconds} s`}</span>{/if}
              </span>
              {/if}
              {#if details}
                <span class="toggle">{open ? '▾ weniger' : '▸ Details'}</span>
              {/if}
            </div>
            <div class="what">
              {#if e.changes.level}
                <span class="chip quest" title={compareTitle(e, 'Level')}>
                  🎉 Level {e.changes.level[0]} → {e.changes.level[1]}
                </span>
              {/if}
              {#each Object.entries(e.changes.series ?? {}) as [id, [from, to]] (id)}
                <span class="chip quest" title={compareTitle(e, `Erledigte Quests der Reihe ${seriesName(id)}`)}>
                  ✔ {seriesName(id)} {from} → {to}
                </span>
              {/each}
              {#if e.changes.money}
                <span
                  class="chip"
                  class:plus={e.changes.money > 0}
                  class:minus={e.changes.money < 0}
                  title={compareTitle(e, 'Kontostand (Wurzeltaler)')}
                >
                  💰 {fmtDelta(e.changes.money)} wT
                </span>
              {/if}
              {#if e.changes.points}
                <span class="chip plus" title={compareTitle(e, 'Punkte')}>⭐ {fmtDelta(e.changes.points)}</span>
              {/if}
              {#if e.changes.coins}
                <span class="chip" title={compareTitle(e, 'Coins')}>🪙 {fmtDelta(e.changes.coins)} Coins</span>
              {/if}
              {#if e.changes.seasonStep}
                <span class="chip quest" title={compareTitle(e, 'Stufe der Saisonalen Reise')}>
                  🎟 Stufe {e.changes.seasonStep[0]} → {e.changes.seasonStep[1]}
                </span>
              {/if}
              {#if e.changes.seasonPoints}
                <span class="chip plus" title={compareTitle(e, 'Punkte der Saisonalen Reise')}>
                  🎟 {fmtDelta(e.changes.seasonPoints)} Reise-Punkte
                </span>
              {/if}
              {#each actionChips(e.actions) as c (c.text)}
                <span class="chip act {c.cls ?? ''}" title={c.title}>{c.text}</span>
              {/each}
              {#each open ? stock : stock.slice(0, STOCK_PREVIEW) as [name, delta] (name)}
                <span
                  class="chip"
                  class:hit={isHit(name)}
                  class:plus={delta > 0}
                  class:minus={delta < 0}
                  title={compareTitle(e, `Regalbestand ${name}`)}>{fmtDelta(delta)} {name}</span
                >
              {/each}
              {#if stock.length > STOCK_PREVIEW && !open}
                <span class="more">+{fmt(stock.length - STOCK_PREVIEW)} weitere</span>
              {/if}
              {#each tankList(e.changes) as [name, delta] (name)}
                <span
                  class="chip"
                  class:plus={delta > 0}
                  class:minus={delta < 0}
                  title={compareTitle(e, `Honigtank ${name} (noch nicht abgefüllt)`)}>🍯 {fmtDelta(delta)} {name}</span
                >
              {/each}
            </div>
            {#if open && (e.steps?.length || e.settings)}
              <!-- je Schritt, in dem etwas passiert ist: was sich geändert hat und was der Bot dabei gemeldet hat -->
              <!-- Klicks im Detailbereich klappen die Karte nicht zu (lesen, markieren, Tooltips) -->
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="steps" onclick={(ev) => ev.stopPropagation()}>
                {#each e.steps ?? [] as s (s.key)}
                  <div class="step" class:failed={!!s.error}>
                    <div class="step-head">
                      <span class="step-name">{stepInfo(s).icon} {stepInfo(s).label}</span>
                      <span class="ms">{fmtMs(s.ms)}</span>
                      {#if s.changes?.money}
                        <span class="chip" class:plus={s.changes.money > 0} class:minus={s.changes.money < 0}>
                          💰 {fmtDelta(s.changes.money)} wT
                        </span>
                      {/if}
                      {#if s.changes?.points}<span class="chip plus">⭐ {fmtDelta(s.changes.points)}</span>{/if}
                      {#if s.changes?.coins}<span class="chip">🪙 {fmtDelta(s.changes.coins)}</span>{/if}
                      {#each Object.entries(s.changes?.stock ?? {}) as [name, delta] (name)}
                        <span class="chip" class:plus={delta > 0} class:minus={delta < 0}>{fmtDelta(delta)} {name}</span>
                      {/each}
                      {#each tankList(s.changes) as [name, delta] (name)}
                        <span class="chip" class:plus={delta > 0} class:minus={delta < 0} title="Honigtank"
                          >🍯 {fmtDelta(delta)} {name}</span
                        >
                      {/each}
                      {#if s.error}<span class="chip warn" title={s.error}>⚠ fehlgeschlagen</span>{/if}
                    </div>
                    {#if stepNote(e, s)}<p class="step-note">{stepNote(e, s)}</p>{/if}
                    {#if s.messages?.length}
                      <ol class="messages">
                        {#each s.messages as m, k (k)}
                          <li class={m.level} class:hit={isHit(m.text)}>
                            <span class="tag" title={m.tag ? 'Diese Zeile zählt für den Chip mit diesem Symbol' : ''}
                              >{TAG_ICON[m.tag] ?? ''}</span
                            ><span>{m.text}{#if m.count > 1}<span class="times"> ×{m.count}</span>{/if}</span>
                          </li>
                        {/each}
                      </ol>
                    {/if}
                  </div>
                {/each}
                {#if e.settings}<p class="legend">⚙ {settingsText(e.settings)}</p>{/if}
                <p class="legend">Zeilen mit Symbol ergeben die Chips mit demselben Symbol oben.</p>
              </div>
            {:else if open && e.messages?.length}
              <!-- der genaue Text, den der Bot in diesem Lauf gemeldet hat; Klicks darin klappen nicht zu -->
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
              <ol class="messages" onclick={(ev) => ev.stopPropagation()}>
                {#each e.messages as m, j (j)}
                  <li class={m.level} class:hit={isHit(m.text)}>
                    <span class="tag" title={m.tag ? 'Diese Zeile zählt für den Chip mit diesem Symbol' : ''}
                      >{TAG_ICON[m.tag] ?? ''}</span
                    ><span>{m.text}{#if m.count > 1}<span class="times"> ×{m.count}</span>{/if}</span>
                  </li>
                {/each}
              </ol>
              <p class="legend">Zeilen mit Symbol ergeben die Chips mit demselben Symbol oben.</p>
            {/if}
          </li>
        {/each}
      </ul>
      {/if}
    {/each}
  {/if}
</div>

<style>
  .log {
    max-width: 900px;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 1rem;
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
  .controls select,
  .controls input[type='date'],
  .controls input[type='search'] {
    background: var(--panel);
    color: inherit;
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.35rem 0.6rem;
    font: inherit;
    font-size: 0.85rem;
  }
  .controls input[type='search'] {
    flex: 1 1 13rem;
    max-width: 18rem;
  }
  .range {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.85rem;
  }
  .result {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    margin: 0.7rem 0 0;
    font-size: 0.88rem;
  }
  .result .fail {
    color: var(--danger);
  }
  .result button {
    font-size: 0.8rem;
    padding: 0.2rem 0.6rem;
  }
  .hint {
    color: var(--muted);
    font-size: 0.82rem;
    margin: 0.6rem 0 1rem;
  }
  .empty {
    color: var(--muted);
    padding: 2rem;
    text-align: center;
  }
  .day {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    margin: 1.2rem 0 0.5rem;
    padding: 0;
    border: none;
    background: none;
    color: var(--muted);
    font-size: 0.95rem;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }
  .retry {
    font-size: 0.85rem;
  }
  .day .count {
    font-size: 0.75rem;
    font-weight: 500;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  ul > li {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: 0.8rem;
    padding: 0.6rem 0.8rem;
    background: var(--panel);
    border: 1px solid var(--border);
    border-left: 3px solid var(--border);
    border-radius: var(--radius);
  }
  ul > li.outside {
    border-left-color: var(--warn);
  }
  ul > li.bot {
    border-left-color: var(--accent);
  }
  .toggle {
    margin-top: 0.2rem;
    color: var(--muted);
    font-size: 0.75rem;
  }
  ul > li.clickable {
    cursor: pointer;
  }
  ul > li.clickable:hover {
    border-color: var(--accent);
  }
  ul > li.failed {
    border-left-color: var(--danger);
  }
  .dur {
    color: var(--muted);
  }
  .src.fail {
    color: var(--danger);
  }
  .steps {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    cursor: auto;
  }
  .step {
    border-left: 2px solid var(--border);
    padding-left: 0.6rem;
  }
  .step.failed {
    border-left-color: var(--danger);
  }
  .step-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    margin-bottom: 0.3rem;
  }
  .step-name {
    font-weight: 700;
    font-size: 0.85rem;
  }
  .ms {
    font-size: 0.72rem;
    color: var(--muted);
    margin-right: 0.3rem;
  }
  .step-note {
    margin: 0 0 0.3rem;
    font-size: 0.8rem;
    color: var(--warn);
  }
  .messages {
    grid-column: 1 / -1;
    margin: 0;
    padding: 0.5rem 0.7rem;
    list-style: none;
    background: var(--panel-2);
    border-radius: 8px;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 0.78rem;
    line-height: 1.5;
    overflow-x: auto;
  }
  .messages li {
    display: grid;
    grid-template-columns: 1.6rem minmax(0, 1fr);
    white-space: pre-wrap;
  }
  .messages .tag {
    font-family: system-ui, sans-serif;
  }
  .legend {
    grid-column: 1 / -1;
    margin: -0.3rem 0 0;
    font-size: 0.72rem;
    color: var(--muted);
  }
  .messages li.warning {
    color: var(--warn);
  }
  .messages li.error {
    color: var(--danger);
  }
  .messages .times {
    color: var(--muted);
  }
  .when {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .time {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .src {
    font-size: 0.78rem;
    color: var(--muted);
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
  }
  .chip {
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.1rem 0.55rem;
  }
  .chip.quest {
    font-weight: 700;
    color: var(--accent-strong);
    border-color: var(--accent);
  }
  .chip.act {
    background: none;
    border-style: dashed;
  }
  .chip.warn {
    color: var(--warn);
    border-color: var(--warn);
  }
  .chip.hit,
  .messages li.hit {
    background: color-mix(in srgb, var(--accent) 22%, transparent);
  }
  .chip.plus {
    color: var(--accent-strong);
  }
  .chip.minus {
    color: var(--danger);
  }
  .more {
    font-size: 0.78rem;
    border: none;
    background: none;
    color: var(--muted);
    cursor: pointer;
    text-decoration: underline;
  }
  @media (max-width: 520px) {
    ul > li {
      grid-template-columns: 1fr;
      gap: 0.3rem;
    }
    .when {
      flex-direction: row;
      gap: 0.6rem;
    }
  }
</style>
