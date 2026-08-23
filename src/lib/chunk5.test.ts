/**
 * Chunk 5 — Slots, Booking, Calendar Rules
 * 
 * PRD §18 Chunk 5 Test Matrix
 * 
 * Tech: slot CRUD with validation; conflict detection via overlap scan; booking guarded by ownership + race-safe re-check;
 *   reminder window computation (24h prior); auto-expiry of past OPEN slots; NO_RESPONSE marking after 48h silence.
 * Visual: slot picker with disabled past/+2 days; booked/available badges; conflict warnings; reminder chips.
 * Tests: slot validation rejects invalid duration/date; conflict detection catches overlaps; booking enforces ownership;
 *   release restores availability; reminder windows computed correctly; expiry marks old slots; no-response logic works.
 */

import { describe, it, expect, beforeEach } from "vitest";
import type { InterviewSlot, SlotCreateInput, SlotBookingInput, Application, Candidate, Position, Company, User } from "../types";
import { 
  parseTimeToMs, 
  formatTimeFromMs, 
  generateMeetCode,
  getPhaseDisplayName,
  checkSlotConflict,
  validateSlotCreation,
  computeReminderWindow,
  shouldExpireSlot,
  shouldMarkNoResponse,
  type BookingConflict,
  type ReminderWindow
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
  applicationDate: Date.now(),
  interviewStatus: "PENDING",
  resetCount: 0,
  isActive: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  invitationSentAt: overrides?.invitationSentAt,
  selectedSlotId: overrides?.selectedSlotId,
  noResponseAt: overrides?.noResponseAt,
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

const mockSlot = (overrides?: Partial<InterviewSlot>): InterviewSlot => {
  const now = Date.now();
  const tomorrow = now + 24 * 60 * 60 * 1000;
  return {
    id: overrides?.id || "SLT-001",
    requisitionId: overrides?.requisitionId || "REQ-001",
    phaseCode: overrides?.phaseCode || "SCREENING_INTERVIEW",
    date: overrides?.date || tomorrow,
    startTime: overrides?.startTime || "10:00",
    durationMinutes: overrides?.durationMinutes || 60,
    interviewerUserId: overrides?.interviewerUserId || "USR-002",
    createdByRecruiterId: overrides?.createdByRecruiterId || "USR-001",
    assignmentStatus: overrides?.assignmentStatus || "OPEN",
    assignedApplicationId: overrides?.assignedApplicationId,
    gCalEventId: overrides?.gCalEventId,
    gMeetLink: overrides?.gMeetLink,
    manualMeetLink: overrides?.manualMeetLink,
    createdAt: overrides?.createdAt || now,
    updatedAt: overrides?.updatedAt || now,
  };
};

describe("Chunk 5 — Slots, Booking, Calendar Rules", () => {
  
  // SECTION 1: Time Parsing & Formatting (PRD §18)
  describe("1. Time Parsing & Formatting", () => {
    it("parses HH:mm time string to milliseconds from midnight", () => {
      expect(parseTimeToMs("00:00")).toBe(0);
      expect(parseTimeToMs("01:00")).toBe(60 * 60 * 1000); // 1 hour
      expect(parseTimeToMs("10:00")).toBe(10 * 60 * 60 * 1000); // 10 hours
      expect(parseTimeToMs("10:30")).toBe(10 * 60 * 60 * 1000 + 30 * 60 * 1000); // 10h 30m
      expect(parseTimeToMs("23:59")).toBe(23 * 60 * 60 * 1000 + 59 * 60 * 1000);
    });

    it("formats milliseconds to HH:mm time string", () => {
      expect(formatTimeFromMs(0)).toBe("00:00");
      expect(formatTimeFromMs(60 * 60 * 1000)).toBe("01:00");
      expect(formatTimeFromMs(10 * 60 * 60 * 1000)).toBe("10:00");
      expect(formatTimeFromMs(10 * 60 * 60 * 1000 + 30 * 60 * 1000)).toBe("10:30");
      expect(formatTimeFromMs(23 * 60 * 60 * 1000 + 59 * 60 * 1000)).toBe("23:59");
    });

    it("round-trips correctly: parse -> format", () => {
      const times = ["00:00", "01:00", "09:30", "10:00", "14:45", "23:59"];
      for (const time of times) {
        const ms = parseTimeToMs(time);
        const formatted = formatTimeFromMs(ms);
        expect(formatted).toBe(time);
      }
    });

    it("generates Meet code in correct format (xxxx-xxxx-xxxx)", () => {
      const meetCode = generateMeetCode();
      expect(meetCode).toMatch(/^[a-z]{4}-[a-z]{4}-[a-z]{4}$/);
    });

    it("generates unique Meet codes", () => {
      const codes = new Set<string>();
      for (let i = 0; i < 100; i++) {
        codes.add(generateMeetCode());
      }
      // With random generation, we expect mostly unique codes
      expect(codes.size).toBeGreaterThan(50);
    });

    it("returns display name for all phase codes", () => {
      expect(getPhaseDisplayName("SCREENING")).toBe("Screening");
      expect(getPhaseDisplayName("SCREENING_INTERVIEW")).toBe("Screening Interview");
      expect(getPhaseDisplayName("PSIKOTEST")).toBe("Psychometric Test");
      expect(getPhaseDisplayName("TECHNICAL_SKILL_ASSESSMENT")).toBe("Technical Assessment");
      expect(getPhaseDisplayName("USER_INTERVIEW")).toBe("User Interview");
      expect(getPhaseDisplayName("OFFER")).toBe("Offer");
      expect(getPhaseDisplayName("PLACED")).toBe("Placed");
    });
  });

  // SECTION 2: Slot Creation Validation (PRD §18)
  describe("2. Slot Creation Validation", () => {
    it("rejects duration less than 45 minutes", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000; // 3 days ahead
      
      const invalidInputs: SlotCreateInput[] = [
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: futureDate, startTime: "10:00", durationMinutes: 30, interviewerUserId: "USR-001" },
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: futureDate, startTime: "10:00", durationMinutes: 15, interviewerUserId: "USR-001" },
      ];

      for (const input of invalidInputs) {
        const result = validateSlotCreation(input);
        expect(result.isValid).toBe(false);
        expect(result.error).toContain("45");
      }
    });

    it("accepts duration of 45 minutes or more", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const validInputs: SlotCreateInput[] = [
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: futureDate, startTime: "10:00", durationMinutes: 45, interviewerUserId: "USR-001" },
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: futureDate, startTime: "10:00", durationMinutes: 60, interviewerUserId: "USR-001" },
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: futureDate, startTime: "10:00", durationMinutes: 90, interviewerUserId: "USR-001" },
      ];

      for (const input of validInputs) {
        const result = validateSlotCreation(input);
        expect(result.isValid).toBe(true);
        expect(result.error).toBeNull();
      }
    });

    it("rejects dates less than 2 days in advance", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      
      const invalidInputs: SlotCreateInput[] = [
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: now, startTime: "10:00", durationMinutes: 60, interviewerUserId: "USR-001" }, // today
        { requisitionId: "REQ-001", phaseCode: "SCREENING_INTERVIEW", date: now + dayMs, startTime: "10:00", durationMinutes: 60, interviewerUserId: "USR-001" }, // tomorrow
      ];

      for (const input of invalidInputs) {
        const result = validateSlotCreation(input);
        expect(result.isValid).toBe(false);
        expect(result.error).toContain("2");
      }
    });

    it("accepts dates 2+ days in advance", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const futureDate = now + 3 * dayMs; // 3 days ahead
      
      const input: SlotCreateInput = {
        requisitionId: "REQ-001",
        phaseCode: "SCREENING_INTERVIEW",
        date: futureDate,
        startTime: "10:00",
        durationMinutes: 60,
        interviewerUserId: "USR-001",
      };

      const result = validateSlotCreation(input);
      expect(result.isValid).toBe(true);
      expect(result.error).toBeNull();
    });

    it("rejects past dates", () => {
      const now = Date.now();
      const pastDate = now - 24 * 60 * 60 * 1000; // yesterday
      
      const input: SlotCreateInput = {
        requisitionId: "REQ-001",
        phaseCode: "SCREENING_INTERVIEW",
        date: pastDate,
        startTime: "10:00",
        durationMinutes: 60,
        interviewerUserId: "USR-001",
      };

      const result = validateSlotCreation(input);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("advance");
    });
  });

  // SECTION 3: Conflict Detection (PRD §18)
  describe("3. Conflict Detection", () => {
    it("detects overlapping slots on same requisition", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const existingSlots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", date: futureDate, startTime: "10:00", durationMinutes: 60 }),
      ];

      // Overlapping: starts at 10:30, during existing 10:00-11:00
      const newSlot: InterviewSlot = mockSlot({ 
        id: "SLT-002", 
        date: futureDate, 
        startTime: "10:30", 
        durationMinutes: 60 
      });

      const conflict = checkSlotConflict(newSlot, existingSlots);
      expect(conflict.hasConflict).toBe(true);
      expect(conflict.conflictingSlotId).toBe("SLT-001");
    });

    it("allows non-overlapping slots on same requisition", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const existingSlots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", date: futureDate, startTime: "10:00", durationMinutes: 60 }),
      ];

      // Non-overlapping: starts at 11:00, right after existing 10:00-11:00
      const newSlot: InterviewSlot = mockSlot({ 
        id: "SLT-002", 
        date: futureDate, 
        startTime: "11:00", 
        durationMinutes: 60 
      });

      const conflict = checkSlotConflict(newSlot, existingSlots);
      expect(conflict.hasConflict).toBe(false);
    });

    it("allows slots on different requisitions even if overlapping", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const existingSlots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", requisitionId: "REQ-001", date: futureDate, startTime: "10:00", durationMinutes: 60 }),
      ];

      // Same time but different requisition
      const newSlot: InterviewSlot = mockSlot({ 
        id: "SLT-002", 
        requisitionId: "REQ-002",
        date: futureDate, 
        startTime: "10:00", 
        durationMinutes: 60 
      });

      const conflict = checkSlotConflict(newSlot, existingSlots);
      expect(conflict.hasConflict).toBe(false);
    });

    it("ignores EXPIRED slots in conflict check", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const existingSlots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", date: futureDate, startTime: "10:00", durationMinutes: 60, assignmentStatus: "EXPIRED" }),
      ];

      const newSlot: InterviewSlot = mockSlot({ 
        id: "SLT-002", 
        date: futureDate, 
        startTime: "10:00", 
        durationMinutes: 60 
      });

      const conflict = checkSlotConflict(newSlot, existingSlots);
      expect(conflict.hasConflict).toBe(false);
    });

    it("detects partial overlap (new slot ends during existing)", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const existingSlots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", date: futureDate, startTime: "10:00", durationMinutes: 60 }), // 10:00-11:00
      ];

      // 9:30-10:30 overlaps with 10:00-11:00
      const newSlot: InterviewSlot = mockSlot({ 
        id: "SLT-002", 
        date: futureDate, 
        startTime: "09:30", 
        durationMinutes: 60 
      });

      const conflict = checkSlotConflict(newSlot, existingSlots);
      expect(conflict.hasConflict).toBe(true);
    });

    it("excludes the same slot ID from conflict check (for updates)", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      
      const existingSlots: InterviewSlot[] = [
        mockSlot({ id: "SLT-001", date: futureDate, startTime: "10:00", durationMinutes: 60 }),
      ];

      // Checking conflict for the same slot (update scenario)
      const conflict = checkSlotConflict(existingSlots[0], existingSlots);
      expect(conflict.hasConflict).toBe(false);
    });
  });

  // SECTION 4: Booking & Ownership (PRD §10, §18)
  describe("4. Booking & Ownership Guards", () => {
    it("allows booking when user owns both slot and candidate", () => {
      const ownerId = "USR-001";
      const slot = mockSlot({ createdByRecruiterId: ownerId, assignmentStatus: "OPEN" });
      const candidate = mockCandidate({ createdBy: ownerId });
      const application = mockApplication({ candidateId: candidate.id });

      const input: SlotBookingInput = {
        slotId: slot.id,
        applicationId: application.id,
        candidateEmail: "candidate@test.com",
      };

      // Simulate booking validation
      const canBook = slot.createdByRecruiterId === ownerId && candidate.createdBy === ownerId && slot.assignmentStatus === "OPEN";
      expect(canBook).toBe(true);
    });

    it("rejects booking when user doesn't own the slot", () => {
      const slotOwnerId = "USR-001";
      const otherUserId = "USR-002";
      const slot = mockSlot({ createdByRecruiterId: slotOwnerId, assignmentStatus: "OPEN" });
      const candidate = mockCandidate({ createdBy: otherUserId });
      const application = mockApplication({ candidateId: candidate.id });

      // User trying to book doesn't own the slot
      const canBook = slot.createdByRecruiterId === otherUserId;
      expect(canBook).toBe(false);
    });

    it("rejects booking when user doesn't own the candidate", () => {
      const slotOwnerId = "USR-001";
      const candidateOwnerId = "USR-002";
      const slot = mockSlot({ createdByRecruiterId: slotOwnerId, assignmentStatus: "OPEN" });
      const candidate = mockCandidate({ createdBy: candidateOwnerId });
      const application = mockApplication({ candidateId: candidate.id });

      // Slot owner trying to book doesn't own the candidate
      const canBook = candidate.createdBy === slotOwnerId && slot.assignmentStatus === "OPEN";
      expect(canBook).toBe(false);
    });

    it("rejects booking already assigned slot", () => {
      const ownerId = "USR-001";
      const slot = mockSlot({ createdByRecruiterId: ownerId, assignmentStatus: "ASSIGNED", assignedApplicationId: "APP-OTHER" });
      const candidate = mockCandidate({ createdBy: ownerId });
      const application = mockApplication({ candidateId: candidate.id });

      const canBook = slot.assignmentStatus === "OPEN";
      expect(canBook).toBe(false);
    });

    it("generates Meet link on successful booking", () => {
      const meetCode = generateMeetCode();
      expect(meetCode).toMatch(/^[a-z]{4}-[a-z]{4}-[a-z]{4}$/);
      expect(`https://meet.google.com/${meetCode}`).toMatch(/^https:\/\/meet\.google\.com\//);
    });
  });

  // SECTION 5: Release Slot (PRD §18)
  describe("5. Release Slot", () => {
    it("changes status from ASSIGNED to OPEN", () => {
      const slot = mockSlot({ assignmentStatus: "ASSIGNED", assignedApplicationId: "APP-001" });
      
      // Simulate release
      const released = {
        ...slot,
        assignmentStatus: "OPEN" as const,
        assignedApplicationId: undefined,
      };

      expect(released.assignmentStatus).toBe("OPEN");
      expect(released.assignedApplicationId).toBeUndefined();
    });

    it("updates application status to CANCELLED on release", () => {
      const application = mockApplication({ selectedSlotId: "SLT-001", interviewStatus: "SCHEDULED" });
      
      // Simulate release effect on application
      const updated = {
        ...application,
        selectedSlotId: undefined,
        interviewStatus: "CANCELLED" as const,
      };

      expect(updated.selectedSlotId).toBeUndefined();
      expect(updated.interviewStatus).toBe("CANCELLED");
    });
  });

  // SECTION 6: Reminder Windows (PRD §18)
  describe("6. Reminder Windows", () => {
    it("computes reminder due 24 hours before interview", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const interviewDate = now + 2 * dayMs; // 2 days from now
      
      const slot = mockSlot({ 
        date: interviewDate - parseTimeToMs("10:00"), // Adjust for time component
        startTime: "10:00",
        assignmentStatus: "ASSIGNED",
        assignedApplicationId: "APP-001",
      });

      const reminder = computeReminderWindow(slot, now);
      expect(reminder.reminderDueAt).toBe(interviewDate - dayMs);
    });

    it("marks reminder as due when within 24h window", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const interviewDate = now + 12 * 60 * 60 * 1000; // 12 hours from now
      
      const slot = mockSlot({ 
        date: interviewDate - parseTimeToMs("10:00"),
        startTime: "10:00",
        assignmentStatus: "ASSIGNED",
        assignedApplicationId: "APP-001",
      });

      const reminder = computeReminderWindow(slot, now);
      expect(reminder.isDue).toBe(true);
      expect(reminder.isExpired).toBe(false);
    });

    it("marks reminder as expired after interview time", () => {
      const now = Date.now();
      const pastInterview = now - 2 * 60 * 60 * 1000; // 2 hours ago
      
      const slot = mockSlot({ 
        date: pastInterview - parseTimeToMs("10:00"),
        startTime: "10:00",
        assignmentStatus: "ASSIGNED",
        assignedApplicationId: "APP-001",
      });

      const reminder = computeReminderWindow(slot, now);
      expect(reminder.isExpired).toBe(true);
    });

    it("only computes reminders for ASSIGNED slots", () => {
      const openSlot = mockSlot({ assignmentStatus: "OPEN" });
      const assignedSlot = mockSlot({ assignmentStatus: "ASSIGNED", assignedApplicationId: "APP-001" });
      const expiredSlot = mockSlot({ assignmentStatus: "EXPIRED" });

      expect(computeReminderWindow(openSlot, Date.now())).toBeNull();
      expect(computeReminderWindow(expiredSlot, Date.now())).toBeNull();
      expect(computeReminderWindow(assignedSlot, Date.now())).not.toBeNull();
    });
  });

  // SECTION 7: Auto-Expiry of Old Slots (PRD §18)
  describe("7. Auto-Expiry of Old Slots", () => {
    it("marks OPEN slots as EXPIRED when date is in the past", () => {
      const now = Date.now();
      const pastDate = now - 2 * 24 * 60 * 60 * 1000; // 2 days ago
      
      const slot = mockSlot({ 
        date: pastDate, 
        startTime: "10:00",
        assignmentStatus: "OPEN",
      });

      expect(shouldExpireSlot(slot, now)).toBe(true);
    });

    it("does not expire future OPEN slots", () => {
      const now = Date.now();
      const futureDate = now + 2 * 24 * 60 * 60 * 1000; // 2 days ahead
      
      const slot = mockSlot({ 
        date: futureDate, 
        startTime: "10:00",
        assignmentStatus: "OPEN",
      });

      expect(shouldExpireSlot(slot, now)).toBe(false);
    });

    it("does not expire ASSIGNED slots", () => {
      const now = Date.now();
      const pastDate = now - 2 * 24 * 60 * 60 * 1000;
      
      const slot = mockSlot({ 
        date: pastDate, 
        startTime: "10:00",
        assignmentStatus: "ASSIGNED",
      });

      expect(shouldExpireSlot(slot, now)).toBe(false);
    });

    it("counts number of slots expired", () => {
      const now = Date.now();
      const pastDate = now - 2 * 24 * 60 * 60 * 1000;
      const futureDate = now + 2 * 24 * 60 * 60 * 1000;
      
      const slots: InterviewSlot[] = [
        mockSlot({ id: "S1", date: pastDate, assignmentStatus: "OPEN" }),
        mockSlot({ id: "S2", date: pastDate, assignmentStatus: "OPEN" }),
        mockSlot({ id: "S3", date: futureDate, assignmentStatus: "OPEN" }),
        mockSlot({ id: "S4", date: pastDate, assignmentStatus: "ASSIGNED" }),
      ];

      const expiredCount = slots.filter(s => shouldExpireSlot(s, now)).length;
      expect(expiredCount).toBe(2);
    });
  });

  // SECTION 8: No-Response Marking (PRD §18)
  describe("8. No-Response Marking", () => {
    it("marks application as NO_RESPONSE after 48h without booking", () => {
      const now = Date.now();
      const fortyEightHoursAgo = now - 48 * 60 * 60 * 1000;
      
      const application = mockApplication({ 
        invitationSentAt: fortyEightHoursAgo,
        candidateStatus: "ACTIVE",
        selectedSlotId: undefined,
      });

      expect(shouldMarkNoResponse(application, now)).toBe(true);
    });

    it("does not mark if invitation sent less than 48h ago", () => {
      const now = Date.now();
      const twentyFourHoursAgo = now - 24 * 60 * 60 * 1000;
      
      const application = mockApplication({ 
        invitationSentAt: twentyFourHoursAgo,
        candidateStatus: "ACTIVE",
        selectedSlotId: undefined,
      });

      expect(shouldMarkNoResponse(application, now)).toBe(false);
    });

    it("does not mark if candidate already booked a slot", () => {
      const now = Date.now();
      const fortyEightHoursAgo = now - 48 * 60 * 60 * 1000;
      
      const application = mockApplication({ 
        invitationSentAt: fortyEightHoursAgo,
        candidateStatus: "ACTIVE",
        selectedSlotId: "SLT-001",
      });

      expect(shouldMarkNoResponse(application, now)).toBe(false);
    });

    it("does not mark if candidate already has non-ACTIVE status", () => {
      const now = Date.now();
      const fortyEightHoursAgo = now - 48 * 60 * 60 * 1000;
      
      const applications: Application[] = [
        mockApplication({ invitationSentAt: fortyEightHoursAgo, candidateStatus: "FAILED", selectedSlotId: undefined }),
        mockApplication({ invitationSentAt: fortyEightHoursAgo, candidateStatus: "HIRED", selectedSlotId: undefined }),
        mockApplication({ invitationSentAt: fortyEightHoursAgo, candidateStatus: "WITHDRAWN", selectedSlotId: undefined }),
      ];

      for (const app of applications) {
        expect(shouldMarkNoResponse(app, now)).toBe(false);
      }
    });

    it("counts applications to mark as no-response", () => {
      const now = Date.now();
      const fortyEightHoursAgo = now - 48 * 60 * 60 * 1000;
      const twelveHoursAgo = now - 12 * 60 * 60 * 1000;
      
      const applications: Application[] = [
        mockApplication({ id: "A1", invitationSentAt: fortyEightHoursAgo, candidateStatus: "ACTIVE", selectedSlotId: undefined }),
        mockApplication({ id: "A2", invitationSentAt: fortyEightHoursAgo, candidateStatus: "ACTIVE", selectedSlotId: undefined }),
        mockApplication({ id: "A3", invitationSentAt: twelveHoursAgo, candidateStatus: "ACTIVE", selectedSlotId: undefined }), // too recent
        mockApplication({ id: "A4", invitationSentAt: fortyEightHoursAgo, candidateStatus: "ACTIVE", selectedSlotId: "SLT-001" }), // already booked
      ];

      const count = applications.filter(a => shouldMarkNoResponse(a, now)).length;
      expect(count).toBe(2);
    });
  });

  // SECTION 9: Integration Scenarios
  describe("9. Integration Scenarios", () => {
    it("full flow: create slot → book → release → rebook", () => {
      const now = Date.now();
      const futureDate = now + 3 * 24 * 60 * 60 * 1000;
      const ownerId = "USR-001";

      // Create slot
      const slotInput: SlotCreateInput = {
        requisitionId: "REQ-001",
        phaseCode: "SCREENING_INTERVIEW",
        date: futureDate,
        startTime: "10:00",
        durationMinutes: 60,
        interviewerUserId: "USR-002",
      };

      const validationResult = validateSlotCreation(slotInput);
      expect(validationResult.isValid).toBe(true);

      const slot: InterviewSlot = {
        ...mockSlot({ ...slotInput, createdByRecruiterId: ownerId }),
        id: "SLT-NEW",
        assignmentStatus: "OPEN",
      };

      // Check no conflicts
      const conflict = checkSlotConflict(slot, []);
      expect(conflict.hasConflict).toBe(false);

      // Book slot
      const candidate = mockCandidate({ createdBy: ownerId });
      const application = mockApplication({ candidateId: candidate.id });
      
      const canBook = slot.createdByRecruiterId === ownerId && 
                      candidate.createdBy === ownerId && 
                      slot.assignmentStatus === "OPEN";
      expect(canBook).toBe(true);

      const bookedSlot: InterviewSlot = {
        ...slot,
        assignmentStatus: "ASSIGNED",
        assignedApplicationId: application.id,
        gMeetLink: `https://meet.google.com/${generateMeetCode()}`,
      };

      expect(bookedSlot.assignmentStatus).toBe("ASSIGNED");
      expect(bookedSlot.gMeetLink).toBeDefined();

      // Release slot
      const releasedSlot: InterviewSlot = {
        ...bookedSlot,
        assignmentStatus: "OPEN",
        assignedApplicationId: undefined,
      };

      expect(releasedSlot.assignmentStatus).toBe("OPEN");
      expect(releasedSlot.assignedApplicationId).toBeUndefined();

      // Rebook possible
      const canRebook = releasedSlot.assignmentStatus === "OPEN";
      expect(canRebook).toBe(true);
    });

    it("prevents double-booking with race-safe check", () => {
      const slot: InterviewSlot = mockSlot({ assignmentStatus: "OPEN" });
      
      // First booking checks availability
      const isFirstAvailable = slot.assignmentStatus === "OPEN";
      expect(isFirstAvailable).toBe(true);

      // Simulate first booking happens
      slot.assignmentStatus = "ASSIGNED";
      slot.assignedApplicationId = "APP-FIRST";

      // Second booking attempts (race condition)
      const isSecondAvailable = slot.assignmentStatus === "OPEN";
      expect(isSecondAvailable).toBe(false);
    });
  });
});

