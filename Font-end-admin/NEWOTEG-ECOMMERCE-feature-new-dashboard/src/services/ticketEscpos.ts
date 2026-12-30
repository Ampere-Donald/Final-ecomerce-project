import { getPrintProfile, ticketPaper, type PrintProfile } from "./ticketPaper";
import { renderTicket, type Raster } from "./ticketRaster";

export interface TicketLigne {
  nomProduit: string;
  quantite: number;
  prixUnitaire: number;
  sousTotal: number;
}

export interface TicketData {
  lignes: TicketLigne[];
  montantTotal: number;
  methodePaiement: string;
  numero: string;
  client?: { nom: string; telephone?: string } | null;
  vendeur?: string;
  dateVente?: string;
  duplicate?: boolean;
}


export function diagnosticTicket(profile: PrintProfile): TicketData {
  const format = profile === '80-wide' ? '80 mm large' : profile + ' mm';
  return {
    lignes: [
      { nomProduit: 'Adaptateur vidéo DisplayPort vers HDMI haute définition avec câble renforcé', quantite: 2, prixUnitaire: 617280, sousTotal: 1234560 },
      { nomProduit: 'Câble USB', quantite: 3, prixUnitaire: 1000, sousTotal: 3000 },
    ],
    montantTotal: 1237560,
    methodePaiement: 'TEST',
    numero: `TEST V3 - ${format}`,
  };
}

// Epson GS ( L fonctions 112 et 50. Une seule tâche QZ, sans saut de ligne
// entre les bandes. Chaque bande inclut la marge gauche en pixels.
// La règle doit rester ancrée à gauche pour détecter une tête trop étroite.
export function rasterEscPos({ width, height, bits }: Raster, left: number): Uint8Array {
  const stride = Math.ceil((width + left) / 8);
  const rows = 128;
  const header = [27, 64];
  const bytes = new Uint8Array(header.length + height * stride + Math.ceil(height / rows) * 22 + 6);
  bytes.set(header);
  let cursor = header.length;
  for (let y = 0; y < height; y += rows) {
    const count = Math.min(rows, height - y);
    const length = 10 + count * stride;
    bytes.set([29, 40, 76, length & 255, length >> 8, 48, 112, 48, 1, 1, 49,
      (stride * 8) & 255, (stride * 8) >> 8, count, 0], cursor);
    cursor += 15;
    const shift = left & 7;
    for (let j = y; j < y + count; j++) {
      const start = cursor + (left >> 3);
      for (let i = 0; i < width / 8; i++) {
        const value = bits[j * width / 8 + i];
        bytes[start+i] |= value >> shift;
        if (shift) bytes[start+i+1] |= value << (8 - shift);
      }
      cursor += stride;
    }
    bytes.set([29, 40, 76, 2, 0, 48, 50], cursor);
    cursor += 7;
  }
  bytes.set([27, 100, 3, 29, 86, 0], cursor);
  return bytes;
}

export function buildTicketEscPos(data: TicketData, profile = getPrintProfile()) {
  return rasterEscPos(renderTicket(data, profile), ticketPaper[profile].left);
}

export function calibrationEscPos() {
  // Les deux repères verticaux doivent être visibles avant de valider le 80 mm.
  const width = 560;
  const height = 80;
  const bits = new Uint8Array(width / 8 * height);
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < 70; i++) {
      const edge = i === 0 || i === 69;
      if (edge || (y >= 38 && y <= 41)) bits[y * 70 + i] = 255;
      else if (i % 10 === 0 && y >= 20 && y < 60) bits[y * 70 + i] = 192;
    }
  }
  return rasterEscPos({ width, height, bits }, 0);
}
