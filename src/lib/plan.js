// Der Anbauplan der Gärten (Zeile "plants:" der Notiz). Ein Eintrag ist eine Questreihe ("Bonsai", "Stadtpark bis 48"),
// eine Pflanze mit Menge ("Basilikum bis 12000") oder eine Pflanze, die alle freien Felder füllt ("Tomate").
// plantOnce entscheidet wie plan.py im Bot; planRows spielt damit die nächsten Wochen durch und sagt je Eintrag, was
// noch fehlt und wann er fertig ist.

const SEEDS = 10; // so viele je Pflanze zieht der Bot über den Bedarf einer Quest hinaus, als Saatgut für danach
const LEND = 86400; // Sekunden: was länger wächst, verleiht der Bot nicht aus dem Vorrat einer Quest
const WATERED = 0.8; // Anteil der Zeit, den gegossene Pflanzen brauchen, falls der Bot gerade nichts messen konnte
const HORIZON = 120 * 86400_000; // weiter rechnet die Vorschau nicht

export function parseEntry(entry) {
  const m = entry.trim().match(/^(.+?)\s+bis\s+(\d[\d.]*)$/i);
  return m ? { name: m[1], limit: Number(m[2].replaceAll('.', '')) } : { name: entry.trim(), limit: null };
}
export const formatEntry = ({ name, limit }) => (limit == null ? name : `${name} bis ${limit}`);

// Aufträge (Questreihen und Mengen) und die Pflanzen für die übrigen Felder. Die Seite schreibt diese immer ans Ende:
// Was hinter einer Pflanze ohne Menge steht, käme erst dran, wenn das Regal von ihr leer ist.
export function splitPlan(entries, seriesNames) {
  const series = new Set(seriesNames.map((n) => n.toLowerCase()));
  const fills = (e) => parseEntry(e).limit == null && !series.has(e.trim().toLowerCase());
  return { orders: entries.filter((e) => !fills(e)), rest: entries.filter(fills) };
}

// Neuer Auftrag ans Ende; steht die Reihe oder Pflanze schon da, bekommt sie die neue Grenze
export function addOrder(orders, order) {
  const at = orders.findIndex((e) => parseEntry(e).name === order.name);
  return at < 0 ? [...orders, formatEntry(order)] : orders.with(at, formatEntry(order));
}

// Verschiebt einen Eintrag in die Lücke gap (0 = ganz nach oben, Länge = ans Ende)
export function moveTo(list, from, gap) {
  const to = gap > from ? gap - 1 : gap;
  return list.toSpliced(from, 1).toSpliced(to, 0, list[from]);
}

// Sekunden, bis es target Pflanzen sind, wenn sie alle Felder bekommt; 0, wenn das nicht geht
function duration({ plants, fields, shelf, coming }, name, target) {
  if (!plants[name]) return 0;
  const [seconds, crop, size] = plants[name];
  const atOnce = Math.floor(fields / size);
  let have = (shelf[name] ?? 0) + (coming[name] ?? 0);
  let rounds = 0;
  while (have < target) {
    const gain = Math.min(have, atOnce) * (crop - 1);
    if (gain <= 0) return 0;
    if (have >= atOnce) return (rounds + Math.ceil((target - have) / gain)) * seconds; // ab hier sind alle Runden gleich
    have += gain;
    rounds += 1;
  }
  return rounds * seconds;
}

// Je Quest: order = ihre Pflanzen, die langwierigste zuerst; ready = Quests, für die alles im Regal liegt; kept = was
// von den Quests im Regal bleiben soll: Mengen, die da sind und deren Anbau die Quest aufhalten würde.
function readyQuests(goals, state) {
  const ready = new Set();
  const kept = {};
  const needed = {};
  const order = goals.map(({ wants, quest }, i) => {
    const names = Object.keys(wants);
    if (!quest) return names;
    const seconds = {};
    for (const n of names) {
      needed[n] = (needed[n] ?? 0) + wants[n];
      seconds[n] = duration(state, n, needed[n]);
    }
    const left = Math.max(0, ...Object.values(seconds));
    const there = names.filter((n) => (state.shelf[n] ?? 0) >= needed[n]);
    if (there.length === names.length) ready.add(i);
    for (const n of there) if (state.plants[n]?.[0] > left) kept[n] = (kept[n] ?? 0) + wants[n];
    return names.sort((a, b) => seconds[b] - seconds[a]);
  });
  return { ready, kept, order };
}

