// Epson TM-T20II, mode standard, police A (12 points par caractère).
// Marges physiques G/D en points à 203 dpi : 24/36 (80 mm), 24/16 (58 mm).
// On réserve quelques colonnes pour centrer sur le rouleau, pas seulement la tête.
export const ticketPaper = {
  80: { printableDots: 576, columns: 44, centerOffset: 6 },
  58: { printableDots: 420, columns: 32, centerOffset: -4 },
} as const;

export type PaperWidth = keyof typeof ticketPaper;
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
