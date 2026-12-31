// Die Notiz im Spiel steuert den Bot (daily.py liest sie). Hier stehen alle Zeilen, die er kennt, mit seinem Standard:
// Eine Zeile mit dem Standardwert ist unnötig und fehlt in der erzeugten Notiz.

import { formatEntry, parseEntry } from './plan.js';

// wide: geht auf der Seite über die ganze Breite
export const GROUPS = [
  {
    title: '🌱 Anbauplan',
    wide: true,
    fields: [
      {
        key: 'plants',
        line: 'plants:',
        type: 'plan',
        def: [],
        label: 'Anbauplan',
        help: 'Oben zuerst: Ist für einen Auftrag genug im Regal oder schon gepflanzt, bekommt der nächste die freien Felder. Die Quests gibst du ab, danach macht der Bot mit der nächsten der Reihe weiter.',
      },
      { key: 'gardenBuyLimit', line: 'gardenBuyLimit:', type: 'num', unit: 'wT', def: 0, spend: true, label: 'Kauft Pflanzen bis', help: 'Je Lauf, nur was für die freien Felder fehlt. 0: nur aus dem Regal.' },
    ],
  },
  {
    title: '🌻 Gärten',
    fields: [
      { key: 'boosters', line: 'isBooster:', type: 'bool', def: false, label: 'Wachstums-Dekos auslösen', help: 'Nur wenn es sich für den Garten lohnt.' },
      { key: 'wimpDeclineAbove', line: 'wimpDeclineAbove:', type: 'num', unit: 'wT', def: 0, label: 'Wimps ablehnen über', help: 'Große Aufträge kosten viel Bestand. 0: keine ablehnen.' },
    ],
  },
  {
    title: '💧 Wassergarten',
    wide: true,
    fields: [
      { key: 'aqua', line: 'isAqua:', type: 'bool', def: false, label: 'Unkraut entfernen und bepflanzen', help: 'Ernten und gießen macht er immer.' },
      {
        key: 'aquaPlants',
        line: 'aquaPlants:',
        type: 'plan',
        def: ['gelbe Teichrose', 'Sumpfdotterblume'],
        needs: 'aqua',
        label: 'Anbauplan Wassergarten',
        help: 'Funktioniert wie der Anbauplan der Gärten. Jede Pflanze wächst nur im Wasser oder nur am Rand, ein Auftrag belegt also nur Felder seines Teils. Fehlende Pflanzen kauft der Bot bis zum Limit.',
      },
      { key: 'aquaBuyLimit', line: 'aquaBuyLimit:', type: 'num', unit: 'wT', def: 0, spend: true, needs: 'aqua', label: 'Kauft Pflanzen bis', help: 'Je Lauf. 0: nur aus dem Regal.' },
    ],
  },
  {
    title: '⛏ Mine',
    fields: [
      { key: 'mine', line: 'isMine:', type: 'bool', def: true, label: 'Mine betreiben', help: 'Abbauen, Schmuck herstellen, Arbeiter füttern.' },
      { key: 'mineBuyLimit', line: 'mineBuyLimit:', type: 'num', unit: 'wT', def: 1000, spend: true, needs: 'mine', label: 'Kauft Futter bis', help: 'Je Lauf, nur wenn das Regal nichts übrig hat. 0: nur aus dem Regal.' },
    ],
  },
  {
    title: '🐦 Vogelpost',
    fields: [
      { key: 'birds', line: 'isBirds:', type: 'bool', def: true, label: 'Vogelpost betreiben', help: 'Aufträge abholen, Vögel füttern und losschicken. In ein leeres Haus kommt der einfache Vogel für 1.000 wT, sobald ein Auftrag für ihn frei ist. Nie Coins, Häuser, Ausbauten oder Wettbewerb.' },
      { key: 'birdBuyLimit', line: 'birdBuyLimit:', type: 'num', unit: 'wT', def: 1000, spend: true, needs: 'birds', label: 'Kauft Pflanzen bis', help: 'Je Lauf für Aufträge und Futter, nur was das Regal neben den Quests nicht übrig hat. Neue Vögel zählen nicht dazu. 0: nur aus dem Regal.' },
    ],
  },
  {
    title: '🍄 Pilzzucht',
    fields: [
      { key: 'mushrooms', line: 'isMushrooms:', type: 'bool', def: true, label: 'Pilzzucht betreiben', help: 'Reifen Pilz ernten, den nächsten starten und ihn pflegen, sobald es wieder geht. Die Pflege kostet je Art und 8 Stunden 200 bis 600 wT. Nie Coins oder Sporen; Level, bessere Pflege und Quests machst du.' },
      { key: 'mushroomBuyLimit', line: 'mushroomBuyLimit:', type: 'num', unit: 'wT', def: 0, needs: 'mushrooms', label: 'Kauft Pilze bis', help: 'Für den Start eines Monsterpilzes, also etwa einmal in 7 Tagen: Er braucht 1.300 Champignons, die kosten im Shop zusammen rund 42.000 wT. Reicht das Limit nicht für alle, kauft der Bot keine. 0: nur aus dem Regal.' },
    ],
  },
  {
    title: '🌳 Park, Bienen und Bonsai',
    fields: [
      { key: 'park', line: 'isPark:', type: 'bool', def: false, label: 'Stadtpark', help: 'Kasse leeren und abgelaufene Dekos neu kaufen.' },
      { key: 'bees', line: 'bienen (1=2h,2=8h, 3=24h):', type: 'choice', def: -1, options: [[-1, 'aus'], [1, '2 Stunden'], [2, '8 Stunden'], [3, '24 Stunden']], label: 'Bienen ausschicken' },
      {
        key: 'beeSwitch',
        line: 'isBeeSwitch:',
        type: 'bool',
        def: false,
        needs: 'bees',
        label: 'Bienenstöcke umstellen',
        help: 'Auf die angebaute Pflanze, die gerade am meisten Honig bringt, ab 100 Pflanzen. Kostet 1.000 wT je Stock, höchstens alle zwei Tage; Coins gibt der Bot dafür nie aus.',
      },
      { key: 'bonsaiCutLevel', line: 'bonsaiCutLvl:', type: 'num', min: 1, def: 2, label: 'Bonsai fertig ab Stufe' },
      { key: 'bonsaiZen', line: 'bonsaiIsUseZen:', type: 'bool', def: false, label: 'Für Bonsais auch Zen-Punkte ausgeben' },
    ],
  },
  {
    title: '🎲 Spiele und Events',
    fields: [
      { key: 'minigames', line: 'isMiniGame:', type: 'bool', def: false, label: 'Minispiele' },
      { key: 'seasonPass', line: 'isSeasonPass:', type: 'bool', def: true, label: 'Saisonale Reise', help: 'Gratis-Belohnungen abholen, Wimp-Aufgaben erledigen.' },
      { key: 'snowball', line: 'isSnowball:', type: 'bool', def: true, label: 'Schneeballschlacht' },
      { key: 'infinityLimit', line: 'infinityQuestLimit:', type: 'num', unit: 'wT', def: null, label: 'Infinity-Quest ab', help: 'Leer: aus. Sonst macht er sie, sobald dein Kontostand so hoch ist; sie kosten viel Geld.' },
    ],
  },
  {
    title: 'Bot',
    fields: [{ key: 'stopped', line: 'isStop:', type: 'bool', def: false, label: '⏸ Bot anhalten', help: 'Er macht dann nichts mehr, bis du ihn wieder einschaltest.' }],
  },
];
export const FIELDS = GROUPS.flatMap((g) => g.fields);

