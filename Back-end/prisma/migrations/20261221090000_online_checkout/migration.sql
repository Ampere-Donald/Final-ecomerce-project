BEGIN;
-- CreateTable
CREATE TABLE "web_checkout" (
    "commande_id" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "actionHash" CHAR(64) NOT NULL,
    "actionExpiresAt" TIMESTAMPTZ(3) NOT NULL,
    "itemsXaf" INTEGER NOT NULL,
    "deliveryXaf" INTEGER NOT NULL,
    "totalXaf" INTEGER NOT NULL,
    "shipping" JSONB NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'AWAITING',
    "reservedUntil" TIMESTAMPTZ(3) NOT NULL,
    "handoverHash" CHAR(64),
    "handoverExpiresAt" TIMESTAMPTZ(3),
    "handoverFailures" INTEGER NOT NULL DEFAULT 0,
    "courier" VARCHAR(120),
    "preparedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "web_checkout_pkey" PRIMARY KEY ("commande_id")
);

-- CreateTable
CREATE TABLE "web_payment_attempt" (
    "orderId" VARCHAR(20) NOT NULL,
    "commandeId" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "environment" TEXT NOT NULL,
    "payerHash" CHAR(64) NOT NULL,
    "payerSuffix" VARCHAR(3) NOT NULL,
    "tokenHash" CHAR(64),
    "sealedToken" TEXT,
    "providerId" VARCHAR(128),
    "status" TEXT NOT NULL DEFAULT 'INIT',
    "sentAt" TIMESTAMPTZ(3),
    "nextCheckAt" TIMESTAMPTZ(3),
    "checks" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "web_payment_attempt_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "web_receipt" (
    "id" TEXT NOT NULL,
    "commandeId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "feeXaf" INTEGER,
    "reconciledAt" TIMESTAMPTZ(3),
    "refundXaf" INTEGER,
    "refundReference" VARCHAR(120),
    "refundedAt" TIMESTAMPTZ(3),

    CONSTRAINT "web_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "web_payment_event" (
    "id" TEXT NOT NULL,
    "commandeId" TEXT NOT NULL,
    "kind" VARCHAR(48) NOT NULL,
    "actorId" VARCHAR(100),
    "detail" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "web_payment_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moto_tariff" (
    "id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "settings" JSONB NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moto_tariff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "web_checkout_requestId_key" ON "web_checkout"("requestId");

-- CreateIndex
CREATE INDEX "web_checkout_state_reservedUntil_idx" ON "web_checkout"("state", "reservedUntil");

-- CreateIndex
CREATE UNIQUE INDEX "web_payment_attempt_requestId_key" ON "web_payment_attempt"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "web_payment_attempt_tokenHash_key" ON "web_payment_attempt"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "web_payment_attempt_providerId_key" ON "web_payment_attempt"("providerId");

-- CreateIndex
CREATE INDEX "web_payment_attempt_status_nextCheckAt_idx" ON "web_payment_attempt"("status", "nextCheckAt");

-- CreateIndex
CREATE INDEX "web_payment_attempt_payerHash_createdAt_idx" ON "web_payment_attempt"("payerHash", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "web_payment_attempt_commandeId_orderId_key" ON "web_payment_attempt"("commandeId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "web_receipt_commandeId_key" ON "web_receipt"("commandeId");

-- CreateIndex
CREATE UNIQUE INDEX "web_receipt_orderId_key" ON "web_receipt"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "web_receipt_refundReference_key" ON "web_receipt"("refundReference");

-- CreateIndex
CREATE INDEX "web_receipt_paidAt_idx" ON "web_receipt"("paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "web_receipt_commandeId_orderId_key" ON "web_receipt"("commandeId", "orderId");

-- CreateIndex
CREATE INDEX "web_payment_event_commandeId_createdAt_idx" ON "web_payment_event"("commandeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "moto_tariff_revision_key" ON "moto_tariff"("revision");

-- AddForeignKey
ALTER TABLE "web_checkout" ADD CONSTRAINT "web_checkout_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "commande"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_payment_attempt" ADD CONSTRAINT "web_payment_attempt_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "web_checkout"("commande_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_receipt" ADD CONSTRAINT "web_receipt_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "web_checkout"("commande_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_receipt" ADD CONSTRAINT "web_receipt_commandeId_orderId_fkey" FOREIGN KEY ("commandeId", "orderId") REFERENCES "web_payment_attempt"("commandeId", "orderId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_payment_event" ADD CONSTRAINT "web_payment_event_commandeId_fkey" FOREIGN KEY ("commandeId") REFERENCES "web_checkout"("commande_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE web_checkout ADD CONSTRAINT checkout_total_xaf CHECK (
  "itemsXaf" > 0 AND "deliveryXaf" >= 0 AND "totalXaf" = "itemsXaf" + "deliveryXaf"
);
ALTER TABLE web_checkout ADD CONSTRAINT checkout_state CHECK (
  state IN ('AWAITING', 'PAID', 'REVIEW', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED')
);
ALTER TABLE web_payment_attempt ADD CONSTRAINT attempt_state CHECK (
  status IN ('INIT', 'SENDING', 'PENDING', 'REVIEW', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED')
);
ALTER TABLE web_payment_attempt ADD CONSTRAINT attempt_environment CHECK (
  environment IN ('sandbox','production','simulation')
);
-- Uncertain authorisations must also exclude a second attempt.
CREATE UNIQUE INDEX web_one_outstanding_payment ON web_payment_attempt ("commandeId")
  WHERE status IN ('INIT','SENDING','PENDING','REVIEW','PAID');
ALTER TABLE web_receipt ADD CONSTRAINT receipt_amounts CHECK (
  ("feeXaf" IS NULL OR "feeXaf" >= 0) AND
  (("refundXaf" IS NULL AND "refundedAt" IS NULL AND "refundReference" IS NULL)
   OR ("refundXaf" IS NOT NULL AND "refundXaf" > 0 AND "refundedAt" IS NOT NULL AND "refundReference" IS NOT NULL))
);
COMMIT;
