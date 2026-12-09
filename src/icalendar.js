// Export et import au format iCalendar, RFC 5545 (SPEC_6 et SPEC_7)
const { JOURS, NB_CRENEAUX, heure, decouperCase, interventions, couvreSemaine } = require('./planning');
const { normaliser } = require('./dossier');
const { JOUR_MS, ajouterJours, lundiSemaine, lundiDe, nbSemaines } = require('./semaines');

const deux = (n) => String(n).padStart(2, '0');

// Date au format AAAAMMJJThhmmss
const formaterDate = (d) =>
  `${d.getUTCFullYear()}${deux(d.getUTCMonth() + 1)}${deux(d.getUTCDate())}T${deux(d.getUTCHours())}${deux(d.getUTCMinutes())}${deux(d.getUTCSeconds())}`;

// Échappe un texte iCalendar
const echapper = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

// Retire les échappements iCalendar
const desechapper = (s) => s.replace(/\\([\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c));

// Plie les lignes trop longues (75 octets max)
function plier(ligne) {
  const morceaux = [];
  let courant = '';
  let taille = 0;
  for (const car of ligne) {
    const t = Buffer.byteLength(car);
    if (taille + t > 74) {
      morceaux.push(courant);
      courant = ' ';
      taille = 1;
    }
    courant += car;
    taille += t;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n');
}

// Titre et lieu d'un événement selon le type de planning
function titreEtLieu(planning, contenu) {
  if (planning.type === 'domicile') return { titre: contenu, lieu: planning.detail };
  const { libelle, entre } = decouperCase(contenu);
  return { titre: libelle, lieu: entre };
}

// Construit le texte .ics d'un planning
function exporterIcs(planning, annee) {
  if (!/^\d{4}$/.test(String(annee))) throw new Error(`année invalide "${annee}" : 4 chiffres attendus`);
  const max = nbSemaines(Number(annee));
  if (planning.fin > max) throw new Error(`la semaine ${planning.fin} n'existe pas en ${annee} (${max} semaines)`);
  const liste = interventions(planning);
  if (!liste.length) throw new Error('le planning ne contient aucune intervention, aucun .ics écrit');

  const lundi = lundiSemaine(Number(annee), planning.debut);
  const repetitions = planning.fin - planning.debut + 1;
  const tampon = `${formaterDate(new Date())}Z`;
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dernier Souffle//Plannings Adom//FR'];
  liste.forEach((it, n) => {
    const jour = ajouterJours(lundi, it.jour);
    const { titre, lieu } = titreEtLieu(planning, it.contenu);
    lignes.push(
      'BEGIN:VEVENT',
      `UID:${annee}-S${planning.debut}-${planning.nom}-${n}@dernier-souffle`,
      `DTSTAMP:${tampon}`,
      `DTSTART:${formaterDate(new Date(jour.getTime() + it.debut * 30 * 60000))}`,
      `DTEND:${formaterDate(new Date(jour.getTime() + it.fin * 30 * 60000))}`,
      `SUMMARY:${echapper(titre)}`,
    );
    if (lieu) lignes.push(`LOCATION:${echapper(lieu)}`);
    if (repetitions > 1) lignes.push(`RRULE:FREQ=WEEKLY;COUNT=${repetitions}`);
    lignes.push('END:VEVENT');
  });
  lignes.push('END:VCALENDAR');
  return { texte: `${lignes.map(plier).join('\r\n')}\r\n`, nombre: liste.length };
}

// Lit les VEVENT d'un texte .ics (propriétés dans n'importe quel ordre)
function lireEvenements(texte) {
  const lignes = texte.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (!lignes.includes('BEGIN:VCALENDAR')) throw new Error('fichier iCalendar invalide : BEGIN:VCALENDAR absent');
  const evenements = [];
  let courant = null;
  for (const ligne of lignes) {
    if (ligne === 'BEGIN:VEVENT') courant = {};
    else if (ligne === 'END:VEVENT' && courant) {
      evenements.push(courant);
      courant = null;
    } else if (courant) {
      const i = ligne.indexOf(':');
      if (i > 0) courant[ligne.slice(0, i).split(';')[0].toUpperCase()] = ligne.slice(i + 1);
    }
  }
  return evenements;
}

// Convertit une date UTC en heure de Paris
function versParis(d) {
  const format = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(format.formatToParts(d).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(Number(p.year), p.month - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)));
}

// Lit une date iCalendar (locale, ou UTC avec Z)
function lireDate(valeur) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(valeur || '');
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), m[2] - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)));
  return m[7] ? versParis(d) : d;
}

