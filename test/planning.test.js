// Tests de base sur les fichiers d'exemple
const test = require('node:test');
const assert = require('node:assert');
const { lirePlanning, interventions, analyserNom } = require('../src/planning');
const { lundiSemaine, nbSemaines } = require('../src/semaines');
const { exporterIcs, importerIcs } = require('../src/icalendar');

const ALBERTI = 'donnees/planningDom/S20_Dom_Alberti.pla';

test('un planning conforme est accepté', () => {
  const { planning } = lirePlanning(ALBERTI);
  assert.strictEqual(planning.libelle, 'M. Alberti');
  assert.strictEqual(interventions(planning).length, 3);
});

test('la ligne 18 de Dupont est refusée', () => {
  const { erreurs } = lirePlanning('donnees/planningInterv/S20_Int_Dupont.pla');
  assert.strictEqual(erreurs[0].ligne, 18);
});

test('nom de fichier invalide', () => {
  assert.ok(analyserNom('S30_12_Dom_X.pla').erreur);
  assert.deepStrictEqual(analyserNom('S1_19_Int_Gross.pla').debut, 1);
});

test('semaines ISO', () => {
  assert.strictEqual(lundiSemaine(2026, 1).toISOString().slice(0, 10), '2025-12-29');
  assert.strictEqual(nbSemaines(2026), 53);
  assert.strictEqual(nbSemaines(2025), 52);
});

test('export puis import redonne les mêmes créneaux', () => {
  const { planning } = lirePlanning('donnees/planningInterv/S20_Int_Gross.pla');
  const { texte } = exporterIcs(planning, 2026);
  const { bilan } = importerIcs(texte, 2026, 20, 'C. Gross', 'Infirmière');
  assert.strictEqual(bilan.importes, 2);
  assert.strictEqual(bilan.ajustes, 0);
});
