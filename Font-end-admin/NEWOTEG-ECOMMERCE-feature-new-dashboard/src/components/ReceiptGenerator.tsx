import { getPaperWidth, getPrintProfile, setPaperWidth, ticketPaper } from '../services/ticketPaper';
import React, { useRef } from 'react';
import { Printer, FileText, X, Download, Loader2, SlidersHorizontal } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { brand } from '../config/brand';
import {
  classifyPrinterError,
  configureEpsonPaperWidth,
  getPrinterName,
  isEpsonPaperWidthSynced,
  printRaw,
} from '../services/qzPrinter';
import { renderTicket, ticketPng } from '../services/ticketRaster';
import { rasterEscPos } from '../services/ticketEscpos';
import { documentPrintApi } from '../services/api';
import { getWorkstationId } from '../services/workstation';
import { useToast } from './ui/Toast';
import { paymentMethodLabel } from '../features/pos-shared/paymentMethods';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface LigneVente {
  nomProduit: string;
  quantite: number;
  prixUnitaire: number;
  sousTotal: number;
}

export interface ReceiptProps {
  type: 'ticket' | 'facture' | 'bonVente' | 'proforma' | 'factureVirtuelle';
  lignes: LigneVente[];
  montantTotal: number;
  methodePaiement: string;
  numero: string;
  client?: {
    nom: string;
    telephone?: string;
    typeClient?: string;
    adresse?: string;
    nui?: string;
    rccm?: string;
  };
  vendeur?: string;
  dateVente?: string;
  notes?: string;
  autoPrint?: boolean;
  documentId?: string;
  printCount?: number;
  onPrintRecorded?: (result: { printCount: number; mode: 'ORIGINAL' | 'DUPLICATA' }) => void;
  onClose: () => void;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

const fmt = (n: number) =>
  new Intl.NumberFormat('fr-CM', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(n));

const fmtDate = (iso?: string) => {
  if (!iso) return new Date().toLocaleDateString('fr-CM');
  return new Date(iso).toLocaleDateString('fr-CM');
};

export const ReceiptGenerator: React.FC<ReceiptProps> = (props) => {
  const {
    type: initialType,
    lignes,
    montantTotal,
    methodePaiement,
    numero,
    client,
    vendeur,
    dateVente,
    notes,
    autoPrint = false,
    documentId,
    printCount = 0,
    onPrintRecorded,
    onClose,
  } = props;
  const paymentDisplay = paymentMethodLabel(methodePaiement);

  const [activeType, setActiveType] = React.useState<'ticket' | 'facture' | 'bonVente' | 'proforma'>(initialType === 'factureVirtuelle' ? 'facture' : initialType);
  const isVirtuelle = initialType === 'factureVirtuelle';
  const [paper, setPaper] = React.useState(getPaperWidth);
  const profile = getPrintProfile(paper);
  const blockMm = ticketPaper[profile].width * 25.4 / 203;
  const printing = useRef(false);
  const [busy, setBusy] = React.useState(false);
  const [configuringHw, setConfiguringHw] = React.useState(false);
  const [hwSynced, setHwSynced] = React.useState(() => isEpsonPaperWidthSynced(getPaperWidth()));
  const printRef = useRef<HTMLDivElement>(null);
  const autoPrintTriggeredRef = useRef(false);
  const [successfulPrints, setSuccessfulPrints] = React.useState(printCount);
  const [printFailure, setPrintFailure] = React.useState<string | null>(null);
  const toast = useToast();

  React.useEffect(() => {
    setHwSynced(isEpsonPaperWidthSynced(paper));
  }, [paper]);
  const displayNumero = isVirtuelle && !numero.includes('•') ? `${numero} •` : numero;
  const duplicate = successfulPrints > 0;
  const ticket = React.useMemo(() => {
    if (activeType !== 'ticket') return null;
    const raster = renderTicket({
      lignes, montantTotal, methodePaiement: paymentDisplay, numero: displayNumero,
      client: client ? { nom: client.nom, telephone: client.telephone } : null,
      vendeur, dateVente, duplicate,
    }, profile);
    return { raster, image: ticketPng(raster) };
  }, [activeType, lignes, montantTotal, paymentDisplay, displayNumero, client, vendeur, dateVente, duplicate, profile]);


  // --- Actions ---
  const openPrintWindow = (saveAsPdf = false) => {
    const content = printRef.current;
    if (!content) return false;

    // Collect all CSS from the current page (Tailwind + custom styles)
    const css = Array.from(document.styleSheets)
      .map((sheet) => {
        try {
          return Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
        } catch {
          return sheet.href ? `@import url("${sheet.href}");` : '';
        }
      })
      .join('\n');

    const pageSize = activeType === 'ticket'
      ? '@page { size: auto; margin: 0; }'
      : '@page { size: A4 portrait; margin: 8mm; }';
    const printCompact = activeType !== 'ticket' ? `
      @media print {
        table td, table th { padding: 3px 6px !important; font-size: 11px !important; }
        .facture-footer { break-inside: avoid !important; page-break-inside: avoid !important; }
      }` : '';

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      alert('Veuillez autoriser les popups pour imprimer.');
      return false;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>${saveAsPdf ? 'PDF' : 'Impression'} — ${numero}</title>
  <style>${css}</style>
  <style>
    ${pageSize}
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${activeType === 'ticket' ? '3mm' : '16px'};
      background: white;
    }
    ${activeType === 'ticket' ? `
      body > div {
        width: 100% !important;
        max-width: 100% !important;
      }
      table {
        width: 100% !important;
        table-layout: fixed;
      }
      td:last-child {
        text-align: right !important;
        white-space: nowrap;
      }
    ` : ''}
    ${printCompact}
  </style>
</head>
<body>${content.innerHTML}</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 400);
    return true;
  };

  // Repli : ancienne impression via le navigateur (iframe). Utilisée
  // uniquement si QZ Tray n'est pas lancé, pour ne jamais bloquer la caisse.
  const printTicketBrowserFallback = () => {
    const zone = document.getElementById('receipt-print-zone');
    if (!zone) return false;
    const ticketDiv = zone.firstElementChild as HTMLElement | null;
    if (!ticketDiv) return false;

    const clone = ticketDiv.cloneNode(true) as HTMLElement;
    clone.style.maxWidth = '100%';
    clone.style.width = `${blockMm}mm`;
    clone.style.margin = '0 auto';
    clone.style.display = 'block';

    // Iframe isolé : son propre document = @page appliqué sans conflit
    // avec la page React (pas de modal position:fixed, pas de A4 par défaut)
    const iframe = document.createElement('iframe');
    iframe.setAttribute('style', `position:absolute;left:-9999px;top:0;width:${paper}mm;height:1px;border:0;`);
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument;
    if (!doc) { iframe.remove(); return false; }

    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'
      + '@page{size:auto;margin:0}'
      + 'body{margin:0;padding:2mm 0;background:#fff;box-sizing:border-box;display:flex;justify-content:center}'
      + '</style></head><body></body></html>');
    doc.close();
    doc.body.appendChild(clone);

    const show = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 2000);
    };
    if (clone instanceof HTMLImageElement && !clone.complete) {
      clone.onload = show;
      clone.onerror = () => {
        iframe.remove();
        setPrintFailure('Impossible de charger le ticket de secours.');
      };
    } else setTimeout(show, 150);
    return true;
  };

  const recordPrintAttempt = async (
    status: 'SUCCESS' | 'FAILED',
    printerName?: string,
    errorCode?: string,
  ) => {
    try {
      const documentType = initialType === 'factureVirtuelle'
        ? 'FACTURE_VIRTUELLE'
        : initialType === 'proforma'
          ? 'PROFORMA'
          : initialType === 'bonVente'
            ? 'BON_VENTE'
          : initialType === 'ticket'
            ? 'TICKET'
            : 'FACTURE';
      const result = await documentPrintApi.record({
        documentType,
        documentId,
        documentNumber: numero,
        status,
        workstationId: getWorkstationId(),
        printerName,
        errorCode,
      });
      if (status === 'SUCCESS') {
        setSuccessfulPrints(result.printCount);
        onPrintRecorded?.({ printCount: result.printCount, mode: result.mode });
      }
    } catch (auditError) {
      console.error('Impossible de journaliser le résultat d’impression', auditError);
    }
  };

  const handlePrint = async () => {
    // Factures / proformas A4 : impression PDF navigateur inchangée.
    if (activeType !== 'ticket') {
      const opened = openPrintWindow(false);
      await recordPrintAttempt(opened ? 'SUCCESS' : 'FAILED', 'NAVIGATEUR', opened ? undefined : 'POPUP_BLOCKED');
      if (opened) toast.info('Fenêtre d’impression ouverte. La vente reste enregistrée même si vous annulez l’impression.');
      else {
        setPrintFailure('Le navigateur a bloqué la fenêtre d’impression.');
        toast.error('Le navigateur a bloqué la fenêtre d’impression. Autorisez les fenêtres pop-up puis réessayez.');
      }
      return;
    }

    if (!ticket || printing.current) return;
    printing.current = true;
    setBusy(true);
    try {
      const printer = await printRaw(rasterEscPos(ticket.raster, ticketPaper[profile].left));
      await recordPrintAttempt('SUCCESS', printer);
      setPrintFailure(null);
      toast.success(`Ticket envoyé à ${printer}.`);
    } catch (e) {
      // Ne pas relancer dans Chrome une tâche potentiellement bloquée dans le spouleur.
      const printerError = classifyPrinterError(e);
      await recordPrintAttempt('FAILED', undefined, printerError.code);
      if (printerError.code === 'PAPER_OUT' || printerError.code === 'QUEUE_BLOCKED') {
        setPrintFailure(printerError.message);
        return;
      }
      if (printerError.code === 'PRINT_FAILED') {
        setPrintFailure(printerError.message);
        return;
      }
      toast.warning(`${printerError.message} Ouverture de l’impression navigateur de secours.`);
      const fallbackStarted = printTicketBrowserFallback();
      if (fallbackStarted) {
        await recordPrintAttempt('SUCCESS', 'NAVIGATEUR');
        setPrintFailure(null);
      } else {
        await recordPrintAttempt('FAILED', 'NAVIGATEUR', 'POPUP_BLOCKED');
        setPrintFailure(`${printerError.message} L’impression de secours a aussi été bloquée.`);
        toast.error('Le navigateur a aussi bloqué l’impression de secours. La vente est conservée : utilisez « Imprimer » pour réessayer.');
      }
    } finally {
      printing.current = false;
      setBusy(false);
    }
  };

  const handleUnlockAndPrint = async () => {
    if (!ticket || printing.current) return;
    printing.current = true;
    setBusy(true);
    setConfiguringHw(true);
    setPrintFailure(null);
    try {
      const configuredPrinter = await configureEpsonPaperWidth(paper);
      setHwSynced(true);
      const printer = await printRaw(rasterEscPos(ticket.raster, ticketPaper[profile].left));
      await recordPrintAttempt('SUCCESS', printer || configuredPrinter);
      toast.success(`Mémoire Epson configurée en ${paper} mm et ticket centré envoyé à ${printer}.`);
    } catch (e) {
      const printerError = classifyPrinterError(e);
      await recordPrintAttempt('FAILED', getPrinterName() || undefined, printerError.code);
      setPrintFailure(printerError.message);
      toast.error(printerError.message);
    } finally {
      printing.current = false;
      setBusy(false);
      setConfiguringHw(false);
    }
  };

  const handleExportPDF = async () => {
    const container = printRef.current;
    if (!container) return;

    if (ticket) {
      try {
        const { jsPDF } = await import('jspdf');
        const height = ticket.raster.height * 25.4 / 203;
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [paper, height + 8] });
        pdf.addImage(ticket.image, 'PNG', (paper - blockMm) / 2, 4, blockMm, height);
        pdf.save(`${numero}.pdf`);
      } catch (err) {
        console.error('Erreur PDF ticket:', err);
        alert(`Erreur PDF: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    // Facture / Proforma : jsPDF natif — pas de coupure de ligne
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const W = pdf.internal.pageSize.getWidth();
      const margin = 14;
      const label = activeType === 'proforma' ? 'FACTURE PROFORMA' : activeType === 'bonVente' ? 'BON DE VENTE' : 'FACTURE';

      // ---- En-tête société ----
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.text('NEWOTEG SARL', margin, 20);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(100);
      pdf.text('Pièces Électroniques', margin, 26);
      pdf.text('NUI: P00000000000X (placeholder)', margin, 31);
      pdf.text('RCCM: RC/DLA/2024/X/00000 (placeholder)', margin, 36);
      pdf.text(`${brand.city} | Tél: ${brand.phone}`, margin, 41);

      // ---- En-tête document (droite) ----
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.setTextColor(30);
      pdf.text(label, W - margin, 20, { align: 'right' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(80);
      pdf.text(`N° ${displayNumero}`, W - margin, 27, { align: 'right' });
      pdf.text(`Date : ${fmtDate(dateVente)}`, W - margin, 33, { align: 'right' });
      if (vendeur) {
        pdf.text(`Vendeur : ${vendeur}`, W - margin, 39, { align: 'right' });
      }

      // ---- Bloc client ----
      let cy = 52;
      pdf.setDrawColor(200);
      pdf.setFillColor(248, 248, 248);
      pdf.roundedRect(margin, cy, W - margin * 2, client?.adresse || client?.telephone ? 28 : 20, 2, 2, 'FD');
      pdf.setFontSize(7.5);
      pdf.setTextColor(120);
      pdf.text('FACTURÉ À', margin + 4, cy + 6);
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(30);
      pdf.text(client?.nom || 'Client comptoir', margin + 4, cy + 13);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(80);
      let clientY = cy + 19;
      if (client?.telephone) { pdf.text(`Tél : ${client.telephone}`, margin + 4, clientY); clientY += 5; }
      if (client?.adresse)   { pdf.text(client.adresse, margin + 4, clientY); clientY += 5; }
      if (client?.nui)       { pdf.text(`NUI : ${client.nui}`, margin + 4, clientY); clientY += 5; }
      if (client?.rccm)      { pdf.text(`RCCM : ${client.rccm}`, margin + 4, clientY); }

      // ---- Tableau des lignes ----
      const tableTop = cy + (client?.adresse || client?.telephone ? 34 : 26);
      autoTable(pdf, {
        startY: tableTop,
        margin: { left: margin, right: margin },
        head: [['Produit', 'Qté', 'PU (FCFA)', 'Total (FCFA)']],
        body: lignes.map((l) => [
          l.nomProduit,
          String(l.quantite),
          fmt(l.prixUnitaire),
          fmt(l.sousTotal),
        ]),
        headStyles: { fillColor: [55, 65, 81], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 9, textColor: 40 },
        alternateRowStyles: { fillColor: [248, 249, 250] },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { halign: 'center', cellWidth: 18 },
          2: { halign: 'right', cellWidth: 38 },
          3: { halign: 'right', cellWidth: 38 },
        },
        didDrawPage: (_data) => {
          // numéro de page en pied
          const pageCount = (pdf as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
          pdf.setFontSize(8);
          pdf.setTextColor(160);
          pdf.text(
            `Page ${pageCount}`,
            W / 2,
            pdf.internal.pageSize.getHeight() - 8,
            { align: 'center' },
          );
        },
      });

      // ---- Totaux ----
      const finalY = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
      const totalsX = W - margin - 70;
      pdf.setDrawColor(30);
      pdf.line(totalsX, finalY + 2, W - margin, finalY + 2);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(20);
      pdf.text('TOTAL', totalsX, finalY + 8);
      pdf.text(`${fmt(montantTotal)} FCFA`, W - margin, finalY + 8, { align: 'right' });

      // ---- Paiement ----
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(80);
      pdf.text(`Mode de paiement : ${paymentDisplay}`, margin, finalY + 18);

      // ---- Notes proforma ----
      if (activeType === 'proforma') {
        const noteText = notes?.trim() || 'Devis valable 30 jours. Prix sous réserve de disponibilité des stocks.';
        pdf.setFontSize(8);
        pdf.setTextColor(80);
        pdf.setFont('helvetica', 'bold');
        pdf.text('Notes :', margin, finalY + 25);
        pdf.setFont('helvetica', 'normal');
        const noteLines = pdf.splitTextToSize(noteText, W - margin * 2 - 15);
        pdf.text(noteLines, margin + 15, finalY + 25);
      }

      // ---- Conditions ----
      pdf.setFontSize(8);
      pdf.setTextColor(140);
      pdf.setFont('helvetica', 'normal');
      const conditions = activeType === 'proforma'
        ? 'Document non fiscal, valable sous réserve de stock disponible.'
        : 'Paiement à réception.';
      pdf.text(conditions, margin, finalY + 32);

      // ---- Signature ----
      const sigY = finalY + 44;
      pdf.setDrawColor(180);
      pdf.line(W - margin - 48, sigY, W - margin, sigY);
      pdf.setFontSize(8);
      pdf.setTextColor(140);
      pdf.text('Signature & cachet', W - margin - 24, sigY + 5, { align: 'center' });

      pdf.save(`${numero}.pdf`);
    } catch (err) {
      console.error('Erreur génération PDF:', err);
      alert(`Erreur PDF: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // --- Derived display number ---
  React.useEffect(() => {
    if (!autoPrint || autoPrintTriggeredRef.current) return;
    autoPrintTriggeredRef.current = true;
    void handlePrint();
  }, [autoPrint]);
  const documentLabel = activeType === 'proforma' ? 'FACTURE PROFORMA' : activeType === 'bonVente' ? 'BON DE VENTE' : 'FACTURE';
  const printModeLabel = successfulPrints > 0 ? 'DUPLICATA' : 'ORIGINAL';

  // -----------------------------------------------------------------------
  // Facture Pro (A4)
  // -----------------------------------------------------------------------
  const FacturePro = () => (
    <div
      className="mx-auto bg-white text-black p-8"
      style={{ width: 794, minHeight: 600, fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 13 }}
    >
      {/* Company header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{brand.legalName}</h1>
          <p className="text-sm font-semibold text-gray-700">{brand.branchName}</p>
          <p className="text-sm text-gray-600">{brand.branchDescription}</p>
          <p className="text-xs text-gray-500 mt-1">NUI: P00000000000X (placeholder)</p>
          <p className="text-xs text-gray-500">RCCM: RC/DLA/2024/X/00000 (placeholder)</p>
          <p className="text-xs text-gray-500">{brand.city}</p>
          <p className="text-xs text-gray-500">Tél: {brand.phone}</p>
        </div>
        <div className="text-right">
          <h2 className="text-lg font-bold text-gray-800">{documentLabel}</h2>
          <p className="text-xs font-bold tracking-widest text-gray-500">{printModeLabel}</p>
          <p className="text-sm text-gray-600">N° {displayNumero}</p>
          <p className="text-sm text-gray-600">Date: {fmtDate(dateVente)}</p>
          {vendeur && <p className="text-sm text-gray-600">Vendeur: {vendeur}</p>}
        </div>
      </div>

      {/* Client block */}
      <div className="border border-gray-300 rounded p-4 mb-6">
        <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Facturé à</p>
        <p className="font-semibold">{client?.nom || 'Client comptoir'}</p>
        {client?.adresse && <p className="text-sm text-gray-600">{client.adresse}</p>}
        {client?.telephone && <p className="text-sm text-gray-600">Tél: {client.telephone}</p>}
        {client?.typeClient === 'professionnel' && client?.nui && (
          <p className="text-sm text-gray-600">NUI: {client.nui}</p>
        )}
        {client?.nui && client?.typeClient !== 'professionnel' && (
          <p className="text-sm text-gray-600">NUI: {client.nui}</p>
        )}
        {client?.rccm && <p className="text-sm text-gray-600">RCCM: {client.rccm}</p>}
      </div>

      {/* Table */}
      <table className="w-full mb-6 text-sm" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="bg-gray-100">
            <th className="text-left py-2 px-3 border border-gray-300 font-semibold">Produit</th>
            <th className="text-center py-2 px-3 border border-gray-300 font-semibold w-16">Qté</th>
            <th className="text-right py-2 px-3 border border-gray-300 font-semibold w-28">PU (FCFA)</th>
            <th className="text-right py-2 px-3 border border-gray-300 font-semibold w-28">Total (FCFA)</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
              <td className="py-2 px-3 border border-gray-300">{l.nomProduit}</td>
              <td className="py-2 px-3 border border-gray-300 text-center">{l.quantite}</td>
              <td className="py-2 px-3 border border-gray-300 text-right">
                {fmt(l.prixUnitaire)} FCFA
              </td>
              <td className="py-2 px-3 border border-gray-300 text-right">
                {fmt(l.sousTotal)} FCFA
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Pied de facture — regroupé pour éviter coupure de page */}
      <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
        {/* Totals */}
        <div className="flex justify-end mb-4">
          <div className="w-64">
            <div className="flex justify-between py-2 text-base font-bold border-t-2 border-gray-800 mt-1">
              <span>TOTAL</span>
              <span>{fmt(montantTotal)} FCFA</span>
            </div>
          </div>
        </div>

        {/* Payment method */}
        <p className="text-sm text-gray-600 mb-3">
          Mode de paiement : <span className="font-medium">{paymentDisplay}</span>
        </p>

        {/* Notes proforma */}
        {activeType === 'proforma' && (
          <div className="border border-gray-200 rounded p-3 mb-3 bg-gray-50">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Notes</p>
            <p className="text-sm text-gray-700">
              {notes?.trim() || 'Devis valable 30 jours. Prix sous réserve de disponibilité des stocks.'}
            </p>
          </div>
        )}

        {/* Conditions */}
        <div className="border-t border-gray-300 pt-3 mb-4">
          <p className="text-xs text-gray-500">
            Conditions : {activeType === 'proforma' ? 'Document non fiscal, valable sous réserve de stock disponible.' : 'Paiement à réception'}
          </p>
        </div>

        {/* Signature */}
        <div className="flex justify-end mt-4">
          <div className="text-center">
            <div className="w-48 border-b border-gray-400 mb-1" style={{ height: 40 }} />
            <p className="text-xs text-gray-500">Signature & cachet</p>
          </div>
        </div>
      </div>
    </div>
  );

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  return (
    <AnimatePresence>
      <motion.div
        key="receipt-overlay"
        className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/50 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          key="receipt-content"
          className={ticket ? 'my-4 relative w-full max-w-xl' : 'my-8 relative'}
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.97 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        >
          {/* Toolbar */}
          <div className="no-print flex flex-wrap items-center justify-between bg-gray-900 text-white rounded-t-xl px-4 py-3 gap-3">
            {/* Toggle */}
            <div className="flex flex-wrap bg-gray-800 rounded-lg overflow-hidden text-sm max-sm:[&>button]:px-2">
              <button
                onClick={() => setActiveType('ticket')}
                className={`px-3 py-1.5 transition-colors ${
                  activeType === 'ticket'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Ticket
              </button>
              <button
                onClick={() => setActiveType('facture')}
                className={`px-3 py-1.5 transition-colors ${
                  activeType === 'facture'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Facture
              </button>
              <button
                onClick={() => setActiveType('proforma')}
                className={`px-3 py-1.5 transition-colors ${
                  activeType === 'proforma'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                Proforma
              </button>
              <button onClick={() => setActiveType('bonVente')} className={`px-3 py-1.5 transition-colors ${activeType === 'bonVente' ? 'bg-indigo-600 text-white' : 'text-gray-300 hover:text-white'}`}>Bon</button>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={busy} onClick={handlePrint}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm px-3 py-1.5 rounded-lg transition-colors"
              >
                <Printer size={15} />
                Imprimer
              </button>
              <button
                onClick={handleExportPDF}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm px-3 py-1.5 rounded-lg transition-colors"
                title="Utilise le dialogue d'impression du navigateur — choisir « Enregistrer en PDF »"
              >
                <Download size={15} />
                PDF
              </button>
              <button
                aria-label="Fermer le document"
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-gray-700 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {printFailure && <div role="alert" className="no-print border-x border-red-200 bg-red-50 p-4 text-sm text-red-800"><p className="font-bold">Impression non terminée</p><p className="mt-1">{printFailure} La vente et ce document restent enregistrés.</p><div className="mt-3 flex flex-wrap gap-2"><button disabled={busy} onClick={handlePrint} className="min-h-11 rounded-lg bg-red-700 px-4 font-bold text-white">Réessayer</button><button onClick={handleExportPDF} className="min-h-11 rounded-lg bg-white px-4 font-bold text-slate-700 ring-1 ring-red-200">Ouvrir le document existant</button><button onClick={onClose} className="min-h-11 rounded-lg px-4 font-bold text-red-800">Continuer sans imprimer</button></div></div>}

          {ticket && (
            <div className="no-print border-b border-slate-200 bg-slate-50 text-sm text-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <span className="font-semibold">Ticket V4 · {Math.round(blockMm)} mm centrés</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUnlockAndPrint()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                  >
                    {configuringHw ? (
                      <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <SlidersHorizontal size={14} aria-hidden="true" />
                    )}
                    {configuringHw ? 'Configuration Epson…' : `Calibrer Epson ${paper} mm`}
                  </button>
                  <label className="flex items-center gap-2">
                    Rouleau
                    <select disabled={busy} value={paper}
                      className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      onChange={event => {
                        const width = event.target.value === '58' ? 58 : 80;
                        setPaperWidth(width);
                        setPaper(width);
                      }}>
                      <option value={80}>80 mm</option>
                      <option value={58}>58 mm</option>
                    </select>
                  </label>
                </div>
              </div>
              {paper === 80 && !hwSynced && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  <p className="min-w-0 flex-1">
                    Ticket coupé à droite ou décalé à gauche ? Débloquez une seule fois la mémoire 80 mm de l’imprimante Epson pour centrer tous les tickets sur le rouleau.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUnlockAndPrint()}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-900 px-4 py-2 font-bold text-white transition-colors hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-1 disabled:opacity-60"
                  >
                    {configuringHw && <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                    {configuringHw ? 'Déblocage en cours…' : 'Débloquer & centrer l’Epson en 80 mm'}
                  </button>
                </div>
              )}
            </div>
          )}
          {ticket && <span className="sr-only">{printModeLabel}</span>}
          {/* Receipt area */}
          <div
            id="receipt-print-zone"
            ref={printRef}
            className="bg-white rounded-b-xl shadow-2xl overflow-auto"
            style={{ maxHeight: ticket ? 'calc(100dvh - 210px)' : 'calc(100vh - 120px)' }}
          >
            {ticket ? (
              <img alt={`Ticket ${displayNumero} · ${printModeLabel} · ${fmt(montantTotal)} FCFA`}
                src={ticket.image} style={{ width: `${100 * blockMm / paper}%`, maxWidth: ticket.raster.width,
                  display: 'block', margin: '0 auto', height: 'auto' }} />
            ) : <FacturePro />}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default ReceiptGenerator;
