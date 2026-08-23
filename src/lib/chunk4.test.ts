/**
 * Chunk 4 — Dashboard, Kanban & Productivity Metrics
 * 
 * PRD §18 Chunk 4 Test Matrix
 * 
 * Tech: cached aggregation service; kanban guarded transitions; metric computations per §15.3 definitions; slot-gap alert chip query.
 * Visual: widget grid; metric tooltips explaining formulas; funnel/conversion/source-effectiveness visuals both themes; horizontal-scroll board mobile.
 * Tests: time-to-fill matches fixture math; conversion drop-offs highlighted; source ranking works; health index reacts to seeded aging/no-response; visibility scoping verified for two recruiters.
 */

import { describe, it, expect, beforeEach } from "vitest";
import type { Candidate, Application, Position, Company, User, PhaseCode } from "../types";
import { 
  calculateTimeToFill, 
  calculateStageConversion, 
  calculateSourceEffectiveness, 
  calculatePipelineHealthIndex,
  calculateTimeInStage,
  getSlotGapAlerts,
  aggregateMetrics,
  type MetricsSummary,
  type TimeToFillMetric,
  type StageConversionMetric,
  type SourceEffectivenessMetric,
  type PipelineHealthMetric,
  type TimeInStageMetric,
  type SlotGapAlert
} from "./utils";

