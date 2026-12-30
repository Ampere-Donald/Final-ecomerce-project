import { confirmWide, isWideConfirmed, getPrintProfile, getPaperWidth, setPaperWidth, type PaperWidth } from '../services/ticketPaper';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDriveDownload,
  Loader2,
  MonitorCog,
  Printer,
  RefreshCw,
  Smartphone,
  Usb,
} from 'lucide-react';
import {
  EPSON_SUPPORT_URL,
  findSupportedEpsonUsbDevice,
  isWindowsDevice,
  NEWOTEG_PRINTER_SETUP_URL,
  PRINTER_SETUP_RETURN_PARAM,
  type SupportedEpsonDevice,
} from '../services/printerSetup';
import { buildTicketEscPos, diagnosticTicket, calibrationEscPos } from '../services/ticketEscpos';
import {
  classifyPrinterError,
  configureEpsonPaperWidth,
  getPrinterName,
  getPrinterHost,
  inspectPrinterStatus,
  disconnect,
  isAndroidDevice,
  isEpsonPaperWidthSynced,
  isPhysicalPrinter,
  listPrinters,
  listUsbDevices,
  printRaw,
  QZ_TRAY_DOWNLOAD_URL,
  setPrinterName,
  setPrinterHost,
} from '../services/qzPrinter';
import type { PrinterReadiness } from '../services/printerStatus';
import { getWorkstationName, setWorkstationName } from '../services/workstation';

type DetectionState = 'checking' | 'ready' | 'bridge-missing' | 'no-printer' | 'mobile';
type Feedback = { kind: 'success' | 'error'; text: string } | null;

function friendlyConnectionError(error: unknown): string {
  const diagnostic = classifyPrinterError(error);
  if (diagnostic.code === 'QZ_UNAVAILABLE') {
    const host = getPrinterHost();
    if (host) {
      return `Impossible de joindre QZ Tray sur ${host}. Vérifiez le Wi-Fi, l’adresse du PC, le port WSS 8181 et le certificat QZ installé sur cet appareil.`;
    }
    return "QZ Tray n'est pas lancé sur cet ordinateur.";
  }
  return diagnostic.message;
}

