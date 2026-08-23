import type { DB } from "../types";

/**
 * Thin client for the deployed Apps Script Web App.
 * POSTs use text/plain to avoid CORS preflight (Apps Script-friendly);
 * the script parses e.postData.contents as JSON.
 */

async function withTimeout(ms: number): Promise<AbortSignal> {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

async function gsGet(baseUrl: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const url = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { method: "GET", signal: await withTimeout(9000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as Record<string, unknown>;
  if (!body.ok) throw new Error(String(body.error ?? "Script returned an error"));
  return body;
}

async function gsPost(baseUrl: string, payload: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    signal: await withTimeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as Record<string, unknown>;
  if (!body.ok) throw new Error(String(body.error ?? "Script returned an error"));
  return body;
}

export function ping(url: string): Promise<Record<string, unknown>> {
  return gsGet(url, { action: "ping" });
}

export interface RemoteDB {
  Companies: Record<string, unknown>[];
  Positions: Record<string, unknown>[];
  Candidates: Record<string, unknown>[];
  Contracts: Record<string, unknown>[];
  Applications: Record<string, unknown>[];
  InterviewSlots: Record<string, unknown>[];
  Interviews: Record<string, unknown>[];
  InterviewEvaluations: Record<string, unknown>[];
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function str(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}

/** Coerces raw sheet rows into typed app records. */
export async function getAll(url: string): Promise<DB> {
  const body = (await gsGet(url, { action: "getAll" })) as unknown as { data: RemoteDB };
  const d = body.data;
  return {
    companies: (d.Companies ?? []).map((r) => ({
      id: str(r.id),
      name: str(r.name),
      address: str(r.address),
      contact: str(r.contact),
      contactEmail: str(r.contactEmail),
      contactPhone: str(r.contactPhone),
      website: str(r.website),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    positions: (d.Positions ?? []).map((r) => ({
      id: str(r.id),
      companyId: str(r.companyId),
      title: str(r.title),
      type: (str(r.type) || "Full-time") as DB["positions"][number]["type"],
      requisitionStatus: (str(r.requisitionStatus) || "Open") as DB["positions"][number]["requisitionStatus"],
      salary: str(r.salary),
      openedAt: num(r.openedAt),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    candidates: (d.Candidates ?? []).map((r) => ({
      id: str(r.id),
      name: str(r.name),
      email: str(r.email),
      phone: str(r.phone),
      positionId: str(r.positionId) || null,
      stage: (str(r.stage) || "Sourced") as DB["candidates"][number]["stage"],
      source: str(r.source) || "Other",
      note: str(r.note),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    contracts: (d.Contracts ?? []).map((r) => ({
      id: str(r.id),
      companyId: str(r.companyId),
      documentType: (str(r.documentType) || "Main Contract") as DB["contracts"][number]["documentType"],
      startDate: num(r.startDate),
      endDate: num(r.endDate),
      documentUrl: str(r.documentUrl),
      notes: str(r.notes),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    applications: (d.Applications ?? []).map((r) => ({
      id: str(r.id),
      candidateId: str(r.candidateId),
      requisitionId: str(r.requisitionId),
      candidateStatus: (str(r.candidateStatus) || "ACTIVE") as DB["applications"][number]["candidateStatus"],
      currentPhaseCode: (str(r.currentPhaseCode) || "SCREENING") as DB["applications"][number]["currentPhaseCode"],
      sourcingChannel: str(r.sourcingChannel),
      applicationDate: num(r.applicationDate),
      invitationSentAt: num(r.invitationSentAt),
      lastInteractionAttemptAt: num(r.lastInteractionAttemptAt),
      noResponseAt: num(r.noResponseAt),
      selectedSlotId: str(r.selectedSlotId) || null,
      interviewStatus: (str(r.interviewStatus) || "SCHEDULED") as DB["applications"][number]["interviewStatus"],
      rescheduleRequestJSON: str(r.rescheduleRequestJSON),
      withdrawalRequestJSON: str(r.withdrawalRequestJSON),
      questionnaireStatus: (str(r.questionnaireStatus) || "PENDING") as DB["applications"][number]["questionnaireStatus"],
      submittedVersionJSON: str(r.submittedVersionJSON),
      rejectionReason: r.rejectionReason ? JSON.parse(str(r.rejectionReason)) : undefined,
      resetCount: num(r.resetCount),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
      isActive: Boolean(r.isActive),
    })),
    interviewSlots: (d.InterviewSlots ?? []).map((r) => ({
      id: str(r.id),
      requisitionId: str(r.requisitionId),
      phaseCode: (str(r.phaseCode) || "SCREENING_INTERVIEW") as DB["interviewSlots"][number]["phaseCode"],
      date: num(r.date),
      startTime: str(r.startTime),
      durationMinutes: num(r.durationMinutes),
      interviewerUserId: str(r.interviewerUserId),
      createdByRecruiterId: str(r.createdByRecruiterId),
      assignmentStatus: (str(r.assignmentStatus) || "OPEN") as DB["interviewSlots"][number]["assignmentStatus"],
      assignedApplicationId: str(r.assignedApplicationId) || null,
      gCalEventId: str(r.gCalEventId),
      gMeetLink: str(r.gMeetLink),
      manualMeetLink: str(r.manualMeetLink),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    interviews: (d.Interviews ?? []).map((r) => ({
      id: str(r.id),
      slotId: str(r.slotId),
      applicationId: str(r.applicationId),
      interviewDate: num(r.interviewDate),
      interviewerUserId: str(r.interviewerUserId),
      status: (str(r.status) || "SCHEDULED") as DB["interviews"][number]["status"],
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    interviewEvaluations: (d.InterviewEvaluations ?? []).map((r) => ({
      id: str(r.id),
      interviewId: str(r.interviewId),
      evaluatorUserId: str(r.evaluatorUserId),
      communicationSkill: num(r.communicationSkill),
      technicalSkill: num(r.technicalSkill),
      culturalFit: num(r.culturalFit),
      problemSolving: num(r.problemSolving),
      overallRating: num(r.overallRating),
      strengths: str(r.strengths),
      concerns: str(r.concerns),
      recommendation: (str(r.recommendation) || "FORWARD") as DB["interviewEvaluations"][number]["recommendation"],
      rejectionReasonCode: str(r.rejectionReasonCode),
      rejectionReasonNote: str(r.rejectionReasonNote),
      submittedAt: num(r.submittedAt),
      createdAt: num(r.createdAt),
      updatedAt: num(r.updatedAt),
    })),
    activity: [],
    auditLog: [],
    users: [],
    reports: [],
    configs: [],
    retentionLog: [],
    portalSessionTokens: [],
    sourcingResources: [],
  };
}

export function replaceAll(url: string, db: DB): Promise<Record<string, unknown>> {
  return gsPost(url, {
    action: "replaceAll",
    data: { 
      Companies: db.companies, 
      Positions: db.positions, 
      Candidates: db.candidates, 
      Contracts: db.contracts,
      Applications: db.applications,
      InterviewSlots: db.interviewSlots,
      Interviews: db.interviews,
      InterviewEvaluations: db.interviewEvaluations,
    },
  });
}

export type SheetName = "Companies" | "Positions" | "Candidates" | "Contracts" | "Applications" | "InterviewSlots" | "Interviews" | "InterviewEvaluations" | "SourcingResources" | "AuditLog";

export function upsert(url: string, sheet: SheetName, record: unknown): Promise<Record<string, unknown>> {
  return gsPost(url, { action: "upsert", sheet, record });
}

export function removeRecord(url: string, sheet: SheetName, id: string): Promise<Record<string, unknown>> {
  return gsPost(url, { action: "remove", sheet, id });
}
