import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { configureEpsonPaperWidth, listPrinters, printRaw } from '../services/qzPrinter';
import { calibrationEscPos } from '../services/ticketEscpos';
import { getPaperWidth, getPrintProfile, setPaperWidth } from '../services/ticketPaper';
import { PrinterSettings } from './PrinterSettings';

vi.mock('../services/qzPrinter', () => ({
  classifyPrinterError: () => ({ code: 'QZ_UNAVAILABLE', message: 'QZ Tray indisponible.' }),
  configureEpsonPaperWidth: vi.fn().mockResolvedValue('EPSON TM-T20II'),
  disconnect: vi.fn(),
  getPrinterHost: () => '',
  getPrinterName: () => '',
  inspectPrinterStatus: vi.fn().mockResolvedValue({ state: 'READY' }),
  isAndroidDevice: () => false,
  isEpsonPaperWidthSynced: vi.fn().mockReturnValue(false),
  isPhysicalPrinter: () => true,
  listPrinters: vi.fn().mockRejectedValue(new Error('QZ Tray indisponible')),
  listUsbDevices: vi.fn().mockResolvedValue([]),
  printRaw: vi.fn().mockResolvedValue('EPSON TM-T20II'),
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
    expect(getPrintProfile()).toBe(80);
    expect(screen.getByText(/Ticket V5/)).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Imprimer un test' }));
    const standard = vi.mocked(printRaw).mock.calls[0][0];
    expect(standard[13] + standard[14] * 256).toBe(416);
    vi.mocked(printRaw).mockClear();
    await user.selectOptions(select, '58');
    await user.click(await screen.findByRole('button', { name: 'Imprimer un test' }));
    const narrow = vi.mocked(printRaw).mock.calls[0][0];
    expect([...narrow.slice(0, 5)]).toEqual([27, 64, 29, 40, 76]);
    expect(narrow[13] + narrow[14] * 256).toBe(376);
    await user.selectOptions(select, '80');
    await user.click(await screen.findByRole('button', { name: 'Imprimer la règle 80 mm' }));
    expect(vi.mocked(printRaw).mock.calls[1][0]).toEqual(calibrationEscPos());
    await user.click(screen.getByRole('checkbox', { name: /Les deux barres/ }));
    expect(getPrintProfile()).toBe('80-wide');
    await user.click(screen.getByRole('button', { name: 'Imprimer un test' }));
    expect(vi.mocked(printRaw).mock.calls[2][0][13]).toBe(560 & 255);
    localStorage.setItem('newoteg_printer_name','autre imprimante');
    expect(getPrintProfile()).toBe(80);
  });

  it('débloque la mémoire Epson en 80 mm puis imprime un ticket TEST V5 centré', async () => {
    const user = userEvent.setup();
    localStorage.clear();
    setPaperWidth(80);
    vi.mocked(configureEpsonPaperWidth).mockClear();
    vi.mocked(printRaw).mockClear();
    vi.mocked(listPrinters).mockResolvedValueOnce(['EPSON TM-T20II']);
    render(<PrinterSettings />);
    const unlockBtn = await screen.findByRole('button', {
      name: 'Débloquer la mémoire Epson en 80 mm et tester',
    });
    await user.click(unlockBtn);
    expect(configureEpsonPaperWidth).toHaveBeenCalledTimes(1);
    expect(configureEpsonPaperWidth).toHaveBeenCalledWith(80);
    expect(printRaw).toHaveBeenCalledTimes(1);
    const bytes = vi.mocked(printRaw).mock.calls[0][0];
    expect(bytes[13] + bytes[14] * 256).toBe(416);
    expect(vi.mocked(configureEpsonPaperWidth).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(printRaw).mock.invocationCallOrder[0],
    );
    expect(await screen.findByText(/Mémoire interne Epson : 80 mm synchronisé/)).toBeTruthy();
    expect(screen.getByText(/réglage manuel sur le bouton FEED/i)).toBeTruthy();
  });
});
