# Dernier Souffle – plannings Adom (GL02, sujet A)

Petit outil en ligne de commande pour lire les plannings `.pla` de PlanInfo,
repérer les conflits, sortir deux graphiques SVG et échanger avec les agendas
au format iCalendar. Aucun fichier d'entrée n'est modifié.

## Installation

Node.js 18 ou plus, rien d'autre à installer.

```
node bin/planinfo.js aide
```

## Commandes

| Commande | Exigence |
|---|---|
| `verifier <fichier.pla>...` | SPEC_1 |
| `afficher <fichier.pla> <semaine>` | SPEC_2 |
| `conflits <dossier> <semaine>` | SPEC_3 |
| `interventions <dossier> <debut> <fin> <sortie.svg> [--domicile <nom>]` | SPEC_4 |
| `intervenants <dossier> <domicile> <semaine> <sortie.svg>` | SPEC_5 |
| `exporter <fichier.pla> [--annee AAAA] [--sortie f.ics]` | SPEC_6 |
| `importer <f.ics> <annee> <semaine> <nom> <fonction> [--dossier d] [--sortie f.pla]` | SPEC_7 |

## Exemples

```
node bin/planinfo.js verifier donnees/planningInterv/*.pla
node bin/planinfo.js conflits donnees 20
node bin/planinfo.js interventions donnees 18 21 sortie/interventions.svg
node bin/planinfo.js exporter donnees/planningInterv/S20_Int_Gross.pla --annee 2026
```

Le dossier `donnees/` contient des plannings d'exemple. `S20_Int_Dupont.pla`
est volontairement faux (ligne 18) pour montrer les messages d'erreur.

## Organisation

- `bin/planinfo.js` : interface en ligne de commande
- `src/planning.js` : lecture et contrôle d'un `.pla`, regroupement en interventions
- `src/dossier.js` : chargement du dossier des plannings
- `src/affichage.js`, `src/conflits.js`, `src/statistiques.js`, `src/svg.js`
- `src/icalendar.js` : export et import `.ics`
- `src/semaines.js` : semaines ISO 8601

## Tests

```
npm test
```
