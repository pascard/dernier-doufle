#!/usr/bin/env node
// Interface en ligne de commande (SPEC_NF_4)
const fs = require('fs');
const path = require('path');
const { lirePlanning, interventions, formaterErreur, JOURS, heure } = require('../src/planning');
const { chargerDossier } = require('../src/dossier');
const { afficherPlanning } = require('../src/affichage');
const { detecterConflits } = require('../src/conflits');
const { interventionsParSemaine, intervenantsParJour } = require('../src/statistiques');
const { diagrammeBarres } = require('../src/svg');
const { exporterIcs, importerIcs, conflitsImport, nomFichierImport } = require('../src/icalendar');

const AIDE = `Utilisation : node bin/planinfo.js <commande> [arguments]

Commandes :
  verifier <fichier.pla>...                         contrôle un ou plusieurs plannings
  afficher <fichier.pla> <semaine>                  affiche un planning pour une semaine
  conflits <dossier> <semaine>                      liste les conflits de la semaine
  interventions <dossier> <debut> <fin> <sortie.svg> [--domicile <nom>]
                                                    nombre d'interventions par semaine
  intervenants <dossier> <domicile> <semaine> <sortie.svg>
                                                    nombre d'intervenants par jour
  exporter <fichier.pla> [--annee <AAAA>] [--sortie <fichier.ics>]
                                                    exporte au format iCalendar
  importer <fichier.ics> <annee> <semaine> <nom> <fonction> [--dossier <d>] [--sortie <f.pla>]
                                                    convertit un .ics en planning
  aide                                              affiche cette aide

Exemple : node bin/planinfo.js afficher donnees/planningDom/S20_Dom_Alberti.pla 20`;

// Sépare arguments et options --cle valeur
function lireArguments(liste) {
  const args = [];
  const options = {};
  for (let i = 0; i < liste.length; i++) {
    if (liste[i].startsWith('--')) options[liste[i].slice(2)] = liste[++i];
    else args.push(liste[i]);
  }
  return { args, options };
}

// Vérifie un numéro de semaine
function semaine(valeur) {
  const n = Number(valeur);
  if (!/^\d+$/.test(valeur || '') || n < 1 || n > 53) throw new Error(`semaine invalide "${valeur}" : nombre de 1 à 53 attendu`);
  return n;
}

// Vérifie le nombre d'arguments
function exiger(args, n, usage) {
  if (args.length < n) throw new Error(`arguments manquants. Usage : ${usage}`);
}

// Charge un planning ou lève les erreurs SPEC_1
function chargerOuEchouer(chemin) {
  const { planning, erreurs } = lirePlanning(chemin);
  if (!planning) throw new Error(`fichier refusé\n${erreurs.map((e) => '  ' + formaterErreur(chemin, e)).join('\n')}`);
  return planning;
}

// Écrit un fichier en UTF-8 avec un message clair
function ecrire(chemin, texte) {
  try {
    fs.writeFileSync(chemin, texte, 'utf8');
  } catch {
    throw new Error(`impossible d'écrire le fichier ${chemin}`);
  }
}

const afficherAvertissements = (liste) => liste.forEach((a) => console.warn(`Avertissement : ${a}`));