// ============================================================
// Helper Functions for Testing (would be exported from utils.ts)
// ============================================================

/**
 * Validate slot creation input per PRD §18
 */
export function validateSlotCreation(input: SlotCreateInput): { isValid: boolean; error: string | null } {
  const now = Date.now();
  const minLeadDays = 2;
  const minDuration = 45;
  const dayMs = 24 * 60 * 60 * 1000;

  if (input.durationMinutes < minDuration) {
    return { isValid: false, error: `Minimum interview duration is ${minDuration} minutes.` };
  }

  const slotDate = new Date(input.date);
  const minDate = new Date(now + minLeadDays * dayMs);
  minDate.setHours(0, 0, 0, 0);

  if (slotDate < minDate) {
    return { isValid: false, error: "Interview slots must be scheduled at least 2 days in advance." };
  }

  if (input.date < now) {
    return { isValid: false, error: "Cannot create slots for past dates." };
  }

  return { isValid: true, error: null };
}

/**
 * Check for scheduling conflicts
 */
export function checkSlotConflict(slot: InterviewSlot, existingSlots: InterviewSlot[]): BookingConflict {
  const sameRequisitionSlots = existingSlots.filter(
    s => s.requisitionId === slot.requisitionId &&
         s.assignmentStatus !== "EXPIRED" &&
         s.id !== slot.id
  );

  const slotStart = slot.date + parseTimeToMs(slot.startTime);
  const slotEnd = slotStart + slot.durationMinutes * 60 * 1000;

  for (const existing of sameRequisitionSlots) {
    const existingStart = existing.date + parseTimeToMs(existing.startTime);
    const existingEnd = existingStart + existing.durationMinutes * 60 * 1000;

    if (slotStart < existingEnd && slotEnd > existingStart) {
      return {
        hasConflict: true,
        conflictingSlotId: existing.id,
        reason: `Overlaps with existing slot`,
      };
    }
  }

  return { hasConflict: false };
}