// Bepflanzt die freien Felder. goals: [{ quest, wants: { Name: Menge, null = so viel wie möglich } }]; state: { plants:
// { Name: [Sekunden, Ernte, Felder] }, fields (alle), free, shelf, coming (Ernte dessen, was wächst) } wird
// fortgeschrieben.
export function plantOnce(goals, state) {
  const { plants, shelf, coming } = state;
  const { ready, kept, order } = readyQuests(goals, state);
  const planted = [];
  for (const careful of [true, false]) {
    const needed = {};
    goals.forEach(({ quest, wants }, goal) => {
      for (const name of order[goal]) {
        const amount = wants[name];
        if (quest) needed[name] = (needed[name] ?? 0) + amount;
        if (ready.has(goal) || !state.free || !plants[name]) continue;
        const [seconds, crop, size] = plants[name];
        const have = shelf[name] ?? 0;
        let count = have - (careful || seconds > LEND ? (kept[name] ?? 0) : 0);
        if (amount != null) {
          const missing = (quest ? needed[name] : amount) - have - (coming[name] ?? 0);
          if (missing <= 0 || crop <= 1) continue;
          count = Math.min(count, Math.ceil((missing + (quest ? SEEDS : 0)) / (crop - 1)));
        }
        count = Math.min(count, Math.floor(state.free / size));
        if (count <= 0) continue;
        state.free -= count * size;
        shelf[name] = have - count;
        coming[name] = (coming[name] ?? 0) + count * crop;
        planted.push({ goal, name, count });
      }
    });
  }
  return planted;
}

// Je Ziel: at = wann alles im Regal liegt (null: nicht absehbar), planted = kam es überhaupt dran.
// garden: { fields, plants, watered, stock, growing: [{ name, count, at (ms) }] }
function forecast(goals, garden, now) {
  const { plants, fields, watered } = garden;
  const state = { plants, fields, free: fields, shelf: { ...garden.stock }, coming: {} };
  let growing = garden.growing.filter((g) => plants[g.name]).map((g) => ({ ...g, at: Math.max(g.at, now) }));
  for (const { name, count } of growing) {
    state.free -= count * plants[name][2];
    state.coming[name] = (state.coming[name] ?? 0) + count * plants[name][1];
  }
  state.free = Math.max(0, state.free);
  const firstHarvests = Math.max(now, ...growing.map((g) => g.at)); // so lange mindestens, damit jedes Feld einmal frei war
  const result = goals.map(() => ({ at: null, planted: false }));
  const finite = goals.map(({ wants }) => Object.values(wants).every((n) => n != null));

  for (let time = now; time <= now + HORIZON; ) {
    const { ready } = readyQuests(goals, state);
    goals.forEach(({ quest, wants }, i) => {
      const done = quest ? ready.has(i) : finite[i] && Object.entries(wants).every(([n, amount]) => (state.shelf[n] ?? 0) >= amount);
      if (done) result[i].at ??= time;
    });
    for (const { goal, name, count } of plantOnce(goals, state)) {
      result[goal].planted = true;
      growing.push({ name, count, at: time + plants[name][0] * 1000 * (watered ?? WATERED) });
    }
    if (!growing.length || (time >= firstHarvests && result.every((r, i) => !finite[i] || r.at != null))) break;
    time = Math.min(...growing.map((g) => g.at));
    for (const { name, count } of growing.filter((g) => g.at <= time)) {
      const [, crop, size] = plants[name];
      state.free += count * size;
      state.coming[name] -= count * crop;
      state.shelf[name] = (state.shelf[name] ?? 0) + count * crop;
    }
    growing = growing.filter((g) => g.at > time);
  }
  return result;
}

