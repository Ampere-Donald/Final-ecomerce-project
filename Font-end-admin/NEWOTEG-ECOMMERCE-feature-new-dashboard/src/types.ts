import { LucideIcon } from 'lucide-react';

export interface Order {
  id: string;
  date: string;
  items: string;
  amount: number;
  status: 'In Transit' | 'Delivered' | 'Pending' | 'Cancelled';
}

export interface NavItem {
  label: string;
  icon: LucideIcon;
  path: string;
}

export interface User {
  name: string;
  email: string;
  role: string;
  id: string;
  joinedDate: string;
  ordersTotal: number;
  creditLimit: number;
  availableCredit: number;
  balance: number;
  nextInvoiceDue: string;
  avatar: string;
}

// ── Commande (e-commerce orders) ──────────────────────────
export type StatutCommande = 'EN_ATTENTE' | 'CONFIRMEE' | 'EN_LIVRAISON' | 'LIVREE' | 'ANNULEE';
export type ModeReception = 'LIVRAISON' | 'RETRAIT_MAGASIN';

export interface LigneCommande {
  id: string;
  produitId: string;
  nomProduit: string;
  quantite: number;
  prixUnitaire: number;
  sousTotal: number;
  produit?: {
    id: string;
    nomProduit: string;
    imageUrl?: string;
  };
}

export interface Commande {
  id: string;
  numeroSuivi: string;
  nomClient: string;
  telephone: string;
  adresseLivraison: string;
  montantTotal: number;
  statut: StatutCommande;
  modeReception: ModeReception;
  dateCommande: string;
  dateLivraison?: string;
  dateConfirmation?: string;
  dateAnnulation?: string;
  lignes: LigneCommande[];
}

export interface GuestOrderAccessStatus {
  state: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'LINKED' | 'ACCOUNT' | 'NO_ACCESS';
  grant: null | { issuedAt: string; expiresAt: string; revokedAt: string | null; reason: string | null; version: number };
  canRevoke: boolean;
  channels: { email: boolean; sms: boolean };
}

// ── Orange Money Online Checkout & Moto Tariffs ───────────
export type OnlineCheckoutState =
  | 'AWAITING'
  | 'PAID'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'CANCELLED';

export interface OnlineCheckoutRow {
  commandeId: string;
  state: OnlineCheckoutState;
  createdAt: string;
  itemsXaf: number;
  deliveryXaf: number;
  totalXaf: number;
  preparedAt: string | null;
  courier: string | null;
  handoverFailures: number;
  shipping?: {
    kind?: 'PICKUP' | 'STOP' | 'ADDRESS';
    label?: string;
    priceXaf?: number;
    zoneId?: string;
    stopId?: string;
  } | null;
  commande: {
    numeroSuivi: string;
    nomClient: string;
    modeReception: ModeReception;
    statut: StatutCommande;
    telephone?: string;
    dateLivraison?: string | null;
    lignes: { nomProduit: string; quantite: number }[];
  };
  receipt: {
    id: string;
    paidAt: string;
    feeXaf?: number | null;
    reconciledAt?: string | null;
    refundedAt: string | null;
    refundXaf?: number | null;
  } | null;
  attempts: {
    environment: string;
    status: string;
    providerId?: string | null;
    payerSuffix?: string;
  }[];
}

export interface OnlineCheckoutListResponse {
  hasMore: boolean;
  rows: OnlineCheckoutRow[];
}

export interface OnlineOrderOperation {
  action:
    | 'prepare'
    | 'dispatch'
    | 'handover'
    | 'renewCode'
    | 'reconcile'
    | 'requestRefund'
    | 'confirmRefund';
  code?: string;
  courier?: string;
  reason?: string;
  reference?: string;
  feeXaf?: number;
}

export interface MotoPoint {
  lat: number;
  lng: number;
}

export interface MotoFareSettings {
  baseXaf: number;
  includedMeters: number;
  includedSeconds: number;
  perKmXaf: number;
  perMinuteXaf: number;
  roundXaf: number;
}

export interface MotoStopSetting {
  id: string;
  label: string;
  point: MotoPoint;
  priceXaf: number;
}

export interface MotoZoneSetting {
  id: string;
  label: string;
  active: boolean;
  boundary: MotoPoint[];
  stops: MotoStopSetting[];
}

export interface MotoTariffSettings {
  origin: MotoPoint;
  maxMeters: number;
  maxWeight: number;
  maxVolume: number;
  fare: MotoFareSettings;
  zones: MotoZoneSetting[];
}

export interface MotoTariffRecord {
  revision: number;
  actorId: string;
  createdAt?: string;
  settings: MotoTariffSettings;
}