const number = new Intl.NumberFormat('de-DE');

// Einstellungen eines Laufs (settings im Protokoll) als Werte der Seite. names: richtige Schreibweise der Pflanzen und
// Questreihen (in der Notiz ist sie egal).
export function fromRun(run, names = []) {
  const byLower = new Map(names.map((n) => [n.toLowerCase(), n]));
  const known = { ...run, bonsaiZen: (run.bonsaiPrices ?? []).includes('zen_points') };
  return Object.fromEntries(
    FIELDS.map((f) => {
      const value = known[f.key] ?? f.def;
      if (f.type !== 'plan') return [f.key, value];
      return [
        f.key,
        value.map((entry) => {
          const { name, limit } = parseEntry(entry);
          return formatEntry({ name: byLower.get(name.toLowerCase()) ?? name, limit });
        }),
      ];
    }),
  );
}

// Suche nach einer Pflanze: jedes Wort muss vorkommen, Umlaute gehen auch als a oder ae. Was mit der Eingabe anfängt,
// steht vorn, danach Wortanfänge, dann der Rest; sonst bleibt die Reihenfolge.
const spelled = { ä: 'ae', ö: 'oe', ü: 'ue' };
const plain = (text) => text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '');
const spellings = (name) => [plain(name), plain(name.toLowerCase().replace(/[äöü]/g, (c) => spelled[c]))];
export function findPlants(names, query) {
  const q = plain(query.trim());
  const words = q.split(/\s+/);
  const rank = (name) => {
    const forms = spellings(name);
    if (!forms.some((s) => words.every((w) => s.includes(w)))) return -1;
    if (forms.includes(q)) return 0;
    if (forms.some((s) => s.startsWith(q))) return 1;
    return forms.some((s) => ` ${s}`.includes(` ${q}`)) ? 2 : 3;
  };
  return names
    .map((name) => [q ? rank(name) : 0, name])
    .filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0])
    .map(([, name]) => name);
}