// Die Einträge für die Anzeige: [{ name, limit, kind: 'series' | 'plant' | 'unknown', state, nr (Quest), missing: { Name:
// Menge }, others, until (wie planSeries, null nach Ablauf), stuck: [{ name, why: 'level' | 'gain' | 'seeds' }], at (ms)
// }]. series: planSeries aus data.js; garden: null = der Bot hat noch keine Gartendaten geliefert, dann ohne Mengen und
// Zeiten. state:
// unknown | done (Reihe oder letzte Quest erledigt) | later (Reihe steht weiter oben) | none (Quest ohne Gartenpflanzen) |
// ready (alle Pflanzen liegen im Regal) | open | blocked (ein Eintrag davor füllt alle Felder) | fill (füllt den Rest) | idle (kommt
// vorerst nicht dran)
export function planRows(entries, { series, garden, now }) {
  const bySeries = new Map(series.map((s) => [s.name.toLowerCase(), s]));
  const byPlant = new Map(Object.keys(garden?.plants ?? {}).map((n) => [n.toLowerCase(), n]));
  const goals = [];
  const active = new Set();
  const rows = entries.map((entry) => {
    const { name, limit } = parseEntry(entry);
    const s = bySeries.get(name.toLowerCase());
    if (s) {
      const until = s.until && new Date(s.until).getTime() > now ? s.until : null;
      const row = { name: s.name, limit, kind: 'series', nr: s.nr, others: s.others, until };
      if (s.nr == null || (limit != null && limit < s.nr)) return { ...row, state: 'done' };
      if (active.has(s)) return { ...row, state: 'later' };
      active.add(s);
      if (!garden) return { ...row, state: 'open' };
      if (!Object.keys(s.needs).length) return { ...row, state: 'none' };
      return { ...row, goal: goals.push({ quest: true, wants: s.needs }) - 1 };
    }
    const plant = garden ? byPlant.get(name.toLowerCase()) : name;
    if (!plant) return { name, limit, kind: 'unknown', state: 'unknown' };
    const row = { name: plant, limit, kind: 'plant' };
    if (!garden) return { ...row, state: limit == null ? 'fill' : 'open' };
    return { ...row, goal: goals.push({ quest: false, wants: { [plant]: limit } }) - 1 };
  });
  if (!goals.length) return rows;

  const times = forecast(goals, garden, now);
  const have = (name) => garden.stock[name] ?? 0;
  const used = {}; // was die Quests davor von derselben Pflanze brauchen
  return rows.map(({ goal, ...row }) => {
    if (goal == null) return row;
    const { quest, wants } = goals[goal];
    const { at, planted } = times[goal];
    if (!quest && row.limit == null) return { ...row, state: planted ? 'fill' : 'idle' };
    const missing = {};
    for (const [name, amount] of Object.entries(wants)) {
      const short = Math.min(amount, amount + (quest ? (used[name] ?? 0) : 0) - have(name));
      if (quest) used[name] = (used[name] ?? 0) + amount;
      if (short > 0) missing[name] = short;
    }
    const names = Object.keys(missing);
    if (!names.length) return { ...row, state: 'ready', missing, at };
    const grows = (name) => garden.growing.some((g) => g.name === name);
    const stuck = names.flatMap((name) => {
      const why = !garden.plants[name] ? 'level' : garden.plants[name][1] <= 1 ? 'gain' : !have(name) && !grows(name) ? 'seeds' : null;
      return why ? [{ name, why }] : [];
    });
    return { ...row, state: at == null && !planted && !stuck.length ? 'blocked' : 'open', missing, stuck, at };
  });
}

// Die offenen Quests zum Anklicken: [{ name, nr, state, stuck, at (ms, wenn nur sie angebaut wird) }], die schnellste
// zuerst, am Ende, was schon im Regal liegt. Quests ohne Gartenpflanzen fehlen.
export function questOffers(series, garden, now) {
  const rank = (r) => (r.state === 'ready' ? Infinity : (r.at ?? Number.MAX_VALUE));
  return series
    .filter((s) => s.nr != null)
    .map((s) => planRows([s.name], { series, garden, now })[0])
    .filter((r) => r.state !== 'none')
    .sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
}
