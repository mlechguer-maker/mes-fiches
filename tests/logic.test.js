// Tests automatiques de la logique. Lancer avec : node tests/logic.test.js
const assert = require('assert');
const L = require('../logic.js');

let ok = 0;
function test(nom, fn) {
  try { fn(); ok++; console.log('✓ ' + nom); }
  catch (e) { console.error('✗ ' + nom + '\n  ' + e.message); process.exitCode = 1; }
}

const T = '2026-12-17'; // un jeudi

test('dates : ajout de jours et changement de mois', () => {
  assert.strictEqual(L.addDays('2026-12-30', 3), '2027-01-02');
  assert.strictEqual(L.daysBetween('2026-12-17', '2026-12-20'), 3);
});

test('semaine : commence le lundi', () => {
  const s = L.weekDays(T);
  assert.strictEqual(s[0], '2026-12-14');
  assert.strictEqual(s[6], '2026-12-20');
});

test('nouvelle fiche : boîte 1, à revoir aujourd\'hui', () => {
  const c = L.newCard({ id: 'a', subjectId: 'maths', q: ' Q ', a: 'R' }, T);
  assert.strictEqual(c.box, 1);
  assert.strictEqual(c.due, T);
  assert.strictEqual(c.q, 'Q');
});

test('« je savais » fait monter de boîte avec un intervalle plus long', () => {
  let c = L.newCard({ id: 'a', subjectId: 'm' }, T);
  c = L.grade(c, 'su', T);
  assert.strictEqual(c.box, 2);
  assert.strictEqual(c.due, L.addDays(T, 2));
  c = L.grade(c, 'su', c.due);
  assert.strictEqual(c.box, 3);
});

test('la boîte ne dépasse pas 5', () => {
  let c = Object.assign(L.newCard({ id: 'a' }, T), { box: 5 });
  c = L.grade(c, 'su', T);
  assert.strictEqual(c.box, 5);
  assert.strictEqual(c.due, L.addDays(T, 16));
});

test('« à revoir » renvoie en boîte 1 pour demain', () => {
  let c = Object.assign(L.newCard({ id: 'a' }, T), { box: 4 });
  c = L.grade(c, 'revoir', T);
  assert.strictEqual(c.box, 1);
  assert.strictEqual(c.due, L.addDays(T, 1));
});

test('« presque » garde la boîte, revue demain', () => {
  let c = Object.assign(L.newCard({ id: 'a' }, T), { box: 3 });
  c = L.grade(c, 'presque', T);
  assert.strictEqual(c.box, 3);
  assert.strictEqual(c.due, L.addDays(T, 1));
});

test('liste du jour : seulement les fiches arrivées à échéance', () => {
  const cards = [
    { id: '1', subjectId: 'm', due: '2026-12-15', box: 2 },
    { id: '2', subjectId: 'm', due: T, box: 1 },
    { id: '3', subjectId: 'm', due: '2026-12-25', box: 3 }
  ];
  const l = L.todayList(cards, [], T).map(x => x.card.id);
  assert.deepStrictEqual(l, ['1', '2']);
});

test('mode contrôle : fiches du chapitre ajoutées dans les 3 jours avant', () => {
  const cards = [
    { id: '1', subjectId: 'svt', chapter: 'La cellule', due: '2027-01-10', box: 4 },
    { id: '2', subjectId: 'svt', chapter: 'Génétique', due: '2027-01-10', box: 4 },
    { id: '3', subjectId: 'maths', chapter: 'La cellule', due: '2027-01-10', box: 4 }
  ];
  const events = [{ type: 'controle', subjectId: 'svt', chapter: 'la cellule ', date: '2026-12-19' }];
  const l = L.todayList(cards, events, T);
  assert.deepStrictEqual(l.map(x => x.card.id), ['1']);
  assert.strictEqual(l[0].reason, 'controle');
});

test('mode contrôle : sans chapitre, toute la matière', () => {
  const cards = [
    { id: '1', subjectId: 'svt', chapter: 'A', due: '2027-01-10' },
    { id: '2', subjectId: 'svt', chapter: 'B', due: '2027-01-10' }
  ];
  const events = [{ type: 'controle', subjectId: 'svt', chapter: '', date: T }];
  assert.strictEqual(L.todayList(cards, events, T).length, 2);
});

test('mode contrôle : pas encore actif à 4 jours', () => {
  const cards = [{ id: '1', subjectId: 'svt', chapter: '', due: '2027-01-10' }];
  const events = [{ type: 'controle', subjectId: 'svt', chapter: '', date: L.addDays(T, 4) }];
  assert.strictEqual(L.todayList(cards, events, T).length, 0);
});

test('mode contrôle : une fiche révisée aujourd\'hui ne revient pas', () => {
  const cards = [{ id: '1', subjectId: 'svt', chapter: '', due: '2027-01-10', lastReviewed: T }];
  const events = [{ type: 'controle', subjectId: 'svt', chapter: '', date: L.addDays(T, 1) }];
  assert.strictEqual(L.todayList(cards, events, T).length, 0);
});

test('plan à rebours : séances sur au moins 3 jours', () => {
  const s = L.planSessions('2026-12-28', T);
  assert.deepStrictEqual(s, ['2026-12-23', '2026-12-25', '2026-12-26', '2026-12-27']);
});

test('plan à rebours : contrôle proche, tous les jours restants', () => {
  assert.deepStrictEqual(L.planSessions('2026-12-20', T), ['2026-12-17', '2026-12-18', '2026-12-19']);
  assert.deepStrictEqual(L.planSessions('2026-12-18', T), ['2026-12-17']);
});

test('série indulgente : 2 jokers par semaine', () => {
  // lundi 14, mardi 15 manqué, mercredi 16, jeudi 17
  assert.strictEqual(L.streak(['2026-12-14', '2026-12-16', '2026-12-17'], T), 3);
  // 3 jours manqués dans la même semaine : la série s'arrête
  assert.strictEqual(L.streak(['2026-12-10', '2026-12-17'], T), 1);
});

console.log('\n' + ok + ' tests réussis');
