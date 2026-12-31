/* Contrôles rapides, sans navigateur : catalogue, correction des réponses, choix des chansons.
   Usage : node --test tests/test_core.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

/* data.js et core.js partagent la portée de la page : on les exécute ensemble, avec les listes de data/ */
const lists = { SONGS_RAW: 'songs', CLASSIC_RAW: 'classical', COUNTRIES_RAW: 'countries' };
const data = read('web/js/data.js').replace(/\/\*__(\w+)__\*\/\s*''/g, (_, name) =>
  JSON.stringify(read(`data/${lists[name]}.txt`)),
);
const context = vm.createContext({});
vm.runInContext(
  `${data}\n${read('web/js/core.js')}
  ;globalThis.api = { SONGS_RAW, CLASSIC_RAW, REGIONS, GENRES, parseSongs, parseClassic, judgeAnswer, simulateGame, imbalance };`,
  context,
);
const { SONGS_RAW, CLASSIC_RAW, REGIONS, GENRES, parseSongs, parseClassic, judgeAnswer, simulateGame, imbalance } =
  context.api;

const lines = (raw) => raw.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const songs = parseSongs(SONGS_RAW);
const classical = parseClassic(CLASSIC_RAW.trim());
const all = songs.concat(classical);
const player = (name, birth, country, genres = []) => ({
  name,
  birth,
  genres,
  res: [{ c: country, from: birth, to: null }],
});

test('catalogue : chaque ligne est lisible, sans doublon', () => {
  assert.equal(songs.length, lines(SONGS_RAW).length, 'une ligne de data/songs.txt est mal formée');
  const seen = new Set();
  for (const s of all) {
    assert.ok(!seen.has(s.id), 'en double : ' + s.id);
    seen.add(s.id);
  }
});

test('catalogue : zones, genres et années connus', () => {
  const zones = new Set(Object.values(REGIONS).flatMap((r) => Object.keys(r.w)));
  const genres = new Set(GENRES.map((g) => g[0]));
  for (const s of songs) {
    assert.ok(s.year >= 1900 && s.year <= new Date().getFullYear(), 'année : ' + s.id);
    assert.ok(genres.has(s.genre), 'genre : ' + s.id);
    for (const tag of s.tags) assert.ok(zones.has(tag), `zone ${tag} : ${s.id}`);
  }
});

test('correction : tolérante, mais pas trop', () => {
  const song = { artist: 'The Beatles', title: 'Hey Jude', year: 1968 };
  const judge = (artist, title, year) => ({ ...judgeAnswer({ artist, title, year }, song, 1) });
  assert.deepEqual(judge('beatles', 'hey jud', '68'), { year: 1, artist: true, title: true });
  assert.deepEqual(judge('Hey Jude', 'Beatles', '1969'), { year: 0.5, artist: true, title: true });
  assert.deepEqual(judge('Rolling Stones', 'Angie', '1980'), { year: 0, artist: false, title: false });
});

test('choix des chansons : partie complète, sans répétition, équilibrée', () => {
  const group = [player('Ana', 1985, 'BO'), player('Ben', 1980, 'CH-R'), player('Zoé', 2012, 'FR')];
  const { picks, E } = simulateGame(group, all, 20, 0.55, 'auto', 0.1, 0.7);
  assert.equal(picks.length, 20);
  assert.equal(new Set(picks.map((x) => x.s.id)).size, 20);
  assert.ok(imbalance(E) < 0.6, 'écart attendu entre joueurs : ' + imbalance(E));
});

test('choix des chansons : le classique seulement pour qui le demande', () => {
  const count = (genres) =>
    simulateGame([player('Ana', 1970, 'FR', genres)], all, 20, 0.55, 'auto', 0.1, 0.7).picks.filter(
      (x) => x.s.genre === 'classique',
    ).length;
  assert.equal(count([]), 0);
  assert.ok(count(['classique']) >= 5);
});