const commandes = {
  verifier({ args }) {
    exiger(args, 1, 'verifier <fichier.pla>...');
    let ko = 0;
    for (const chemin of args) {
      const { planning, erreurs } = lirePlanning(chemin);
      if (!planning) {
        ko++;
        console.log(`${chemin} : non conforme`);
        erreurs.forEach((e) => console.log(`  ${formaterErreur(chemin, e)}`));
        continue;
      }
      const nb = interventions(planning).length;
      console.log(`${chemin} : conforme (${planning.type}, "${planning.libelle}", semaines ${planning.debut} à ${planning.fin}, ${nb} interventions par semaine)`);
    }
    if (ko) process.exitCode = 1;
  },

  afficher({ args }) {
    exiger(args, 2, 'afficher <fichier.pla> <semaine>');
    const s = semaine(args[1]);
    console.log(afficherPlanning(chargerOuEchouer(args[0]), s));
  },

  conflits({ args }) {
    exiger(args, 2, 'conflits <dossier> <semaine>');
    const s = semaine(args[1]);
    const { plannings, avertissements } = chargerDossier(args[0]);
    afficherAvertissements(avertissements);
    const res = detecterConflits(plannings, s);
    afficherAvertissements(res.avertissements);
    if (!res.conflits.length) return console.log('aucun conflit');
    const totaux = {};
    for (const c of res.conflits) {
      totaux[c.type] = (totaux[c.type] || 0) + 1;
      console.log(`[${c.type}] ${JOURS[c.jour]} ${heure(c.debut)}-${heure(c.fin)} : ${c.fichiers.join(' / ')} -> ${c.contenus.map((x) => `"${x}"`).join(' / ')}`);
    }
    console.log('\nTotal :');
    for (const [type, n] of Object.entries(totaux)) console.log(`  ${type} : ${n}`);
  },

  interventions({ args, options }) {
    exiger(args, 4, 'interventions <dossier> <debut> <fin> <sortie.svg> [--domicile <nom>]');
    const debut = semaine(args[1]);
    const fin = semaine(args[2]);
    if (debut > fin) throw new Error(`période invalide : ${debut} après ${fin}`);
    const { plannings, avertissements } = chargerDossier(args[0]);
    if (avertissements.length) avertissements.push('des plannings ont été ignorés, les totaux sont partiels');
    afficherAvertissements(avertissements);
    const res = interventionsParSemaine(plannings, debut, fin, options.domicile);
    res.filter((r) => !r.total).forEach((r) => console.warn(`Avertissement : aucune intervention en semaine ${r.semaine}`));
    res.forEach((r) => console.log(`semaine ${r.semaine} -> ${r.total} interventions`));
    const titre = `Interventions par semaine${options.domicile ? ` (${options.domicile})` : ''}`;
    ecrire(args[3], diagrammeBarres(titre, res.map((r) => `S${r.semaine}`), res.map((r) => r.total)));
    console.log(`SVG écrit : ${args[3]}`);
  },

  intervenants({ args }) {
    exiger(args, 4, 'intervenants <dossier> <domicile> <semaine> <sortie.svg>');
    const s = semaine(args[2]);
    const { plannings, avertissements } = chargerDossier(args[0]);
    afficherAvertissements(avertissements);
    const res = intervenantsParJour(plannings, args[1], s);
    res.forEach((r) => console.log(`${r.jour} -> ${r.total} intervenants`));
    ecrire(args[3], diagrammeBarres(`Intervenants par jour, ${args[1]}, semaine ${s}`, res.map((r) => r.jour), res.map((r) => r.total)));
    console.log(`SVG écrit : ${args[3]}`);
  },

  exporter({ args, options }) {
    exiger(args, 1, 'exporter <fichier.pla> [--annee <AAAA>] [--sortie <fichier.ics>]');
    const planning = chargerOuEchouer(args[0]);
    const annee = options.annee || new Date().getFullYear();
    const sortie = options.sortie || args[0].replace(/\.pla$/, '.ics');
    const { texte, nombre } = exporterIcs(planning, annee);
    ecrire(sortie, texte);
    console.log(`${nombre} événements écrits dans ${sortie}`);
  },

  importer({ args, options }) {
    exiger(args, 5, 'importer <fichier.ics> <annee> <semaine> <nom> <fonction> [--dossier <d>] [--sortie <f.pla>]');
    const [chemin, annee, sem, nom, fonction] = args;
    if (!/^\d{4}$/.test(annee)) throw new Error(`année invalide "${annee}" : 4 chiffres attendus`);
    let texte;
    try {
      texte = fs.readFileSync(chemin, 'utf8');
    } catch {
      throw new Error(`fichier illisible : ${chemin}`);
    }
    const s = semaine(sem);
    const { texte: pla, bilan } = importerIcs(texte, Number(annee), s, nom, fonction);
    afficherAvertissements(bilan.avertissements);
    const sortie = options.sortie || path.join(options.dossier ? path.join(options.dossier, 'planningInterv') : '.', nomFichierImport(s, nom));
    ecrire(sortie, pla);
    console.log(`Planning créé : ${sortie}`);
    console.log(`Bilan : ${bilan.importes} importés, ${bilan.ignores} ignorés, ${bilan.ajustes} ajustés`);
    if (options.dossier) {
      const { plannings } = chargerDossier(options.dossier);
      const conflits = conflitsImport(bilan.places, plannings, s, nom);
      console.log(conflits.length ? `Conflits :\n${conflits.map((c) => '  ' + c).join('\n')}` : 'aucun conflit');
    }
  },

  aide() {
    console.log(AIDE);
  },
};

// Point d'entrée
const [nom, ...reste] = process.argv.slice(2);
const commande = commandes[nom || 'aide'];
if (!commande) {
  console.error(`Erreur : commande inconnue "${nom}"\n\n${AIDE}`);
  process.exit(2);
}
try {
  commande(lireArguments(reste));
} catch (e) {
  console.error(`Erreur : ${e.message}`);
  process.exit(1);
}
