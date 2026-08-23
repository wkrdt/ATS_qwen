export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

import type { Candidate } from "../types";

export function timeAgo(ts: number): string {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

export function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function isThisMonth(ts: number): boolean {
  const d = new Date(ts);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
}

/** Counts per week (oldest → newest) over the last `weeks` weeks, keyed on createdAt. */
export function weekBuckets(items: { createdAt: number }[], weeks: number): number[] {
  const buckets = new Array<number>(weeks).fill(0);
  const now = Date.now();
  const WEEK = 7 * 24 * 3600 * 1000;
  for (const it of items) {
    const diff = now - it.createdAt;
    if (diff < 0) continue;
    const idx = weeks - 1 - Math.floor(diff / WEEK);
    if (idx >= 0 && idx < weeks) buckets[idx] += 1;
  }
  return buckets;
}

export interface HasId {
  id: string;
  createdAt: number;
  updatedAt: number;
}

/** Union two collections; on id collision the most recently updated record wins. */
export function mergeById<T extends HasId>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const r of remote) map.set(r.id, r);
  for (const l of local) {
    const r = map.get(l.id);
    if (!r || l.updatedAt > r.updatedAt) map.set(l.id, l);
  }
  return [...map.values()].sort((a, b) => a.createdAt - b.createdAt);
}

/** Normalises a user-typed web address; returns a valid absolute URL or null. */
export function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";
}

export function addedThisWeek(items: { createdAt: number }[]): number {
  const WEEK = 7 * 24 * 3600 * 1000;
  const cutoff = Date.now() - WEEK;
  return items.filter((i) => i.createdAt >= cutoff).length;
}

/** Format salary in jt IDR (divide by 1,000,000, one decimal place) */
export function fmtJtIDR(min: number, max: number): string {
  const minJt = (min / 1_000_000).toFixed(1);
  const maxJt = (max / 1_000_000).toFixed(1);
  return `${minJt} – ${maxJt} jt IDR`;
}

/** Parse salary input that may be full integer or "jt" shorthand, returns full integer IDR */
export function parseSalaryInput(value: string): number {
  const v = value.trim().toLowerCase();
  if (!v) return 0;
  // Handle "X.X jt" format
  const jtMatch = v.match(/^([\d.]+)\s*jt$/);
  if (jtMatch) {
    return Math.round(parseFloat(jtMatch[1]) * 1_000_000);
  }
  // Handle plain integer
  const num = parseInt(v.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(num) ? num : 0;
}

/** Calculate days remaining until a target date (negative if overdue) */
export function daysUntil(targetTs: number): number {
  const now = Date.now();
  const diff = targetTs - now;
  return Math.ceil(diff / (24 * 3600 * 1000));
}

/** Check if a date is in the past */
export function isPast(ts: number): boolean {
  return ts < Date.now();
}

/** Format currency in IDR with thousand separators */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Generate CID (Candidate ID) with pattern ^[0-9A-F]{4}-[A-Z0-9]{4}$ per PRD §6 */
export function generateCID(): string {
  const hex = "0123456789ABCDEF";
  const alnum = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 4; i++) part1 += hex[Math.floor(Math.random() * 16)];
  for (let i = 0; i < 4; i++) part2 += alnum[Math.floor(Math.random() * 36)];
  return `${part1}-${part2}`;
}

/** Validate CID format per PRD §6 pattern ^[0-9A-F]{4}-[A-Z0-9]{4}$ */
export function isValidCID(cid: string): boolean {
  return /^[0-9A-F]{4}-[A-Z0-9]{4}$/.test(cid);
}

