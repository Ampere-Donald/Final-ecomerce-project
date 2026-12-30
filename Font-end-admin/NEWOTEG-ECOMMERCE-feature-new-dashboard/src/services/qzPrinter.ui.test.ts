import { beforeEach, describe, expect, it, vi } from 'vitest';
import { epsonPaperWidthCommands } from './ticketEscpos';

const qzMocks = vi.hoisted(() => ({
  print: vi.fn(),
  find: vi.fn(),
}));

vi.mock('qz-tray', () => ({
  default: {
    security: {
      setCertificatePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
      setSignaturePromise: vi.fn(),
    },
    websocket: {
      isActive: () => true,
      connect: vi.fn(),
      disconnect: vi.fn(),
    },
    printers: {
      find: qzMocks.find,
      setPrinterCallbacks: vi.fn(),
      startListening: vi.fn(),
      getStatus: vi.fn(),
      stopListening: vi.fn(),
    },
    configs: {
      create: (printer: string) => ({ printer }),
    },
    print: qzMocks.print,
  },
}));

import { configureEpsonPaperWidth, isEpsonPaperWidthSynced } from './qzPrinter';

const toBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

describe('configureEpsonPaperWidth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    qzMocks.find.mockResolvedValue(['EPSON TM-T20II Receipt']);
  });

  it('envoie IN, fn=5 (80 mm) puis OUT dans l’ordre et mémorise la synchronisation', async () => {
    qzMocks.print.mockResolvedValue(undefined);
    const printer = await configureEpsonPaperWidth(80, [0, 0, 0]);
    expect(printer).toBe('EPSON TM-T20II Receipt');
    expect(qzMocks.print).toHaveBeenCalledTimes(3);
    const [enter, setWidth, exit] = epsonPaperWidthCommands(80);
    expect(qzMocks.print.mock.calls[0][1][0].data).toBe(toBase64(enter));
    expect(qzMocks.print.mock.calls[1][1][0].data).toBe(toBase64(setWidth));
    expect(qzMocks.print.mock.calls[2][1][0].data).toBe(toBase64(exit));
    expect(isEpsonPaperWidthSynced(80, printer)).toBe(true);
    expect(isEpsonPaperWidthSynced(58, printer)).toBe(false);
  });

  it('envoie OUT en secours si la 2e trame échoue et ne marque pas la mémoire comme synchronisée', async () => {
    qzMocks.print
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Erreur USB'))
      .mockResolvedValueOnce(undefined);
    await expect(configureEpsonPaperWidth(80, [0, 0, 0])).rejects.toThrow('Erreur USB');
    expect(qzMocks.print).toHaveBeenCalledTimes(3);
    const [enter, , exit] = epsonPaperWidthCommands(80);
    expect(qzMocks.print.mock.calls[0][1][0].data).toBe(toBase64(enter));
    expect(qzMocks.print.mock.calls[2][1][0].data).toBe(toBase64(exit));
    expect(isEpsonPaperWidthSynced(80, 'EPSON TM-T20II Receipt')).toBe(false);
  });
});
