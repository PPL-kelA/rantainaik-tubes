import { db } from "@/lib/db";
import type {
  BugSeverity,
  BugStatus,
  HelpRoleScope,
  Role,
} from "@prisma/client";
import { DEFAULT_HELP_ENTRIES, type WhatIfItem } from "./default-entries";

export interface HelpEntryDto {
  id: string;
  ruleCode: string;
  title: string;
  category: string;
  roleScope: "UMKM" | "INDUSTRY" | "BOTH";
  summary: string;
  ruleDetail: string;
  steps: string[];
  expectedResult: string;
  whatIfs: WhatIfItem[];
  relatedCodes: string[];
  routeHref: string | null;
  sortOrder: number;
  updatedAt: string;
}

export interface BugReportDto {
  id: string;
  ticketNumber: string;
  reporterUserId: string;
  reporterRole: "UMKM" | "INDUSTRY" | "ADMIN";
  reporterEmail: string;
  title: string;
  feature: string;
  pageUrl: string | null;
  relatedRuleCode: string | null;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  stepsToReproduce: string;
  expectedBehavior: string;
  actualBehavior: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

let seededOnce = false;

export async function ensureHelpEntriesSeeded() {
  if (seededOnce) return;
  const count = await db.helpEntry.count();
  if (count === 0) {
    for (const entry of DEFAULT_HELP_ENTRIES) {
      await db.helpEntry.upsert({
        where: { ruleCode: entry.ruleCode },
        update: {},
        create: {
          ruleCode: entry.ruleCode,
          title: entry.title,
          category: entry.category,
          roleScope: entry.roleScope,
          summary: entry.summary,
          ruleDetail: entry.ruleDetail,
          steps: entry.steps,
          expectedResult: entry.expectedResult,
          whatIfs: JSON.parse(JSON.stringify(entry.whatIfs)),
          relatedCodes: entry.relatedCodes,
          routeHref: entry.routeHref ?? null,
          sortOrder: entry.sortOrder,
        },
      });
    }
  }
  seededOnce = true;
}

function serializeHelpEntry(row: {
  id: string;
  ruleCode: string;
  title: string;
  category: string;
  roleScope: HelpRoleScope;
  summary: string;
  ruleDetail: string;
  steps: unknown;
  expectedResult: string;
  whatIfs: unknown;
  relatedCodes: string[];
  routeHref: string | null;
  sortOrder: number;
  updatedAt: Date;
}): HelpEntryDto {
  return {
    id: row.id,
    ruleCode: row.ruleCode,
    title: row.title,
    category: row.category,
    roleScope: row.roleScope,
    summary: row.summary,
    ruleDetail: row.ruleDetail,
    steps: Array.isArray(row.steps) ? row.steps.map(String) : [],
    expectedResult: row.expectedResult,
    whatIfs: Array.isArray(row.whatIfs) ? (row.whatIfs as WhatIfItem[]) : [],
    relatedCodes: row.relatedCodes ?? [],
    routeHref: row.routeHref,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeBugReport(row: {
  id: string;
  ticketNumber: string;
  reporterUserId: string;
  reporterRole: Role;
  reporterEmail: string;
  title: string;
  feature: string;
  pageUrl: string | null;
  relatedRuleCode: string | null;
  severity: BugSeverity;
  stepsToReproduce: string;
  expectedBehavior: string;
  actualBehavior: string;
  status: BugStatus;
  adminNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}): BugReportDto {
  return {
    id: row.id,
    ticketNumber: row.ticketNumber,
    reporterUserId: row.reporterUserId,
    reporterRole: row.reporterRole,
    reporterEmail: row.reporterEmail,
    title: row.title,
    feature: row.feature,
    pageUrl: row.pageUrl,
    relatedRuleCode: row.relatedRuleCode,
    severity: row.severity,
    stepsToReproduce: row.stepsToReproduce,
    expectedBehavior: row.expectedBehavior,
    actualBehavior: row.actualBehavior,
    status: row.status,
    adminNote: row.adminNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listHelpEntries(
  viewerRole: "UMKM" | "INDUSTRY" | "ADMIN"
): Promise<HelpEntryDto[]> {
  await ensureHelpEntriesSeeded();
  const rows = await db.helpEntry.findMany({
    where:
      viewerRole === "ADMIN"
        ? undefined
        : { roleScope: { in: [viewerRole, "BOTH"] } },
    orderBy: [{ sortOrder: "asc" }, { ruleCode: "asc" }],
  });
  return rows.map(serializeHelpEntry);
}

export async function saveHelpEntryInDb(
  data: {
    id?: string;
    ruleCode: string;
    title: string;
    category: string;
    roleScope: HelpRoleScope;
    summary: string;
    ruleDetail: string;
    steps: string[];
    expectedResult: string;
    whatIfs: WhatIfItem[];
    relatedCodes: string[];
    routeHref?: string;
    sortOrder: number;
  },
  adminUserId: string
): Promise<HelpEntryDto> {
  const payload = {
    ruleCode: data.ruleCode,
    title: data.title,
    category: data.category,
    roleScope: data.roleScope,
    summary: data.summary,
    ruleDetail: data.ruleDetail,
    steps: data.steps,
    expectedResult: data.expectedResult,
    whatIfs: JSON.parse(JSON.stringify(data.whatIfs)),
    relatedCodes: data.relatedCodes,
    routeHref: data.routeHref?.trim() || null,
    sortOrder: data.sortOrder,
    updatedBy: adminUserId,
  };

  const saved = data.id
    ? await db.helpEntry.update({ where: { id: data.id }, data: payload })
    : await db.helpEntry.create({ data: payload });

  return serializeHelpEntry(saved);
}

export async function deleteHelpEntryInDb(id: string) {
  return db.helpEntry.delete({ where: { id } });
}

export async function createBugReportInDb(data: {
  reporterUserId: string;
  reporterOrgId?: string | null;
  reporterRole: Role;
  reporterEmail: string;
  title: string;
  feature: string;
  pageUrl?: string;
  relatedRuleCode?: string;
  severity: BugSeverity;
  stepsToReproduce: string;
  expectedBehavior: string;
  actualBehavior: string;
}): Promise<BugReportDto> {
  const total = await db.bugReport.count();
  const ticketNumber = `BUG-${String(total + 1).padStart(4, "0")}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

  const created = await db.bugReport.create({
    data: {
      ticketNumber,
      reporterUserId: data.reporterUserId,
      reporterOrgId: data.reporterOrgId ?? null,
      reporterRole: data.reporterRole,
      reporterEmail: data.reporterEmail,
      title: data.title,
      feature: data.feature,
      pageUrl: data.pageUrl?.trim() || null,
      relatedRuleCode: data.relatedRuleCode?.trim() || null,
      severity: data.severity,
      stepsToReproduce: data.stepsToReproduce,
      expectedBehavior: data.expectedBehavior,
      actualBehavior: data.actualBehavior,
    },
  });
  return serializeBugReport(created);
}

export async function listBugReportsForUser(params: {
  role: "UMKM" | "INDUSTRY" | "ADMIN";
  userId: string;
}): Promise<BugReportDto[]> {
  const rows = await db.bugReport.findMany({
    where:
      params.role === "ADMIN" ? undefined : { reporterUserId: params.userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map(serializeBugReport);
}

export async function updateBugReportInDb(params: {
  id: string;
  status: BugStatus;
  adminNote?: string;
}): Promise<BugReportDto> {
  const updated = await db.bugReport.update({
    where: { id: params.id },
    data: {
      status: params.status,
      adminNote: params.adminNote?.trim() || null,
    },
  });
  return serializeBugReport(updated);
}
