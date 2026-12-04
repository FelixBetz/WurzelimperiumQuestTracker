import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Commit des Builds: in GitHub Actions aus GITHUB_SHA, lokal aus git; leer, wenn beides fehlt.
function commit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

const REPO =
  process.env.GITHUB_REPOSITORY && process.env.GITHUB_SERVER_URL
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`
    : 'https://github.com/FelixBetz/WurzelimperiumQuestTracker';

// Beim Build (GitHub Pages) liegt die App unter /<repo-name>/.
// Der Workflow setzt VITE_BASE automatisch auf den Repo-Namen.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? process.env.VITE_BASE || '/WurzelimperiumQuestTracker/' : '/',
  plugins: [svelte()],
  // Für die Fußzeile: wann und aus welchem Commit gebaut, und wo der Code liegt
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __COMMIT__: JSON.stringify(commit()),
    __REPO_URL__: JSON.stringify(REPO),
  },
}));
