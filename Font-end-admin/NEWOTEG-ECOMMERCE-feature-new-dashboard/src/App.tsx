import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AdminProtectedRoute } from './components/AdminProtectedRoute';
import { RoleProtectedRoute } from './components/RoleProtectedRoute';
import { AdminLogin } from './components/AdminLogin';
import { WorkspaceNotFound } from './components/WorkspaceScreen';
import { AppUpdateNotice } from './components/AppUpdateNotice';
import { Layout } from './components/Layout';
import { ToastProvider } from './components/ui/Toast';
import { FVAlertPopup } from './components/FVAlertPopup';
import { AppErrorBoundary } from './components/AppErrorBoundary';

const Dashboard = lazy(() => import('./components/RoleDashboard').then((m) => ({ default: m.RoleDashboard })));
const MissingPrices = lazy(() => import('./components/MissingPrices').then((m) => ({ default: m.MissingPrices })));
const Orders = lazy(() => import('./components/Orders').then((m) => ({ default: m.Orders })));
const OnlineOrdersPanel = lazy(() => import('./components/OnlineOrdersPanel').then((m) => ({ default: m.OnlineOrdersPanel })));
const DemandesDevis = lazy(() => import('./components/DemandesDevis').then((m) => ({ default: m.DemandesDevis })));
const Projets = lazy(() => import('./components/Projets').then((m) => ({ default: m.Projets })));
const Avis = lazy(() => import('./components/Avis').then((m) => ({ default: m.Avis })));
const Incompatibilites = lazy(() => import('./components/Incompatibilites').then((m) => ({ default: m.Incompatibilites })));
const Parcours = lazy(() => import('./components/Parcours').then((m) => ({ default: m.Parcours })));
const Settings = lazy(() => import('./components/Settings').then((m) => ({ default: m.Settings })));
const Produits = lazy(() => import('./components/Produits').then((m) => ({ default: m.Produits })));
const DocumentaryReview = lazy(() => import('./components/DocumentaryReview').then((m) => ({ default: m.DocumentaryReview })));
const CatalogueRevision = lazy(() => import('./components/CatalogueRevision').then((m) => ({ default: m.CatalogueRevision })));
const Categories = lazy(() => import('./components/Categories').then((m) => ({ default: m.Categories })));
const Ventes = lazy(() => import('./components/Ventes').then((m) => ({ default: m.Ventes })));
const Achats = lazy(() => import('./components/Achats').then((m) => ({ default: m.Achats })));
const Clients = lazy(() => import('./components/Clients').then((m) => ({ default: m.Clients })));
const CreditsClients = lazy(() => import('./components/CreditsClients').then((m) => ({ default: m.CreditsClients })));
const Fournisseurs = lazy(() => import('./components/Fournisseurs').then((m) => ({ default: m.Fournisseurs })));
const MouvementsStock = lazy(() => import('./components/MouvementsStock').then((m) => ({ default: m.MouvementsStock })));
const Inventaire = lazy(() => import('./components/Inventaire').then((m) => ({ default: m.Inventaire })));
const CommandeFournisseur = lazy(() => import('./components/CommandeFournisseur').then((m) => ({ default: m.CommandeFournisseur })));
const Caisse = lazy(() => import('./components/Caisse').then((m) => ({ default: m.Caisse })));
const Coffres = lazy(() => import('./components/Coffres').then((m) => ({ default: m.Coffres })));
const Echeances = lazy(() => import('./components/Echeances').then((m) => ({ default: m.Echeances })));
const Roles = lazy(() => import('./components/Roles').then((m) => ({ default: m.Roles })));
const Attributs = lazy(() => import('./components/Attributs').then((m) => ({ default: m.Attributs })));
const ReplacementCases = lazy(() => import('./components/ReplacementCases').then((m) => ({ default: m.ReplacementCases })));
const AdminAccounts = lazy(() => import('./components/AdminAccounts').then((m) => ({ default: m.AdminAccounts })));
const NotificationsPage = lazy(() => import('./components/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const StockAlerts = lazy(() => import('./components/StockAlerts').then((m) => ({ default: m.StockAlerts })));
const POSVendeur = lazy(() => import('./components/POSVendeur').then((m) => ({ default: m.POSVendeur })));
const ScanCode = lazy(() => import('./components/ScanCode').then((m) => ({ default: m.ScanCode })));
const MesTickets = lazy(() => import('./components/MesTickets').then((m) => ({ default: m.MesTickets })));
const FileCaissier = lazy(() => import('./components/FileCaissier').then((m) => ({ default: m.FileCaissier })));
const CaisseJour = lazy(() => import('./components/CaisseJour').then((m) => ({ default: m.CaisseJour })));
const Analyses = lazy(() => import('./components/Analyses').then((m) => ({ default: m.Analyses })));
const Employes = lazy(() => import('./components/Employes').then((m) => ({ default: m.Employes })));
const CmupValorisation = lazy(() => import('./components/CmupValorisation').then((m) => ({ default: m.CmupValorisation })));
const Invoices = lazy(() => import('./components/Invoices').then((m) => ({ default: m.Invoices })));
const Primes = lazy(() => import('./components/Primes').then((m) => ({ default: m.Primes })));
const Paie = lazy(() => import('./components/Paie').then((m) => ({ default: m.Paie })));
const Proformas = lazy(() => import('./components/Proformas').then((m) => ({ default: m.Proformas })));
const UserGuide = lazy(() => import('./components/UserGuide').then((m) => ({ default: m.UserGuide })));
const OfflineQueuePage = lazy(() => import('./components/OfflineQueuePage').then((m) => ({ default: m.OfflineQueuePage })));
const PrintAuditPage = lazy(() => import('./components/PrintAuditPage').then((m) => ({ default: m.PrintAuditPage })));
const ApprovalCenter = lazy(() => import('./components/ApprovalCenter').then((m) => ({ default: m.ApprovalCenter })));
const StockPurchasingWorkspace = lazy(() => import('./components/AdministrationWorkspaces').then((m) => ({ default: m.StockPurchasingWorkspace })));
const FinanceWorkspace = lazy(() => import('./components/AdministrationWorkspaces').then((m) => ({ default: m.FinanceWorkspace })));
const SalesOrdersWorkspace = lazy(() => import('./components/AdministrationWorkspaces').then((m) => ({ default: m.SalesOrdersWorkspace })));
const CashWorkspace = lazy(() => import('./components/AdministrationWorkspaces').then((m) => ({ default: m.CashWorkspace })));
const TeamAccessWorkspace = lazy(() => import('./components/AdministrationWorkspaces').then((m) => ({ default: m.TeamAccessWorkspace })));
const ResponsivePOSFixturePage = import.meta.env.DEV
  ? lazy(() => import('./features/visual-acceptance/ResponsivePOSFixturePage').then((m) => ({ default: m.ResponsivePOSFixturePage })))
  : null;

const RouteFallback = () => (
  <div className="flex min-h-[40vh] items-center justify-center text-sm font-semibold text-slate-500">
    Chargement de l’écran…
  </div>
);

export default function App() {
  return (
    <AppErrorBoundary>
    <BrowserRouter>
      <AdminAuthProvider>
        <ToastProvider>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<AdminLogin />} />
          {ResponsivePOSFixturePage && <Route path="/__visual-pos" element={<ResponsivePOSFixturePage />} />}
          <Route path="/" element={<AdminProtectedRoute><Layout /></AdminProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="prix-a-renseigner" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'VENDEUR', 'CAISSIER']}><MissingPrices /></RoleProtectedRoute>} />
            {/* Parcours d'administration simplifiés — les routes historiques ci-dessous restent compatibles. */}
            <Route path="a-valider" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><ApprovalCenter /></RoleProtectedRoute>} />
            <Route path="finance" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><FinanceWorkspace /></RoleProtectedRoute>} />
            <Route path="stock-achats" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><StockPurchasingWorkspace /></RoleProtectedRoute>} />
            <Route path="equipe-acces" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><TeamAccessWorkspace /></RoleProtectedRoute>} />
            <Route path="ventes-commandes" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><SalesOrdersWorkspace /></RoleProtectedRoute>} />
            <Route path="caisse-admin" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><CashWorkspace /></RoleProtectedRoute>} />
            <Route path="analyses" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Analyses /></RoleProtectedRoute>} />
            <Route path="orders" element={<Orders />} />
            <Route path="paiements-en-ligne" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'VENDEUR', 'CAISSIER']}><OnlineOrdersPanel /></RoleProtectedRoute>} />
            <Route path="demandes-devis" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'VENDEUR']}><DemandesDevis /></RoleProtectedRoute>} />
            <Route path="projets" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Projets /></RoleProtectedRoute>} />
            <Route path="avis" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Avis /></RoleProtectedRoute>} />
            <Route path="incompatibilites" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Incompatibilites /></RoleProtectedRoute>} />
            <Route path="parcours" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Parcours /></RoleProtectedRoute>} />

            {/* Nouveaux écrans connectés au backend */}
            <Route path="produits" element={<Produits />} />
            <Route path="documentation-produits" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><DocumentaryReview /></RoleProtectedRoute>} />
            <Route path="revision-catalogue" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'VENDEUR', 'CAISSIER', 'MANAGER']}><CatalogueRevision /></RoleProtectedRoute>} />
            <Route path="categories" element={<Categories />} />

            <Route path="stock" element={<MouvementsStock />} />
            <Route path="inventaire" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Inventaire /></RoleProtectedRoute>} />
            <Route path="stock-alerts" element={<StockAlerts />} />
            <Route path="ventes" element={<Ventes />} />
            <Route path="achats" element={<Achats />} />
            <Route path="commandes-fournisseur" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><CommandeFournisseur /></RoleProtectedRoute>} />
            <Route path="cmup" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><CmupValorisation /></RoleProtectedRoute>} />
            <Route path="clients" element={<Clients />} />
            <Route path="credits" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CAISSIER']}><CreditsClients /></RoleProtectedRoute>} />
            <Route path="fournisseurs" element={<Fournisseurs />} />
            <Route path="attributs" element={<Attributs />} />
            <Route path="cas-remplacement" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><ReplacementCases /></RoleProtectedRoute>} />

            {/* Routes protégées par rôle */}
            <Route path="caisse" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Caisse /></RoleProtectedRoute>} />
            <Route path="caisse-jour" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CAISSIER']}><CaisseJour /></RoleProtectedRoute>} />
            <Route path="coffres" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Coffres /></RoleProtectedRoute>} />
            <Route path="echeances" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Echeances /></RoleProtectedRoute>} />
            <Route path="roles" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><Roles /></RoleProtectedRoute>} />
            <Route path="comptes" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminAccounts /></RoleProtectedRoute>} />
            <Route path="notifications" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><NotificationsPage /></RoleProtectedRoute>} />

            {/* Workflow vendeur ↔ caissier (Phase 3 L4) */}
            <Route path="pos" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'VENDEUR']}><POSVendeur /></RoleProtectedRoute>} />
            <Route path="scan-code" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'VENDEUR']}><ScanCode /></RoleProtectedRoute>} />
            <Route path="mes-tickets" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'VENDEUR']}><MesTickets /></RoleProtectedRoute>} />
            <Route path="file-caissier" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CAISSIER']}><FileCaissier /></RoleProtectedRoute>} />
            <Route path="proformas" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'VENDEUR', 'CAISSIER']}><Proformas /></RoleProtectedRoute>} />

            {/* Factures + Primes (Plan Implementation) */}
            <Route path="invoices" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CAISSIER', 'VENDEUR']}><Invoices /></RoleProtectedRoute>} />
            <Route path="primes" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Primes /></RoleProtectedRoute>} />
            <Route path="paie" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><Paie /></RoleProtectedRoute>} />

            <Route path="employes" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN']}><Employes /></RoleProtectedRoute>} />
            <Route path="guide" element={<UserGuide />} />
            <Route path="offline-queue" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CAISSIER', 'VENDEUR']}><OfflineQueuePage /></RoleProtectedRoute>} />
            <Route path="print-audit" element={<RoleProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}><PrintAuditPage /></RoleProtectedRoute>} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<WorkspaceNotFound />} />
          </Route>
        </Routes>
        </Suspense>
        <FVAlertPopup />
        <AppUpdateNotice />
        </ToastProvider>
      </AdminAuthProvider>
    </BrowserRouter>
    </AppErrorBoundary>
  );
}
