CREATE TYPE "OrderStatus" AS ENUM ('AWAITING_FUNDING', 'CONFIRMED', 'MATERIAL_READY', 'IN_PRODUCTION', 'READY_TO_SHIP', 'SHIPPED', 'RECEIVED', 'QC_PASSED', 'QC_PASSED_WITH_NOTES', 'QC_FAILED', 'REWORK', 'COMPLETED', 'CANCELLED', 'FAILED');
CREATE TYPE "OrderEscrowStatus" AS ENUM ('AWAITING_FUNDING', 'FUNDED', 'PARTIALLY_RELEASED', 'RELEASED', 'DISPUTED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'EXPIRED');
CREATE TYPE "MilestoneStatus" AS ENUM ('PENDING', 'FUNDED', 'IN_PRODUCTION', 'QC', 'RELEASED', 'CANCELLED', 'DISPUTED');
CREATE TYPE "EscrowLedgerType" AS ENUM ('FUND_IN', 'HOLD', 'RELEASE', 'REFUND', 'FEE', 'COMPENSATION', 'REVERSAL');
CREATE TYPE "FundingStatus" AS ENUM ('PENDING', 'FUNDED', 'EXPIRED', 'CANCELLED');

CREATE TABLE "order_groups" (
  "id" TEXT NOT NULL,
  "rfq_id" TEXT NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'AWAITING_FUNDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "order_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "orders" (
  "id" TEXT NOT NULL,
  "order_number" TEXT NOT NULL,
  "rfq_id" TEXT NOT NULL,
  "quotation_id" TEXT NOT NULL,
  "rfq_lot_id" TEXT,
  "order_group_id" TEXT,
  "umkm_org_id" TEXT NOT NULL,
  "total_amount" BIGINT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'AWAITING_FUNDING',
  "escrow_status" "OrderEscrowStatus" NOT NULL DEFAULT 'AWAITING_FUNDING',
  "target_delivery_at" TIMESTAMP(3) NOT NULL,
  "actual_delivery_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_milestones" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "status" "MilestoneStatus" NOT NULL DEFAULT 'PENDING',
  "due_at" TIMESTAMP(3) NOT NULL,
  "evidence_url" TEXT,
  "evidence_note" TEXT,
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "order_milestones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "escrow_accounts" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "balance" BIGINT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "escrow_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "escrow_ledger_entries" (
  "id" TEXT NOT NULL,
  "escrow_account_id" TEXT NOT NULL,
  "type" "EscrowLedgerType" NOT NULL,
  "amount" BIGINT NOT NULL,
  "balance_before" BIGINT NOT NULL,
  "balance_after" BIGINT NOT NULL,
  "reference_id" TEXT,
  "idempotency_key" TEXT NOT NULL,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "escrow_ledger_entries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "fundings" (
  "id" TEXT NOT NULL,
  "escrow_account_id" TEXT NOT NULL,
  "amount" BIGINT NOT NULL,
  "status" "FundingStatus" NOT NULL DEFAULT 'PENDING',
  "deadline_at" TIMESTAMP(3) NOT NULL,
  "funded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fundings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payout_accounts" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "bank" TEXT NOT NULL,
  "account_number" TEXT NOT NULL,
  "owner_name" TEXT NOT NULL,
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "order_groups" ADD CONSTRAINT "order_groups_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_rfq_lot_id_fkey" FOREIGN KEY ("rfq_lot_id") REFERENCES "rfq_lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_order_group_id_fkey" FOREIGN KEY ("order_group_id") REFERENCES "order_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_umkm_org_id_fkey" FOREIGN KEY ("umkm_org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_milestones" ADD CONSTRAINT "order_milestones_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "escrow_accounts" ADD CONSTRAINT "escrow_accounts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "escrow_ledger_entries" ADD CONSTRAINT "escrow_ledger_entries_account_fkey" FOREIGN KEY ("escrow_account_id") REFERENCES "escrow_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fundings" ADD CONSTRAINT "fundings_account_fkey" FOREIGN KEY ("escrow_account_id") REFERENCES "escrow_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "order_groups_rfq_id_key" ON "order_groups"("rfq_id");
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
CREATE UNIQUE INDEX "orders_rfq_id_quotation_id_rfq_lot_id_key" ON "orders"("rfq_id", "quotation_id", "rfq_lot_id");
CREATE UNIQUE INDEX "order_milestones_order_id_sequence_key" ON "order_milestones"("order_id", "sequence");
CREATE UNIQUE INDEX "escrow_accounts_order_id_key" ON "escrow_accounts"("order_id");
CREATE UNIQUE INDEX "escrow_ledger_entries_idempotency_key_key" ON "escrow_ledger_entries"("idempotency_key");
CREATE UNIQUE INDEX "fundings_escrow_account_id_key" ON "fundings"("escrow_account_id");
CREATE INDEX "order_groups_rfq_id_idx" ON "order_groups"("rfq_id");
CREATE INDEX "orders_rfq_id_idx" ON "orders"("rfq_id");
CREATE INDEX "orders_umkm_org_id_idx" ON "orders"("umkm_org_id");
CREATE INDEX "orders_order_group_id_idx" ON "orders"("order_group_id");
CREATE INDEX "order_milestones_order_id_status_idx" ON "order_milestones"("order_id", "status");
CREATE INDEX "escrow_ledger_entries_escrow_account_id_created_at_idx" ON "escrow_ledger_entries"("escrow_account_id", "created_at");
CREATE INDEX "payout_accounts_organization_id_idx" ON "payout_accounts"("organization_id");
