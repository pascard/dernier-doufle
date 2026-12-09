// Visualisations pour le rapport d'activité (SPEC_4 et SPEC_5)
const { JOURS, decouperCase, interventions, couvreSemaine } = require('./planning');
const { normaliser, trouverDomicile } = require('./dossier');

// Nombre d'interventions par semaine, plannings de domicile seulement
function interventionsParSemaine(plannings, debut, fin, domicile) {
  const doms = domicile ? trouverDomicile(plannings, domicile) : plannings.filter((p) => p.type === 'domicile');
  const resultat = [];
  for (let s = debut; s <= fin; s++) {
    const total = doms.filter((p) => couvreSemaine(p, s)).reduce((n, p) => n + interventions(p).length, 0);
    resultat.push({ semaine: s, total });
  }
  return resultat;
}

// Nombre d'intervenants distincts par jour pour un domicile
function intervenantsParJour(plannings, domicile, semaine) {
  const doms = trouverDomicile(plannings, domicile);
  const planning = doms.find((p) => couvreSemaine(p, semaine));
  if (!planning) {
    const couvertes = doms.map((p) => `${p.debut} à ${p.fin}`).join(', ');
    throw new Error(`la semaine ${semaine} n'est couverte par aucun fichier de "${domicile}" (semaines ${couvertes})`);
  }
  return JOURS.map((jour, j) => {
    const noms = new Set();
    for (const ligne of planning.cases) {
      if (ligne[j] !== 'vide') noms.add(normaliser(decouperCase(ligne[j]).entre));
    }
    return { jour, total: noms.size };
  });
}

module.exports = { interventionsParSemaine, intervenantsParJour };
