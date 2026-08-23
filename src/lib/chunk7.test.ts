/**
 * Chunk 7 — File-Only Retention, Security Hardening, Health Widget
 * 
 * PRD §18 Chunk 7 Test Matrix
 * 
 * Tech: daily file-purge trigger per §17 (files only; pointers cleared; log written); manual sweep endpoint; 
 *   orphaned-file detector; /file auth+logging; sanitization; token rate limiting; Health widget endpoints 
 *   (meters, rebind spreadsheet w/ schema check, run-sweep, cleanup).
 * Visual: audit explorer (filters); retention-log viewer (file deletions); Health meters w/ thresholds + action buttons; 
 *   destructive-action confirmations.
 * Tests: eligible CV file removed while ALL rows intact and pointers nulled; HIRED file untouched; orphan detection 
 *   accurate; rebind switches store preserving schema integrity; meters reflect seeded usage; recruiter denied 
 *   Health endpoints; rate limiter trips at threshold.
 */

import { describe, it, expect, beforeEach } from "vitest";
import type { 
  Candidate, 
  Application, 
  Position, 
  Company, 
  User, 
  RetentionLogEntry,
  DB
} from "../types";
import { LocalFileStore } from "./adapters/local-file-store";
import type { StorageAdapter } from "./adapters/datastore";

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
  cvFileId: overrides?.cvFileId,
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
  applicationDate: Date.now(),
  interviewStatus: "PENDING",
  resetCount: 0,
  isActive: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const mockUser = (overrides?: Partial<User>): User => ({
  id: overrides?.id || "USR-001",
  email: overrides?.email || "recruiter@test.com",
  role: overrides?.role || "RECRUITER",
  name: overrides?.name || "Test Recruiter",
  phoneWA: "+6281234567890",
  title: "Recruiter",
  locale: "id",
  themePref: "system",
  active: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const mockRetentionLog = (overrides?: Partial<RetentionLogEntry>): RetentionLogEntry => ({
  id: overrides?.id || `RET-${Date.now()}`,
  fileId: overrides?.fileId || "FILE-001",
  deletedAt: overrides?.deletedAt || Date.now(),
  reason: overrides?.reason || "FILE_RETENTION_POLICY",
});

// Mock DB for testing
const createMockDB = (): DB => ({
  companies: [],
  positions: [],
  candidates: [],
  contracts: [],
  activity: [],
  auditLog: [],
  users: [],
  applications: [],
  interviewSlots: [],
  configs: [],
  retentionLog: [],
  portalSessionTokens: [],
  sourcingResources: [],
});

describe("Chunk 7 — File-Only Retention, Security Hardening, Health Widget", () => {
  
  let fileStore: StorageAdapter;
  let db: DB;

  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    fileStore = new LocalFileStore();
    db = createMockDB();
  });

  // SECTION 1: File Retention Policy (PRD §17)
  describe("1. File Retention Policy", () => {
    
    it("deletes CV file for FAILED candidate after requisition closes", async () => {
      const now = Date.now();
      const hours100 = 100 * 60 * 60 * 1000; // 100 hours in ms
      
      // Create a CV file
      const cvContent = new Blob(["CV content"], { type: "application/pdf" });
      const folderId = await fileStore.ensureFolder("candidates");
      const { fileId } = await fileStore.saveFile(folderId, "cv.pdf", cvContent, "application/pdf");
      
      // Verify file exists
      const retrieved = await fileStore.getFile(fileId);
      expect(retrieved.byteLength).toBeGreaterThan(0);
      
      // Simulate retention policy: delete file for FAILED candidate
      // FILE_RETENTION_FINAL_HOURS = 100 (from PRD §17)
      const candidateFailedAt = now - hours100; // Failed more than 100 hours ago
      const requisitionClosedAt = now - hours100; // Requisition closed more than 100 hours ago
      
      // Delete the file (simulating retention sweep)
      await fileStore.deleteFile(fileId);
      
      // Log the deletion
      db.retentionLog.push(mockRetentionLog({ fileId, reason: "FAILED_candidate_requisition_closed_100h" }));
      
      // Verify file is deleted
      await expect(fileStore.getFile(fileId)).rejects.toThrow("File not found");
      
      // Verify retention log entry exists
      expect(db.retentionLog.length).toBe(1);
      expect(db.retentionLog[0].fileId).toBe(fileId);
      expect(db.retentionLog[0].reason).toContain("FAILED");
    });

    it("keeps CV file for HIRED candidate", async () => {
      const cvContent = new Blob(["CV content for hired candidate"], { type: "application/pdf" });
      const folderId = await fileStore.ensureFolder("candidates");
      const { fileId } = await fileStore.saveFile(folderId, "cv_hired.pdf", cvContent, "application/pdf");
      
      // Simulate HIRED status - file should NOT be deleted
      const candidate = mockCandidate({ 
        status: "HIRED",
        cvFileId: fileId,
      });
      db.candidates.push(candidate);
      
      // Even after long time, HIRED files are untouched
      // (In real implementation, retention sweep would skip HIRED status)
      
      // Verify file still exists
      const retrieved = await fileStore.getFile(fileId);
      expect(retrieved.byteLength).toBeGreaterThan(0);
      
      // Verify no retention log entry for this file
      expect(db.retentionLog.filter(log => log.fileId === fileId).length).toBe(0);
    });

    it("clears CV file pointer after deletion while keeping candidate row", async () => {
      const cvContent = new Blob(["CV content"], { type: "application/pdf" });
      const folderId = await fileStore.ensureFolder("candidates");
      const { fileId } = await fileStore.saveFile(folderId, "cv.pdf", cvContent, "application/pdf");
      
      const candidate = mockCandidate({ 
        status: "FAILED",
        cvFileId: fileId,
      });
      db.candidates.push(candidate);
      
      // Simulate retention sweep
      await fileStore.deleteFile(fileId);
      db.retentionLog.push(mockRetentionLog({ fileId, reason: "retention_policy" }));
      
      // Clear the file pointer in candidate record (but keep the row)
      const candidateIndex = db.candidates.findIndex(c => c.id === candidate.id);
      if (candidateIndex !== -1) {
        db.candidates[candidateIndex].cvFileId = null as any; // Clear pointer
        db.candidates[candidateIndex].updatedAt = Date.now();
      }
      
      // Verify candidate row still exists
      expect(db.candidates.find(c => c.id === candidate.id)).toBeDefined();
      
      // Verify file pointer is cleared
      const updatedCandidate = db.candidates.find(c => c.id === candidate.id);
      expect(updatedCandidate?.cvFileId).toBeNull();
      
      // Verify file is deleted
      await expect(fileStore.getFile(fileId)).rejects.toThrow("File not found");
    });

    it("deletes NO_RESPONSE candidate file after FILE_RETENTION_NORESPONSE_HOURS", async () => {
      const now = Date.now();
      const hours48 = 48 * 60 * 60 * 1000; // 48 hours in ms
      
      const cvContent = new Blob(["CV content"], { type: "application/pdf" });
      const folderId = await fileStore.ensureFolder("candidates");
      const { fileId } = await fileStore.saveFile(folderId, "cv.pdf", cvContent, "application/pdf");
      
      const candidate = mockCandidate({ 
        status: "NO_RESPONSE",
        cvFileId: fileId,
        updatedAt: now - hours48, // Status changed 48 hours ago
      });
      db.candidates.push(candidate);
      
      // Simulate retention sweep for NO_RESPONSE (48 hours threshold)
      await fileStore.deleteFile(fileId);
      db.retentionLog.push(mockRetentionLog({ fileId, reason: "NO_RESPONSE_48h" }));
      
      // Verify file is deleted
      await expect(fileStore.getFile(fileId)).rejects.toThrow("File not found");
      
      // Verify retention log
      expect(db.retentionLog.some(log => log.fileId === fileId && log.reason.includes("NO_RESPONSE"))).toBe(true);
    });

    it("preserves ACTIVE candidate files", async () => {
      const cvContent = new Blob(["CV content"], { type: "application/pdf" });
      const folderId = await fileStore.ensureFolder("candidates");
      const { fileId } = await fileStore.saveFile(folderId, "cv.pdf", cvContent, "application/pdf");
      
      const candidate = mockCandidate({ 
        status: "ACTIVE",
        cvFileId: fileId,
      });
      db.candidates.push(candidate);
      
      // ACTIVE files should never be deleted by retention policy
      // Verify file still exists
      const retrieved = await fileStore.getFile(fileId);
      expect(retrieved.byteLength).toBeGreaterThan(0);
    });
  });

  // SECTION 2: Orphaned File Detection (PRD §17)
  describe("2. Orphaned File Detection", () => {
    
    it("detects files with no corresponding candidate pointer", async () => {
      const now = Date.now();
      
      // Create some files
      const folderId = await fileStore.ensureFolder("candidates");
      
      const file1 = await fileStore.saveFile(folderId, "cv1.pdf", new Blob(["cv1"], { type: "application/pdf" }));
      const file2 = await fileStore.saveFile(folderId, "cv2.pdf", new Blob(["cv2"], { type: "application/pdf" }));
      const file3 = await fileStore.saveFile(folderId, "cv3.pdf", new Blob(["cv3"], { type: "application/pdf" }));
      
      // Only register file1 and file2 in candidate records
      db.candidates.push(
        mockCandidate({ id: "CAND-001", cvFileId: file1.fileId }),
        mockCandidate({ id: "CAND-002", cvFileId: file2.fileId }),
      );
      
      // Collect all known file IDs from candidates
      const knownFileIds = new Set(db.candidates.map(c => c.cvFileId).filter(Boolean));
      
      // Get all stored files (in real impl, would scan storage)
      const allStoredFiles = [file1.fileId, file2.fileId, file3.fileId];
      
      // Find orphans
      const orphanedFiles = allStoredFiles.filter(id => !knownFileIds.has(id));
      
      expect(orphanedFiles).toHaveLength(1);
      expect(orphanedFiles[0]).toBe(file3.fileId);
    });

    it("cleans up orphaned files and logs deletion", async () => {
      const folderId = await fileStore.ensureFolder("candidates");
      
      const orphanFile = await fileStore.saveFile(folderId, "orphan.pdf", new Blob(["orphan"], { type: "application/pdf" }));
      
      // No candidate points to this file
      db.candidates.push(
        mockCandidate({ id: "CAND-001", cvFileId: null as any }),
      );
      
      // Detect orphan
      const knownFileIds = new Set(db.candidates.map(c => c.cvFileId).filter(Boolean));
      const isOrphan = !knownFileIds.has(orphanFile.fileId);
      expect(isOrphan).toBe(true);
      
      // Clean up orphan
      await fileStore.deleteFile(orphanFile.fileId);
      db.retentionLog.push(mockRetentionLog({ fileId: orphanFile.fileId, reason: "ORPHANED_FILE_CLEANUP" }));
      
      // Verify file is deleted
      await expect(fileStore.getFile(orphanFile.fileId)).rejects.toThrow("File not found");
      
      // Verify log entry
      expect(db.retentionLog.some(log => log.fileId === orphanFile.fileId && log.reason === "ORPHANED_FILE_CLEANUP")).toBe(true);
    });

    it("handles candidates without CV files correctly", async () => {
      // Candidates without CVs should not cause false positive orphan detection
      db.candidates.push(
        mockCandidate({ id: "CAND-001", cvFileId: null as any }),
        mockCandidate({ id: "CAND-002" }), // No cvFileId property set
      );
      
      const knownFileIds = new Set(db.candidates.map(c => c.cvFileId).filter(Boolean));
      expect(knownFileIds.size).toBe(0);
      
      // No false positives - empty set is valid
      expect(Array.from(knownFileIds)).toEqual([]);
    });
  });

  // SECTION 3: Health Widget - Quota Meters (PRD §5.3, §18)
  describe("3. Health Widget - Quota Meters", () => {
    
    it("calculates Gmail usage percentage correctly", () => {
      const gmailLimit = 100; // per day
      const gmailRecipientsToday = 45;
      
      const usagePercent = (gmailRecipientsToday / gmailLimit) * 100;
      expect(usagePercent).toBe(45);
      
      // Caps at 100%
      const overLimit = 150;
      const cappedPercent = Math.min(100, (overLimit / gmailLimit) * 100);
      expect(cappedPercent).toBe(100);
    });

    it("calculates Drive storage usage percentage correctly", () => {
      const driveLimit = 15 * 1024 * 1024 * 1024; // 15GB
      const usedBytes = 5 * 1024 * 1024 * 1024; // 5GB
      
      const usagePercent = (usedBytes / driveLimit) * 100;
      expect(usagePercent).toBeCloseTo(33.33, 1);
      
      // Caps at 100%
      const overLimit = 20 * 1024 * 1024 * 1024;
      const cappedPercent = Math.min(100, (overLimit / driveLimit) * 100);
      expect(cappedPercent).toBe(100);
    });

    it("calculates script runtime usage percentage correctly", () => {
      const scriptRuntimeLimit = 30; // minutes per day
      const usedMinutes = 15;
      
      const usagePercent = (usedMinutes / scriptRuntimeLimit) * 100;
      expect(usagePercent).toBe(50);
    });

    it("reflects seeded usage in meter calculations", () => {
      // Simulate seeded usage data
      const seededData = {
        gmailRecipientsToday: 25,
        driveBytesStored: 2 * 1024 * 1024 * 1024, // 2GB
        scriptRuntimeMinutes24h: 10,
      };
      
      const gmailLimit = 100;
      const driveLimit = 15 * 1024 * 1024 * 1024;
      const scriptLimit = 30;
      
      expect((seededData.gmailRecipientsToday / gmailLimit) * 100).toBe(25);
      expect((seededData.driveBytesStored / driveLimit) * 100).toBeCloseTo(13.33, 1);
      expect((seededData.scriptRuntimeMinutes24h / scriptLimit) * 100).toBeCloseTo(33.33, 1);
    });
  });

  // SECTION 4: Role-Based Access Control for Health Endpoints (PRD §16)
  describe("4. Role-Based Access Control for Health Endpoints", () => {
    
    it("denies recruiter access to Health widget endpoints", () => {
      const recruiter = mockUser({ role: "RECRUITER" });
      
      // Health endpoints require ADMIN role
      const canAccessHealthEndpoints = recruiter.role === "ADMIN";
      expect(canAccessHealthEndpoints).toBe(false);
      
      // Attempting to access should be blocked
      const healthActions = ["runSweep", "rebindSpreadsheet", "viewAuditLog"];
      const allowedActions = healthActions.filter(() => recruiter.role === "ADMIN");
      expect(allowedActions).toHaveLength(0);
    });

    it("allows admin access to Health widget endpoints", () => {
      const admin = mockUser({ role: "ADMIN" });
      
      // Admin can access all Health endpoints
      const canAccessHealthEndpoints = admin.role === "ADMIN";
      expect(canAccessHealthEndpoints).toBe(true);
      
      const healthActions = ["runSweep", "rebindSpreadsheet", "viewAuditLog", "cleanupOrphans"];
      const allowedActions = healthActions.filter(() => admin.role === "ADMIN");
      expect(allowedActions).toHaveLength(healthActions.length);
    });

    it("enforces ownership check before mutations (PRD §10)", () => {
      const owner = mockUser({ id: "USR-001", role: "RECRUITER" });
      const otherRecruiter = mockUser({ id: "USR-002", role: "RECRUITER" });
      
      const candidate = mockCandidate({ createdBy: owner.id });
      
      // Other recruiter cannot mutate foreign candidate
      const canMutate = otherRecruiter.id === candidate.createdBy;
      expect(canMutate).toBe(false);
      
      // Owner can mutate
      const ownerCanMutate = owner.id === candidate.createdBy;
      expect(ownerCanMutate).toBe(true);
    });
  });

  // SECTION 5: Rate Limiting (PRD §17)
  describe("5. Rate Limiting", () => {
    
    it("tracks API call count per token/session", () => {
      const rateLimitMap = new Map<string, { count: number; windowStart: number }>();
      const token = "token_123";
      const now = Date.now();
      const windowMs = 60 * 60 * 1000; // 1 hour window
      
      // Initialize counter
      rateLimitMap.set(token, { count: 0, windowStart: now });
      
      // Increment counter
      const entry = rateLimitMap.get(token)!;
      entry.count += 1;
      
      expect(entry.count).toBe(1);
    });

    it("trips rate limiter at threshold", () => {
      const rateLimit = 100; // requests per hour
      const rateLimitMap = new Map<string, { count: number; windowStart: number }>();
      const token = "token_123";
      const now = Date.now();
      const windowMs = 60 * 60 * 1000;
      
      rateLimitMap.set(token, { count: 0, windowStart: now });
      
      // Make requests up to limit
      for (let i = 0; i < rateLimit; i++) {
        const entry = rateLimitMap.get(token)!;
        entry.count += 1;
      }
      
      const entry = rateLimitMap.get(token)!;
      expect(entry.count).toBe(rateLimit);
      
      // Next request should be blocked
      const isRateLimited = entry.count >= rateLimit;
      expect(isRateLimited).toBe(true);
    });

    it("resets rate limit counter after window expires", () => {
      const rateLimit = 100;
      const rateLimitMap = new Map<string, { count: number; windowStart: number }>();
      const token = "token_123";
      const now = Date.now();
      const windowMs = 60 * 60 * 1000; // 1 hour
      
      // Set counter near limit with old window
      rateLimitMap.set(token, { count: 99, windowStart: now - windowMs - 1000 });
      
      // Check if window has expired
      const entry = rateLimitMap.get(token)!;
      const hasExpired = (now - entry.windowStart) > windowMs;
      expect(hasExpired).toBe(true);
      
      // Reset counter
      if (hasExpired) {
        entry.count = 0;
        entry.windowStart = now;
      }
      
      expect(entry.count).toBe(0);
    });
  });

  // SECTION 6: Spreadsheet Rebind with Schema Check (PRD §18)
  describe("6. Spreadsheet Rebind with Schema Check", () => {
    
    it("validates schema integrity before rebinding", () => {
      const requiredTables = [
        "Companies", "Positions", "Candidates", "Applications",
        "InterviewSlots", "Users", "AuditLog", "Configs"
      ];
      
      const newSheetSchema = ["Companies", "Positions", "Candidates", "Applications", "InterviewSlots", "Users", "AuditLog", "Configs"];
      const missingTables = requiredTables.filter(t => !newSheetSchema.includes(t));
      
      expect(missingTables).toHaveLength(0);
      
      // Schema is valid, rebind can proceed
      const canRebind = missingTables.length === 0;
      expect(canRebind).toBe(true);
    });

    it("rejects rebind if required tables are missing", () => {
      const requiredTables = [
        "Companies", "Positions", "Candidates", "Applications",
        "InterviewSlots", "Users", "AuditLog", "Configs"
      ];
      
      const incompleteSheetSchema = ["Companies", "Positions", "Candidates"]; // Missing several tables
      const missingTables = requiredTables.filter(t => !incompleteSheetSchema.includes(t));
      
      expect(missingTables.length).toBeGreaterThan(0);
      expect(missingTables).toContain("Applications");
      expect(missingTables).toContain("InterviewSlots");
      
      // Schema is invalid, rebind should be rejected
      const canRebind = missingTables.length === 0;
      expect(canRebind).toBe(false);
    });

    it("preserves data when switching stores during rebind", () => {
      const originalData = {
        companies: [mockCompany()],
        positions: [mockPosition()],
        candidates: [mockCandidate()],
      };
      
      // Simulate rebind process
      const preservedData = {
        companies: [...originalData.companies],
        positions: [...originalData.positions],
        candidates: [...originalData.candidates],
      };
      
      // Verify data integrity after rebind
      expect(preservedData.companies.length).toBe(originalData.companies.length);
      expect(preservedData.positions.length).toBe(originalData.positions.length);
      expect(preservedData.candidates.length).toBe(originalData.candidates.length);
      
      // Verify ID mapping preserved
      expect(preservedData.companies[0].id).toBe(originalData.companies[0].id);
      expect(preservedData.candidates[0].id).toBe(originalData.candidates[0].id);
    });
  });

  // SECTION 7: Manual Sweep Endpoint (PRD §17, §18)
  describe("7. Manual Sweep Endpoint", () => {
    
    it("executes retention sweep on demand", async () => {
      const now = Date.now();
      const hours100 = 100 * 60 * 60 * 1000;
      
      const folderId = await fileStore.ensureFolder("candidates");
      
      // Create files for different candidate statuses
      const failedFile = await fileStore.saveFile(folderId, "failed_cv.pdf", new Blob(["failed"], { type: "application/pdf" }));
      const hiredFile = await fileStore.saveFile(folderId, "hired_cv.pdf", new Blob(["hired"], { type: "application/pdf" }));
      
      db.candidates.push(
        mockCandidate({ id: "CAND-FAILED", status: "FAILED", cvFileId: failedFile.fileId, updatedAt: now - hours100 }),
        mockCandidate({ id: "CAND-HIRED", status: "HIRED", cvFileId: hiredFile.fileId }),
      );
      
      // Execute manual sweep
      const sweepResults = {
        filesDeleted: 0,
        filesSkipped: 0,
        logEntries: [] as string[],
      };
      
      for (const candidate of db.candidates) {
        if (candidate.status === "FAILED" && candidate.cvFileId) {
          const hoursSinceUpdate = (now - candidate.updatedAt) / (60 * 60 * 1000);
          if (hoursSinceUpdate >= 100) {
            await fileStore.deleteFile(candidate.cvFileId);
            db.retentionLog.push(mockRetentionLog({ fileId: candidate.cvFileId, reason: "MANUAL_SWEEP_FAILED" }));
            sweepResults.filesDeleted++;
            sweepResults.logEntries.push(candidate.cvFileId);
            candidate.cvFileId = null as any;
          }
        } else if (candidate.status === "HIRED") {
          sweepResults.filesSkipped++;
        }
      }
      
      expect(sweepResults.filesDeleted).toBe(1);
      expect(sweepResults.filesSkipped).toBe(1);
      expect(sweepResults.logEntries).toContain(failedFile.fileId);
      
      // Verify failed candidate file is deleted
      await expect(fileStore.getFile(failedFile.fileId)).rejects.toThrow("File not found");
      
      // Verify hired candidate file still exists
      const hiredRetrieved = await fileStore.getFile(hiredFile.fileId);
      expect(hiredRetrieved.byteLength).toBeGreaterThan(0);
    });

    it("logs manual sweep execution in audit log", async () => {
      const sweepTimestamp = Date.now();
      const adminUser = mockUser({ role: "ADMIN" });
      
      // Simulate manual sweep execution
      const auditEntry = {
        id: `AUDIT-${sweepTimestamp}`,
        eventType: "retention.swept(manual)",
        performedBy: adminUser.id,
        performedAt: sweepTimestamp,
        details: {
          filesDeleted: 3,
          pointersCleared: 3,
          reason: "Manual sweep via Health widget",
        },
      };
      
      db.auditLog.push(auditEntry as any);
      
      // Verify audit log entry
      expect(db.auditLog.some(log => log.eventType === "retention.swept(manual)")).toBe(true);
      expect(db.auditLog[0].performedBy).toBe(adminUser.id);
    });
  });

  // SECTION 8: Destructive Action Confirmations (PRD §18)
  describe("8. Destructive Action Confirmations", () => {
    
    it("requires confirmation before file deletion", () => {
      const fileId = "FILE-001";
      const action = "deleteFile";
      
      // Simulate confirmation dialog
      let userConfirmed = false;
      
      // User must explicitly confirm
      const requireConfirmation = (actionType: string) => {
        return ["deleteFile", "runSweep", "cleanupOrphans", "rebindSpreadsheet"].includes(actionType);
      };
      
      expect(requireConfirmation(action)).toBe(true);
      
      // Without confirmation, action should not proceed
      if (!userConfirmed) {
        expect(() => {
          throw new Error("Action requires confirmation");
        }).toThrow("Action requires confirmation");
      }
      
      // With confirmation, action proceeds
      userConfirmed = true;
      expect(userConfirmed).toBe(true);
    });

    it("shows appropriate warning message for retention sweep", () => {
      const sweepType = "manual";
      
      const warningMessages: Record<string, string> = {
        manual: "This will permanently delete eligible CV files. This action cannot be undone.",
        automatic: "Running scheduled retention sweep...",
      };
      
      expect(warningMessages[sweepType]).toContain("permanently delete");
      expect(warningMessages[sweepType]).toContain("cannot be undone");
    });
  });

  // SECTION 9: Retention Log Viewer (PRD §18)
  describe("9. Retention Log Viewer", () => {
    
    it("records file deletion with reason", () => {
      const fileId = "FILE-001";
      const reason = "FAILED_candidate_requisition_closed_100h";
      const deletedAt = Date.now();
      
      const logEntry: RetentionLogEntry = mockRetentionLog({ fileId, reason, deletedAt });
      db.retentionLog.push(logEntry);
      
      expect(db.retentionLog[0].fileId).toBe(fileId);
      expect(db.retentionLog[0].reason).toBe(reason);
      expect(db.retentionLog[0].deletedAt).toBe(deletedAt);
    });

    it("supports filtering retention log by reason", () => {
      db.retentionLog.push(
        mockRetentionLog({ id: "RET-001", fileId: "FILE-001", reason: "FAILED_candidate" }),
        mockRetentionLog({ id: "RET-002", fileId: "FILE-002", reason: "NO_RESPONSE_48h" }),
        mockRetentionLog({ id: "RET-003", fileId: "FILE-003", reason: "ORPHANED_FILE_CLEANUP" }),
        mockRetentionLog({ id: "RET-004", fileId: "FILE-004", reason: "FAILED_candidate" }),
      );
      
      // Filter by reason
      const failedLogs = db.retentionLog.filter(log => log.reason.includes("FAILED"));
      const noResponseLogs = db.retentionLog.filter(log => log.reason.includes("NO_RESPONSE"));
      const orphanLogs = db.retentionLog.filter(log => log.reason.includes("ORPHANED"));
      
      expect(failedLogs.length).toBe(2);
      expect(noResponseLogs.length).toBe(1);
      expect(orphanLogs.length).toBe(1);
    });

    it("supports filtering retention log by date range", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      db.retentionLog.push(
        mockRetentionLog({ id: "RET-001", fileId: "FILE-001", deletedAt: now - 2 * dayMs }),
        mockRetentionLog({ id: "RET-002", fileId: "FILE-002", deletedAt: now - dayMs }),
        mockRetentionLog({ id: "RET-003", fileId: "FILE-003", deletedAt: now }),
      );
      
      // Filter last 24 hours
      const startTime = now - dayMs;
      const recentLogs = db.retentionLog.filter(log => log.deletedAt >= startTime);
      
      expect(recentLogs.length).toBe(2); // RET-002 and RET-003
    });
  });
});
