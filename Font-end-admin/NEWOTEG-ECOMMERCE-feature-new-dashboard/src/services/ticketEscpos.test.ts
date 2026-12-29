import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTicketEscPos } from './ticketEscpos';

for (const [paper, columns, margin] of [[80, 44, 30], [58, 32, 14]] as const) {
  test(`TM-T20II ${paper} mm : centrage et montants dans le flux ESC/POS`, () => {
    const reference = 'R'.repeat(columns + 4);
    const ticket = buildTicketEscPos({
      numero: 'T-001', methodePaiement: 'Espèces', montantTotal: 1237561,
      lignes: [
        { nomProduit: 'Adaptateur DisplayPort vers HDMI avec alimentation externe et câble renforcé', quantite: 2, prixUnitaire: 617280, sousTotal: 1234560 },
        { nomProduit: 'A'.repeat(columns - 3), quantite: 1, prixUnitaire: 3000, sousTotal: 3000 },
        { nomProduit: reference, quantite: 1, prixUnitaire: 1, sousTotal: 1 },
      ],
    }, paper);
    const raw = Buffer.from(ticket).toString('latin1');
    assert.ok(raw.includes('\x1bM\x00'));
    assert.ok(raw.includes(String.fromCharCode(29, 80, 203, 203, 29, 76, margin, 0,
      29, 87, columns * 12 & 255, columns * 12 >> 8)));
    const lines = raw.split('\n\r').slice(1).map(line => line.replace(/\x1b[Et]./g, ''));
    assert.ok(lines.every(line => line.length <= columns));
    assert.equal(lines.filter(line => line === '\xc4'.repeat(columns)).length, 3);
    for (const text of ['NEWOTEG SARL', 'Merci pour votre achat !']) {
      assert.ok(lines.includes(' '.repeat((columns - text.length) / 2) + text));
    }
    assert.ok(lines.includes('R'.repeat(columns)));
    assert.ok(lines.includes('3 000'.padStart(columns)));
    assert.ok(lines.includes('RRRR x1' + '1'.padStart(columns - 7)));
    assert.equal(lines.find(line => line.endsWith('1 234 560'))?.length, columns);
    assert.ok(lines.includes('TOTAL' + '1 237 561 FCFA'.padStart(columns - 5)));
    assert.ok(raw.includes('\x1dV'));
  });
}
