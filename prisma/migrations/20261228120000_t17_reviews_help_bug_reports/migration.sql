-- Additive migration for T17 (reviews) and Help Center / Bug Tracker (help_entries, bug_reports)
-- Safe for existing/shared databases: only creates new enums, tables, indexes, and foreign keys.

-- CreateEnum
CREATE TYPE "HelpRoleScope" AS ENUM ('UMKM', 'INDUSTRY', 'BOTH');
CREATE TYPE "BugSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "BugStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable: reviews (BR-04 two-way immutable reviews)
CREATE TABLE "reviews" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "reviewer_org_id" TEXT NOT NULL,
  "reviewee_org_id" TEXT NOT NULL,
  "reviewer_role" "Role" NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable: help_entries (FAQ, business rules, step-by-step guides, and What-If scenarios)
CREATE TABLE "help_entries" (
  "id" TEXT NOT NULL,
  "rule_code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "role_scope" "HelpRoleScope" NOT NULL DEFAULT 'BOTH',
  "summary" TEXT NOT NULL,
  "rule_detail" TEXT NOT NULL,
  "steps" JSONB NOT NULL,
  "expected_result" TEXT NOT NULL,
  "what_ifs" JSONB NOT NULL,
  "related_codes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "route_href" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "updated_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "help_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable: bug_reports (Bug bounty / issue ticket tracker)
CREATE TABLE "bug_reports" (
  "id" TEXT NOT NULL,
  "ticket_number" TEXT NOT NULL,
  "reporter_user_id" TEXT NOT NULL,
  "reporter_org_id" TEXT,
  "reporter_role" "Role" NOT NULL,
  "reporter_email" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "feature" TEXT NOT NULL,
  "page_url" TEXT,
  "related_rule_code" TEXT,
  "severity" "BugSeverity" NOT NULL DEFAULT 'MEDIUM',
  "steps_to_reproduce" TEXT NOT NULL,
  "expected_behavior" TEXT NOT NULL,
  "actual_behavior" TEXT NOT NULL,
  "status" "BugStatus" NOT NULL DEFAULT 'OPEN',
  "admin_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "bug_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reviews_order_id_reviewer_org_id_key" ON "reviews"("order_id", "reviewer_org_id");
CREATE INDEX "reviews_reviewee_org_id_idx" ON "reviews"("reviewee_org_id");

CREATE UNIQUE INDEX "help_entries_rule_code_key" ON "help_entries"("rule_code");
CREATE INDEX "help_entries_role_scope_category_idx" ON "help_entries"("role_scope", "category");

CREATE UNIQUE INDEX "bug_reports_ticket_number_key" ON "bug_reports"("ticket_number");
CREATE INDEX "bug_reports_reporter_user_id_idx" ON "bug_reports"("reporter_user_id");
CREATE INDEX "bug_reports_status_severity_idx" ON "bug_reports"("status", "severity");

-- AddForeignKey
ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_reviewer_org_id_fkey"
  FOREIGN KEY ("reviewer_org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_reviewee_org_id_fkey"
  FOREIGN KEY ("reviewee_org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
