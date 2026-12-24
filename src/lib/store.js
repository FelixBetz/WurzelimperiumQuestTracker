// Nur noch UI-Einstellungen (Filter etc.) – reiner In-Memory-State, kein
// localStorage. Der Fortschritt selbst ist read-only und kommt aus
// src/data/progress.json bzw. dem Live-Stand (siehe data.js).
import { writable } from 'svelte/store';
import { level } from './data.js';

// true, solange im Tab „Einstellungen“ etwas geändert ist: dann lädt sich die Seite nach einem Lauf nicht neu.
export const unsaved = writable(false);

export const settings = writable({
  // Startwert aus dem Live-Stand bzw. progress.json ("level").
  level,
  hideCompleted: true,
  recoMode: 'current', // 'current' = aktuelle Quest je Reihe, 'open' = alle offenen
  recoRespectLevel: true,
  showForecast: true, // Level-Prognose in Kopfzeile und Punkte-Chart
  chartRange: 'all', // Zeitraum der Charts im Verlauf: 'all' | 'week' | '3m' | '6m' | 'year'
});
