// Affichage d'un planning pour une semaine (SPEC_2)
const { JOURS, heure, interventions, couvreSemaine } = require('./planning');

function afficherPlanning(planning, semaine) {
  if (!couvreSemaine(planning, semaine)) {
    throw new Error(`ce fichier couvre les semaines ${planning.debut} à ${planning.fin}, pas la semaine ${semaine}`);
  }
  const liste = interventions(planning);
  const lignes = [`${planning.libelle} -- ${planning.detail} (semaine ${semaine})`];
  JOURS.forEach((jour, j) => {
    lignes.push(`\n${jour}`);
    const duJour = liste.filter((it) => it.jour === j);
    if (!duJour.length) lignes.push('  aucune intervention');
    for (const it of duJour) lignes.push(`  ${heure(it.debut)}-${heure(it.fin)} ${it.contenu}`);
  });
  return lignes.join('\n');
}

module.exports = { afficherPlanning };
