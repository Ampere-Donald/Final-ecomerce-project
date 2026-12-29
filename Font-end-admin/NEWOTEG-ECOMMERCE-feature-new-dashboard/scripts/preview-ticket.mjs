// Exemples reproductibles : node --import tsx scripts/preview-ticket.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import { diagnosticTicket } from '../src/services/ticketEscpos.ts';
import { renderTicket, ticketPng } from '../src/services/ticketRaster.ts';

mkdirSync('docs/tickets', {recursive:true});
for (const paper of [80, 58]) {
  const data = diagnosticTicket(paper);
  data.dateVente = '2026-12-29T16:06:00';
  const raster = renderTicket(data, paper);
  const image = ticketPng(raster);
  const width = raster.width * 25.4 / 203;
  const height = raster.height * 25.4 / 203;
  const pdf = new jsPDF({orientation:'portrait',unit:'mm',format:[paper,height+8]});
  pdf.setCreationDate("D:20261229160600+01'00'");
  pdf.setFileId('202612291606000000000000000000' + paper);
  pdf.addImage(image, 'PNG', (paper - width) / 2, 4, width, height);
  writeFileSync(`docs/tickets/NEWOTEG-test-${paper}mm.pdf`, Buffer.from(pdf.output('arraybuffer')));
}
