import { getPaperWidth, ticketPaper } from './ticketPaper';
import ReceiptPrinterEncoder from '@point-of-sale/receipt-printer-encoder';
import { brand } from '../config/brand';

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
}


// Séparateur de milliers = espace ASCII normale (imprimable).
const fmt = (n: number) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const fmtDateTime = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// Ne jamais confier le montant au retour automatique de l'encodeur.
function printRow(enc: ReceiptPrinterEncoder, label: string, amount: string, columns: number) {
  let left = label.normalize('NFC').replace(/\s+/g, ' ').trim();
  while (left.length > columns) {
    const split = left.lastIndexOf(' ', columns);
    const end = split > 0 ? split : columns;
    enc.line(left.slice(0, end));
    left = left.slice(end).trimStart();
  }
  if (left.length + amount.length >= columns) {
    // L'encodeur supprime les espaces en début de ligne. Lui déléguer
    // l'alignement si le montant doit être imprimé sur sa propre ligne.
    enc.line(left).align('right').line(amount).align('left');
    return;
  }
  enc.line(left + amount.padStart(columns - left.length));
}

export function buildTicketEscPos(data: TicketData, paper = getPaperWidth()): Uint8Array {
  const { lignes, montantTotal, methodePaiement, numero, client, vendeur, dateVente } = data;

  const { printableDots, columns, centerOffset } = ticketPaper[paper];
  const width = columns * 12;
  const margin = (printableDots - width) / 2 + centerOffset;
  const enc = new ReceiptPrinterEncoder({
    printerModel: 'epson-tm-t20ii',
    columns,
    feedBeforeCut: 3,
  });

  enc.initialize().font('A');
  // GS P : unités de 1/203 pouce. GS L et GS W délimitent toute la zone,
  // y compris les lignes centrées par l’encodeur.
  enc.raw([0x1d, 0x50, 203, 203,
    0x1d, 0x4c, margin & 255, margin >> 8,
    0x1d, 0x57, width & 255, width >> 8]);

  // Ligne vide en tête : la 1re ligne de l'Epson perd le centrage. En la
  // sacrifiant, NEWOTEG devient la 2e ligne et se centre correctement.
  enc.newline();

  // ── En-tête centré ; NEWOTEG en gras, TAILLE NORMALE (police d'origine) ──
  enc.align('center');
  enc.bold(true).line(brand.legalName).bold(false);
  enc.line(brand.branchName);
  enc.line(brand.branchDescription);
  enc.line(brand.city);
  enc.line('Tel: ' + brand.phone);
  enc.rule();

  // ── Date + numéro (gauche) ──
  enc.align('left');
  enc.line(fmtDateTime(dateVente));
  enc.line('No: ' + numero);

  // ── Client (optionnel) ──
  if (client?.nom) {
    enc.line('Client: ' + client.nom);
    if (client.telephone) enc.line('Tel: ' + client.telephone);
  }
  if (vendeur) enc.line('Vendeur: ' + vendeur);
  enc.rule();

  // ── Lignes : nom (+ qté) à gauche, montant à droite, même ligne ──
  for (const l of lignes) {
    printRow(enc, `${l.nomProduit} x${l.quantite}`, fmt(l.sousTotal), columns);
  }
  enc.rule();

  // ── Total (gras, ligne alignée gauche → pas de souci de centrage) ──
  enc.bold(true);
  printRow(enc, 'TOTAL', `${fmt(montantTotal)} FCFA`, columns);
  enc.bold(false);

  // ── Paiement ──
  enc.newline().line('Paiement: ' + methodePaiement);

  // ── Pied centré ──
  enc.newline().align('center').line('Merci pour votre achat !');
  enc.newline();

  enc.cut();

  return enc.encode();
}