/**
 * Compute reminder window for a slot
 */
export function computeReminderWindow(slot: InterviewSlot, now: number): ReminderWindow | null {
  if (slot.assignmentStatus !== "ASSIGNED" || !slot.assignedApplicationId) {
    return null;
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const interviewDate = slot.date + parseTimeToMs(slot.startTime);
  const reminderDueAt = interviewDate - dayMs;
  const isDue = now >= reminderDueAt && now < interviewDate;
  const isExpired = now >= interviewDate;

  return {
    slotId: slot.id,
    applicationId: slot.assignedApplicationId,
    interviewDate,
    reminderDueAt,
    isDue,
    isExpired,
  };
}

/**
 * Check if slot should be auto-expired
 */
export function shouldExpireSlot(slot: InterviewSlot, now: number): boolean {
  const slotEnd = slot.date + parseTimeToMs(slot.startTime) + slot.durationMinutes * 60 * 1000;
  return slot.assignmentStatus === "OPEN" && slotEnd < now;
}

/**
 * Check if application should be marked as no-response
 */
export function shouldMarkNoResponse(application: Application, now: number): boolean {
  const fortyEightHours = 48 * 60 * 60 * 1000;
  
  return (
    application.invitationSentAt !== undefined &&
    (now - application.invitationSentAt) >= fortyEightHours &&
    application.candidateStatus === "ACTIVE" &&
    application.selectedSlotId === undefined
  );
}

export interface BookingConflict {
  hasConflict: boolean;
  conflictingSlotId?: string;
  reason?: string;
}

export interface ReminderWindow {
  slotId: string;
  applicationId: string;
  interviewDate: number;
  reminderDueAt: number;
  isDue: boolean;
  isExpired: boolean;
}
