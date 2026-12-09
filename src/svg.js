// Petit générateur de diagramme en barres au format SVG

const echapperXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function diagrammeBarres(titre, etiquettes, valeurs) {
  const pas = 70;
  const hauteurMax = 200;
  const marge = 40;
  const max = Math.max(1, ...valeurs);
  const largeur = marge * 2 + etiquettes.length * pas;
  const hauteur = hauteurMax + marge * 3;
  const barres = valeurs.map((v, i) => {
    const h = (v / max) * hauteurMax;
    const x = marge + i * pas + 10;
    const y = marge * 2 + hauteurMax - h;
    const milieu = x + (pas - 20) / 2;
    return [
      `  <rect x="${x}" y="${y}" width="${pas - 20}" height="${h}" fill="#4a7ab5"/>`,
      `  <text x="${milieu}" y="${y - 5}" text-anchor="middle">${v}</text>`,
      `  <text x="${milieu}" y="${hauteur - marge + 15}" text-anchor="middle">${echapperXml(etiquettes[i])}</text>`,
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" font-family="sans-serif" font-size="12">`,
    `  <text x="${marge}" y="${marge}" font-size="16">${echapperXml(titre)}</text>`,
    `  <line x1="${marge}" y1="${marge * 2 + hauteurMax}" x2="${largeur - marge}" y2="${marge * 2 + hauteurMax}" stroke="#333"/>`,
    ...barres,
    '</svg>',
    '',
  ].join('\n');
}

module.exports = { diagrammeBarres };