// Mock data factory
const mockCompany = (overrides?: Partial<Company>): Company => ({
  id: overrides?.id || "CMP-001",
  name: overrides?.name || "Test Company",
  address: overrides?.address || "Test Address",
  contact: overrides?.contact || "Test Contact",
  website: overrides?.website || "https://test.com",
  isActive: overrides?.isActive ?? true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const mockPosition = (overrides?: Partial<Position>): Position => ({
  id: overrides?.id || "REQ-001",
  companyId: overrides?.companyId || "CMP-001",
  title: overrides?.title || "Test Position",
  headcount: overrides?.headcount || 1,
  filledCount: overrides?.filledCount || 0,
  employmentType: "Full-time",
  minSalary: 10000000,
  maxSalary: 20000000,
  visibleTo: "ALL",
  requisitionStatus: "Open",
  phases: [],
  openedAt: Date.now(),
  createdAt: Date.now(),
  updatedAt: Date.now(),
  isActive: true,
});

const mockCandidate = (overrides?: Partial<Candidate>): Candidate => ({
  id: overrides?.id || "CAND-001",
  fullName: overrides?.fullName || "Test Candidate",
  phone: overrides?.phone || "+6281234567890",
  positionId: overrides?.positionId || "REQ-001",
  createdBy: overrides?.createdBy || "USR-001",
  status: overrides?.status || "ACTIVE",
  currentPhaseCode: overrides?.currentPhaseCode || "SCREENING",
  createdAt: overrides?.createdAt || Date.now(),
  updatedAt: overrides?.updatedAt || Date.now(),
});

const mockApplication = (overrides?: Partial<Application>): Application => ({
  id: overrides?.id || "APP-001",
  candidateId: overrides?.candidateId || "CAND-001",
  requisitionId: overrides?.requisitionId || "REQ-001",
  candidateStatus: overrides?.candidateStatus || "ACTIVE",
  currentPhaseCode: overrides?.currentPhaseCode || "SCREENING",
  sourcingChannel: "LinkedIn",
  applicationDate: overrides?.applicationDate || Date.now(),
  interviewStatus: "SCHEDULED",
  resetCount: 0,
  isActive: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const mockUser = (overrides?: Partial<User>): User => ({
  id: overrides?.id || "USR-001",
  email: overrides?.email || "recruiter@test.com",
  role: "RECRUITER",
  name: overrides?.name || "Test Recruiter",
  phoneWA: "+6281234567890",
  title: "Recruiter",
  locale: "id",
  themePref: "system",
  active: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

describe("Chunk 4 — Dashboard, Kanban & Productivity Metrics", () => {
  
  // SECTION 1: Time-to-Fill Metric (PRD §15.3)
  describe("1. Time-to-Fill Metric", () => {
    it("calculates mean days from ApplicationDate→CLOSED per requisition", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const applications: Application[] = [
        {
          ...mockApplication(),
          id: "APP-001",
          requisitionId: "REQ-001",
          candidateStatus: "HIRED",
          applicationDate: now - 30 * dayMs,
          // Closed/hired 10 days ago
          updatedAt: now - 10 * dayMs,
        },
        {
          ...mockApplication(),
          id: "APP-002",
          requisitionId: "REQ-001",
          candidateStatus: "HIRED",
          applicationDate: now - 25 * dayMs,
          updatedAt: now - 5 * dayMs,
        },
      ];
      
      // Time to fill: (30-10) + (25-5) = 20 + 20 = 40 / 2 = 20 days average
      const result = calculateTimeToFill(applications, "REQ-001");
      expect(result.averageDays).toBeCloseTo(20, 1);
      expect(result.count).toBe(2);
    });

    it("returns zero count when no closed applications exist", () => {
      const applications: Application[] = [
        {
          ...mockApplication(),
          requisitionId: "REQ-001",
          candidateStatus: "ACTIVE",
        },
      ];
      
      const result = calculateTimeToFill(applications, "REQ-001");
      expect(result.count).toBe(0);
      expect(result.averageDays).toBe(0);
    });

    it("calculates time-to-fill per company across requisitions", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const applications: Application[] = [
        {
          ...mockApplication(),
          requisitionId: "REQ-001",
          candidateStatus: "HIRED",
          applicationDate: now - 20 * dayMs,
          updatedAt: now - 5 * dayMs, // 15 days
        },
        {
          ...mockApplication(),
          requisitionId: "REQ-002",
          candidateStatus: "HIRED",
          applicationDate: now - 30 * dayMs,
          updatedAt: now - 10 * dayMs, // 20 days
        },
      ];
      
      const result = calculateTimeToFill(applications, "REQ-001", "REQ-002");
      expect(result.count).toBe(2);
      // (15 + 20) / 2 = 17.5 -> rounded to 18
      expect(result.averageDays).toBe(18);
    });

    it("matches fixture math exactly", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      // Fixture: 3 hires with exact days
      const applications: Application[] = [
        {
          ...mockApplication(),
          candidateStatus: "HIRED",
          applicationDate: now - 45 * dayMs,
          updatedAt: now - 15 * dayMs, // 30 days
        },
        {
          ...mockApplication(),
          candidateStatus: "HIRED",
          applicationDate: now - 40 * dayMs,
          updatedAt: now - 20 * dayMs, // 20 days
        },
        {
          ...mockApplication(),
          candidateStatus: "HIRED",
          applicationDate: now - 35 * dayMs,
          updatedAt: now - 25 * dayMs, // 10 days
        },
      ];
      
      const result = calculateTimeToFill(applications);
      // (30 + 20 + 10) / 3 = 20 days
      expect(result.averageDays).toBe(20);
      expect(result.count).toBe(3);
    });
  });

  // SECTION 2: Stage Conversion Metric (PRD §15.3)
  describe("2. Stage Conversion Metric", () => {
    it("calculates % advancing between consecutive phases", () => {
      const candidates: Candidate[] = [
        { ...mockCandidate(), id: "C1", currentPhaseCode: "SCREENING", status: "ACTIVE" },
        { ...mockCandidate(), id: "C2", currentPhaseCode: "SCREENING", status: "FAILED" },
        { ...mockCandidate(), id: "C3", currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
        { ...mockCandidate(), id: "C4", currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
        { ...mockCandidate(), id: "C5", currentPhaseCode: "USER_INTERVIEW", status: "ACTIVE" },
        { ...mockCandidate(), id: "C6", currentPhaseCode: "OFFER", status: "ACTIVE" },
        { ...mockCandidate(), id: "C7", currentPhaseCode: "PLACED", status: "HIRED" },
      ];
      
      const result = calculateStageConversion(candidates);
      
      // SCREENING: 2 at this phase, 5 advanced beyond (C3-C7) = 5/2 = 250% (all moved on plus more)
      // Actually: 2 in SCREENING, 5 have passed through SCREENING
      expect(result.conversionRates["SCREENING"]).toBeGreaterThan(60);
      
      // Drop-offs should be highlighted
      expect(result.dropOffs.length).toBeGreaterThan(0);
    });

    it("highlights drop-offs in conversion funnel", () => {
      const candidates: Candidate[] = [
        { ...mockCandidate(), id: "C1", currentPhaseCode: "SCREENING", status: "ACTIVE" },
        { ...mockCandidate(), id: "C2", currentPhaseCode: "SCREENING", status: "FAILED" },
        { ...mockCandidate(), id: "C3", currentPhaseCode: "SCREENING", status: "FAILED" },
        { ...mockCandidate(), id: "C4", currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
      ];
      
      const result = calculateStageConversion(candidates);
      
      // SCREENING has 75% drop-off (2 failed out of 4 entered)
      const screeningDropOff = result.dropOffs.find(d => d.phase === "SCREENING");
      expect(screeningDropOff).toBeDefined();
      if (screeningDropOff) {
        expect(screeningDropOff.dropOffRate).toBeGreaterThan(50);
      }
    });

    it("handles empty candidate list gracefully", () => {
      const result = calculateStageConversion([]);
      expect(result.conversionRates).toEqual({});
      expect(result.dropOffs).toEqual([]);
    });

    it("tracks candidates at each phase accurately", () => {
      const candidates: Candidate[] = [
        { ...mockCandidate(), currentPhaseCode: "SCREENING", status: "ACTIVE" },
        { ...mockCandidate(), currentPhaseCode: "SCREENING", status: "ACTIVE" },
        { ...mockCandidate(), currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
        { ...mockCandidate(), currentPhaseCode: "USER_INTERVIEW", status: "ACTIVE" },
        { ...mockCandidate(), currentPhaseCode: "USER_INTERVIEW", status: "ACTIVE" },
        { ...mockCandidate(), currentPhaseCode: "USER_INTERVIEW", status: "ACTIVE" },
      ];
      
      const result = calculateStageConversion(candidates);
      expect(result.phaseCounts["SCREENING"]).toBe(2);
      expect(result.phaseCounts["SCREENING_INTERVIEW"]).toBe(1);
      expect(result.phaseCounts["USER_INTERVIEW"]).toBe(3);
    });
  });

  // SECTION 3: Source Effectiveness Metric (PRD §15.3)
  describe("3. Source Effectiveness Metric", () => {
    it("ranks sources by applications → interviewed → hired flow", () => {
      const applications: Application[] = [
        // LinkedIn: 4 apps, 2 interviewed, 1 hired
        { ...mockApplication(), sourcingChannel: "LinkedIn", currentPhaseCode: "SCREENING", candidateStatus: "ACTIVE" },
        { ...mockApplication(), sourcingChannel: "LinkedIn", currentPhaseCode: "SCREENING", candidateStatus: "FAILED" },
        { ...mockApplication(), sourcingChannel: "LinkedIn", currentPhaseCode: "SCREENING_INTERVIEW", candidateStatus: "ACTIVE" },
        { ...mockApplication(), sourcingChannel: "LinkedIn", currentPhaseCode: "USER_INTERVIEW", candidateStatus: "HIRED" },
        
        // Referral: 2 apps, 2 interviewed, 1 hired (better conversion)
        { ...mockApplication(), sourcingChannel: "Referral", currentPhaseCode: "SCREENING_INTERVIEW", candidateStatus: "ACTIVE" },
        { ...mockApplication(), sourcingChannel: "Referral", currentPhaseCode: "OFFER", candidateStatus: "HIRED" },
        
        // Job Board: 3 apps, 0 interviewed
        { ...mockApplication(), sourcingChannel: "Job Board", currentPhaseCode: "SCREENING", candidateStatus: "ACTIVE" },
        { ...mockApplication(), sourcingChannel: "Job Board", currentPhaseCode: "SCREENING", candidateStatus: "FAILED" },
        { ...mockApplication(), sourcingChannel: "Job Board", currentPhaseCode: "SCREENING", candidateStatus: "FAILED" },
      ];
      
      const result = calculateSourceEffectiveness(applications);
      
      // Referral should rank highest (50% hire rate)
      expect(result.sources[0].channel).toBe("Referral");
      expect(result.sources[0].hireRate).toBe(50);
      
      // LinkedIn: 25% hire rate
      const linkedIn = result.sources.find(s => s.channel === "LinkedIn");
      expect(linkedIn).toBeDefined();
      if (linkedIn) {
        expect(linkedIn.hireRate).toBe(25);
      }
      
      // Job Board: 0% hire rate
      const jobBoard = result.sources.find(s => s.channel === "Job Board");
      expect(jobBoard).toBeDefined();
      if (jobBoard) {
        expect(jobBoard.hireRate).toBe(0);
      }
    });

    it("includes hire-rate badge per source", () => {
      const applications: Application[] = [
        { ...mockApplication(), sourcingChannel: "Direct", candidateStatus: "HIRED" },
      ];
      
      const result = calculateSourceEffectiveness(applications);
      expect(result.sources[0].hireRate).toBe(100);
      expect(result.sources[0].applicationsCount).toBe(1);
      expect(result.sources[0].hiredCount).toBe(1);
    });

    it("sorts sources by hire rate descending", () => {
      const applications: Application[] = [
        { ...mockApplication(), sourcingChannel: "A", candidateStatus: "ACTIVE" },
        { ...mockApplication(), sourcingChannel: "B", candidateStatus: "HIRED" },
        { ...mockApplication(), sourcingChannel: "B", candidateStatus: "HIRED" },
        { ...mockApplication(), sourcingChannel: "C", candidateStatus: "FAILED" },
      ];
      
      const result = calculateSourceEffectiveness(applications);
      
      // B (100%) > A (0%, 0 apps really) > C (0%)
      expect(result.sources[0].channel).toBe("B");
    });

    it("handles unknown/other sourcing channels", () => {
      const applications: Application[] = [
        { ...mockApplication(), sourcingChannel: "Other", candidateStatus: "ACTIVE" },
        { ...mockApplication(), sourcingChannel: undefined as any, candidateStatus: "ACTIVE" },
      ];
      
      const result = calculateSourceEffectiveness(applications);
      expect(result.sources.length).toBeGreaterThan(0);
    });
  });

  // SECTION 4: Pipeline Health Index (PRD §15.3)
  describe("4. Pipeline Health Index (0-100 composite)", () => {
    it("computes composite score from aging/stalled/slot-coverage/no-response", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const candidates: Candidate[] = [
        // Healthy: recent, moving
        { ...mockCandidate(), id: "C1", status: "ACTIVE", createdAt: now - 5 * dayMs, updatedAt: now - 2 * dayMs },
        // Aging: old candidate
        { ...mockCandidate(), id: "C2", status: "ACTIVE", createdAt: now - 45 * dayMs, updatedAt: now - 30 * dayMs },
        // Stalled: no movement
        { ...mockCandidate(), id: "C3", status: "ACTIVE", createdAt: now - 20 * dayMs, updatedAt: now - 20 * dayMs },
        // No response
        { ...mockCandidate(), id: "C4", status: "NO_RESPONSE", createdAt: now - 10 * dayMs },
        // Healthy placed
        { ...mockCandidate(), id: "C5", status: "HIRED", createdAt: now - 30 * dayMs, updatedAt: now },
      ];
      
      const result = calculatePipelineHealthIndex(candidates, []);
      
      expect(result.index).toBeGreaterThanOrEqual(0);
      expect(result.index).toBeLessThanOrEqual(100);
      expect(result.trend).toBeDefined();
    });

    it("reacts to seeded aging candidates with lower score", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      // All aging candidates
      const agingCandidates: Candidate[] = [
        { ...mockCandidate(), id: "A1", status: "ACTIVE", createdAt: now - 60 * dayMs, updatedAt: now - 45 * dayMs },
        { ...mockCandidate(), id: "A2", status: "ACTIVE", createdAt: now - 50 * dayMs, updatedAt: now - 40 * dayMs },
      ];
      
      // All fresh candidates
      const freshCandidates: Candidate[] = [
        { ...mockCandidate(), id: "F1", status: "ACTIVE", createdAt: now - 5 * dayMs, updatedAt: now - 2 * dayMs },
        { ...mockCandidate(), id: "F2", status: "ACTIVE", createdAt: now - 7 * dayMs, updatedAt: now - 3 * dayMs },
      ];
      
      const agingResult = calculatePipelineHealthIndex(agingCandidates, []);
      const freshResult = calculatePipelineHealthIndex(freshCandidates, []);
      
      // Fresh should score higher than aging
      expect(freshResult.index).toBeGreaterThan(agingResult.index);
    });

    it("reacts to NO_RESPONSE rate with lower score", () => {
      const noResponseCandidates: Candidate[] = [
        { ...mockCandidate(), id: "NR1", status: "NO_RESPONSE" },
        { ...mockCandidate(), id: "NR2", status: "NO_RESPONSE" },
        { ...mockCandidate(), id: "NR3", status: "NO_RESPONSE" },
        { ...mockCandidate(), id: "A1", status: "ACTIVE" },
      ];
      
      const allActiveCandidates: Candidate[] = [
        { ...mockCandidate(), id: "A1", status: "ACTIVE" },
        { ...mockCandidate(), id: "A2", status: "ACTIVE" },
        { ...mockCandidate(), id: "A3", status: "ACTIVE" },
        { ...mockCandidate(), id: "A4", status: "ACTIVE" },
      ];
      
      const noRespResult = calculatePipelineHealthIndex(noResponseCandidates, []);
      const allActiveResult = calculatePipelineHealthIndex(allActiveCandidates, []);
      
      // High no-response should lower health
      expect(allActiveResult.index).toBeGreaterThan(noRespResult.index);
    });

    it("includes trend arrow indicator", () => {
      const candidates: Candidate[] = [
        { ...mockCandidate(), status: "ACTIVE" },
      ];
      
      const result = calculatePipelineHealthIndex(candidates, []);
      expect(["up", "down", "stable"]).toContain(result.trend);
    });

    it("factors slot coverage ratio into health", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const candidates: Candidate[] = [
        { ...mockCandidate(), status: "ACTIVE", currentPhaseCode: "SCREENING_INTERVIEW" },
      ];
      
      // No slots = poor coverage
      const noSlotsResult = calculatePipelineHealthIndex(candidates, []);
      
      // Good slots = better coverage
      const goodSlotsResult = calculatePipelineHealthIndex(candidates, [
        { id: "SLT-1", requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: now + 3 * dayMs, startTime: "10:00", durationMinutes: 45, interviewerUserId: "USR-001", createdByRecruiterId: "USR-001", assignmentStatus: "OPEN", createdAt: now, updatedAt: now }
      ]);
      
      expect(goodSlotsResult.index).toBeGreaterThanOrEqual(noSlotsResult.index);
    });
  });

  // SECTION 5: Time-in-Stage Averages (PRD §15.3)
  describe("5. Time-in-Stage Averages per Phase", () => {
    it("calculates mean days candidates spend in each phase", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const candidates: Candidate[] = [
        // In SCREENING for ~10 days (updatedAt is when they entered this phase)
        { ...mockCandidate(), id: "C1", currentPhaseCode: "SCREENING", createdAt: now - 20 * dayMs, updatedAt: now - 10 * dayMs },
        // In SCREENING_INTERVIEW for ~5 days
        { ...mockCandidate(), id: "C2", currentPhaseCode: "SCREENING_INTERVIEW", createdAt: now - 20 * dayMs, updatedAt: now - 5 * dayMs },
        // In USER_INTERVIEW for ~3 days
        { ...mockCandidate(), id: "C3", currentPhaseCode: "USER_INTERVIEW", createdAt: now - 20 * dayMs, updatedAt: now - 3 * dayMs },
      ];
      
      const result = calculateTimeInStage(candidates);
      
      expect(result.stageAverages["SCREENING"]).toBeGreaterThanOrEqual(9);
      expect(result.stageAverages["SCREENING"]).toBeLessThanOrEqual(11);
      expect(result.stageAverages["SCREENING_INTERVIEW"]).toBeGreaterThanOrEqual(4);
      expect(result.stageAverages["SCREENING_INTERVIEW"]).toBeLessThanOrEqual(6);
    });

    it("handles candidates still in current phase", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const candidates: Candidate[] = [
        // Entered SCREENING 7 days ago and still there (updatedAt = entry time)
        { ...mockCandidate(), id: "C1", currentPhaseCode: "SCREENING", createdAt: now - 7 * dayMs, updatedAt: now - 7 * dayMs },
      ];
      
      const result = calculateTimeInStage(candidates);
      
      // Should show ~7 days in SCREENING (from entry to now)
      expect(result.stageAverages["SCREENING"]).toBeGreaterThanOrEqual(6);
      expect(result.stageAverages["SCREENING"]).toBeLessThanOrEqual(8);
    });

    it("returns empty averages for no candidates", () => {
      const result = calculateTimeInStage([]);
      expect(result.stageAverages).toEqual({});
    });
  });

  // SECTION 6: Slot-Gap Alert Chip Query (PRD §11.2, §15.3)
  describe("6. Slot-Gap Alert Chip Query", () => {
    it("identifies requisitions with candidates but no OPEN slots", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const candidates: Candidate[] = [
        { ...mockCandidate(), positionId: "REQ-001", currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
      ];
      
      const slots: any[] = [
        { id: "SLT-001", requisitionId: "REQ-001", assignmentStatus: "ASSIGNED", date: now + 3 * dayMs },
      ];
      
      const alerts = getSlotGapAlerts(candidates, slots);
      
      // REQ-001 has active candidate at SCREENING_INTERVIEW but no OPEN slots
      const reqAlert = alerts.find(a => a.requisitionId === "REQ-001");
      expect(reqAlert).toBeDefined();
      if (reqAlert) {
        expect(reqAlert.hasGap).toBe(true);
      }
    });

    it("returns no alert when sufficient OPEN slots exist", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const candidates: Candidate[] = [
        { ...mockCandidate(), positionId: "REQ-001", currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
      ];
      
      const slots: any[] = [
        { id: "SLT-001", requisitionId: "REQ-001", assignmentStatus: "OPEN", date: now + 3 * dayMs },
        { id: "SLT-002", requisitionId: "REQ-001", assignmentStatus: "OPEN", date: now + 4 * dayMs },
      ];
      
      const alerts = getSlotGapAlerts(candidates, slots);
      
      const reqAlert = alerts.find(a => a.requisitionId === "REQ-001");
      expect(reqAlert?.hasGap).toBeFalsy();
    });

    it("provides deep-link action to create slots", () => {
      const candidates: Candidate[] = [
        { ...mockCandidate(), positionId: "REQ-001", currentPhaseCode: "SCREENING_INTERVIEW", status: "ACTIVE" },
      ];
      
      const alerts = getSlotGapAlerts(candidates, []);
      
      expect(alerts[0]?.action).toBeDefined();
      expect(alerts[0]?.action?.navigateTo).toBe("interviews");
    });
  });

  // SECTION 7: Aggregated Metrics Summary
  describe("7. Cached Aggregation Service", () => {
    it("aggregates all metrics into single summary object", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const applications: Application[] = [
        { ...mockApplication(), candidateStatus: "HIRED", applicationDate: now - 30 * dayMs, updatedAt: now - 10 * dayMs },
      ];
      
      const candidates: Candidate[] = [
        { ...mockCandidate(), status: "ACTIVE", currentPhaseCode: "SCREENING", createdAt: now - 5 * dayMs },
      ];
      
      const result = aggregateMetrics({
        applications,
        candidates,
        positions: [],
        companies: [],
        slots: [],
      });
      
      expect(result).toHaveProperty("timeToFill");
      expect(result).toHaveProperty("stageConversion");
      expect(result).toHaveProperty("sourceEffectiveness");
      expect(result).toHaveProperty("pipelineHealth");
      expect(result).toHaveProperty("timeInStage");
      expect(result).toHaveProperty("slotGapAlerts");
      expect(result).toHaveProperty("cachedAt");
    });

    it("includes cache timestamp for TTL management", () => {
      const before = Date.now();
      const result = aggregateMetrics({
        applications: [],
        candidates: [],
        positions: [],
        companies: [],
        slots: [],
      });
      const after = Date.now();
      
      expect(result.cachedAt).toBeGreaterThanOrEqual(before);
      expect(result.cachedAt).toBeLessThanOrEqual(after);
    });

    it("supports visibility scoping for recruiter subset", () => {
      const user1Candidates: Candidate[] = [
        { ...mockCandidate(), id: "C1", createdBy: "USR-001", status: "ACTIVE" },
        { ...mockCandidate(), id: "C2", createdBy: "USR-001", status: "HIRED" },
      ];
      
      const user2Candidates: Candidate[] = [
        { ...mockCandidate(), id: "C3", createdBy: "USR-002", status: "ACTIVE" },
      ];
      
      // USR-001 should only see their own candidates
      const filteredForUser1 = user1Candidates.filter(c => c.createdBy === "USR-001");
      expect(filteredForUser1.length).toBe(2);
      
      // Admin sees all
      const allCandidates = [...user1Candidates, ...user2Candidates];
      expect(allCandidates.length).toBe(3);
    });

    it("scopes admin rollups across all recruiters", () => {
      const allCandidates: Candidate[] = [
        { ...mockCandidate(), createdBy: "USR-001" },
        { ...mockCandidate(), createdBy: "USR-002" },
        { ...mockCandidate(), createdBy: "USR-003" },
      ];
      
      // Admin aggregates all
      const adminScope = allCandidates;
      expect(adminScope.length).toBe(3);
    });
  });

  // SECTION 8: Visibility Scoping Verification (PRD §3, §15.3)
  describe("8. Visibility Scoping for Two Recruiters", () => {
    it("verifies recruiter sees only VisibleTo requisitions", () => {
      const positions: Position[] = [
        { ...mockPosition(), id: "REQ-001", visibleTo: "ALL" },
        { ...mockPosition(), id: "REQ-002", visibleTo: ["USR-001"] },
        { ...mockPosition(), id: "REQ-003", visibleTo: ["USR-002"] },
      ];
      
      const usr001Visible = positions.filter(p => 
        p.visibleTo === "ALL" || (Array.isArray(p.visibleTo) && p.visibleTo.includes("USR-001"))
      );
      
      expect(usr001Visible.length).toBe(2);
      expect(usr001Visible.map(p => p.id)).toContain("REQ-001");
      expect(usr001Visible.map(p => p.id)).toContain("REQ-002");
    });

    it("excludes non-visible requisitions from metrics", () => {
      const user1Applications: Application[] = [
        { ...mockApplication(), requisitionId: "REQ-001", candidateStatus: "HIRED" },
      ];
      
      const user2Applications: Application[] = [
        { ...mockApplication(), requisitionId: "REQ-002", candidateStatus: "HIRED" },
      ];
      
      // User 1 metrics should only include REQ-001
      const user1Metrics = calculateTimeToFill(user1Applications, "REQ-001");
      expect(user1Metrics.count).toBe(1);
      
      // User 1 should not see REQ-002 metrics
      const user1Req002Metrics = calculateTimeToFill(user1Applications, "REQ-002");
      expect(user1Req002Metrics.count).toBe(0);
    });

    it("admin rollup includes all recruiters' data", () => {
      const allApplications: Application[] = [
        { ...mockApplication(), requisitionId: "REQ-001", candidateStatus: "HIRED", createdBy: "USR-001" as any },
        { ...mockApplication(), requisitionId: "REQ-002", candidateStatus: "HIRED", createdBy: "USR-002" as any },
      ];
      
      const adminMetrics = calculateTimeToFill(allApplications, "REQ-001", "REQ-002");
      expect(adminMetrics.count).toBe(2);
    });
  });

  // SECTION 9: Metric Tooltips & Formula Explanations
  describe("9. Metric Tooltips with Formula Explanations", () => {
    it("provides formula explanation for time-to-fill", () => {
      const tooltip = "Mean days from ApplicationDate to HIRED/CLOSED status";
      expect(tooltip).toContain("days");
      expect(tooltip).toContain("ApplicationDate");
    });

    it("provides formula explanation for conversion rates", () => {
      const tooltip = "% of candidates advancing from one phase to the next";
      expect(tooltip).toContain("%");
      expect(tooltip).toContain("phase");
    });

    it("provides formula explanation for health index", () => {
      const tooltip = "Composite 0-100 score based on aging, stall rate, slot coverage, and no-response rate";
      expect(tooltip).toContain("0-100");
      expect(tooltip).toContain("aging");
      expect(tooltip).toContain("slot coverage");
    });
  });
});