export function PrinterSettings() {
  const returnedFromSetup = new URLSearchParams(window.location.search)
    .get(PRINTER_SETUP_RETURN_PARAM) === 'complete';
  const [state, setState] = useState<DetectionState>('checking');
  const [confirmed, setConfirmed] = useState(isWideConfirmed);
  const [ruleSent, setRuleSent] = useState(false);
  const [paper, setPaper] = useState(getPaperWidth);
  const [printers, setPrinters] = useState<string[]>([]);
  const [usbPrinter, setUsbPrinter] = useState<SupportedEpsonDevice | null>(null);
  const [selected, setSelected] = useState(getPrinterName() || '');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [testing, setTesting] = useState(false);
  const [configuringWidth, setConfiguringWidth] = useState(false);
  const [hwWidthSynced, setHwWidthSynced] = useState(() => isEpsonPaperWidthSynced(getPaperWidth()));
  const [host, setHost] = useState(getPrinterHost());
  const [savingHost, setSavingHost] = useState(false);
  const [workstationName, setWorkstationNameValue] = useState(getWorkstationName());
  const [readiness, setReadiness] = useState<PrinterReadiness | null>(null);
  const [installerStarted, setInstallerStarted] = useState(returnedFromSetup);
  const pollingStartedAt = useRef(Date.now());
  const paperRef = useRef(paper);
  paperRef.current = paper;

  const detect = useCallback(async () => {
    setFeedback(null);
    setReadiness(null);
    if (isAndroidDevice() && !getPrinterHost()) {
      setState('mobile');
      return;
    }

    setState('checking');
    try {
      const detected = (await listPrinters()).filter(isPhysicalPrinter);
      setPrinters(detected);

      try {
        setUsbPrinter(findSupportedEpsonUsbDevice(await listUsbDevices()));
      } catch {
        // Une politique USB restrictive ne doit pas masquer les imprimantes
        // déjà installées dans le spouleur Windows.
        setUsbPrinter(null);
      }

      if (detected.length === 0) {
        setState('no-printer');
        return;
      }

      const saved = getPrinterName();
      const epson = detected.find((name) => /epson|tm[- ]?t20/i.test(name));
      const next = saved && detected.includes(saved) ? saved : epson || detected[0];
      setSelected(next);
      setPrinterName(next);
      setConfirmed(isWideConfirmed());
      setHwWidthSynced(isEpsonPaperWidthSynced(paperRef.current, next));
      setRuleSent(false);
      setReadiness(await inspectPrinterStatus(next));
      setState('ready');
    } catch (error) {
      setPrinters([]);
      setUsbPrinter(null);
      setState('bridge-missing');
      setFeedback({ kind: 'error', text: friendlyConnectionError(error) });
    }
  }, []);

  const saveHost = async () => {
    setSavingHost(true);
    setFeedback(null);
    try {
      setPrinterHost(host);
      setWorkstationName(workstationName);
      await disconnect();
      setFeedback({
        kind: 'success',
        text: host.trim()
          ? 'Poste d’impression enregistré. Nouvelle détection en cours…'
          : 'Impression locale sélectionnée. Nouvelle détection en cours…',
      });
      await detect();
    } catch (error) {
      setFeedback({ kind: 'error', text: friendlyConnectionError(error) });
    } finally {
      setSavingHost(false);
    }
  };

  useEffect(() => {
    void detect();
  }, [detect]);

  useEffect(() => {
    if (!installerStarted || state === 'ready') return undefined;
    const remaining = 3 * 60 * 1000 - (Date.now() - pollingStartedAt.current);
    if (remaining <= 0) return undefined;
    const interval = window.setInterval(() => void detect(), 5000);
    const timeout = window.setTimeout(() => window.clearInterval(interval), remaining);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [detect, installerStarted, state]);

  useEffect(() => {
    if (!installerStarted || state !== 'ready') return;
    setFeedback({
      kind: 'success',
      text: `Installation confirmée : ${selected} est maintenant disponible. Imprimez le ticket de test pour terminer.`,
    });
    const url = new URL(window.location.href);
    url.searchParams.delete(PRINTER_SETUP_RETURN_PARAM);
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [installerStarted, selected, state]);

  const selectPrinter = async (name: string) => {
    setSelected(name);
    setPrinterName(name);
    setConfirmed(isWideConfirmed());
    setHwWidthSynced(isEpsonPaperWidthSynced(paper, name));
    setRuleSent(false);
    setReadiness(null);
    const current = await inspectPrinterStatus(name);
    setReadiness(current);
    setFeedback({
      kind: current.state === 'PAPER_OUT' || current.state === 'QUEUE_BLOCKED' ? 'error' : 'success',
      text: `${name} — ${current.message}`,
    });
  };

  const configureHardwareAndTest = async () => {
    if (!selected) return;
    setTesting(true);
    setConfiguringWidth(true);
    setFeedback(null);
    try {
      setPrinterName(selected);
      const profile = getPrintProfile(paper);
      await configureEpsonPaperWidth(paper);
      setHwWidthSynced(true);
      await printRaw(buildTicketEscPos(diagnosticTicket(profile), profile));
      const current = await inspectPrinterStatus(selected);
      setReadiness(current);
      setFeedback({
        kind: current.state === 'PAPER_OUT' || current.state === 'QUEUE_BLOCKED' ? 'error' : 'success',
        text: current.state === 'PAPER_OUT' || current.state === 'QUEUE_BLOCKED'
          ? current.message
          : `Mémoire interne de l’Epson réglée sur ${paper} mm et ticket TEST V5 envoyé. Vérifiez que NEWOTEG SARL et le total s’affichent en entier au centre du rouleau.`,
      });
    } catch (error) {
      setFeedback({ kind: 'error', text: friendlyConnectionError(error) });
    } finally {
      setConfiguringWidth(false);
      setTesting(false);
    }
  };

  const testPrinter = async (rule = false) => {
    if (!selected) return;
    setTesting(true);
    setFeedback(null);
    try {
      setPrinterName(selected);
      const profile = getPrintProfile(paper);
      const queue = await printRaw(rule ? calibrationEscPos() : buildTicketEscPos(diagnosticTicket(profile), profile));
      if (rule) setRuleSent(queue === selected);
      const current = await inspectPrinterStatus(selected);
      setReadiness(current);
      setFeedback({
        kind: current.state === 'PAPER_OUT' || current.state === 'QUEUE_BLOCKED' ? 'error' : 'success',
        text: current.state === 'PAPER_OUT' || current.state === 'QUEUE_BLOCKED'
          ? current.message
          : rule ? 'Règle envoyée. Vérifiez les deux barres verticales sur le papier.'
          : 'Vérifiez la ligne TEST V5, les deux marges et le total de 1 237 560 FCFA sur le papier.',
      });
    } catch (error) {
      setFeedback({ kind: 'error', text: friendlyConnectionError(error) });
    } finally {
      setTesting(false);
    }
  };

  const bridgeOk = state === 'ready' || state === 'no-printer';
  const usbOk = Boolean(usbPrinter);
  const printerBlocked = readiness?.state === 'PAPER_OUT' || readiness?.state === 'QUEUE_BLOCKED';
  const printerOk = state === 'ready' && !printerBlocked;
  const canInstallHere = isWindowsDevice() && !getPrinterHost();

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-950 px-6 py-5 text-white sm:px-8">
        <div className="flex items-start gap-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
            <Printer size={21} />
          </div>
          <div>
            <h3 className="text-lg font-bold">Impression des tickets</h3>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Ticket V5 · Epson TM-T20II · Rouleau de {paper} mm
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-6 p-6 sm:p-8">
        <div className="surface grid gap-3 p-4 sm:grid-cols-2 sm:items-end">
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Nom de ce poste
            <input
              type="text"
              value={workstationName}
              onChange={(event) => setWorkstationNameValue(event.target.value)}
              placeholder="Ex. Caisse 1"
              maxLength={50}
              className="field block"
            />
            <span className="block text-xs font-normal text-slate-500">
              Ce nom apparaît dans l’historique des impressions.
            </span>
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Poste QZ Tray
            <input
              type="text"
              value={host}
              onChange={(event) => setHost(event.target.value)}
              placeholder={isAndroidDevice() ? 'Ex. 192.168.1.20' : 'Vide = cet ordinateur'}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              className="field block"
            />
            <span className="block text-xs font-normal text-slate-500">
              Sur Android, indiquez l’adresse IP fixe du PC auquel l’Epson est branchée. Sur ce PC, laissez vide.
            </span>
          </label>
          <button
            type="button"
            onClick={() => void saveHost()}
            disabled={savingHost}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2 sm:justify-self-end"
          >
            {savingHost ? <Loader2 size={16} className="animate-spin" /> : <MonitorCog size={16} />}
            Enregistrer et tester
          </button>
        </div>

        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="État de la chaîne d’impression">
          {[
            { label: 'Newoteg', detail: 'Application ouverte', ok: true, icon: MonitorCog },
            { label: 'Pont local', detail: bridgeOk ? 'QZ Tray actif' : 'À installer', ok: bridgeOk, icon: RefreshCw },
            { label: 'Connexion USB', detail: usbOk ? 'Epson TM-T20II branchée' : 'À vérifier', ok: usbOk, icon: Usb },
            { label: 'Pilote Windows', detail: state === 'ready' ? readiness?.message || selected : 'À installer', ok: printerOk, icon: Printer },
          ].map((step) => (
            <li key={step.label} className={`rounded-xl border p-4 ${step.ok ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
              <div className="flex items-center gap-2">
                <step.icon size={16} className={step.ok ? 'text-emerald-700' : 'text-amber-700'} />
                <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{step.label}</span>
                {step.ok && <CheckCircle2 size={15} className="ml-auto text-emerald-600" />}
              </div>
              <p className="mt-2 truncate text-sm font-semibold text-slate-900" title={step.detail}>{step.detail}</p>
            </li>
          ))}
        </ol>

        <div
          className="overflow-hidden rounded-2xl border border-indigo-200 bg-indigo-50/70"
          data-testid="printer-installation-tools"
        >
          <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <div className="flex items-center gap-2 text-indigo-800">
                <HardDriveDownload size={18} />
                <span className="text-xs font-extrabold uppercase tracking-[0.15em]">Installation sur le PC de caisse</span>
              </div>
              <h4 className="mt-2 text-xl font-bold text-slate-950">Newoteg Printer Setup</h4>
              <p id="newoteg-printer-setup-help" className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Téléchargez l’assistant depuis le PC Windows relié à l’Epson TM-T20II. Ce bouton reste disponible même si QZ Tray, le câble USB ou le pilote ne sont pas encore détectés.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <a
                href={NEWOTEG_PRINTER_SETUP_URL}
                download="Newoteg-Printer-Setup.exe"
                aria-describedby="newoteg-printer-setup-help"
                onClick={() => {
                  pollingStartedAt.current = Date.now();
                  setInstallerStarted(true);
                  setFeedback({
                    kind: 'success',
                    text: 'Téléchargement lancé. Ouvrez Newoteg-Printer-Setup.exe puis acceptez l’autorisation Windows.',
                  });
                }}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-indigo-950/15 transition hover:-translate-y-0.5 hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              >
                <HardDriveDownload size={18} /> Télécharger Newoteg Printer Setup
              </a>
              <a
                href={QZ_TRAY_DOWNLOAD_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-white px-5 text-sm font-bold text-indigo-800 transition hover:border-indigo-400 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              >
                <Download size={17} /> Télécharger QZ Tray
              </a>
            </div>
          </div>
          <div className="border-t border-indigo-200 bg-white/70 px-5 py-4 sm:px-6">
            <ol className="grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
              <li><strong className="text-slate-950">1.</strong> Installez et ouvrez QZ Tray.</li>
              <li><strong className="text-slate-950">2.</strong> Lancez Newoteg-Printer-Setup.exe en administrateur.</li>
              <li><strong className="text-slate-950">3.</strong> Revenez ici puis cliquez sur « Relancer la détection ».</li>
            </ol>
            {!canInstallHere && (
              <p className="mt-3 text-xs font-semibold text-amber-700">
                Cet assistant est destiné au PC Windows auquel l’imprimante est branchée. Vous pouvez le télécharger maintenant puis le transférer sur ce PC.
              </p>
            )}
          </div>
        </div>

        {state === 'checking' && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600" role="status">
            <Loader2 size={18} className="animate-spin" /> Recherche du câble USB et des imprimantes Windows…
          </div>
        )}

        {state === 'mobile' && (
          <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
            <Smartphone size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Téléphone ou tablette détecté</p>
              <p className="mt-1 text-sky-800">Indiquez ci-dessus l’adresse IP du PC boutique qui exécute QZ Tray et auquel l’Epson TM-T20II est branchée en USB.</p>
            </div>
          </div>
        )}

        {state === 'bridge-missing' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle size={19} className="mt-0.5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold text-amber-950">Installer le pont d’impression sur ce poste</p>
                <p className="mt-1 text-sm text-amber-900">Windows exige votre autorisation pour installer ce logiciel. Après cette installation unique, relancez la détection.</p>
              </div>
            </div>
            <a href={QZ_TRAY_DOWNLOAD_URL} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2">
              <Download size={16} /> Télécharger QZ Tray
            </a>
          </div>
        )}

        {state === 'no-printer' && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Aucune imprimante Epson installée dans Windows</p>
              <p className="mt-1">
                {canInstallHere && usbPrinter
                  ? 'L’Epson TM-T20II est reconnue en USB. Utilisez Newoteg Printer Setup ci-dessus pour installer ou réparer sa file Windows.'
                  : canInstallHere
                    ? 'Allumez l’Epson TM-T20II, rebranchez son câble USB directement sur ce PC, puis utilisez Newoteg Printer Setup ci-dessus.'
                  : 'L’installation du pilote doit être lancée depuis le PC Windows auquel l’Epson est physiquement branchée.'}
              </p>
            </div>
          </div>
        )}

        {installerStarted && state !== 'ready' && state !== 'bridge-missing' && (
          <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-800" role="status">
            <Loader2 size={18} className="animate-spin" /> Vérification automatique de la nouvelle imprimante Windows…
          </div>
        )}

        <label className="block space-y-2 text-sm font-semibold text-slate-700">
          Largeur du rouleau sur ce poste
          <select className="block min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={paper}
            disabled={testing} onChange={(event) => {
              const width = Number(event.target.value) as PaperWidth;
              setPaperWidth(width);
              setPaper(width);
              setHwWidthSynced(isEpsonPaperWidthSynced(width, selected));
              setFeedback(null);
            }}>
            <option value={80}>80 mm</option>
            <option value={58}>58 mm</option>
          </select>
        </label>

        {state === 'ready' && (
          <div className={`space-y-3 rounded-xl border p-4 text-sm ${hwWidthSynced ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}>
            <p className="font-bold">
              Mémoire interne Epson : {hwWidthSynced ? `${paper} mm synchronisé` : `à synchroniser sur ${paper} mm`}
            </p>
            <p>
              Si le bord droit du ticket est coupé (par exemple « NEWOTEG S » ou « 2 800 » tronqué) ou si le ticket reste collé à gauche, la mémoire interne de l’Epson est encore réglée sur 58 mm. Ce bouton la bascule en {paper} mm puis envoie un test centré.
            </p>
            <button
              type="button"
              disabled={testing || !selected}
              onClick={() => void configureHardwareAndTest()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-2 font-bold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {configuringWidth ? (
                <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Printer size={16} aria-hidden="true" />
              )}
              {configuringWidth ? 'Configuration en cours…' : `Débloquer la mémoire Epson en ${paper} mm et tester`}
            </button>
          </div>
        )}

        {paper === 80 && state === 'ready' && (
          <div className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm text-slate-800">
            <strong>{confirmed ? 'Impression large · 66 mm' : 'Impression sûre · 44 mm centrés'}</strong>
            <p>Le ticket V5 s’imprime sans coupure même sur une Epson limitée à 58 mm. Pour élargir à 66 mm après déblocage matériel, imprimez la règle et vérifiez les deux barres.</p>
            <button type="button" disabled={testing || !selected} onClick={() => void testPrinter(true)}
              className="min-h-11 rounded-lg border border-slate-400 px-3 py-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Imprimer la règle 80 mm</button>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={confirmed} disabled={testing || (!confirmed && !ruleSent)}
                onChange={event => {
                  const value = event.target.checked;
                  if (confirmWide(value)) {
                    setConfirmed(value);
                    setFeedback(null);
                  } else setFeedback({ kind: 'error', text: 'Stockage indisponible sur ce poste.' });
                }} />
              Les deux barres sont visibles. Utiliser toute la largeur.
            </label>
          </div>
        )}

        {state === 'ready' && (
          <details className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              Si la droite reste coupée : réglage manuel sur le bouton FEED de l’Epson (30 s)
            </summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              <li>Éteindre l’Epson TM-T20II avec son interrupteur.</li>
              <li>Maintenir le bouton <strong>FEED</strong> enfoncé tout en la rallumant, puis relâcher dès que la feuille d’auto-test sort.</li>
              <li>Maintenir <strong>FEED</strong> pendant 1 seconde pour ouvrir <em>Mode Selection</em>.</li>
              <li>Appuyer <strong>3 fois</strong> brièvement sur <strong>FEED</strong> puis maintenir 1 seconde pour ouvrir <em>Customize Value Settings</em>.</li>
              <li>Choisir <strong>Paper Width</strong>, sélectionner <strong>80 mm</strong>, puis valider en maintenant <strong>FEED</strong> 1 seconde pour enregistrer et redémarrer.</li>
            </ol>
            <p className="mt-3 text-xs text-slate-600">
              Alternative Windows : ouvrir <strong>Epson TM-T20II Utility</strong> → <em>Paper Width</em> → <strong>80 mm</strong> → <em>Set</em>.
            </p>
          </details>
        )}

        {state === 'ready' && (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="space-y-2 text-sm font-semibold text-slate-700">
              Imprimante utilisée pour les tickets
              <select disabled={testing} value={selected} onChange={(event) => void selectPrinter(event.target.value)} className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20">
                {printers.map((printer) => <option key={printer} value={printer}>{printer}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => void testPrinter()} disabled={testing || !selected} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60">
              {testing && !configuringWidth ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Printer size={16} aria-hidden="true" />}
              {testing && !configuringWidth ? 'Envoi…' : 'Imprimer un test'}
            </button>
          </div>
        )}

        {feedback && (
          <p className={`rounded-lg border px-4 py-3 text-sm font-medium ${feedback.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`} role="status">
            {feedback.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="button" onClick={() => void detect()} disabled={state === 'checking'} className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline disabled:opacity-50">
            <RefreshCw size={15} /> Relancer la détection
          </button>
          <a href={EPSON_SUPPORT_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline">
            Page officielle Epson <ExternalLink size={13} />
          </a>
        </div>
      </div>
    </section>
  );
}
