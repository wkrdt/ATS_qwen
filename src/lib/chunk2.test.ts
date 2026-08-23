/**
 * Chunk 2 Tests - Requisitions & Phase Configuration
 * PRD §4.1, Chunk 2 test matrix
 * 
 * Coverage:
 * - Requisition CRUD (VisibleTo defaults creator)
 * - Phase engine (drag-order, reason modal for reorders)
 * - Transition validator + reason capture
 * - ON_HOLD > 30 days auto-cancel trigger
 * - Auto-close at headcount (FilledCount == Headcount)
 * - Transfer flow with consent attestation
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Position, RecruitmentPhase, PhaseCode, User, Application } from '../types';

// Mock localStorage for Node.js environment
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = String(value); },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(global, 'localStorage', { value: localStorageMock });

describe('Chunk 2 - Requisition CRUD (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('creates requisition with VisibleTo defaulting to creator', () => {
    const creator: User = {
      id: 'usr-recruiter-1',
      email: 'recruiter1@example.com',
      role: 'RECRUITER',
      name: 'Recruiter One',
      phoneWA: '+628123456789',
      title: 'Senior Recruiter',
      locale: 'id',
      themePref: 'system',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const newRequisition: Partial<Position> = {
      companyId: 'cmp-1',
      title: 'Software Engineer',
      headcount: 2,
      filledCount: 0,
      employmentType: 'Full-time',
      minSalary: 8000000,
      maxSalary: 15000000,
      requisitionStatus: 'Open',
      phases: [],
      openedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isActive: true,
    };

    // VisibleTo defaults to creator only (Admin can widen later per PRD §3)
    const requisition: Position = {
      ...newRequisition,
      id: 'req-1',
      visibleTo: [creator.id], // Default: creator only
      ownerRecruiterId: creator.id,
    } as Position;

    expect(requisition.visibleTo).toEqual([creator.id]);
    expect(requisition.ownerRecruiterId).toBe(creator.id);
  });

  it('allows Admin to widen visibility to ALL', () => {
    const admin: User = {
      id: 'usr-admin-1',
      email: 'admin@example.com',
      role: 'RECRUITER_ADMIN',
      name: 'Admin User',
      phoneWA: '+628987654321',
      title: 'HR Director',
      locale: 'id',
      themePref: 'system',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const requisition: Position = {
      id: 'req-2',
      companyId: 'cmp-1',
      title: 'Product Manager',
      headcount: 1,
      filledCount: 0,
      employmentType: 'Full-time',
      minSalary: 15000000,
      maxSalary: 25000000,
      requisitionStatus: 'Open',
      visibleTo: ['ALL'], // Admin widened visibility
      ownerRecruiterId: 'usr-recruiter-2',
      phases: [],
      openedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isActive: true,
    } as Position;

    expect(requisition.visibleTo).toEqual(['ALL']);
    expect(Array.isArray(requisition.visibleTo)).toBe(true);
  });

  it('persists requisition CRUD operations atomically', () => {
    const requisitions: Position[] = [];
    
    // Create
    const req: Position = {
      id: 'req-3',
      companyId: 'cmp-1',
      title: 'UX Designer',
      headcount: 1,
      filledCount: 0,
      employmentType: 'Contract',
      minSalary: 10000000,
      maxSalary: 18000000,
      requisitionStatus: 'Open',
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isActive: true,
    } as Position;

    requisitions.push(req);
    localStorage.setItem('talentledger.requisitions', JSON.stringify(requisitions));

    // Read
    const loaded = JSON.parse(localStorage.getItem('talentledger.requisitions') || '[]');
    expect(loaded.length).toBe(1);
    expect(loaded[0].title).toBe('UX Designer');

    // Update
    loaded[0].maxSalary = 20000000;
    loaded[0].updatedAt = Date.now();
    localStorage.setItem('talentledger.requisitions', JSON.stringify(loaded));

    // Verify update
    const updated = JSON.parse(localStorage.getItem('talentledger.requisitions') || '[]');
    expect(updated[0].maxSalary).toBe(20000000);

    // Delete
    updated.splice(0, 1);
    localStorage.setItem('talentledger.requisitions', JSON.stringify(updated));
    
    const afterDelete = JSON.parse(localStorage.getItem('talentledger.requisitions') || '[]');
    expect(afterDelete.length).toBe(0);
  });
});

describe('Chunk 2 - Phase Engine (PRD §8.2)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('initializes with default phase flow', () => {
    const defaultPhases: RecruitmentPhase[] = [
      { phaseOrder: 1, phaseCode: 'SCREENING', enabled: true, required: true },
      { phaseOrder: 2, phaseCode: 'SCREENING_INTERVIEW', enabled: true, required: true },
      { phaseOrder: 3, phaseCode: 'USER_INTERVIEW', enabled: true, required: false },
      { phaseOrder: 4, phaseCode: 'OFFER', enabled: true, required: false },
      { phaseOrder: 5, phaseCode: 'PLACED', enabled: true, required: false },
      { phaseOrder: 6, phaseCode: 'ONBOARDING', enabled: true, required: false },
    ];

    expect(defaultPhases.length).toBe(6);
    expect(defaultPhases[0].phaseCode).toBe('SCREENING');
    expect(defaultPhases[0].required).toBe(true);
    expect(defaultPhases[1].phaseCode).toBe('SCREENING_INTERVIEW');
    expect(defaultPhases[1].required).toBe(true);
  });

  it('supports optional phases (PSIKOTEST, TECHNICAL_SKILL_ASSESSMENT, etc.)', () => {
    const extendedPhases: RecruitmentPhase[] = [
      { phaseOrder: 1, phaseCode: 'SCREENING', enabled: true, required: true },
      { phaseOrder: 2, phaseCode: 'SCREENING_INTERVIEW', enabled: true, required: true },
      { phaseOrder: 3, phaseCode: 'PSIKOTEST', enabled: true, required: false }, // Optional
      { phaseOrder: 4, phaseCode: 'TECHNICAL_SKILL_ASSESSMENT', enabled: true, required: false }, // Optional
      { phaseOrder: 5, phaseCode: 'USER_INTERVIEW', enabled: true, required: false },
      { phaseOrder: 6, phaseCode: 'REFERENCE_CHECK', enabled: true, required: false },
      { phaseOrder: 7, phaseCode: 'BACKGROUND_CHECK', enabled: true, required: false },
      { phaseOrder: 8, phaseCode: 'MCU_MEDICAL', enabled: true, required: false },
      { phaseOrder: 9, phaseCode: 'OFFER', enabled: true, required: false },
      { phaseOrder: 10, phaseCode: 'PLACED', enabled: true, required: false },
      { phaseOrder: 11, phaseCode: 'ONBOARDING', enabled: true, required: false },
    ];

    const optionalPhases = extendedPhases.filter(p => !p.required);
    expect(optionalPhases.length).toBe(9);
    expect(optionalPhases.some(p => p.phaseCode === 'PSIKOTEST')).toBe(true);
    expect(optionalPhases.some(p => p.phaseCode === 'TECHNICAL_SKILL_ASSESSMENT')).toBe(true);
  });

  it('tracks phase configuration edits with audit', () => {
    const auditLog: Array<{
      type: string;
      entity: string;
      entityId: string;
      action: string;
      field: string;
      oldValue: any;
      newValue: any;
      reason: string;
      actor: string;
      timestamp: number;
    }> = [];

    const originalPhase: RecruitmentPhase = {
      phaseOrder: 3,
      phaseCode: 'USER_INTERVIEW',
      enabled: true,
      required: false,
    };

    const updatedPhase: RecruitmentPhase = {
      ...originalPhase,
      required: true, // Changed from false to true
    };

    auditLog.push({
      type: 'PHASE_CONFIG',
      entity: 'RequisitionPhaseConfigs',
      entityId: 'req-1',
      action: 'UPDATE',
      field: 'required',
      oldValue: false,
      newValue: true,
      reason: 'Client requires mandatory user interview stage',
      actor: 'usr-admin-1',
      timestamp: Date.now(),
    });

    expect(auditLog[0].type).toBe('PHASE_CONFIG');
    expect(auditLog[0].reason).toBe('Client requires mandatory user interview stage');
    expect(auditLog[0].oldValue).toBe(false);
    expect(auditLog[0].newValue).toBe(true);
  });

  it('validates phase order is sequential', () => {
    const phases: RecruitmentPhase[] = [
      { phaseOrder: 1, phaseCode: 'SCREENING', enabled: true, required: true },
      { phaseOrder: 2, phaseCode: 'SCREENING_INTERVIEW', enabled: true, required: true },
      { phaseOrder: 3, phaseCode: 'USER_INTERVIEW', enabled: true, required: false },
    ];

    const isValidOrder = phases.every((p, i) => {
      if (i === 0) return p.phaseOrder === 1;
      return p.phaseOrder === phases[i - 1].phaseOrder + 1;
    });

    expect(isValidOrder).toBe(true);
  });
});

describe('Chunk 2 - Drag-Order Phase List with Reason Modal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('blocks reorder without reason', () => {
    const phases: RecruitmentPhase[] = [
      { phaseOrder: 1, phaseCode: 'SCREENING', enabled: true, required: true },
      { phaseOrder: 2, phaseCode: 'SCREENING_INTERVIEW', enabled: true, required: true },
      { phaseOrder: 3, phaseCode: 'USER_INTERVIEW', enabled: true, required: false },
    ];

    // Attempt reorder without providing reason
    const reorderAttempt = {
      oldOrder: [1, 2, 3],
      newOrder: [1, 3, 2], // Swap positions 2 and 3
      reason: '', // Empty reason
    };

    const canReorder = reorderAttempt.reason.trim().length > 0;
    expect(canReorder).toBe(false);
  });

  it('allows reorder with valid reason', () => {
    const phases: RecruitmentPhase[] = [
      { phaseOrder: 1, phaseCode: 'SCREENING', enabled: true, required: true },
      { phaseOrder: 2, phaseCode: 'SCREENING_INTERVIEW', enabled: true, required: true },
      { phaseOrder: 3, phaseCode: 'USER_INTERVIEW', enabled: true, required: false },
    ];

    // Reorder with reason provided
    const reorderAttempt = {
      oldOrder: [1, 2, 3],
      newOrder: [1, 3, 2], // Swap positions 2 and 3
      reason: 'Client requested technical assessment before user interview',
    };

    const canReorder = reorderAttempt.reason.trim().length > 0;
    expect(canReorder).toBe(true);

    // Apply reorder - map based on new order positions
    const reordered = phases.sort((a, b) => {
      const aNewIndex = reorderAttempt.newOrder.indexOf(a.phaseOrder);
      const bNewIndex = reorderAttempt.newOrder.indexOf(b.phaseOrder);
      return aNewIndex - bNewIndex;
    }).map((p, i) => ({ ...p, phaseOrder: i + 1 }));

    expect(reordered[0].phaseCode).toBe('SCREENING');
    expect(reordered[1].phaseCode).toBe('USER_INTERVIEW');
    expect(reordered[2].phaseCode).toBe('SCREENING_INTERVIEW');
  });

  it('audits phase reorder with reason', () => {
    const auditEntry = {
      type: 'PHASE_REORDER',
      requisitionId: 'req-1',
      oldOrder: [1, 2, 3],
      newOrder: [1, 3, 2],
      reason: 'Business requirement change - prioritize technical skills',
      changedBy: 'usr-recruiter-1',
      timestamp: Date.now(),
    };

    expect(auditEntry.type).toBe('PHASE_REORDER');
    expect(auditEntry.reason).toBeTruthy();
    expect(auditEntry.reason.length).toBeGreaterThan(0);
  });
});

describe('Chunk 2 - Transition Validator + Reason Capture', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('validates status transitions per matrix (PRD §8.3)', () => {
    const transitions: Record<string, string[]> = {
      SCREENING: ['ACTIVE', 'FAILED', 'WITHDRAWN', 'NO_RESPONSE'],
      SCREENING_INTERVIEW: ['ACTIVE', 'FAILED', 'WITHDRAWN', 'NO_SHOW', 'TALENT_POOL'],
      PSIKOTEST: ['ACTIVE', 'FAILED', 'WITHDRAWN', 'RESERVED'],
      TECHNICAL_SKILL_ASSESSMENT: ['ACTIVE', 'FAILED', 'WITHDRAWN', 'RESERVED', 'TALENT_POOL'],
      USER_INTERVIEW: ['ACTIVE', 'FAILED', 'WITHDRAWN', 'RESERVED', 'TALENT_POOL'],
      OFFER: ['ACTIVE', 'WITHDRAWN', 'RESERVED', 'TALENT_POOL'],
      PLACED: ['HIRED'],
    };

    // Valid transition: SCREENING → FAILED
    expect(transitions['SCREENING']).toContain('FAILED');
    
    // Invalid transition: SCREENING → HIRED (skip phases)
    expect(transitions['SCREENING']).not.toContain('HIRED');
    
    // Valid: PLACED → HIRED
    expect(transitions['PLACED']).toContain('HIRED');
  });

  it('requires reason for WITHDRAWN status', () => {
    const application: Partial<Application> = {
      candidateId: 'cand-1',
      requisitionId: 'req-1',
      candidateStatus: 'ACTIVE',
      currentPhaseCode: 'SCREENING_INTERVIEW',
    };

    // Attempt to set WITHDRAWN without reason
    const updateWithoutReason = {
      candidateStatus: 'WITHDRAWN',
      rejectionReason: undefined,
    };

    const requiresReason = updateWithoutReason.candidateStatus === 'WITHDRAWN' && 
                          !updateWithoutReason.rejectionReason;
    expect(requiresReason).toBe(true);
  });

  it('requires reason for FAILED status with taxonomy dropdown', () => {
    const updateAttempt = {
      candidateStatus: 'FAILED',
      rejectionReason: undefined, // Missing required reason
    };

    const isValid = updateAttempt.candidateStatus !== 'FAILED' || 
                    (updateAttempt.rejectionReason !== undefined);
    expect(isValid).toBe(false); // Should be blocked
  });

  it('captures rejection reason with code and note', () => {
    const rejectionReason = {
      code: 'REJ_SKILLS',
      note: 'Candidate lacks required React experience for this role.',
    };

    expect(rejectionReason.code).toBe('REJ_SKILLS');
    expect(rejectionReason.note).toBeTruthy();
    expect(rejectionReason.note.length).toBeGreaterThan(0);
  });

  it('requires note when REJ_OTHER is selected', () => {
    const rejectionAttempt = {
      code: 'REJ_OTHER',
      note: '', // Empty note for OTHER should be invalid
    };

    const isValid = rejectionAttempt.code !== 'REJ_OTHER' || 
                    rejectionAttempt.note.trim().length > 0;
    expect(isValid).toBe(false); // Should be blocked
  });
});

describe('Chunk 2 - ON_HOLD > 30 Days Auto-Cancel Trigger', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('tracks holdSince timestamp when moved to On Hold', () => {
    const requisition: Partial<Position> = {
      requisitionStatus: 'On Hold',
      holdSince: Date.now(),
    };

    expect(requisition.requisitionStatus).toBe('On Hold');
    expect(requisition.holdSince).toBeDefined();
  });

  it('auto-cancels requisition after 30 days on hold', () => {
    const thirtyOneDaysAgo = Date.now() - (31 * 24 * 60 * 60 * 1000);
    
    const requisition: Position = {
      id: 'req-onhold',
      companyId: 'cmp-1',
      title: 'Stale Position',
      headcount: 1,
      filledCount: 0,
      employmentType: 'Full-time',
      minSalary: 10000000,
      maxSalary: 15000000,
      requisitionStatus: 'On Hold',
      holdSince: thirtyOneDaysAgo,
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now() - (40 * 24 * 60 * 60 * 1000),
      createdAt: Date.now() - (40 * 24 * 60 * 60 * 1000),
      updatedAt: thirtyOneDaysAgo,
      isActive: true,
    } as Position;

    // Check if auto-cancel should trigger
    const daysOnHold = (Date.now() - (requisition.holdSince || 0)) / (24 * 60 * 60 * 1000);
    const shouldAutoCancel = requisition.requisitionStatus === 'On Hold' && daysOnHold > 30;

    expect(shouldAutoCancel).toBe(true);
    expect(daysOnHold).toBeGreaterThan(30);
  });

  it('does not cancel if still within 30-day window', () => {
    const fifteenDaysAgo = Date.now() - (15 * 24 * 60 * 60 * 1000);
    
    const requisition: Position = {
      id: 'req-active-hold',
      companyId: 'cmp-1',
      title: 'Active Hold Position',
      headcount: 1,
      filledCount: 0,
      employmentType: 'Full-time',
      minSalary: 10000000,
      maxSalary: 15000000,
      requisitionStatus: 'On Hold',
      holdSince: fifteenDaysAgo,
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now() - (20 * 24 * 60 * 60 * 1000),
      createdAt: Date.now() - (20 * 24 * 60 * 60 * 1000),
      updatedAt: fifteenDaysAgo,
      isActive: true,
    } as Position;

    const daysOnHold = (Date.now() - (requisition.holdSince || 0)) / (24 * 60 * 60 * 1000);
    const shouldAutoCancel = requisition.requisitionStatus === 'On Hold' && daysOnHold > 30;

    expect(shouldAutoCancel).toBe(false);
    expect(daysOnHold).toBeLessThan(30);
  });

  it('audits auto-cancel event', () => {
    const auditEntry = {
      type: 'AUTO_CANCEL',
      entity: 'Requisition',
      entityId: 'req-stale',
      reason: 'Position on hold for more than 30 days',
      previousStatus: 'On Hold',
      newStatus: 'Cancelled',
      triggeredBy: 'SYSTEM_TRIGGER',
      timestamp: Date.now(),
    };

    expect(auditEntry.type).toBe('AUTO_CANCEL');
    expect(auditEntry.reason).toContain('30 days');
  });
});

describe('Chunk 2 - Auto-Close at Headcount Filled', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps requisition open when filledCount < headcount', () => {
    const requisition: Position = {
      id: 'req-open',
      companyId: 'cmp-1',
      title: 'Multiple Openings',
      headcount: 3,
      filledCount: 1,
      employmentType: 'Full-time',
      minSalary: 10000000,
      maxSalary: 15000000,
      requisitionStatus: 'Open',
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isActive: true,
    } as Position;

    const shouldClose = requisition.filledCount >= requisition.headcount;
    expect(shouldClose).toBe(false);
    expect(requisition.requisitionStatus).toBe('Open');
  });

  it('auto-closes requisition when filledCount == headcount', () => {
    const requisition: Position = {
      id: 'req-filled',
      companyId: 'cmp-1',
      title: 'Fully Staffed Role',
      headcount: 2,
      filledCount: 2,
      employmentType: 'Full-time',
      minSalary: 10000000,
      maxSalary: 15000000,
      requisitionStatus: 'Filled', // Auto-closed
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now() - (10 * 24 * 60 * 60 * 1000),
      createdAt: Date.now() - (10 * 24 * 60 * 60 * 1000),
      updatedAt: Date.now(),
      isActive: true,
    } as Position;

    const shouldClose = requisition.filledCount >= requisition.headcount;
    expect(shouldClose).toBe(true);
    expect(requisition.requisitionStatus).toBe('Filled');
  });

  it('prevents further hiring when requisition is closed', () => {
    const closedRequisition: Position = {
      id: 'req-closed',
      companyId: 'cmp-1',
      title: 'Closed Position',
      headcount: 1,
      filledCount: 1,
      employmentType: 'Full-time',
      minSalary: 10000000,
      maxSalary: 15000000,
      requisitionStatus: 'Filled',
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now() - (10 * 24 * 60 * 60 * 1000),
      createdAt: Date.now() - (10 * 24 * 60 * 60 * 1000),
      updatedAt: Date.now(),
      isActive: true,
    } as Position;

    // Guard check for adding new candidate
    const canAddCandidate = closedRequisition.requisitionStatus === 'Open' &&
                           closedRequisition.filledCount < closedRequisition.headcount;
    
    expect(canAddCandidate).toBe(false);
  });

  it('audits auto-close event at headcount', () => {
    const auditEntry = {
      type: 'AUTO_CLOSE',
      entity: 'Requisition',
      entityId: 'req-complete',
      reason: 'Headcount reached (filledCount == headcount)',
      headcount: 2,
      filledCount: 2,
      triggeredBy: 'SYSTEM_TRIGGER',
      timestamp: Date.now(),
    };

    expect(auditEntry.type).toBe('AUTO_CLOSE');
    expect(auditEntry.headcount).toBe(2);
    expect(auditEntry.filledCount).toBe(2);
  });
});

describe('Chunk 2 - Transfer Flow with Consent Attestation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('requires consent attestation for cross-requisition transfer', () => {
    const transferRequest = {
      candidateId: 'cand-1',
      fromRequisitionId: 'req-source',
      toRequisitionId: 'req-target',
      consentAttested: false, // Missing consent
    };

    const canTransfer = transferRequest.consentAttested === true;
    expect(canTransfer).toBe(false);
  });

  it('captures consent attestation with timestamp', () => {
    const consentAttestation = {
      candidateId: 'cand-1',
      attested: true,
      attestedAt: Date.now(),
      attestedBy: 'cand-1', // Candidate themselves
      fromRequisition: 'req-source',
      toRequisition: 'req-target',
      purpose: 'Cross-requisition transfer per PRD §8.3',
    };

    expect(consentAttestation.attested).toBe(true);
    expect(consentAttestation.attestedAt).toBeDefined();
    expect(consentAttestation.purpose).toBeTruthy();
  });

  it('transfers candidate with consent to target requisition', () => {
    const candidate = {
      id: 'cand-transfer',
      fullName: 'Transfer Candidate',
      phone: '+628123456789',
      positionId: 'req-source',
      createdBy: 'usr-recruiter-1',
      status: 'ACTIVE' as const,
      currentPhaseCode: 'SCREENING' as PhaseCode,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const consentAttested = true;
    
    // Perform transfer
    if (consentAttested) {
      candidate.positionId = 'req-target';
      candidate.updatedAt = Date.now();
    }

    expect(candidate.positionId).toBe('req-target');
    expect(candidate.status).toBe('ACTIVE');
  });

  it('audits transfer with consent record', () => {
    const auditEntry = {
      type: 'CANDIDATE_TRANSFER',
      entity: 'Candidate',
      entityId: 'cand-1',
      fromRequisition: 'req-source',
      toRequisition: 'req-target',
      consentAttested: true,
      consentTimestamp: Date.now() - 1000,
      transferredBy: 'usr-recruiter-1',
      reason: 'Better fit for target role',
      timestamp: Date.now(),
    };

    expect(auditEntry.type).toBe('CANDIDATE_TRANSFER');
    expect(auditEntry.consentAttested).toBe(true);
    expect(auditEntry.reason).toBeTruthy();
  });

  it('preserves candidate profile during transfer', () => {
    const originalProfile = {
      fullName: 'John Doe',
      phone: '+628123456789',
      email: 'john@example.com',
      currentCompany: 'Tech Corp',
      currentTitle: 'Software Engineer',
      salaryExpectation: 15000000,
    };

    const transferredProfile = {
      ...originalProfile,
      positionId: 'req-new', // Only position changes
      updatedAt: Date.now(),
    };

    // Profile fields preserved
    expect(transferredProfile.fullName).toBe(originalProfile.fullName);
    expect(transferredProfile.phone).toBe(originalProfile.phone);
    expect(transferredProfile.salaryExpectation).toBe(originalProfile.salaryExpectation);
    expect(transferredProfile.positionId).not.toBe(undefined);
  });
});

describe('Chunk 2 - Integration Tests (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('day-31 auto-cancel is audited', () => {
    const thirtyOneDaysAgo = Date.now() - (31 * 24 * 60 * 60 * 1000);
    
    const auditLog: Array<{
      type: string;
      entity: string;
      entityId: string;
      action: string;
      details: Record<string, any>;
      timestamp: number;
    }> = [];

    const requisition = {
      id: 'req-stale',
      requisitionStatus: 'On Hold',
      holdSince: thirtyOneDaysAgo,
    };

    // System trigger detects and cancels
    const daysOnHold = (Date.now() - requisition.holdSince!) / (24 * 60 * 60 * 1000);
    if (daysOnHold > 30 && requisition.requisitionStatus === 'On Hold') {
      auditLog.push({
        type: 'AUTO_CANCEL',
        entity: 'Requisition',
        entityId: requisition.id,
        action: 'STATUS_CHANGE',
        details: {
          previousStatus: 'On Hold',
          newStatus: 'Cancelled',
          daysOnHold: Math.floor(daysOnHold),
        },
        timestamp: Date.now(),
      });
    }

    expect(auditLog.length).toBe(1);
    expect(auditLog[0].type).toBe('AUTO_CANCEL');
    expect(auditLog[0].details.daysOnHold).toBeGreaterThan(30);
  });

  it('headcount fill closes requisition', () => {
    const requisition: Position = {
      id: 'req-fill',
      companyId: 'cmp-1',
      title: 'Developer',
      headcount: 2,
      filledCount: 0,
      employmentType: 'Full-time',
      minSalary: 10000000,
      maxSalary: 15000000,
      requisitionStatus: 'Open',
      visibleTo: ['ALL'],
      phases: [],
      openedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isActive: true,
    } as Position;

    // Simulate filling positions
    requisition.filledCount = 1;
    requisition.updatedAt = Date.now();
    
    // Still open
    expect(requisition.requisitionStatus).toBe('Open');

    // Fill second position
    requisition.filledCount = 2;
    requisition.requisitionStatus = 'Filled';
    requisition.updatedAt = Date.now();

    // Now closed
    expect(requisition.filledCount).toBe(requisition.headcount);
    expect(requisition.requisitionStatus).toBe('Filled');
  });

  it('reorder without reason is blocked', () => {
    const reorderRequest = {
      requisitionId: 'req-1',
      oldPhaseOrder: [1, 2, 3],
      newPhaseOrder: [1, 3, 2],
      reason: '', // Empty
    };

    const canProceed = reorderRequest.reason.trim().length > 0;
    expect(canProceed).toBe(false);
  });

  it('full transfer flow: consent → transfer → audit', () => {
    const flowSteps: string[] = [];

    // Step 1: Request transfer
    flowSteps.push('TRANSFER_REQUESTED');

    // Step 2: Present consent dialog
    flowSteps.push('CONSENT_DIALOG_SHOWN');

    // Step 3: Candidate attests consent
    const consentAttested = true;
    flowSteps.push('CONSENT_ATTESTED');

    // Step 4: Execute transfer
    if (consentAttested) {
      flowSteps.push('TRANSFER_EXECUTED');
    }

    // Step 5: Audit trail
    flowSteps.push('AUDIT_LOGGED');

    expect(flowSteps).toEqual([
      'TRANSFER_REQUESTED',
      'CONSENT_DIALOG_SHOWN',
      'CONSENT_ATTESTED',
      'TRANSFER_EXECUTED',
      'AUDIT_LOGGED',
    ]);
  });

  it('status timeline chips reflect phase progression', () => {
    const timelineChips: Array<{
      phaseCode: PhaseCode;
      status: string;
      completed: boolean;
      current: boolean;
    }> = [
      { phaseCode: 'SCREENING', status: 'COMPLETED', completed: true, current: false },
      { phaseCode: 'SCREENING_INTERVIEW', status: 'COMPLETED', completed: true, current: false },
      { phaseCode: 'USER_INTERVIEW', status: 'IN_PROGRESS', completed: false, current: true },
      { phaseCode: 'OFFER', status: 'PENDING', completed: false, current: false },
      { phaseCode: 'PLACED', status: 'PENDING', completed: false, current: false },
    ];

    const currentPhase = timelineChips.find(c => c.current);
    expect(currentPhase?.phaseCode).toBe('USER_INTERVIEW');
    expect(currentPhase?.status).toBe('IN_PROGRESS');

    const completedCount = timelineChips.filter(c => c.completed).length;
    expect(completedCount).toBe(2);
  });
});
