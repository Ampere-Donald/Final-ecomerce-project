import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from 'src/database/database.service';
import {
  NotificationService,
  NotificationActor,
} from 'src/notification/notification.service';
import { AuthService } from 'src/auth/auth.service';
import { CreateCommandeDto } from './dto/create-commande.dto';
import { UpdateCommandeDto } from './dto/update-commande.dto';
import { ProcessPickupDto } from './dto/process-pickup.dto';
import { quoteCatalogue, assertQuoteAccepted } from './catalogue-quote';
import { webListingWhere } from '../pricing/web-listing';
import { QuoteCommandeDto } from './dto/quote-commande.dto';
import * as bcrypt from 'bcrypt';
import { previousOrder, completeOrderRequest } from './order-request';
import { attachGuestAccess, validateGuestAccessRequest } from './guest-access';
import { cancelOrder, receiveOrder } from './order-transitions';
import { acquisitionChannel } from '../parcours/acquisition';

@Injectable()
export class CommandeService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationService,
    private readonly authService: AuthService,
  ) {}

  /**
   * Generate a human-readable tracking number.
   * Format: CMD-YYYYMMDD-XXXXX
   */
  private generateNumeroSuivi(): string {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase();
    return `CMD-${datePart}-${randomPart}`;
  }

  /**
   * Checkout flow: optionally creates a client account, then creates the order.
   * Returns { commande, access_token?, user? }
   */
  async quote(dto: QuoteCommandeDto) {
    return quoteCatalogue(this.db, dto.lignes);
  }

  async createWithAccount(dto: CreateCommandeDto) {
    const canalEntree = acquisitionChannel(dto.canalEntree);
    validateGuestAccessRequest(dto);
    const { lignes, email, motDePasse, ...commandeData } = dto;

    if (!lignes || lignes.length === 0) {
      throw new BadRequestException(
        'La commande doit contenir au moins un article.',
      );
    }

    // If email + password provided → inline account creation
    let clientId = commandeData.clientId;
    let access_token: string | undefined;
    let user: any;
    let replayed = false;

    // Now create the order (inside a transaction for stock management)
    const result = await this.db
      .$transaction(async (tx: any) => {
        const previous = await previousOrder(tx, dto, 'checkout');
        if (previous) {
          replayed = true;
          if (email && motDePasse && previous.clientId) {
            const client = await tx.client.findUnique({
              where: { id: previous.clientId },
            });
            if (
              !client?.motDePasse ||
              !(await bcrypt.compare(motDePasse, client.motDePasse))
            ) {
              throw new ConflictException({
                code: 'REQUEST_AUTH_CHANGED',
                message:
                  'Votre accès a changé. Connectez-vous pour retrouver votre commande.',
              });
            }
            access_token = this.authService.signToken(client);
            user = {
              id: client.id,
              nom: client.nom,
              email: client.email,
              telephone: client.telephone,
              typeClient: client.typeClient,
            };
          }
          return attachGuestAccess(tx, dto, previous, true);
        }
        const quote = await quoteCatalogue(tx, dto.lignes, { lock: true });
        assertQuoteAccepted(dto, quote);
        const lignes = quote.lignes;
        if (email && motDePasse) {
          // Check if account already exists
          const existing = await tx.client.findFirst({
            where: {
              OR: [
                { email },
                ...(commandeData.telephone
                  ? [{ telephone: commandeData.telephone }]
                  : []),
              ],
            },
          });
          if (existing) {
            throw new ConflictException(
              "Un compte existe déjà avec cet email ou ce téléphone. Veuillez vous connecter d'abord.",
            );
          }

          const hashedPassword = await bcrypt.hash(motDePasse, 12);

          const client = await tx.client.create({
            data: {
              nom: commandeData.nomClient,
              email,
              telephone: commandeData.telephone || null,
              motDePasse: hashedPassword,
              emailVerifie: true,
              typeClient: 'PARTICULIER',
            },
          });

          clientId = client.id;
          access_token = this.authService.signToken(client);
          user = {
            id: client.id,
            nom: client.nom,
            email: client.email,
            telephone: client.telephone,
            typeClient: client.typeClient,
          };
        }

        // Create using the catalogue values verified inside this transaction.
        const commande = await tx.commande.create({
          data: {
            numeroSuivi: this.generateNumeroSuivi(),
            canalEntree,
            nomClient: commandeData.nomClient,
            telephone: commandeData.telephone,
            adresseLivraison: commandeData.adresseLivraison,
            montantTotal: quote.montantArticles,
            modeReception: commandeData.modeReception,
            clientId: clientId || undefined,
            lignes: {
              create: lignes.map((ligne) => ({
                produitId: ligne.produitId,
                nomProduit: ligne.nomProduit,
                quantite: ligne.quantite,
                prixUnitaire: ligne.prixUnitaire,
                sousTotal: ligne.sousTotal,
              })),
            },
          },
          include: {
            lignes: { include: { produit: true } },
          },
        });

        // 3. Décrémenter le stock de façon atomique (interdit stock négatif)
        for (const ligne of lignes) {
          const updated = await tx.produit.updateMany({
            where: {
              id: ligne.produitId,
              ...webListingWhere,
              quantiteStock: { gte: ligne.quantite },
            },
            data: {
              quantiteStock: { decrement: ligne.quantite },
              version: { increment: 1 },
            },
          });
          if (updated.count === 0) {
            const p = await tx.produit.findUnique({
              where: { id: ligne.produitId },
              select: { nomProduit: true, quantiteStock: true },
            });
            throw new BadRequestException(
              `Stock insuffisant pour "${p?.nomProduit ?? ligne.nomProduit}". Disponible: ${p?.quantiteStock ?? 0}, Demandé: ${ligne.quantite}`,
            );
          }

          await tx.mouvementStock.create({
            data: {
              produitId: ligne.produitId,
              typeMouvement: 'SORTIE',
              quantite: ligne.quantite,
              motif: `Commande e-commerce #${commande.numeroSuivi}`,
            },
          });
        }

        await completeOrderRequest(tx, dto.requestId, commande.id);
        return attachGuestAccess(tx, dto, commande, false);
      })
      .catch((error) => {
        const fields = Array.isArray(error?.meta?.target)
          ? error.meta.target
          : [];
        if (
          error?.code === 'P2002' &&
          fields.some((field: string) => ['email', 'telephone'].includes(field))
        ) {
          throw new ConflictException(
            "Un compte existe déjà avec cet email ou ce téléphone. Veuillez vous connecter d'abord.",
          );
        }
        throw error;
      });

    if (!replayed)
      this.notifications
        .create(
          'COMMANDE_CREEE',
          `Nouvelle commande ${result.numeroSuivi} de ${result.nomClient} (${result.montantTotal} FCFA)`,
        )
        .catch(() => {});

    return {
      commande: result,
      ...(access_token ? { access_token, user } : {}),
    };
  }

  /**
   * Standard order creation (for authenticated users or legacy calls).
   */
  async create(dto: CreateCommandeDto, online?: {
    binding: string;
    deliveryXaf: number;
    attach: (tx: import('@prisma/client').Prisma.TransactionClient, id: string) => Promise<void>;
  }) {
    const canalEntree = acquisitionChannel(dto.canalEntree);
    validateGuestAccessRequest(dto);
    const { lignes, email, motDePasse, ...commandeData } = dto;
    void email;
    void motDePasse;

    if (!lignes || lignes.length === 0) {
      throw new BadRequestException(
        'La commande doit contenir au moins un article.',
      );
    }

    let replayed = false;
    const result = await this.db.$transaction(async (tx: any) => {
      const previous = await previousOrder(tx, dto, 'standard', online?.binding);
      if (previous) {
        replayed = true;
        return attachGuestAccess(tx, dto, previous, true);
      }
      const quote = await quoteCatalogue(tx, dto.lignes, { lock: true });
      assertQuoteAccepted(dto, quote);
      const lignes = quote.lignes;

      // Create using the catalogue values verified inside this transaction.
      const commande = await tx.commande.create({
        data: {
          numeroSuivi: this.generateNumeroSuivi(),
          canalEntree,
          nomClient: commandeData.nomClient,
          telephone: commandeData.telephone,
          adresseLivraison: commandeData.adresseLivraison,
          montantTotal: quote.montantArticles + (online?.deliveryXaf ?? 0),
          modeReception: commandeData.modeReception,
          clientId: commandeData.clientId || undefined,
          lignes: {
            create: lignes.map((ligne) => ({
              produitId: ligne.produitId,
              nomProduit: ligne.nomProduit,
              quantite: ligne.quantite,
              prixUnitaire: ligne.prixUnitaire,
              sousTotal: ligne.sousTotal,
            })),
          },
        },
        include: {
          lignes: { include: { produit: true } },
        },
      });

      // 3. Décrémenter le stock de façon atomique (interdit stock négatif)
      for (const ligne of lignes) {
        const updated = await tx.produit.updateMany({
          where: {
            id: ligne.produitId,
            ...webListingWhere,
            quantiteStock: { gte: ligne.quantite },
          },
          data: {
            quantiteStock: { decrement: ligne.quantite },
            version: { increment: 1 },
          },
        });
        if (updated.count === 0) {
          const p = await tx.produit.findUnique({
            where: { id: ligne.produitId },
            select: { nomProduit: true, quantiteStock: true },
          });
          throw new BadRequestException(
            `Stock insuffisant pour "${p?.nomProduit ?? ligne.nomProduit}". Disponible: ${p?.quantiteStock ?? 0}, Demandé: ${ligne.quantite}`,
          );
        }

        await tx.mouvementStock.create({
          data: {
            produitId: ligne.produitId,
            typeMouvement: 'SORTIE',
            quantite: ligne.quantite,
            motif: `Commande e-commerce #${commande.numeroSuivi}`,
          },
        });
      }

      if (online) await online.attach(tx, commande.id);
      await completeOrderRequest(tx, dto.requestId, commande.id);
      return attachGuestAccess(tx, dto, commande, false);
    });

    if (!replayed && !online)
      this.notifications
        .create(
          'COMMANDE_CREEE',
          `Nouvelle commande ${result.numeroSuivi} de ${result.nomClient} (${result.montantTotal} FCFA)`,
        )
        .catch(() => {});

    return result;
  }

  async findAll() {
    return await this.db.commande.findMany({
      include: {
        lignes: { include: { produit: true } },
      },
      orderBy: { dateCommande: 'desc' },
    });
  }

  async findOne(id: string) {
    const commande = await this.db.commande.findUnique({
      where: { id },
      include: {
        lignes: { include: { produit: true } },
      },
    });
    if (!commande) {
      throw new NotFoundException(`Commande avec l'id ${id} non trouvée`);
    }
    return commande;
  }

  async update(id: string, dto: UpdateCommandeDto, actor?: NotificationActor) {
    const previous = await this.findOne(id);
    if (!dto.statut || dto.statut === previous.statut) return previous;
    if (['ANNULEE', 'LIVREE'].includes(previous.statut))
      throw new BadRequestException(
        'Une commande terminée ne peut pas être rouverte par un changement de statut.',
      );
    if (dto.statut === 'ANNULEE')
      throw new BadRequestException(
        'Utilisez le parcours d’annulation pour restituer le stock.',
      );
    if (dto.statut === 'EN_LIVRAISON' && previous.modeReception !== 'LIVRAISON')
      throw new BadRequestException(
        'Un retrait magasin ne peut pas être mis en livraison.',
      );

    const data: any = {
      ...dto,
      version: { increment: 1 },
    };

    // Auto-fill date fields based on status transition
    if (dto.statut) {
      const now = new Date();
      switch (dto.statut) {
        case 'LIVREE':
          data.dateLivraison = now;
          break;
        case 'CONFIRMEE':
          data.dateConfirmation = now;
          break;
      }
    }

    const commande = await this.db.$transaction(async (tx) => {
      const changed = await tx.commande.updateMany({
        where: { id, webCheckout: null, version: previous.version, statut: previous.statut },
        data,
      });
      if (changed.count !== 1)
        throw new ConflictException('Le statut a changé. Actualisez le suivi.');
      return tx.commande.findUniqueOrThrow({
        where: { id },
        include: { lignes: { include: { produit: true } } },
      });
    });
    if (dto.statut) {
      this.notifications
        .create(
          'COMMANDE_STATUT',
          `Commande ${commande.numeroSuivi} → ${dto.statut}`,
          actor,
        )
        .catch(() => {});
    }
    return commande;
  }

  /** Get orders belonging to a specific client */
  async findByClient(clientId: string) {
    return this.db.commande.findMany({
      where: { clientId },
      include: { lignes: { include: { produit: true } } },
      orderBy: { dateCommande: 'desc' },
    });
  }

  async remove(id: string, actor?: NotificationActor) {
    const commande = await this.findOne(id);

    await this.db.$transaction(async (tx: any) => {
      if (await tx.webCheckout.findUnique({ where: { commandeId: id } }))
        throw new ConflictException('Historique de paiement protégé.');
      await tx.ligneCommande.deleteMany({ where: { commandeId: id } });
      await tx.commande.delete({ where: { id } });
    });

    this.notifications
      .create(
        'COMMANDE_STATUT',
        `Commande ${commande.numeroSuivi} supprimee de l'historique par ${actor?.nom ?? 'Super admin'}`,
        actor,
      )
      .catch(() => {});

    return { deleted: true, id };
  }

  async cleanupHistory(
    filters: { before?: string; statut?: string },
    actor?: NotificationActor,
  ) {
    const before = filters.before ? new Date(filters.before) : new Date();
    if (Number.isNaN(before.getTime())) {
      throw new BadRequestException('Date limite invalide.');
    }

    const allowedStatuses = ['ANNULEE', 'LIVREE'];
    const where: any = {
      webCheckout: null,
      dateCommande: { lt: before },
      statut:
        filters.statut && filters.statut !== 'TOUS'
          ? filters.statut
          : { in: allowedStatuses },
    };

    if (
      typeof where.statut === 'string' &&
      !allowedStatuses.includes(where.statut)
    ) {
      throw new BadRequestException(
        'Le nettoyage est limite aux commandes annulees ou livrees.',
      );
    }

    const commandes = await this.db.commande.findMany({
      where,
      select: { id: true },
    });
    const ids = commandes.map((commande) => commande.id);
    if (ids.length === 0) return { deleted: 0 };

    await this.db.$transaction(async (tx: any) => {
      await tx.ligneCommande.deleteMany({ where: { commandeId: { in: ids } } });
      await tx.commande.deleteMany({ where: { id: { in: ids } } });
    });

    this.notifications
      .create(
        'COMMANDE_STATUT',
        `${ids.length} commande(s) supprimee(s) de l'historique par ${actor?.nom ?? 'Super admin'}`,
        actor,
      )
      .catch(() => {});

    return { deleted: ids.length };
  }

  /** Cancel an order — restitue le stock dans la même transaction (audit P1). */
  async cancel(id: string, clientId?: string) {
    const commande = await this.findOne(id);

    if (commande.statut === 'ANNULEE') {
      throw new BadRequestException('Cette commande est déjà annulée.');
    }
    if (commande.statut === 'EN_LIVRAISON') {
      throw new BadRequestException(
        "Impossible d'annuler une commande en cours de livraison.",
      );
    }
    if (commande.statut === 'LIVREE') {
      throw new BadRequestException(
        "Impossible d'annuler une commande déjà livrée.",
      );
    }

    const updated = await this.db.$transaction((tx) =>
      cancelOrder(tx, id, {
        version: commande.version,
        ...(clientId ? { clientId } : {}),
      }),
    );

    this.notifications
      .create(
        'COMMANDE_STATUT',
        `Commande ${updated.numeroSuivi} annulée — stock restitué`,
      )
      .catch(() => {});
    return updated;
  }

  /**
   * Client confirms they received the goods.
   * Only the order owner can call this, and only when status is EN_LIVRAISON.
   */
  async confirmReception(id: string, clientId: string) {
    const commande = await this.findOne(id);

    if (!commande.clientId || commande.clientId !== clientId) {
      throw new BadRequestException('Cette commande ne vous appartient pas.');
    }
    if (
      commande.statut !== 'EN_LIVRAISON' ||
      commande.modeReception !== 'LIVRAISON'
    ) {
      throw new BadRequestException(
        "La confirmation de réception n'est possible que lorsque la commande est en livraison.",
      );
    }

    const updated = await this.db.$transaction((tx) =>
      receiveOrder(tx, id, { clientId, version: commande.version }),
    );

    this.notifications
      .create(
        'COMMANDE_STATUT',
        `Commande ${updated.numeroSuivi} livrée (réception confirmée par le client)`,
      )
      .catch(() => {});

    return updated;
  }

  /**
   * Process in-store pickup for RETRAIT_MAGASIN orders.
   * Sets status to LIVREE and optionally creates a Caisse entry if paid on site.
   * Stock was already decremented at order creation.
   */
  async processPickup(
    id: string,
    dto: ProcessPickupDto,
    actor?: NotificationActor,
  ) {
    const commande = await this.findOne(id);

    if (commande.modeReception !== 'RETRAIT_MAGASIN') {
      throw new BadRequestException(
        "Cette commande n'est pas en mode retrait magasin.",
      );
    }

    if (!['EN_ATTENTE', 'CONFIRMEE'].includes(commande.statut)) {
      throw new BadRequestException(
        `Impossible de traiter le retrait: la commande est en statut "${commande.statut}".`,
      );
    }

    const result = await this.db.$transaction(async (tx: any) => {
      // Claim the pending pickup before recording cash. A cancelled, changed
      // or concurrently handed-over order must never receive a second entry.
      const changed = await tx.commande.updateMany({
        where: {
          id,
          webCheckout: null,
          version: commande.version,
          modeReception: 'RETRAIT_MAGASIN',
          statut: { in: ['EN_ATTENTE', 'CONFIRMEE'] },
        },
        data: {
          statut: 'LIVREE',
          dateLivraison: new Date(),
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1)
        throw new ConflictException('Le statut a changé. Actualisez le suivi.');
      const updated = await tx.commande.findUnique({
        where: { id },
        include: { lignes: { include: { produit: true } } },
      });

      // 2. If paid on site, create Caisse ENTREE
      if (dto.paiementSurPlace) {
        await tx.caisse.create({
          data: {
            typeOperation: 'ENTREE',
            montant: updated.montantTotal,
            motif: `Retrait magasin - Commande ${updated.numeroSuivi}${dto.methodePaiement ? ` (${dto.methodePaiement})` : ''}`,
            effectueePar: actor?.id,
          },
        });
      }

      return updated;
    });

    this.notifications
      .create(
        'COMMANDE_STATUT',
        `Commande ${result.numeroSuivi} retirée en magasin${dto.paiementSurPlace ? ' (payée sur place)' : ' (pré-payée)'}`,
        actor,
      )
      .catch(() => {});

    return result;
  }
}
