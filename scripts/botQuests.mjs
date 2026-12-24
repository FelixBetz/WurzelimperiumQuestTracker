// Schreibt den Bedarf der Quests, die das Spiel dem Bot nicht (immer) nennt, in den Ordner des Bots (quests.json):
// { "Name der Reihe": [{ Name: Menge }, ... je Quest] }, ohne Dekos, Wurzeltaler und Material der Mine.
// Aufruf im Ordner des Trackers: node scripts/botQuests.mjs <Ordner des Bots>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const SERIES = [
  'traditionelle-questreihe',
  'kakteenquestreihe-echino-reihe',
  'kakteenquestreihe-bighead-reihe',
  'kakteenquestreihe-opuntia-reihe',
  'kakteenquestreihe-saguaro-reihe',
  'mine',
  'wassergarten',
];
const target = process.argv[2];
if (!target) throw new Error('Ordner des Bots fehlt');

// data.js löst die Schreibweisen der Quests in die Namen im Regal auf
const server = await createServer({ server: { middlewareMode: true }, logLevel: 'error', appType: 'custom' });
try {
  const { seriesById, stockDemand } = await server.ssrLoadModule('/src/lib/data.js');
  const lines = SERIES.map((id) => {
    const s = seriesById.get(id);
    const quests = s.quests.map((q) =>
      JSON.stringify(Object.fromEntries([...stockDemand([q])].map(([name, d]) => [name, d.needed]))),
    );
    return `  ${JSON.stringify(s.name)}: [\n    ${quests.join(',\n    ')}\n  ]`;
  });
  writeFileSync(join(target, 'quests.json'), `{\n${lines.join(',\n')}\n}\n`);
} finally {
  await server.close();
}
