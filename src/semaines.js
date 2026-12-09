// Outils pour les semaines ISO 8601 (dates "naïves" stockées en UTC)

const JOUR_MS = 24 * 60 * 60 * 1000;

// Ajoute n jours à une date
const ajouterJours = (date, n) => new Date(date.getTime() + n * JOUR_MS);

// Lundi de la semaine ISO demandée
function lundiSemaine(annee, semaine) {
  const quatreJanvier = new Date(Date.UTC(annee, 0, 4));
  const decalage = (quatreJanvier.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(annee, 0, 4 - decalage + (semaine - 1) * 7));
}

// Lundi de la semaine qui contient la date
function lundiDe(date) {
  const minuit = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  return ajouterJours(minuit, -((date.getUTCDay() + 6) % 7));
}

// Nombre de semaines ISO de l'année (52 ou 53)
function nbSemaines(annee) {
  const jeudi = ajouterJours(lundiDe(new Date(Date.UTC(annee, 11, 28))), 3);
  return 1 + Math.round((jeudi - ajouterJours(lundiSemaine(annee, 1), 3)) / (7 * JOUR_MS));
}

module.exports = { JOUR_MS, ajouterJours, lundiSemaine, lundiDe, nbSemaines };