// Occurrence de l'événement dans la semaine visée, ou null
function occurrence(ev, lundi) {
  const debut = lireDate(ev.DTSTART);
  const fin = lireDate(ev.DTEND);
  if (!debut || !fin) return { ignore: 'sans début ou sans fin' };
  const k = Math.round((lundi - lundiDe(debut)) / (7 * JOUR_MS));
  if (ev.RRULE) {
    const regle = Object.fromEntries(ev.RRULE.split(';').map((x) => x.split('=')));
    if (regle.FREQ !== 'WEEKLY' || regle.BYDAY || (regle.INTERVAL && regle.INTERVAL !== '1')) return { ignore: 'répétition autre que chaque semaine' };
    if (k < 0 || (regle.COUNT && k >= Number(regle.COUNT))) return null;
    if (regle.UNTIL && ajouterJours(debut, 7 * k) > lireDate(regle.UNTIL)) return null;
  } else if (k !== 0) return null;
  return { debut: ajouterJours(debut, 7 * k), fin: ajouterJours(fin, 7 * k) };
}

// Nettoie un texte pour qu'il rentre dans une case .pla
const nettoyer = (s) => desechapper(s || '').replace(/;/g, ',').replace(/\(/g, '[').replace(/\)/g, ']').replace(/\s+/g, ' ').trim();

// Convertit un .ics en planning d'intervenant pour une semaine
function importerIcs(texte, annee, semaine, nom, fonction) {
  const lundi = lundiSemaine(annee, semaine);
  const cases = Array.from({ length: NB_CRENEAUX }, () => Array(7).fill('vide'));
  const bilan = { importes: 0, ignores: 0, ajustes: 0, avertissements: [], places: [] };

  for (const ev of lireEvenements(texte)) {
    const occ = occurrence(ev, lundi);
    if (!occ) continue;
    const resume = nettoyer(ev.SUMMARY) || 'sans titre';
    if (occ.ignore) {
      bilan.ignores++;
      bilan.avertissements.push(`événement "${resume}" ignoré : ${occ.ignore}`);
      continue;
    }
    // arrondi : début vers le bas, fin vers le haut
    const jour = (occ.debut.getUTCDay() + 6) % 7;
    const minutesDebut = occ.debut.getUTCHours() * 60 + occ.debut.getUTCMinutes();
    const minutesFin = minutesDebut + (occ.fin - occ.debut) / 60000;
    const debut = Math.floor(minutesDebut / 30);
    let fin = Math.max(Math.ceil(minutesFin / 30), debut + 1);
    let ajuste = minutesDebut % 30 !== 0 || minutesFin % 30 !== 0;
    if (fin > NB_CRENEAUX) {
      fin = NB_CRENEAUX;
      ajuste = true;
    }
    const contenu = `${resume} (${nettoyer(ev.LOCATION) || 'lieu non précisé'})`;
    for (let c = debut; c < fin; c++) cases[c][jour] = contenu;
    bilan.importes++;
    if (ajuste) bilan.ajustes++;
    bilan.places.push({ jour, debut, fin, contenu, resume });
  }
  if (!bilan.importes) bilan.avertissements.push(`aucun événement en semaine ${semaine}, planning vide créé`);

  const lignes = [`### ${nom} -- ${fonction}`, JOURS.join(';'), ...cases.map((l) => `${l.join(';')};`)];
  return { texte: lignes.join('\r\n'), bilan };
}

// Conflits entre les événements importés et les plannings de domicile
function conflitsImport(places, plannings, semaine, nom) {
  const doms = plannings.filter((p) => p.type === 'domicile' && couvreSemaine(p, semaine));
  const conflits = [];
  for (const ev of places) {
    for (const d of doms) {
      if (normaliser(d.libelle) === normaliser(ev.resume)) continue;
      for (let c = ev.debut; c < ev.fin; c++) {
        if (normaliser(decouperCase(d.cases[c][ev.jour]).entre) === normaliser(nom)) {
          conflits.push(`${JOURS[ev.jour]} ${heure(ev.debut)}-${heure(ev.fin)} "${ev.contenu}" : déjà prévu chez ${d.libelle} (${d.fichier})`);
          break;
        }
      }
    }
  }
  return conflits;
}

// Nom du fichier .pla : nom de famille sans espace ni accent
function nomFichierImport(semaine, nom) {
  const famille = nom.trim().split(/\s+/).pop().normalize('NFD').replace(/[^A-Za-z0-9-]/g, '');
  return `S${semaine}_Int_${famille || 'Inconnu'}.pla`;
}

module.exports = { exporterIcs, importerIcs, conflitsImport, nomFichierImport, lireEvenements };
