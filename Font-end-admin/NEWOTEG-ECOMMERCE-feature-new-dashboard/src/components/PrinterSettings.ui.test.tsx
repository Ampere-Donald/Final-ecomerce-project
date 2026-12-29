import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { listPrinters, printRaw } from '../services/qzPrinter';
import { getPaperWidth } from '../services/ticketPaper';
import { PrinterSettings } from './PrinterSettings';

vi.mock('../services/qzPrinter', () => ({
  classifyPrinterError: () => ({ code: 'QZ_UNAVAILABLE', message: 'QZ Tray indisponible.' }),
  disconnect: vi.fn(),
  getPrinterHost: () => '',
  getPrinterName: () => '',
  inspectPrinterStatus: vi.fn(),
  isAndroidDevice: () => false,
  isPhysicalPrinter: () => true,
  listPrinters: vi.fn().mockRejectedValue(new Error('QZ Tray indisponible')),
  listUsbDevices: vi.fn().mockResolvedValue([]),
  printRaw: vi.fn(),
  QZ_TRAY_DOWNLOAD_URL: 'https://qz.io/download/',
  setPrinterHost: vi.fn(),
  setPrinterName: vi.fn(),
}));

vi.mock('../services/workstation', () => ({
  getWorkstationName: () => '',
  setWorkstationName: vi.fn(),
}));

describe('PrinterSettings', () => {
  it('affiche le téléchargement Newoteg même lorsque QZ Tray est indisponible', async () => {
    render(<PrinterSettings />);

    const link = await screen.findByRole('link', {
      name: 'Télécharger Newoteg Printer Setup',
    });

    expect(link.getAttribute('href')).toBe('/downloads/Newoteg-Printer-Setup.exe?v=20260801.2');
    expect(link.getAttribute('download')).toBe('Newoteg-Printer-Setup.exe');
  });

  it('mémorise le rouleau de ce poste et applique sa largeur au diagnostic QZ', async () => {
    const user = userEvent.setup();
    vi.mocked(listPrinters).mockResolvedValueOnce(['EPSON TM-T20II']);
    render(<PrinterSettings />);
    const select = await screen.findByRole('combobox', { name: /Largeur du rouleau/ });
    expect(getPaperWidth()).toBe(80);
    for (const [width, columns] of [[58, 32], [80, 44]]) {
      await user.selectOptions(select, String(width));
      expect(getPaperWidth()).toBe(width);
      await user.click(await screen.findByRole('button', { name: 'Imprimer un test' }));
      const bytes = vi.mocked(printRaw).mock.calls.at(-1)![0];
      const raw = String.fromCharCode(...bytes);
      expect(raw).toContain(`DIAGNOSTIC ${width} mm`);
      expect(raw).toContain('TOTAL' + '1 237 560 FCFA'.padStart(columns - 5));
    }
  });
});
