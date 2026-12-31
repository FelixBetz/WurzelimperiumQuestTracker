// Level und die Punkte, ab denen sie gelten (aus der Level-Tabelle des Spiels).
export const LEVELS = [
  ['Salatschleuderer', 0],
  ['Erbsenzähler', 300],
  ['Tomatendealer', 1_000],
  ['Zwiebeltreter', 5_000],
  ['Erntehelfer', 15_000],
  ['Kartoffelschäler', 40_000],
  ['Grünzeugvertreter', 100_000],
  ['Maulwurfjäger', 200_000],
  ['Kleingärtner', 350_000],
  ['Blaubeerbaron', 550_000],
  ['Vogelscheucher', 800_000],
  ['Rosenkavalier', 1_500_000],
  ['Gemüseguru', 2_500_000],
  ['Kirschkernspucker', 4_500_000],
  ['Zaunkönig', 7_500_000],
  ['Walnusswächter', 15_000_000],
  ['Lilienlobbyist', 22_000_000],
  ['Orchideenzüchter', 30_000_000],
  ['Krokuspokus', 40_000_000],
  ['Unkrautschreck', 55_000_000],
  ['Gerberagerber', 70_000_000],
  ['Wurzelimperator', 99_999_999],
  ['Superimperator', 300_000_000],
  ['Seerosenfee', 450_000_000],
  ['Engelstrompeter', 600_000_000],
  ['Bohnenbaron', 750_000_000],
  ['Superzwerg', 900_000_000],
  ['Gartenminister', 1_050_000_000],
  ['Karottenpapst', 1_200_000_000],
  ['Zwergenfürst', 1_350_000_000],
  ['Maulwurfdompteur', 1_500_000_000],
  ['Kräuterfee', 1_650_000_000],
  ['Bärlauchbaron', 1_800_000_000],
  ['Minzenminister', 1_950_000_000],
  ['Salbeisenator', 2_100_000_000],
  ['Lavendelliebhaber', 2_250_000_000],
  ['Knöterichkönig', 2_400_000_000],
  ['Kakaokaiser', 2_550_000_000],
  ['Gurkengigant', 2_700_000_000],
  ['Kaffeekrösus', 2_850_000_000],
  ['Rotkohlregent', 3_000_000_000],
  ['Paprikaprinz', 3_150_000_000],
  ['Orangenoberhaupt', 3_300_000_000],
  ['Himbeerherrscher', 3_450_000_000],
  ['Zwergenmonarch', 3_600_000_000],
  ['Disteldirigent', 3_900_000_000],
  ['Wegwartenwärter', 4_200_000_000],
  ['Schwertlilienfechter', 4_800_000_000],
  ['Moorlilienmagier', 5_400_000_000],
  ['Heidenelkenherrscher', 6_000_000_000],
  ['Leberblümchenlobbyist', 6_600_000_000],
  ['Schwanenblumenpflücker', 7_200_000_000],
  ['Teufelsabbissflorist', 7_800_000_000],
  ['Schlüsselblumensammler', 8_400_000_000],
  ['Klatschmohnkönig', 9_000_000_000],
  ['Ehrenpreisehrengast', 9_600_000_000],
  ['Steinpilzsammler', 10_200_000_000],
  ['Speisemorchelverspeiser', 10_800_000_000],
  ['Pfifferlingpfadfinder', 11_400_000_000],
  ['Riesenträuschlingträumer', 12_000_000_000],
  ['Kräuter-Seitling-Ernter', 12_600_000_000],
  ['Besenheidenbeschützer', 13_200_000_000],
  ['Fieberkleefee', 13_800_000_000],
  ['Gießkannengeneral', 14_400_000_000],
  ['Kompostkönig', 15_000_000_000],
  ['Kürbiskaiser', 15_750_000_000],
  ['Reisritter', 16_500_000_000],
  ['Heidelbeerenherrscher', 17_250_000_000],
  ['Obstoberhaupt', 18_000_000_000],
  ['Radieschenregent', 19_000_000_000],
  ['Mirabellenmeister', 20_000_000_000],
  ['Erdbeerenexperte', 21_000_000_000],
  ['Sonnenblumensachkundiger', 22_000_000_000],
  ['Spinatspezialist', 23_000_000_000],
  ['Pfingstrosenprofi', 24_000_000_000],
  ['Brombeerenbewanderter', 25_000_000_000],
  ['Johannisbeerenjustiziar', 26_000_000_000],
  ['Saatstratege', 27_500_000_000],
  ['Beetbaron', 29_000_000_000],
  ['Ackerarrangeur', 30_500_000_000],
  ['Keimkoryphäe', 32_000_000_000],
  ['Aussaatartist', 33_500_000_000],
  ['Düngerdirigent', 35_000_000_000],
  ['Humushauptmann', 36_500_000_000],
  ['Knospenkenner', 38_000_000_000],
  ['Pflanzenprinz', 40_000_000_000],
  ['Gartengigant', 42_000_000_000],
];

