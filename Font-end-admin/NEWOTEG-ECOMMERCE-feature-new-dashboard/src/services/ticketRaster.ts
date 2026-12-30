import { encode } from 'fast-png';
import { characters, regular, heavy, small } from './ticketFont';
import { brand } from '../config/brand';
import { ticketPaper, type PrintProfile } from './ticketPaper';
import type { TicketData } from './ticketEscpos';

export interface Raster {
  width: number;
  height: number;
  bits: Uint8Array;
}

const fonts = { regular, heavy, small };
type Style = keyof typeof fonts;
const glyphs = { regular: atob(regular.bits), heavy: atob(heavy.bits), small: atob(small.bits) };
const codes = new Map(Array.from(characters, (c, i) => [c, i]));
const normalize = (text: string) => Array.from(text.normalize('NFC').replace(/\s+/gu, ' ').trim(),
  c => codes.has(c) ? c : '?').join('');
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
  let y = 20;
  function line(text: string, align: 'left' | 'center' | 'right' = 'left', style: Style = 'regular', scale = 1) {
    const advance = fonts[style].width * scale;
    for (const part of wrapTicketText(text, Math.floor(width / advance))) {
      const gap = width - part.length * advance;
      const x = align === 'center' ? Math.floor(gap / 2) : align === 'right' ? gap : 0;
      runs.push({ text: part, x, y, style, scale });
      y += fonts[style].height * scale;
    }
  }
  function pair(label: string, value: string, style: Style = 'regular', scale = 1) {
    const left = normalize(label);
    const right = normalize(value);
    const fits = () => (left.length + 1 + right.length) * fonts[style].width * scale <= width;
    if (!fits() && scale > 1) scale = 1;
    if (!fits()) {
      line(left, 'left', style);
      line(right, 'right', style);
      return;
    }
    runs.push({ text: left, x: 0, y, style, scale });
    runs.push({ text: right, x: width - right.length * fonts[style].width * scale, y, style, scale });
    y += fonts[style].height * scale;
  }
  function rule(dashed = false, double = false) {
    y += 10;
    rules.push({ y, dashed });
    if (double) { y += 6; rules.push({ y, dashed }); }
    y += 12;
  }

  line(brand.legalName, 'center', 'heavy', paper !== 58 ? 3 : 2);
  line(brand.branchName, 'center', 'heavy', 2);
  line(brand.branchDescription, 'center');
  line(brand.city, 'center');
  line('Tél. ' + brand.phone, 'center');
  rule();
  line('TICKET DE CAISSE', 'center', paper !== 58 ? 'heavy' : 'small', 2);
  if (data.duplicate) line('DUPLICATA', 'center', 'heavy');
  y += 7;
  const date = new Date(data.dateVente ?? Date.now());
  const pad = (n: number) => String(n).padStart(2, '0');
  pair(`${pad(date.getDate())}/${pad(date.getMonth()+1)}/${date.getFullYear()}`, `${pad(date.getHours())}:${pad(date.getMinutes())}`);
  line('N° ' + data.numero);
  if (data.client?.nom) line('Client : ' + data.client.nom);
  if (data.client?.telephone) line('Tél. ' + data.client.telephone);
  if (data.vendeur) line('Vendeur : ' + data.vendeur);
  rule(true);
  pair('ARTICLE', 'MONTANT', 'heavy');
  for (const item of data.lignes) {
    y += 16;
    line(item.nomProduit);
    pair(`${item.quantite} x ${money(item.prixUnitaire)}`, money(item.sousTotal));
  }
  rule(false, true);
  pair('TOTAL', money(data.montantTotal) + ' FCFA', paper !== 58 ? 'small' : 'heavy', 2);
  rule();
  pair('Paiement', data.methodePaiement);
  y += 32;
  line('Merci pour votre achat !', 'center', 'heavy');
  return { width, height: y + 28, runs, rules };
}

// Même fonte bitmap et mêmes pixels sur Windows, Linux et dans le PDF.
export function renderTicket(data: TicketData, paper: PrintProfile): Raster {
  const { width, height, runs, rules } = layoutTicket(data, paper);
  const bits = new Uint8Array(width / 8 * height);
  function dot(x: number, y: number) {
    bits[y * (width / 8) + (x >> 3)] |= 128 >> (x & 7);
  }
  for (const rule of rules) {
    for (let x = 0; x < width; x++) {
      if (rule.dashed && x % 16 >= 9) continue;
      dot(x, rule.y);
      dot(x, rule.y + 1);
    }
  }
  for (const { text, x, y, style, scale } of runs) {
    const font = fonts[style];
    const source = glyphs[style];
    for (let i = 0; i < text.length; i++) {
      const start = codes.get(text[i])! * font.height;
      for (let row = 0; row < font.height; row++) {
        const pos = (start + row) * 2;
        const mask = source.charCodeAt(pos) * 256 + source.charCodeAt(pos + 1);
        if (!mask) continue;
        for (let col = 0; col < font.width; col++) {
          if (!(mask & (32768 >> col))) continue;
          for (let dx = 0; dx < scale; dx++) for (let dy = 0; dy < scale; dy++) {
            dot(x + (i * font.width + col) * scale + dx, y + row * scale + dy);
          }
        }
      }
    }
  }
  return { width, height, bits };
}

export function ticketPng({ width, height, bits }: Raster) {
  // PNG 1 bit : 0 = noir. Le protocole Epson utilise la convention inverse.
  const png = encode({ width, height, depth: 1, channels: 1, data: bits.map(b => b ^ 255) });
  let binary = '';
  for (let i = 0; i < png.length; i += 8192) binary += String.fromCharCode(...png.subarray(i, i + 8192));
  return 'data:image/png;base64,' + btoa(binary);
}
