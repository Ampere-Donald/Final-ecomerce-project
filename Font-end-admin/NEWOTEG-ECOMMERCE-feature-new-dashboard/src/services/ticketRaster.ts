import { encode } from 'fast-png';
import { brand as brandFont, title, characters, regular, heavy, small } from './ticketFont';
import { brand } from '../config/brand';
import { ticketPaper, type PrintProfile } from './ticketPaper';
import type { TicketData } from './ticketEscpos';

export interface Raster {
  width: number;
  height: number;
  bits: Uint8Array;
}

const fonts = { brand: brandFont, title, regular, heavy, small };
export const ticketFonts = fonts;
type Style = keyof typeof fonts;
const glyphs = {
  brand: atob(brandFont.bits),
  title: atob(title.bits),
  regular: atob(regular.bits),
  heavy: atob(heavy.bits),
  small: atob(small.bits),
};
const codes = new Map(Array.from(characters, (c, i) => [c, i]));
const normalize = (text: string) =>
  Array.from(text.normalize('NFC').replace(/\s+/gu, ' ').trim(), (c) => (codes.has(c) ? c : '?')).join('');
const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function wrapTicketText(text: string, columns: number) {
  let rest = normalize(text);
  const lines: string[] = [];
  while (rest.length > columns) {
    const space = rest.lastIndexOf(' ', columns);
    const end = space > 0 ? space : columns;
    lines.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  if (rest) lines.push(rest);
  return lines;
}

interface Run {
  text: string;
  x: number;
  y: number;
  style: Style;
  scale: number;
}

export function layoutTicket(data: TicketData, paper: PrintProfile) {
  const { width } = ticketPaper[paper];
  const runs: Run[] = [];
  const rules: { y: number; dashed: boolean }[] = [];
  let y = 18;
  function line(text: string, align: 'left' | 'center' | 'right' = 'left', style: Style = 'regular', scale = 1) {
    const advance = fonts[style].width * scale;
    for (const part of wrapTicketText(text, Math.floor(width / advance))) {
      const gap = width - part.length * advance;
      const x = align === 'center' ? Math.floor(gap / 2) : align === 'right' ? gap : 0;
      runs.push({ text: part, x, y, style, scale });
      y += fonts[style].height * scale;
    }
  }
  function pair(label: string, value: string, style: Style = 'regular', scale = 1, rightStyle: Style = style) {
    const left = normalize(label);
    const right = normalize(value);
    const fits = () =>
      (left.length + 1) * fonts[style].width * scale + right.length * fonts[rightStyle].width * scale <= width;
    if (!fits() && scale > 1) scale = 1;
    if (!fits() && style === 'title') {
      style = 'heavy';
      rightStyle = 'heavy';
      scale = 1;
    }
    if (!fits()) {
      line(left, 'left', style, scale);
      line(right, 'right', rightStyle, scale);
      return;
    }
    const leftHeight = fonts[style].height * scale;
    const rightHeight = fonts[rightStyle].height * scale;
    const rowHeight = Math.max(leftHeight, rightHeight);
    runs.push({ text: left, x: 0, y: y + Math.floor((rowHeight - leftHeight) / 2), style, scale });
    runs.push({
      text: right,
      x: width - right.length * fonts[rightStyle].width * scale,
      y: y + Math.floor((rowHeight - rightHeight) / 2),
      style: rightStyle,
      scale,
    });
    y += rowHeight;
  }
  function rule(dashed = false, double = false) {
    y += 8;
    rules.push({ y, dashed });
    if (double) {
      y += 5;
      rules.push({ y, dashed });
    }
    y += 10;
  }

  // En-tête boutique centré (hiérarchie nette en 1:1 sans grossissement pixellisé)
  line(brand.legalName, 'center', 'brand');
  y += 2;
  line(brand.branchName, 'center', 'title');
  y += 4;
  line(brand.branchDescription, 'center', 'small');
  line(brand.city, 'center', 'small');
  y += 2;
  line('Tél. ' + brand.phone, 'center', 'heavy');

  // Cartouche titre encadré
  rule();
  line('TICKET DE CAISSE', 'center', 'title');
  if (data.duplicate) {
    y += 2;
    line('DUPLICATA', 'center', 'heavy');
  }
  rule();

  // Métadonnées de vente
  const date = new Date(data.dateVente ?? Date.now());
  const pad = (n: number) => String(n).padStart(2, '0');
  pair(
    `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    'regular',
  );
  line('N° ' + data.numero, 'left', 'heavy');
  if (data.client?.nom) line('Client : ' + data.client.nom, 'left', 'regular');
  if (data.client?.telephone) line('Tél. : ' + data.client.telephone, 'left', 'regular');
  if (data.vendeur) line('Vendeur : ' + data.vendeur, 'left', 'regular');

  // Tableau des articles structuré
  rule(true);
  pair('ARTICLE', 'MONTANT (FCFA)', 'heavy');
  rule(true);
  for (let idx = 0; idx < data.lignes.length; idx++) {
    const item = data.lignes[idx];
    if (idx > 0) y += 12;
    line(item.nomProduit, 'left', 'regular');
    pair(`${item.quantite} x ${money(item.prixUnitaire)}`, money(item.sousTotal), 'regular', 1, 'heavy');
  }

  // Compteur de pièces comptoir + Total + Paiement + Pied
  rule(true);
  const totalPieces = data.lignes.reduce(
    (acc, item) => acc + (Number.isFinite(item.quantite) ? Math.round(item.quantite) : 0),
    0,
  );
  pair(`Articles : ${data.lignes.length} réf.`, `Qté totale : ${totalPieces}`, 'small');
  rule(false, true);
  pair('TOTAL', money(data.montantTotal) + ' FCFA', 'title');
  rule();
  pair('Paiement', data.methodePaiement, 'regular', 1, 'heavy');
  y += 20;
  line('Merci pour votre achat !', 'center', 'heavy');
  y += 4;
  line('Conservez ce ticket de caisse', 'center', 'small');
  return { width, height: y + 24, runs, rules };
}

// Même fonte bitmap et mêmes pixels sur Windows, Linux et dans le PDF.
export function renderTicket(data: TicketData, paper: PrintProfile): Raster {
  const { width, height, runs, rules } = layoutTicket(data, paper);
  const bits = new Uint8Array((width / 8) * height);
  function dot(x: number, y: number) {
    bits[y * (width / 8) + (x >> 3)] |= 128 >> (x & 7);
  }
  for (const rule of rules) {
    for (let x = 0; x < width; x++) {
      if (rule.dashed && x % 14 >= 8) continue;
      dot(x, rule.y);
      dot(x, rule.y + 1);
    }
  }
  for (const { text, x, y, style, scale } of runs) {
    const font = fonts[style];
    const source = glyphs[style];
    const rowBytes = Math.ceil(font.width / 8);
    for (let i = 0; i < text.length; i++) {
      const start = codes.get(text[i])! * font.height;
      for (let row = 0; row < font.height; row++) {
        const pos = (start + row) * rowBytes;
        for (let col = 0; col < font.width; col++) {
          if (!(source.charCodeAt(pos + (col >> 3)) & (128 >> (col & 7)))) continue;
          for (let dx = 0; dx < scale; dx++) {
            for (let dy = 0; dy < scale; dy++) {
              dot(x + (i * font.width + col) * scale + dx, y + row * scale + dy);
            }
          }
        }
      }
    }
  }
  return { width, height, bits };
}

export function ticketPng({ width, height, bits }: Raster) {
  // PNG 1 bit : 0 = noir. Le protocole Epson utilise la convention inverse.
  const png = encode({ width, height, depth: 1, channels: 1, data: bits.map((b) => b ^ 255) });
  let binary = '';
  for (let i = 0; i < png.length; i += 8192) binary += String.fromCharCode(...png.subarray(i, i + 8192));
  return 'data:image/png;base64,' + btoa(binary);
}
