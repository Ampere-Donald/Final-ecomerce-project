import assert from 'node:assert/strict';
import test from 'node:test';
import { decode } from 'fast-png';
import { jsPDF } from 'jspdf';
import { buildTicketEscPos, calibrationEscPos, diagnosticTicket, epsonPaperWidthCommands } from './ticketEscpos';
import { layoutTicket, renderTicket, ticketFonts, ticketPng, wrapTicketText } from './ticketRaster';

test('Le ticket de 80 mm par défaut reste sous la limite matérielle de 420 points', () => {
  const diagnostic = diagnosticTicket(80);
  assert.equal(diagnostic.numero, 'TEST V5 - 80 mm');
  const job = buildTicketEscPos(diagnostic);
  const width = job[13] + 256 * job[14];
  assert.equal(width, 416);
  assert.ok(width <= 420);
  assert.deepEqual([...job.slice(0, 5)], [27, 64, 29, 40, 76]);
});

test('La séquence GS ( E règle la largeur papier NV de la TM-T20II (80 mm et 58 mm)', () => {
  const [enter80, set80, exit80] = epsonPaperWidthCommands(80);
  assert.deepEqual([...enter80], [0x1b, 0x40, 0x1d, 0x28, 0x45, 0x03, 0x00, 0x01, 0x49, 0x4e]);
  assert.deepEqual([...set80], [0x1d, 0x28, 0x45, 0x04, 0x00, 0x05, 0x03, 0x06, 0x00]);
  assert.deepEqual([...exit80], [0x1d, 0x28, 0x45, 0x04, 0x00, 0x02, 0x4f, 0x55, 0x54]);

  const [enter58, set58, exit58] = epsonPaperWidthCommands(58);
  assert.deepEqual([...enter58], [...enter80]);
  assert.deepEqual([...set58], [0x1d, 0x28, 0x45, 0x04, 0x00, 0x05, 0x03, 0x02, 0x00]);
  assert.deepEqual([...exit58], [...exit80]);
});

test('La règle 80 mm comporte ses deux barres à 560 points', () => {
  const job = calibrationEscPos();
  assert.deepEqual([...job.slice(13,17)], [48,2,80,0]);
  assert.equal(job[17],255);
  assert.equal(job[86],255);
});

test('Les désignations se coupent aux espaces et les longues références restent entières', () => {
  assert.deepEqual(wrapTicketText('Pièces électroniques',15), ['Pièces','électroniques']);
  assert.equal(wrapTicketText('A'.repeat(112), 27).join(''), 'A'.repeat(112));
});

for (const profile of [80, 58, '80-wide'] as const) {
  const paper = profile === '80-wide' ? 80 : profile;
  for (const n of [1, 2, 10, 30, 100]) {
    test(`TM-T20II ${profile}, ${n} articles : pixels ESC/POS, aperçu et PDF`, () => {
      const data = diagnosticTicket(profile);
      data.dateVente = '2026-12-29T16:06:00+01:00';
      if (n !== 2) {
        data.lignes = Array.from({ length:n }, () => ({
          nomProduit: 'Câble vidéo haute définition avec boîtier de protection métallique et connecteur renforcé',
          quantite: 1, prixUnitaire: 125000000 / n, sousTotal: 125000000 / n,
        }));
        data.montantTotal = 125000000;
      }
      const layout = layoutTicket(data,profile);
      const runs = layout.runs;
      for (const run of runs) {
        const end = run.x + run.text.length * ticketFonts[run.style].width * run.scale;
        assert.ok(run.x >= 0 && end <= layout.width, `${run.text} dépasse ${layout.width}: ${end}`);
        if (run.text.endsWith('FCFA') || run.text === '3 000' || run.text === '1 234 560') {
          assert.equal(end, layout.width);
        }
      }
      const total = runs.find(r => r.text === 'TOTAL')!;
      assert.equal(runs.find(r => r.text === (n === 2 ? '1 237 560 FCFA' : '125 000 000 FCFA'))?.y, total.y);
      assert.equal(runs.filter(r=>r.text.includes(' x ')).length,n);
      const raster = renderTicket(data,profile);
      const png = ticketPng(raster);
      const preview = decode(Buffer.from(png.split(',')[1], 'base64'));
      assert.deepEqual(new Uint8Array(preview.data), raster.bits.map(x => x ^ 255));
      const job = buildTicketEscPos(data,profile);
      const offset = profile === 58 ? 24 : profile === '80-wide' ? 30 : 64;
      const stride = profile === 58 ? 47 : profile === '80-wide' ? 70 : 52;
      const header = [27, 64];
      // Vérifie la limite matérielle stricte : 420 pts pour 80 mm sûr, 378 pour 58 mm.
      if (profile === 80) assert.ok(stride * 8 <= 420);
      if (profile === 58) assert.ok(stride * 8 <= 378);
      if (profile === '80-wide') {
        const left = 24 + offset;
        const right = 636 - left - raster.width;
        assert.ok(Math.abs(left - right) <= 1);
      }
      assert.deepEqual([...job.slice(0, header.length)], header);
      let cursor = header.length, lines = 0;
      const pixels = new Uint8Array(raster.bits.length);
      while (lines < raster.height) {
        assert.deepEqual([...job.slice(cursor,cursor+3)],[29,40,76]);
        const length = job[cursor+3] + 256*job[cursor+4];
        assert.deepEqual([...job.slice(cursor+5,cursor+11)],[48,112,48,1,1,49]);
        assert.equal(job[cursor+11]+256*job[cursor+12],stride*8);
        const count = job[cursor+13];
        assert.ok(count > 0 && count <= 128);
        assert.equal(length,10+stride*count);
        cursor += 15;
        for (let j=0; j<count;j++) {
          for (let x=0; x<stride*8;x++) {
            if (!(job[cursor+(x>>3)] & (128>>(x&7)))) continue;
            const col = x-offset;
            if (col < 0 || col >= raster.width) assert.fail('Marge non vide');
            pixels[lines*raster.width/8+(col>>3)] |= 128>>(col&7);
          }
          lines++;
          cursor += stride;
        }
        assert.deepEqual([...job.slice(cursor,cursor+7)], [29,40,76,2,0,48,50]);
        cursor += 7;
      }
      assert.deepEqual(pixels,raster.bits);
      assert.deepEqual([...job.slice(cursor)],[27,100,3,29,86,0]);
      const height = raster.height * 25.4 / 203;
      const width = raster.width * 25.4 / 203;
      const pdf = new jsPDF({unit:'mm',format:[paper,height+8]});
      pdf.addImage(png,'PNG',(paper-width)/2,4,width,height);
      assert.ok(pdf.output('arraybuffer').byteLength > 1000);
    });
  }
}
