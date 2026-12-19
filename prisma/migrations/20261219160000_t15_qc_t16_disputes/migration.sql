CREATE TYPE "QcResult" AS ENUM ('PASSED', 'PASSED_WITH_NOTES', 'FAILED');
CREATE TYPE "QcDefectType" AS ENUM ('SEWING', 'SIZE', 'FABRIC_STAIN', 'DECORATION', 'LABEL_PACKING', 'LOT_VARIATION');
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'WAITING_RESPONSE', 'UNDER_REVIEW', 'RESOLVED');
CREATE TYPE "DisputeDecision" AS ENUM ('RELEASE_FULL', 'REFUND_FULL', 'SPLIT', 'REWORK_FIRST');

ALTER TYPE "OrderStatus" ADD VALUE 'PARTIALLY_COMPLETED';
ALTER TYPE "OrderStatus" ADD VALUE 'PARTIALLY_FAILED';

ALTER TABLE "orders"
  ADD COLUMN "received_at" TIMESTAMP(3),
  ADD COLUMN "on_time_delivery" BOOLEAN,
  ADD COLUMN "reject_rate" DOUBLE PRECISION,
  ADD COLUMN "rework_due_at" TIMESTAMP(3),
  ADD COLUMN "inactivity_reminder_sent_at" TIMESTAMP(3),
  ADD COLUMN "inactivity_grace_until" TIMESTAMP(3);

ALTER TABLE "platform_configs"
  ADD COLUMN "umkm_inactivity_days" INTEGER NOT NULL DEFAULT 5;

CREATE TABLE "qc_records" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "result" "QcResult" NOT NULL,
  "accepted_by_size" JSONB NOT NULL,
  "rejected_by_size" JSONB NOT NULL,
  "note" TEXT,
  "evidence_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_reinspection" BOOLEAN NOT NULL DEFAULT false,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "qc_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "qc_defects" (
  "id" TEXT NOT NULL,
  "qc_record_id" TEXT NOT NULL,
  "type" "QcDefectType" NOT NULL,
  "size" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "qc_defects_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "disputes" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "opened_by_org_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "demand" TEXT NOT NULL,
  "description" TEXT,
  "demand_amount" BIGINT,
  "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
  "frozen_amount" BIGINT NOT NULL,
  "previous_escrow_status" "OrderEscrowStatus" NOT NULL,
  "response_deadline_at" TIMESTAMP(3) NOT NULL,
  "decision" "DisputeDecision",
  "split_compensation" BIGINT,
  "decision_reason" TEXT,
  "decided_by_user_id" TEXT,
  "decided_at" TIMESTAMP(3),
  "rework_due_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "dispute_evidence" (
  "id" TEXT NOT NULL,
  "dispute_id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "file_url" TEXT,
  "text" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "dispute_evidence_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "qc_records"
  ADD CONSTRAINT "qc_records_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "qc_defects"
  ADD CONSTRAINT "qc_defects_qc_record_id_fkey"
  FOREIGN KEY ("qc_record_id") REFERENCES "qc_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "disputes"
  ADD CONSTRAINT "disputes_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dispute_evidence"
  ADD CONSTRAINT "dispute_evidence_dispute_id_fkey"
  FOREIGN KEY ("dispute_id") REFERENCES "disputes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "qc_records_order_id_created_at_idx" ON "qc_records"("order_id", "created_at");
CREATE INDEX "qc_defects_qc_record_id_type_idx" ON "qc_defects"("qc_record_id", "type");
CREATE INDEX "disputes_order_id_status_idx" ON "disputes"("order_id", "status");
CREATE INDEX "disputes_status_response_deadline_at_idx" ON "disputes"("status", "response_deadline_at");
CREATE INDEX "dispute_evidence_dispute_id_created_at_idx" ON "dispute_evidence"("dispute_id", "created_at");
