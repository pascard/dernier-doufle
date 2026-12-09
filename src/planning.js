// Lecture et contrôle d'un fichier .pla (SPEC_1)
const fs = require('fs');
const path = require('path');

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const NB_CRENEAUX = 48;

// Briques de la grammaire ABNF
const CAR = '[\\x21-\\x27\\x2A-\\x3A\\x3C-\\x7E\\u{80}-\\u{10FFFF}]';
const LIBELLE = `${CAR}+(?: ${CAR}+)*`;
const ADRESSE = `(?:${CAR}| )+`;
const RE_LIBELLE = new RegExp(`^${LIBELLE}$`, 'u');
const RE_ADRESSE = new RegExp(`^${ADRESSE}$`, 'u');
const RE_CASE = {
  domicile: new RegExp(`^(?:vide|${LIBELLE} ?\\(${LIBELLE}\\))$`, 'u'),
  intervenant: new RegExp(`^(?:vide|${LIBELLE} \\(${ADRESSE}\\))$`, 'u'),
};
const RE_NOM = /^S(\d{1,2})(?:_(\d{1,2}))?_(Dom|Int)_([A-Za-z0-9-]+)\.pla$/;

// Heure d'un créneau : 13 -> "06h30"
const heure = (c) => `${String(Math.floor(c / 2)).padStart(2, '0')}h${c % 2 ? '30' : '00'}`;

// Découpe "libellé (parenthèse)"
function decouperCase(contenu) {
  const m = /^(.*?)\s*\((.*)\)$/.exec(contenu);
  return m ? { libelle: m[1], entre: m[2] } : { libelle: contenu, entre: '' };
}

// Analyse le nom du fichier : type et semaines
function analyserNom(chemin) {
  const nom = path.basename(chemin);
  const m = RE_NOM.exec(nom);
  if (!m) return { erreur: `nom de fichier invalide "${nom}"`, correction: 'S<semaine>[_<semaine>]_<Dom|Int>_<Nom>.pla, ex. S20_Dom_Alberti.pla' };
  const debut = Number(m[1]);
  const fin = m[2] ? Number(m[2]) : debut;
  if (debut < 1 || fin > 53 || debut > fin) return { erreur: `semaines invalides dans "${nom}"`, correction: 'numéros entre 1 et 53, début inférieur ou égal à la fin' };
  return { type: m[3] === 'Dom' ? 'domicile' : 'intervenant', debut, fin, nom: m[4] };
}

// Vérifie la ligne de titre
function verifierTitre(ligne, type) {
  const m = /^### (.+?) -- (.+)$/.exec(ligne);
  const detailOk = m && (type === 'domicile' ? RE_ADRESSE : RE_LIBELLE).test(m[2]);
  if (!m || !RE_LIBELLE.test(m[1]) || !detailOk) return null;
  return { libelle: m[1], detail: m[2] };
}

// Vérifie une ligne de créneau, renvoie les 7 cases ou une cause d'erreur
function verifierCreneau(ligne, type) {
  if (!ligne.endsWith(';')) return { cause: `la ligne ne se termine pas par ";" (fin : "${ligne.slice(ligne.lastIndexOf(';') + 1)}")` };
  const cases = ligne.split(';');
  cases.pop();
  if (cases.length !== 7) return { cause: `${cases.length} cases au lieu de 7` };
  const fausse = cases.findIndex((c) => !RE_CASE[type].test(c));
  if (fausse >= 0) return { cause: `case du ${JOURS[fausse]} mal écrite : "${cases[fausse]}"` };
  return { cases };
}

// Lit un fichier .pla ; renvoie { planning } ou { erreurs }
function lirePlanning(chemin) {
  const infos = analyserNom(chemin);
  if (infos.erreur) return { erreurs: [{ ligne: '-', cause: infos.erreur, correction: infos.correction }] };
  let texte;
  try {
    texte = fs.readFileSync(chemin, 'utf8');
  } catch {
    return { erreurs: [{ ligne: '-', cause: `fichier introuvable ou illisible (${chemin})`, correction: 'vérifier le chemin et les droits' }] };
  }
  const lignes = texte.split(/\r?\n/);
  if (lignes[lignes.length - 1] === '') lignes.pop();
  if (lignes.length !== 50) {
    return { erreurs: [{ ligne: lignes.length, cause: `${lignes.length} lignes au lieu de 50`, correction: '1 titre, 1 ligne des jours, 48 créneaux' }] };
  }

  const erreurs = [];
  const titre = verifierTitre(lignes[0], infos.type);
  if (!titre) {
    const modele = infos.type === 'domicile' ? '### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint' : '### C. Gross -- Infirmière';
    erreurs.push({ ligne: 1, cause: 'titre mal formé', correction: modele });
  }
  if (lignes[1] !== JOURS.join(';')) erreurs.push({ ligne: 2, cause: 'ligne des jours incorrecte', correction: JOURS.join(';') });

  const cases = [];
  for (let c = 0; c < NB_CRENEAUX; c++) {
    const res = verifierCreneau(lignes[c + 2], infos.type);
    if (res.cause) erreurs.push({ ligne: c + 3, cause: `créneau ${heure(c)} : ${res.cause}`, correction: '7 cases terminées chacune par ";"' });
    cases.push(res.cases);
  }
  if (erreurs.length) return { erreurs };
  return { planning: { chemin, fichier: path.basename(chemin), ...infos, ...titre, cases } };
}

// Regroupe les cases identiques qui se suivent en interventions
function interventions(planning) {
  const liste = [];
  for (let j = 0; j < 7; j++) {
    for (let c = 0; c < NB_CRENEAUX; c++) {
      const contenu = planning.cases[c][j];
      if (contenu === 'vide') continue;
      const derniere = liste[liste.length - 1];
      if (derniere && derniere.jour === j && derniere.fin === c && derniere.contenu === contenu) derniere.fin++;
      else liste.push({ jour: j, debut: c, fin: c + 1, contenu });
    }
  }
  return liste;
}

// Le planning s'applique-t-il à cette semaine ?
const couvreSemaine = (p, semaine) => semaine >= p.debut && semaine <= p.fin;

// Met en forme une erreur en français
const formaterErreur = (chemin, e) => `${chemin}, ligne ${e.ligne} : ${e.cause}. Attendu : ${e.correction}`;

module.exports = { JOURS, NB_CRENEAUX, heure, decouperCase, analyserNom, lirePlanning, interventions, couvreSemaine, formaterErreur };
