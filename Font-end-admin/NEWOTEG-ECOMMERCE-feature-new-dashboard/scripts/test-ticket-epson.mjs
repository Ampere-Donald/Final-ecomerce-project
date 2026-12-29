// Lancer avec node --import tsx scripts/test-ticket-epson.mjs 80
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildTicketEscPos, diagnosticTicket } from '../src/services/ticketEscpos.ts';

const paper = Number(process.argv[2]);
if (![58, 80].includes(paper)) throw Error('Indiquer la largeur : 58 ou 80.');
const script = fileURLToPath(new URL('calibrer-epson.py', import.meta.url));
const job = buildTicketEscPos(diagnosticTicket(paper), paper);
const result = spawnSync('python3', [script, '--ticket'], { input: job, stdio: ['pipe', 'inherit', 'inherit'] });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