// Eingabe für einen Auftrag im Anbauplan: { hits, limit: bis zu dieser Quest oder so viele im Regal, count: so viele
// anpflanzen (null: so nicht gemeint) }. "basilikum bis 12.000" ist limit, "34 zwiebel" und "zwiebel +34" sind count,
// "zwiebel 34" kann beides heißen.
export function findOrder(names, query) {
  const q = query.trim();
  const numberFirst = q.match(/^(?<number>\d[\d.]*)\s*[x×]?(?:\s+(?<name>.*?)(?:\s+(?:an)?pflanzen)?)?$/i);
  const match = numberFirst ?? q.match(/^(?<name>.*?)(?:(?<how>\s*\+\s*|\s+bis\s+|\s+)(?<number>\d[\d.]*)|\s*\+|\s+bis)?$/i);
  const { name = '', number, how = '+' } = match.groups;
  const value = number ? Number(number.replaceAll('.', '')) : null;
  return { hits: findPlants(names, name), limit: how.trim() === '+' ? null : value, count: /bis/i.test(how) ? null : value || null };
}

// Eine Zeile, die ohne eine andere nichts bewirkt (needs), und diese ist aus (-1: Auswahl "aus")
export const isOff = (f, values) => !!f.needs && (!values[f.needs] || values[f.needs] === -1);

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

export function changed(before, after) {
  return FIELDS.filter((f) => !same(before[f.key], after[f.key])).map((f) => f.key);
}

export function toNote(values) {
  return FIELDS.flatMap((f) => {
    const value = values[f.key];
    if (value == null || same(value, f.def)) return [];
    if (!Array.isArray(value)) return [`${f.line} ${value}`];
    return value.length ? [`${f.line} ${value.join(', ')}`] : [];
  }).join('\n');
}

// Was wahrscheinlich ein Versehen ist (value null: leeres Zahlenfeld, bei def null heißt das aus): [{key, text}]
// known: alle Pflanzen und Questreihen, series: nur die Questreihen, beePlants: Pflanzen, die Honig geben (null: nicht
// bekannt), needs: { Reihe: [Pflanzen ihrer offenen Quest] }
export function warnings(values, { money = null, known = [], series = [], beePlants = null, needs = {} } = {}) {
  const names = new Set(known.map((n) => n.toLowerCase()));
  return FIELDS.flatMap((f) => {
    const value = values[f.key];
    const warn = (text) => [{ key: f.key, text }];
    if (isOff(f, values)) return [];
    if (f.key === 'stopped' && value) return warn('Der Bot macht damit gar nichts mehr.');
    if (f.type === 'num' && value == null) return f.def == null ? [] : warn(`Ohne Zahl nimmt der Bot den Standard: ${number.format(f.def)}.`);
    if (f.min && value < f.min) return warn(`Mindestens ${f.min}.`);
    if (f.key === 'infinityLimit' && money != null && value <= money)
      return warn('Dein Kontostand liegt darüber: Der Bot gibt sofort Geld für offene Infinity-Quests aus.');
    if (f.spend && money != null && value > money) return warn('Das ist mehr als dein Kontostand, also praktisch kein Limit.');
    if (f.key === 'beeSwitch' && value && beePlants) {
      const grown = values.plants.map((e) => parseEntry(e).name).flatMap((name) => needs[name] ?? [name]);
      if (!grown.some((name) => beePlants.includes(name)))
        return warn(`Nichts aus deinem Anbauplan gibt Honig, die Stöcke bleiben, wie sie sind. Honig geben zurzeit: ${beePlants.join(', ')}.`);
    }
    if (f.type !== 'plan') return [];
    if (!value.length) return f.def.length ? warn(`Ohne Auswahl nimmt der Bot ${f.def.join(' und ')}.`) : warn('Ohne Eintrag bleiben die Gärten nach der Ernte leer.');
    const entries = value.map(parseEntry);
    const wrong = names.size ? entries.filter((e) => !names.has(e.name.toLowerCase())).map((e) => e.name) : [];
    if (wrong.length) return warn(`Kennt der Bot nicht: ${wrong.join(', ')}`);
    if (!entries.some((e) => e.limit == null && !series.includes(e.name)))
      return warn('Ohne Pflanze für die übrigen Felder bleiben sie leer, sobald für alle Aufträge genug wächst.');
    return [];
  });
}
