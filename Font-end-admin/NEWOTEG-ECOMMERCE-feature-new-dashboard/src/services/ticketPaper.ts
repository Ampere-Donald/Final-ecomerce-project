// TM-T20II à 203 dpi. Par défaut, le profil 80 tient intégralement sous
// 420 points (left 64 + width 352 = 416 pts), afin d'éviter toute coupure à
// droite même si la mémoire interne de l'imprimante reste réglée sur 58 mm.
// Le profil 80-wide (528 + 30 = 558 pts) s'active uniquement après validation
// visuelle des deux barres de la règle 560 points.
export const ticketPaper = {
  80: { width: 352, left: 64 },
  '80-wide': { width: 528, left: 30 },
  58: { width: 352, left: 24 },
} as const;

export type PaperWidth = 58 | 80;
export type PrintProfile = keyof typeof ticketPaper;
const key = 'newoteg_ticket_paper_mm';
let memoryWidth: PaperWidth = 80;

export function getPaperWidth(): PaperWidth {
  try {
    return localStorage.getItem(key) === '58' ? 58 : 80;
  } catch {
    return memoryWidth;
  }
}

export function setPaperWidth(width: PaperWidth) {
  memoryWidth = width;
  try {
    localStorage.setItem(key, String(width));
  } catch {
    // Le réglage reste actif pour la session si le stockage est bloqué.
  }
}

// L'ancien choix « 80 » ne garantit pas que la tête accepte 558 points.
// Seule la confirmation de la règle sur la file sélectionnée ouvre la pleine largeur.
function calibrationKey() {
  return 'newoteg_raster_v2:' + JSON.stringify([
    localStorage.getItem('newoteg_printer_host'), localStorage.getItem('newoteg_printer_name'),
  ]);
}

export function isWideConfirmed() {
  try { return localStorage.getItem(calibrationKey()) === 'yes'; }
  catch { return false; }
}

export function confirmWide(value: boolean) {
  try {
    if (value) localStorage.setItem(calibrationKey(), 'yes');
    else localStorage.removeItem(calibrationKey());
  } catch { return false; }
  return true;
}

export function getPrintProfile(paper = getPaperWidth()): PrintProfile {
  return paper === 80 && isWideConfirmed() ? '80-wide' : paper;
}
