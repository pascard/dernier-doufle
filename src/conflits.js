// Détection des conflits entre plannings (SPEC_3)
const { NB_CRENEAUX, decouperCase, couvreSemaine } = require('./planning');
const { normaliser } = require('./dossier');

// Fusionne les créneaux qui se suivent pour un même conflit
function regrouper(bruts) {
  const resultat = [];
  const derniers = new Map();
  for (const b of bruts) {
    const cle = [b.type, b.jour, ...b.fichiers, ...b.contenus].join('|');
    const dernier = derniers.get(cle);
    if (dernier && dernier.fin === b.creneau) {
      dernier.fin++;
      continue;
    }
    const conflit = { type: b.type, jour: b.jour, debut: b.creneau, fin: b.creneau + 1, fichiers: b.fichiers, contenus: b.contenus };
    resultat.push(conflit);
    derniers.set(cle, conflit);
  }
  return resultat.sort((a, b) => a.jour - b.jour || a.debut - b.debut);
}

function detecterConflits(plannings, semaine) {
  const doms = plannings.filter((p) => p.type === 'domicile' && couvreSemaine(p, semaine));
  const ints = plannings.filter((p) => p.type === 'intervenant' && couvreSemaine(p, semaine));
  if (!doms.length) throw new Error(`aucun planning de domicile pour la semaine ${semaine}`);
  const parDom = new Map(doms.map((p) => [normaliser(p.libelle), p]));
  const parInt = new Map(ints.map((p) => [normaliser(p.libelle), p]));
  const bruts = [];
  const avertissements = new Set();

  for (let jour = 0; jour < 7; jour++) {
    for (let creneau = 0; creneau < NB_CRENEAUX; creneau++) {
      const ajouter = (type, fichiers, contenus) => bruts.push({ type, jour, creneau, fichiers, contenus });
      const occupes = new Map();

      // côté domicile : l'intervenant doit avoir la même intervention
      for (const d of doms) {
        const contenu = d.cases[creneau][jour];
        if (contenu === 'vide') continue;
        const nomInt = decouperCase(contenu).entre;
        const cle = normaliser(nomInt);
        occupes.set(cle, [...(occupes.get(cle) || []), d]);
        const pi = parInt.get(cle);
        if (!pi) {
          avertissements.add(`planning de l'intervenant "${nomInt}" manquant : non vérifiable`);
          continue;
        }
        const ci = pi.cases[creneau][jour];
        if (ci === 'vide' || normaliser(decouperCase(ci).libelle) !== normaliser(d.libelle)) {
          ajouter('absente du planning intervenant', [d.fichier, pi.fichier], [contenu, ci]);
        }
      }

      // même intervenant dans plusieurs domiciles
      for (const liste of occupes.values()) {
        if (liste.length > 1) ajouter('intervenant dans deux domiciles', liste.map((p) => p.fichier), liste.map((p) => p.cases[creneau][jour]));
      }

      // côté intervenant : le domicile doit avoir la même intervention
      for (const i of ints) {
        const ci = i.cases[creneau][jour];
        if (ci === 'vide') continue;
        const nomDom = decouperCase(ci).libelle;
        const pd = parDom.get(normaliser(nomDom));
        if (!pd) {
          avertissements.add(`planning du domicile "${nomDom}" manquant : non vérifiable`);
          continue;
        }
        const cd = pd.cases[creneau][jour];
        if (cd === 'vide' || normaliser(decouperCase(cd).entre) !== normaliser(i.libelle)) {
          ajouter('absente du planning domicile', [i.fichier, pd.fichier], [ci, cd]);
        }
      }
    }
  }
  return { conflits: regrouper(bruts), avertissements: [...avertissements] };
}

module.exports = { detecterConflits };