const DAY = 86_400_000;
// Zeiträume der Prognose in vollen Tagen
const SPANS = [
  { span: '1 Woche', short: '1W', length: 7 },
  { span: '2 Wochen', short: '2W', length: 14 },
  { span: '1 Monat', short: '1M', length: 30 },
];

// Bereiche mit eigenem Level (levels in status.json, earned je Tag in history.json). unit: was das Level steigen lässt
export const AREAS = [
  { key: 'mine', name: 'Mine', unit: 'Minenhelme' },
  { key: 'bonsai', name: 'Bonsai', unit: 'Zenpunkte' },
  { key: 'birds', name: 'Vogelpost', unit: 'XP' },
  { key: 'mushrooms', name: 'Pilzzucht', unit: 'Sporen' },
];

// Punkte pro Tag zwischen zwei Tageseinträgen { date, points }
function rate(a, b) {
  const days = (new Date(b.date) - new Date(a.date)) / DAY;
  return days > 0 ? (b.points - a.points) / days : null;
}

/**
 * Wann die fehlenden Punkte da sind, aus den Tagen von history.json als { date, points } (ein Eintrag pro Tag).
 * by: je Zeitraum aus SPANS der Schnitt der letzten vollen Tage (der heutige ist noch nicht vorbei) und wann es damit
 * so weit ist; ein Zeitraum fehlt, wenn er keine Punkte brachte oder der Verlauf nicht länger ist als beim vorigen.
 * Reicht der Verlauf nicht für den ganzen Zeitraum, heißt er nach den Tagen, die es gibt ("8 Tage").
 * earliest, latest: Spanne aus der schnellsten und der langsamsten Woche des Monats.
 */
function forecast(missing, days, now) {
  const today = new Date(now).toLocaleDateString('sv-SE'); // JJJJ-MM-TT in Ortszeit, wie die Tage in history.json
  const full = (days ?? []).filter((d) => d.points != null && d.date < today).slice(-SPANS.at(-1).length - 1);
  const weeks = full.slice(7).map((d, i) => rate(full[i], d)).filter((r) => r > 0);
  const at = (r) => (r > 0 ? new Date(now + (missing / r) * DAY) : null);
  const by = SPANS.map(({ span, short, length }) => {
    const part = full.slice(-length - 1);
    const perDay = part.length > 1 ? rate(part[0], part.at(-1)) : null;
    const basedOn = part.length - 1;
    const name = basedOn < length ? `${basedOn} ${basedOn === 1 ? 'Tag' : 'Tage'}` : span;
    return { span: name, short, basedOn, perDay, days: missing / perDay, at: at(perDay) };
  }).filter((b, i, all) => b.at && b.basedOn !== all[i - 1]?.basedOn);
  return {
    by,
    earliest: weeks.length ? at(Math.max(...weeks)) : null,
    latest: weeks.length ? at(Math.min(...weeks)) : null,
  };
}

/** Prognose für das nächste Level des Spielers aus dem Punktestand und history.json; null ohne nächstes Level. */
export function levelForecast(level, points, days, now = Date.now()) {
  const next = LEVELS[level]; // LEVELS[level] ist Level level + 1 (Index 0 = Level 1)
  if (!next || points == null) return null;
  const [name, need] = next;
  const missing = Math.max(0, need - points);
  return { level: level + 1, name, need, missing, ...forecast(missing, days, now) };
}

/**
 * Prognose für das nächste Level eines Bereichs aus AREAS. levels: aus status.json. missing: was noch zu verdienen ist;
 * was schon bereitliegt (spare), zählt mit, obwohl es erst nach dem Einzahlen im Spiel wirkt. need: die Schwelle auf
 * der Skala des insgesamt Verdienten (earned), also auch mit dem, was für anderes ausgegeben wurde.
 * null, wenn es den Bereich nicht gibt oder das höchste Level erreicht ist.
 */
export function areaForecast(key, levels, days, now = Date.now()) {
  const area = levels?.[key];
  if (!(area?.missing > 0)) return null;
  const rest = area.missing - (area.spare ?? 0);
  const missing = Math.max(0, rest);
  const points = (days ?? []).map((d) => ({ date: d.date, points: d.earned?.[key] }));
  return { level: area.level + 1, need: area.earned + rest, missing, ...forecast(missing, points, now) };
}
