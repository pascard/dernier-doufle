// Chargement du dossier des plannings (planningDom et planningInterv)
const fs = require('fs');
const path = require('path');
const { lirePlanning, formaterErreur } = require('./planning');

// Liste les .pla du dossier et de ses deux sous-dossiers
function listerFichiers(dossier) {
  if (!fs.existsSync(dossier)) throw new Error(`dossier des plannings introuvable : ${dossier}`);
  return [dossier, path.join(dossier, 'planningDom'), path.join(dossier, 'planningInterv')]
    .filter((d) => fs.existsSync(d))
    .flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.pla')).map((f) => path.join(d, f)));
}

// Charge les plannings conformes, les autres deviennent des avertissements
function chargerDossier(dossier) {
  const plannings = [];
  const avertissements = [];
  for (const fichier of listerFichiers(dossier)) {
    const { planning, erreurs } = lirePlanning(fichier);
    if (planning) plannings.push(planning);
    else avertissements.push(`fichier ignoré, ${formaterErreur(fichier, erreurs[0])}`);
  }
  return { plannings, avertissements };
}

// Normalise un nom pour comparer (casse et espaces)
const normaliser = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

// Retrouve les plannings d'un domicile par son nom ("M. Alberti" ou "Alberti")
function trouverDomicile(plannings, nom) {
  const cle = normaliser(nom);
  const doms = plannings.filter((p) => p.type === 'domicile');
  const trouves = doms.filter((p) => normaliser(p.libelle) === cle || normaliser(p.nom) === cle);
  if (!trouves.length) {
    const dispo = [...new Set(doms.map((p) => p.libelle))].join(', ') || 'aucun';
    throw new Error(`domicile inconnu "${nom}". Domiciles disponibles : ${dispo}`);
  }
  return trouves;
}

module.exports = { chargerDossier, normaliser, trouverDomicile };
