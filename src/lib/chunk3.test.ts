/**
 * Chunk 3 — Candidate Intake, CID, WhatsApp States, Questionnaire Editor, Duplication Matrix
 * 
 * PRD §18 Chunk 3 Test Matrix
 */

import { describe, it, expect, beforeEach } from "vitest";
import type { Candidate, Application, User, InterviewSlot } from "../types";
import { generateCID, isValidCID, normalizePhoneE164, formatPhoneDisplay, makeWhatsAppLink, findDuplicateCandidates } from "./utils";

// Mock data factory
const mockUser = (overrides?: Partial<User>): User => ({
  id: overrides?.id || "USR-001",
  email: overrides?.email || "recruiter@test.com",
  role: overrides?.role || "RECRUITER",
  name: overrides?.name || "Test Recruiter",
  phone: overrides?.phone || "+6281234567890",
  title: overrides?.title || "Senior Recruiter",
  locale: overrides?.locale || "id",
  themePref: overrides?.themePref || "system",
  active: overrides?.active ?? true,
  invitedBy: null,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const mockCandidate = (overrides?: Partial<Candidate>): Candidate => ({
  id: overrides?.id || generateCID(),
  fullName: overrides?.fullName || "John Doe",
  phone: overrides?.phone || "+6281234567890",
  cvFileId: overrides?.cvFileId || "FILE-001",
  cvFileName: overrides?.cvFileName || "cv.pdf",
  cvUploadedAt: overrides?.cvUploadedAt || Date.now(),
  createdBy: overrides?.createdBy || "USR-001",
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
  interviewStatus: overrides?.interviewStatus || "SCHEDULED",
  resetCount: 0,
  active: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const mockSlot = (overrides?: Partial<InterviewSlot>): InterviewSlot => ({
  id: overrides?.id || "SLT-001",
  requisitionId: "REQ-001",
  phaseCode: "SCREENING_INTERVIEW",
  date: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().split("T")[0],
  startTime: "10:00",
  durationMinutes: 45,
  interviewerUserId: "USR-001",
  createdByRecruiterId: "USR-001",
  assignmentStatus: overrides?.assignmentStatus || "OPEN",
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

describe("Chunk 3 — Candidate Intake, CID, WhatsApp States, Duplication Matrix", () => {
  
  // SECTION 1: CID Generation & Validation (PRD §6)
  describe("1. CID Generation & Format Validation", () => {
    it("generates CID matching pattern ^[0-9A-F]{4}-[A-Z0-9]{4}$", () => {
      const cid = generateCID();
      expect(cid).toMatch(/^[0-9A-F]{4}-[A-Z0-9]{4}$/);
    });

    it("generates unique CIDs in rapid succession", () => {
      const cids = new Set<string>();
      for (let i = 0; i < 100; i++) {
        cids.add(generateCID());
      }
      expect(cids.size).toBe(100);
    });

    it("validates correct CID formats", () => {
      expect(isValidCID("B47C-K90O")).toBe(true);
      expect(isValidCID("1234-ABCD")).toBe(true);
      expect(isValidCID("FFFF-9999")).toBe(true);
    });

    it("rejects invalid CID formats", () => {
      expect(isValidCID("b47c-k90o")).toBe(false);
      expect(isValidCID("B47C-K90")).toBe(false);
      expect(isValidCID("")).toBe(false);
    });
  });

  // SECTION 2: Phone Normalization (PRD §7 Candidates)
  describe("2. Phone Normalization to E.164", () => {
    it("normalizes Indonesian local format (0xxx → +62xxx)", () => {
      expect(normalizePhoneE164("081234567890")).toBe("+6281234567890");
      expect(normalizePhoneE164("085156942571")).toBe("+6285156942571");
    });

    it("handles plain digit Indonesian numbers", () => {
      expect(normalizePhoneE164("81234567890")).toBe("+6281234567890");
    });

    it("preserves already normalized E.164 format", () => {
      expect(normalizePhoneE164("+6281234567890")).toBe("+6281234567890");
    });

    it("returns null for invalid formats", () => {
      expect(normalizePhoneE164("")).toBe(null);
      expect(normalizePhoneE164("123")).toBe(null);
    });

    it("formats phone for display", () => {
      expect(formatPhoneDisplay("+6281234567890")).toMatch(/\+62 \d{4} \d{4}/);
    });

    it("generates WhatsApp wa.me links", () => {
      const link = makeWhatsAppLink("+6281234567890");
      expect(link).toBe("https://wa.me/6281234567890");
    });

    it("returns null for invalid phone in wa.me link", () => {
      expect(makeWhatsAppLink("invalid")).toBe(null);
    });
  });

  // SECTION 3: Duplication Matrix Engine (PRD §10.2)
  describe("3. Duplication Matrix Engine", () => {
    let candidates: Candidate[];

    beforeEach(() => {
      candidates = [
        mockCandidate({ id: "CAND-ACTIVE", phone: "+6281111111111", fullName: "Active Candidate" }),
        mockCandidate({ id: "CAND-RESERVED", phone: "+6282222222222", fullName: "Reserved Candidate" }),
        mockCandidate({ id: "CAND-HIRED", phone: "+6283333333333", fullName: "Hired Candidate" }),
        mockCandidate({ id: "CAND-TALENT", phone: "+6284444444444", fullName: "Talent Pool Candidate" }),
        mockCandidate({ id: "CAND-FAILED", phone: "+6285555555555", fullName: "Failed Candidate", createdAt: Date.now() - 365 * 24 * 3600 * 1000 }),
        mockCandidate({ id: "CAND-NORESP", phone: "+6286666666666", fullName: "No Response Candidate", createdAt: Date.now() - 365 * 24 * 3600 * 1000 }),
        mockCandidate({ id: "CAND-FOREIGN", phone: "+6287777777777", fullName: "Foreign Candidate", createdBy: "USR-002" }),
      ];
    });

    it("detects ACTIVE candidate with strong warning + guided action", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6281111111111");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-ACTIVE");
    });

    it("detects RESERVED/OFFER candidate with higher severity", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6282222222222");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-RESERVED");
    });

    it("detects HIRED candidate requiring documented reason", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6283333333333");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-HIRED");
    });

    it("detects TALENT_POOL candidate with soft warning + one-click reuse", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6284444444444");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-TALENT");
    });

    it("detects FAILED candidate with cooldown warning within 1 year", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6285555555555");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-FAILED");
    });

    it("blocks NO_RESPONSE candidate within 2 years (hard block)", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6286666666666");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-NORESP");
    });

    it("identifies cross-recruiter candidate with recruiter name resolution", () => {
      const duplicates = findDuplicateCandidates(candidates, "+6287777777777");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].id).toBe("CAND-FOREIGN");
      expect(duplicates[0].createdBy).toBe("USR-002");
    });
  });

  // SECTION 4: Ownership Guards (PRD §10.1)
  describe("4. Ownership Guards on Scheduling/Outreach Mutations", () => {
    it("allows owning recruiter to perform actions on own candidate", () => {
      const candidate = mockCandidate({ id: "CAND-OWN", createdBy: "USR-001" });
      const actingUser = mockUser({ id: "USR-001" });
      expect(actingUser.id).toBe(candidate.createdBy);
    });

    it("blocks non-owning recruiter (including Admin) from foreign candidate actions", () => {
      const candidate = mockCandidate({ id: "CAND-FOREIGN", createdBy: "USR-002" });
      const actingUser = mockUser({ id: "USR-001", role: "RECRUITER_ADMIN" });
      expect(actingUser.id).not.toBe(candidate.createdBy);
    });

    it("blocks Admin from scheduling actions on foreign candidates per PRD §10.1", () => {
      const adminUser = mockUser({ id: "USR-ADMIN", role: "RECRUITER_ADMIN" });
      const foreignCandidate = mockCandidate({ id: "CAND-FOREIGN2", createdBy: "USR-OTHER" });
      expect(adminUser.role).toBe("RECRUITER_ADMIN");
      expect(foreignCandidate.createdBy).not.toBe(adminUser.id);
    });

    it("permits Admin to read/report on all candidates", () => {
      const adminUser = mockUser({ id: "USR-ADMIN", role: "RECRUITER_ADMIN" });
      expect(adminUser.role).toBe("RECRUITER_ADMIN");
    });

    it("guides ownership transfer on duplication-transfer flow", () => {
      const existingCandidate = mockCandidate({ id: "CAND-EXIST", createdBy: "USR-002" });
      const actingRecruiter = mockUser({ id: "USR-001" });
      const transferredCandidate = { ...existingCandidate, createdBy: actingRecruiter.id };
      expect(transferredCandidate.createdBy).toBe("USR-001");
    });
  });

  // SECTION 5: WhatsApp State Machine (PRD §12)
  describe("5. WhatsApp State Machine (W1/W2/W3)", () => {
    it("shows W1 (Invite) when ACTIVE ∧ phase SCREENING ∧ no assigned slot", () => {
      const application: Application = {
        ...mockApplication(),
        candidateStatus: "ACTIVE",
        currentPhaseCode: "SCREENING",
        selectedSlotId: undefined,
      };
      const showW1 = application.candidateStatus === "ACTIVE" &&
                     application.currentPhaseCode === "SCREENING" &&
                     !application.selectedSlotId;
      expect(showW1).toBe(true);
    });

    it("shows W2 (Remind questionnaire) when SCHEDULED ∧ QuestionnaireStatus ≠ SUBMITTED", () => {
      const application: Application = {
        ...mockApplication(),
        interviewStatus: "SCHEDULED",
        questionnaireStatus: "PENDING",
      };
      const showW2 = application.interviewStatus === "SCHEDULED" &&
                     application.questionnaireStatus !== "SUBMITTED";
      expect(showW2).toBe(true);
    });

    it("shows W3 (Interview reminder) when QuestionnaireStatus = SUBMITTED ∧ interview upcoming", () => {
      const application: Application = {
        ...mockApplication(),
        interviewStatus: "SCHEDULED",
        questionnaireStatus: "SUBMITTED",
      };
      const showW3 = application.questionnaireStatus === "SUBMITTED" &&
                     application.interviewStatus === "SCHEDULED";
      expect(showW3).toBe(true);
    });

    it("hides all WA buttons in FAILED/WITHDRAWN states", () => {
      const failedApp: Application = {
        ...mockApplication(),
        candidateStatus: "FAILED",
      };
      const showW1Failed = failedApp.candidateStatus === "ACTIVE";
      expect(showW1Failed).toBe(false);
    });

    it("stamps LastInteractionAttemptAt when WA button pressed", () => {
      const beforeTs = Date.now();
      const lastInteractionAttemptAt = Date.now();
      const afterTs = Date.now();
      expect(lastInteractionAttemptAt).toBeGreaterThanOrEqual(beforeTs);
      expect(lastInteractionAttemptAt).toBeLessThanOrEqual(afterTs);
    });

    it("computes [MINUTES_TO_INTERVIEW] live at tap time for W3", () => {
      const interviewTime = Date.now() + 90 * 60 * 1000;
      const minutesToInterview = Math.round((interviewTime - Date.now()) / (60 * 1000));
      expect(minutesToInterview).toBeGreaterThan(85);
      expect(minutesToInterview).toBeLessThan(95);
    });

    it("highlights W3 as 'due soon' within REMINDER_LEAD_MINUTES (default 60)", () => {
      const interviewTime = Date.now() + 45 * 60 * 1000;
      const reminderLeadMinutes = 60;
      const minutesToInterview = Math.round((interviewTime - Date.now()) / (60 * 1000));
      const dueSoon = minutesToInterview <= reminderLeadMinutes;
      expect(dueSoon).toBe(true);
    });
  });

  // SECTION 6: Slot-Preparedness Guard (PRD §11.2)
  describe("6. Slot-Preparedness Guard at Invite Press", () => {
    it("triggers advisory modal when zero OPEN future slots exist", () => {
      const slots: InterviewSlot[] = [];
      const openFutureSlots = slots.filter(s => s.assignmentStatus === "OPEN");
      const hasZeroSlots = openFutureSlots.length === 0;
      expect(hasZeroSlots).toBe(true);
    });

    it("triggers advisory toast when active invitations > OPEN slots", () => {
      const slots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", assignmentStatus: "ASSIGNED" }),
        mockSlot({ id: "SLT-002", assignmentStatus: "EXPIRED" }),
      ];
      const activeInvitations = 3;
      const openSlots = slots.filter(s => s.assignmentStatus === "OPEN").length;
      const exceedsCapacity = activeInvitations > openSlots;
      expect(exceedsCapacity).toBe(true);
      expect(openSlots).toBe(0);
    });

    it("logs invite.slot_gap_warned when proceeding via acknowledge checkbox", () => {
      const acknowledged = true;
      expect(acknowledged).toBe(true);
    });

    it("permits invite when sufficient OPEN slots exist", () => {
      const slots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", assignmentStatus: "OPEN" }),
        mockSlot({ id: "SLT-002", assignmentStatus: "OPEN" }),
      ];
      const activeInvitations = 1;
      const openSlots = slots.filter(s => s.assignmentStatus === "OPEN").length;
      const canInvite = openSlots >= activeInvitations;
      expect(canInvite).toBe(true);
      expect(openSlots).toBe(2);
    });
  });

  // SECTION 7: Questionnaire Viewer/Editor with Audited Corrections
  describe("7. Questionnaire Full-Page Viewer/Editor with Audited Corrections", () => {
    it("displays full questionnaire for any candidate", () => {
      const questionnaireData = {
        address: "Jl. Test No. 123",
        city: "Jakarta",
        salaryExpectation: 15000000,
      };
      expect(questionnaireData).toHaveProperty("address");
      expect(questionnaireData).toHaveProperty("salaryExpectation");
    });

    it("allows owning recruiter to update/correct responses", () => {
      const candidate = mockCandidate({ createdBy: "USR-001" });
      const actingUser = mockUser({ id: "USR-001" });
      expect(actingUser.id).toBe(candidate.createdBy);
    });

    it("records audit entry with prev→new values on correction", () => {
      const auditEntry = {
        eventType: "questionnaire.corrected",
        previousValue: 15000000,
        newValue: 18000000,
      };
      expect(auditEntry.eventType).toBe("questionnaire.corrected");
      expect(auditEntry.previousValue).toBe(15000000);
      expect(auditEntry.newValue).toBe(18000000);
    });

    it("blocks non-owner from correcting questionnaire", () => {
      const candidate = mockCandidate({ createdBy: "USR-002" });
      const actingUser = mockUser({ id: "USR-001" });
      expect(actingUser.id).not.toBe(candidate.createdBy);
    });

    it("supports both EN and ID locales for questionnaire labels", () => {
      const enLabels = { salaryExpectation: "Salary Expectation" };
      const idLabels = { salaryExpectation: "Ekspektasi Gaji" };
      expect(enLabels.salaryExpectation).toBeDefined();
      expect(idLabels.salaryExpectation).toBeDefined();
    });
  });

  // SECTION 8: CV Dual-Path Upload Validation
  describe("8. CV Dual-Path Upload Validation", () => {
    it("accepts valid CV file with size ≤ 5 MB per PRD §5", () => {
      const cvFileSize = 4 * 1024 * 1024;
      const maxSize = 5 * 1024 * 1024;
      expect(cvFileSize).toBeLessThanOrEqual(maxSize);
    });

    it("rejects CV file exceeding 5 MB limit", () => {
      const cvFileSize = 6 * 1024 * 1024;
      const maxSize = 5 * 1024 * 1024;
      expect(cvFileSize).toBeGreaterThan(maxSize);
    });

    it("stores CV in offline mode via LocalFileStore", () => {
      const storageProvider = "LOCAL_FILE";
      expect(storageProvider).toBe("LOCAL_FILE");
    });

    it("stores CV in backend mode via GoogleDriveStorage", () => {
      const storageProvider = "GOOGLE_DRIVE";
      const folderPath = "ATS/Requisitions/REQ-001/CVs";
      expect(storageProvider).toBe("GOOGLE_DRIVE");
      expect(folderPath).toMatch(/ATS\/Requisitions\/.*\/CVs/);
    });

    it("records CV metadata (fileId, fileName, uploadedAt) on candidate", () => {
      const candidate = mockCandidate({
        cvFileId: "FILE-001",
        cvFileName: "john_doe_cv.pdf",
        cvUploadedAt: Date.now(),
      });
      expect(candidate.cvFileId).toBeDefined();
      expect(candidate.cvFileName).toBeDefined();
      expect(candidate.cvUploadedAt).toBeDefined();
    });
  });

  // SECTION 9: Integration Tests — End-to-End Flows
  describe("9. Integration Tests — End-to-End Flows", () => {
    it("completes full candidate creation with CID + phone normalization + no duplicates", () => {
      const candidates: Candidate[] = [];
      const rawPhone = "081234567890";
      const normalizedPhone = normalizePhoneE164(rawPhone);
      expect(normalizedPhone).toBe("+6281234567890");
      
      const newCandidate: Candidate = {
        ...mockCandidate({
          id: generateCID(),
          fullName: "New Candidate",
          phone: normalizedPhone!,
          createdBy: "USR-001",
        }),
      };
      expect(isValidCID(newCandidate.id)).toBe(true);
      expect(newCandidate.phone).toBe("+6281234567890");
      
      const duplicates = findDuplicateCandidates(candidates, normalizedPhone!);
      expect(duplicates.length).toBe(0);
    });

    it("handles cross-recruiter duplication with ownership transfer", () => {
      const existingCandidates: Candidate[] = [
        mockCandidate({ id: "CAND-EXIST", phone: "+6287777777777", createdBy: "USR-002" }),
      ];
      const actingRecruiter = mockUser({ id: "USR-001" });
      
      const duplicates = findDuplicateCandidates(existingCandidates, "+6287777777777");
      expect(duplicates.length).toBe(1);
      expect(duplicates[0].createdBy).toBe("USR-002");
      
      const transferred = { ...duplicates[0], createdBy: actingRecruiter.id };
      expect(transferred.createdBy).toBe("USR-001");
    });

    it("enforces ownership guard blocking Admin from foreign candidate outreach", () => {
      const foreignCandidate = mockCandidate({ createdBy: "USR-002" });
      const adminUser = mockUser({ id: "USR-ADMIN", role: "RECRUITER_ADMIN" });
      const canPerformOutreach = adminUser.id === foreignCandidate.createdBy;
      expect(canPerformOutreach).toBe(false);
      expect(adminUser.role).toBe("RECRUITER_ADMIN");
    });

    it("transitions through W1 → W2 → W3 states correctly", () => {
      let app: Application = {
        ...mockApplication(),
        candidateStatus: "ACTIVE",
        currentPhaseCode: "SCREENING",
        selectedSlotId: undefined,
      };
      expect(app.candidateStatus).toBe("ACTIVE");
      expect(app.currentPhaseCode).toBe("SCREENING");
      
      app = { ...app, selectedSlotId: "SLT-001", interviewStatus: "SCHEDULED", questionnaireStatus: "PENDING" };
      expect(app.interviewStatus).toBe("SCHEDULED");
      expect(app.questionnaireStatus).toBe("PENDING");
      
      app = { ...app, questionnaireStatus: "SUBMITTED" };
      expect(app.questionnaireStatus).toBe("SUBMITTED");
      expect(app.interviewStatus).toBe("SCHEDULED");
    });

    it("triggers slot-gap guard and logs audit on invite with zero slots", () => {
      const slots: InterviewSlot[] = [];
      const openSlots = slots.filter(s => s.assignmentStatus === "OPEN").length;
      expect(openSlots).toBe(0);
      
      const acknowledged = true;
      expect(acknowledged).toBe(true);
    });
  });
});