/** Normalize phone to E.164 format per PRD §7 Candidates - returns null if invalid */
export function normalizePhoneE164(phone: string): string | null {
  const raw = phone.trim();
  if (!raw) return null;
  // Remove common separators
  const cleaned = raw.replace(/[\s\-\.\(\)]/g, "");
  // Check if starts with + or convert local ID numbers
  let normalized = cleaned;
  if (!normalized.startsWith("+")) {
    // Handle Indonesian local format (0xxx -> +62xxx)
    if (normalized.startsWith("0")) {
      normalized = "+62" + normalized.slice(1);
    } else if (/^\d+$/.test(normalized) && normalized.length >= 10 && normalized.length <= 13) {
      // Assume Indonesian mobile without country code
      normalized = "+62" + normalized;
    } else {
      return null; // Invalid format
    }
  }
  // Basic E.164 validation: + followed by 7-15 digits
  if (!/^\+\d{7,15}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/** Format phone for display (E.164 to readable format) */
export function formatPhoneDisplay(phone: string): string {
  if (!phone) return "";
  const normalized = normalizePhoneE164(phone);
  if (!normalized) return phone;
  // Simple formatting: +XX XXXX XXXX
  const digits = normalized.replace(/\D/g, "");
  if (digits.length > 11) {
    return `+${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6, 10)} ${digits.slice(10)}`;
  }
  return `+${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
}

/** Generate WhatsApp wa.me link from E.164 phone number */
export function makeWhatsAppLink(phone: string): string | null {
  const normalized = normalizePhoneE164(phone);
  if (!normalized) return null;
  const digits = normalized.replace(/\D/g, "");
  return `https://wa.me/${digits}`;
}

/** Check for candidate duplication based on phone or email */
export function findDuplicateCandidates(
  candidates: Candidate[],
  phone: string,
  email?: string
): Candidate[] {
  const normalizedPhone = normalizePhoneE164(phone);
  const normalizedEmail = email?.trim().toLowerCase();
  
  return candidates.filter((c) => {
    if (normalizedPhone && normalizePhoneE164(c.phone) === normalizedPhone) return true;
    if (normalizedEmail && c.email?.toLowerCase() === normalizedEmail) return true;
    return false;
  });
}

// ============================================================
// Chunk 5 — Slots, Booking, Calendar Rules (PRD §18)
// ============================================================

import type { PhaseCode } from "../types";

/** Parse time string (HH:mm) to milliseconds from midnight */
export function parseTimeToMs(timeStr: string): number {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return (hours * 60 + minutes) * 60 * 1000;
}

/** Format milliseconds to HH:mm time string */
export function formatTimeFromMs(ms: number): string {
  const totalMinutes = Math.floor(ms / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

/** Simple time formatter for display */
export function formatTime(timeStr: string): string {
  return timeStr;
}

/** Generate Google Meet code (simulated) */
export function generateMeetCode(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let code = "";
  for (let i = 0; i < 3; i++) {
    if (i > 0) code += "-";
    for (let j = 0; j < 4; j++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  }
  return code;
}

/** Get display name for phase code */
export function getPhaseDisplayName(phaseCode: PhaseCode): string {
  const phaseNames: Record<PhaseCode, string> = {
    SCREENING: "Screening",
    SCREENING_INTERVIEW: "Screening Interview",
    PSIKOTEST: "Psychometric Test",
    TECHNICAL_SKILL_ASSESSMENT: "Technical Assessment",
    ADDITIONAL_ASSESSMENT: "Additional Assessment",
    ADDITIONAL_INTERVIEW: "Additional Interview",
    REFERENCE_CHECK: "Reference Check",
    BACKGROUND_CHECK: "Background Check",
    MCU_MEDICAL: "Medical Check-up",
    USER_INTERVIEW: "User Interview",
    OFFER: "Offer",
    PLACED: "Placed",
    ONBOARDING: "Onboarding"
  };
  return phaseNames[phaseCode] || phaseCode;
}

// ============================================================
// Chunk 4 — Dashboard, Kanban & Productivity Metrics (PRD §15.3)
// ============================================================

import type { Application, Position, Company, InterviewSlot } from "../types";

export interface TimeToFillMetric {
  averageDays: number;
  count: number;
  byRequisition?: Record<string, { averageDays: number; count: number }>;
}

export interface StageConversionMetric {
  conversionRates: Record<string, number>; // phase -> % advancing
  phaseCounts: Record<string, number>; // phase -> candidate count
  dropOffs: Array<{ phase: string; dropOffRate: number; count: number }>;
}

export interface SourceEffectivenessMetric {
  sources: Array<{
    channel: string;
    applicationsCount: number;
    interviewedCount: number;
    hiredCount: number;
    hireRate: number; // percentage
  }>;
}

export interface PipelineHealthMetric {
  index: number; // 0-100
  trend: "up" | "down" | "stable";
  factors: {
    agingScore: number;
    stallScore: number;
    slotCoverageScore: number;
    noResponseScore: number;
  };
}

export interface TimeInStageMetric {
  stageAverages: Record<string, number>; // phaseCode -> mean days
}

export interface SlotGapAlert {
  requisitionId: string;
  hasGap: boolean;
  message: string;
  action?: { navigateTo: string; label: string };
}

export interface MetricsSummary {
  timeToFill: TimeToFillMetric;
  stageConversion: StageConversionMetric;
  sourceEffectiveness: SourceEffectivenessMetric;
  pipelineHealth: PipelineHealthMetric;
  timeInStage: TimeInStageMetric;
  slotGapAlerts: SlotGapAlert[];
  cachedAt: number;
}

/**
 * Calculate Time-to-Fill metric (PRD §15.3)
 * Mean days from ApplicationDate→CLOSED (HIRED/FAILED/WITHDRAWN) per requisition/company
 */
export function calculateTimeToFill(
  applications: Application[],
  ...requisitionIds: string[]
): TimeToFillMetric {
  const dayMs = 24 * 60 * 60 * 1000;
  
  // Filter to specified requisitions (or all if none specified)
  const filtered = requisitionIds.length > 0
    ? applications.filter(app => requisitionIds.includes(app.requisitionId))
    : applications;
  
  // Only closed/filled applications
  const closedApps = filtered.filter(app => 
    app.candidateStatus === "HIRED" || 
    app.candidateStatus === "FAILED" || 
    app.candidateStatus === "WITHDRAWN"
  );
  
  if (closedApps.length === 0) {
    return { averageDays: 0, count: 0, byRequisition: {} };
  }
  
  let totalDays = 0;
  const byReq: Record<string, { totalDays: number; count: number }> = {};
  
  for (const app of closedApps) {
    const days = (app.updatedAt - app.applicationDate) / dayMs;
    totalDays += days;
    
    if (!byReq[app.requisitionId]) {
      byReq[app.requisitionId] = { totalDays: 0, count: 0 };
    }
    byReq[app.requisitionId].totalDays += days;
    byReq[app.requisitionId].count += 1;
  }
  
  const byRequisition: Record<string, { averageDays: number; count: number }> = {};
  for (const [reqId, data] of Object.entries(byReq)) {
    byRequisition[reqId] = {
      averageDays: Math.round(data.totalDays / data.count),
      count: data.count,
    };
  }
  
  return {
    averageDays: Math.round(totalDays / closedApps.length),
    count: closedApps.length,
    byRequisition,
  };
}

/**
 * Calculate Stage Conversion metric (PRD §15.3)
 * % advancing between consecutive phases with drop-off highlighting
 */
export function calculateStageConversion(candidates: import("../types").Candidate[]): StageConversionMetric {
  const PHASE_ORDER: import("../types").PhaseCode[] = [
    "SCREENING", "SCREENING_INTERVIEW", "PSIKOTEST", "TECHNICAL_SKILL_ASSESSMENT",
    "ADDITIONAL_ASSESSMENT", "ADDITIONAL_INTERVIEW", "REFERENCE_CHECK", "BACKGROUND_CHECK",
    "MCU_MEDICAL", "USER_INTERVIEW", "OFFER", "PLACED", "ONBOARDING"
  ];
  
  const phaseCounts: Record<string, number> = {};
  const phaseAdvanced: Record<string, number> = {};
  
  for (const cand of candidates) {
    const phase = cand.currentPhaseCode || "SCREENING";
    phaseCounts[phase] = (phaseCounts[phase] || 0) + 1;
  }
  
  // Calculate advancement: candidates who moved beyond each phase
  for (const cand of candidates) {
    const currentIdx = PHASE_ORDER.indexOf(cand.currentPhaseCode as import("../types").PhaseCode);
    
    // Count as advanced from all previous phases
    for (let i = 0; i < currentIdx; i++) {
      const prevPhase = PHASE_ORDER[i];
      phaseAdvanced[prevPhase] = (phaseAdvanced[prevPhase] || 0) + 1;
    }
  }
  
  const conversionRates: Record<string, number> = {};
  const dropOffs: Array<{ phase: string; dropOffRate: number; count: number }> = [];
  
  for (const phase of PHASE_ORDER) {
    const count = phaseCounts[phase] || 0;
    const advanced = phaseAdvanced[phase] || 0;
    
    if (count > 0) {
      const rate = Math.round((advanced / count) * 100);
      conversionRates[phase] = rate;
      
      const dropOffRate = 100 - rate;
      if (dropOffRate > 0) {
        dropOffs.push({
          phase,
          dropOffRate,
          count: count - advanced,
        });
      }
    }
  }
  
  return { conversionRates, phaseCounts, dropOffs };
}

/**
 * Calculate Source Effectiveness metric (PRD §15.3)
 * Per sourcingChannel: applications → interviewed → hired + hire-rate badge
 */
export function calculateSourceEffectiveness(applications: Application[]): SourceEffectivenessMetric {
  const byChannel: Record<string, { apps: number; interviewed: number; hired: number }> = {};
  
  for (const app of applications) {
    const channel = app.sourcingChannel || "Unknown";
    if (!byChannel[channel]) {
      byChannel[channel] = { apps: 0, interviewed: 0, hired: 0 };
    }
    
    byChannel[channel].apps += 1;
    
    const interviewedPhases: import("../types").PhaseCode[] = [
      "SCREENING_INTERVIEW", "PSIKOTEST", "TECHNICAL_SKILL_ASSESSMENT",
      "ADDITIONAL_ASSESSMENT", "ADDITIONAL_INTERVIEW", "USER_INTERVIEW"
    ];
    if (interviewedPhases.includes(app.currentPhaseCode)) {
      byChannel[channel].interviewed += 1;
    }
    
    if (app.candidateStatus === "HIRED") {
      byChannel[channel].hired += 1;
    }
  }
  
  const sources = Object.entries(byChannel)
    .map(([channel, data]) => ({
      channel,
      applicationsCount: data.apps,
      interviewedCount: data.interviewed,
      hiredCount: data.hired,
      hireRate: data.apps > 0 ? Math.round((data.hired / data.apps) * 100) : 0,
    }))
    .sort((a, b) => b.hireRate - a.hireRate);
  
  return { sources };
}

/**
 * Calculate Pipeline Health Index (PRD §15.3)
 * Composite 0-100 score: aging/stalled candidates, slot coverage ratio, NO_RESPONSE rate
 */
export function calculatePipelineHealthIndex(
  candidates: import("../types").Candidate[],
  slots: InterviewSlot[]
): PipelineHealthMetric {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  
  // Aging score: penalize candidates older than 30 days
  const agingThreshold = 30 * dayMs;
  const agingCandidates = candidates.filter(c => 
    c.status === "ACTIVE" && (now - c.createdAt) > agingThreshold
  );
  const agingScore = Math.max(0, 100 - Math.round((agingCandidates.length / Math.max(1, candidates.length)) * 100));
  
  // Stall score: penalize candidates with no movement in 14+ days
  const stallThreshold = 14 * dayMs;
  const stalledCandidates = candidates.filter(c => 
    c.status === "ACTIVE" && (now - c.updatedAt) > stallThreshold
  );
  const stallScore = Math.max(0, 100 - Math.round((stalledCandidates.length / Math.max(1, candidates.length)) * 100));
  
  // Slot coverage: ratio of OPEN slots to active candidates needing interviews
  const activeNeedingInterview = candidates.filter(c => 
    c.status === "ACTIVE" && 
    c.currentPhaseCode && 
    c.currentPhaseCode !== "SCREENING"
  ).length;
  const openSlots = slots.filter(s => s.assignmentStatus === "OPEN").length;
  const slotCoverageScore = activeNeedingInterview > 0 
    ? Math.min(100, Math.round((openSlots / activeNeedingInterview) * 100))
    : 100;
  
  // No-response score: penalize NO_RESPONSE rate
  const noResponseCount = candidates.filter(c => c.status === "NO_RESPONSE").length;
  const noResponseScore = Math.max(0, 100 - Math.round((noResponseCount / Math.max(1, candidates.length)) * 100));
  
  // Composite index (weighted average)
  const index = Math.round(
    (agingScore * 0.3) + 
    (stallScore * 0.3) + 
    (slotCoverageScore * 0.2) + 
    (noResponseScore * 0.2)
  );
  
  // Trend indicator (simplified - would compare to historical in real impl)
  const trend: "up" | "down" | "stable" = index >= 70 ? "up" : index >= 40 ? "stable" : "down";
  
  return {
    index,
    trend,
    factors: { agingScore, stallScore, slotCoverageScore, noResponseScore },
  };
}

/**
 * Calculate Time-in-Stage averages (PRD §15.3)
 * Mean days candidates spend in each phase
 */
export function calculateTimeInStage(candidates: import("../types").Candidate[]): TimeInStageMetric {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  
  const stageTotals: Record<string, number> = {};
  const stageCounts: Record<string, number> = {};
  
  for (const cand of candidates) {
    const phase = cand.currentPhaseCode || "SCREENING";
    const daysInStage = (now - cand.updatedAt) / dayMs;
    
    stageTotals[phase] = (stageTotals[phase] || 0) + daysInStage;
    stageCounts[phase] = (stageCounts[phase] || 0) + 1;
  }
  
  const stageAverages: Record<string, number> = {};
  for (const [phase, total] of Object.entries(stageTotals)) {
    stageAverages[phase] = Math.round(total / (stageCounts[phase] || 1));
  }
  
  return { stageAverages };
}

/**
 * Get Slot-Gap Alerts (PRD §11.2, §15.3)
 * Identify requisitions with candidates but insufficient OPEN slots
 */
export function getSlotGapAlerts(
  candidates: import("../types").Candidate[],
  slots: InterviewSlot[]
): SlotGapAlert[] {
  const alerts: SlotGapAlert[] = [];
  const reqsWithActiveCandidates = new Set<string>();
  
  // Find requisitions with active candidates at interview phases
  for (const cand of candidates) {
    if (cand.status === "ACTIVE" && cand.positionId && cand.currentPhaseCode !== "SCREENING") {
      reqsWithActiveCandidates.add(cand.positionId);
    }
  }
  
  // Check slot coverage for each requisition
  for (const reqId of reqsWithActiveCandidates) {
    const openSlots = slots.filter(s => 
      s.requisitionId === reqId && s.assignmentStatus === "OPEN"
    ).length;
    
    if (openSlots === 0) {
      alerts.push({
        requisitionId: reqId,
        hasGap: true,
        message: `No open interview slots for requisition ${reqId}`,
        action: { navigateTo: "interviews", label: "Create slots" },
      });
    }
  }
  
  return alerts;
}

/**
 * Aggregate all metrics into cached summary (PRD §15.3)
 * Supports visibility scoping via pre-filtered inputs
 */
export function aggregateMetrics(params: {
  applications: Application[];
  candidates: import("../types").Candidate[];
  positions: Position[];
  companies: Company[];
  slots: InterviewSlot[];
}): MetricsSummary {
  return {
    timeToFill: calculateTimeToFill(params.applications),
    stageConversion: calculateStageConversion(params.candidates),
    sourceEffectiveness: calculateSourceEffectiveness(params.applications),
    pipelineHealth: calculatePipelineHealthIndex(params.candidates, params.slots),
    timeInStage: calculateTimeInStage(params.candidates),
    slotGapAlerts: getSlotGapAlerts(params.candidates, params.slots),
    cachedAt: Date.now(),
  };
}

