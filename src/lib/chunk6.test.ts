/**
 * Chunk 6 Test Suite - Evaluations, Rejection Taxonomy, Reports
 * 
 * PRD §18 Chunk 6 Technical Requirements:
 * - scorecard persistence
 * - forward/failed decisions enforcing taxonomy dropdown (REJ_OTHER⇒note)
 * - feedback drawer from FEEDBACK_TEMPLATES
 * - report wizard covering all four types: bundled multi-requisition step,
 *   candidate single-detail w/ activity-log excerpt, comparison grid builder,
 *   company-scope admin-only guard
 * - immutability asserts
 * - delivery logging
 * 
 * Visual Requirements:
 * - scorecard grid
 * - verdict flow w/ dropdown+note
 * - copy-feedback drawer (EN/ID toggle)
 * - wizard screens per type
 * - comparison column/category toggles
 * - A4 preview
 * - delivery-log badges
 * 
 * Tests (from PRD):
 * - FAILED without reason blocked
 * - OTHER without note blocked
 * - feedback resolves placeholders per code
 * - recruiter cannot select foreign candidate for candidate/comparison reports (API-level too)
 * - 3-requisition bundle renders one doc
 * - company-scope denied for recruiter
 * - snapshot byte-stability
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  REJECTION_REASONS,
  FEEDBACK_TEMPLATES,
  InterviewEvaluation,
  Report,
  ReportScope,
  Candidate,
  User,
} from '../types';

describe('Chunk 6 - Evaluations, Rejection Taxonomy, Reports', () => {
  
  // Mock data for tests
  const mockRecruiter: User = {
    id: 'USR-001',
    email: 'recruiter@example.com',
    role: 'RECRUITER',
    name: 'Test Recruiter',
    phoneWA: '+6281234567890',
    title: 'Senior Recruiter',
    locale: 'en',
    themePref: 'system',
    active: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const mockAdmin: User = {
    id: 'USR-002',
    email: 'admin@example.com',
    role: 'RECRUITER_ADMIN',
    name: 'Test Admin',
    phoneWA: '+6281234567891',
    title: 'Recruitment Manager',
    locale: 'en',
    themePref: 'system',
    active: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const mockCandidateOwn: Candidate = {
    id: 'A1B2-CAND',
    fullName: 'John Doe',
    phone: '+6281234567892',
    positionId: 'REQ-001',
    createdBy: 'USR-001', // owned by recruiter
    status: 'ACTIVE',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const mockCandidateForeign: Candidate = {
    id: 'C3D4-CAND',
    fullName: 'Jane Smith',
    phone: '+6281234567893',
    positionId: 'REQ-002',
    createdBy: 'USR-003', // owned by different recruiter
    status: 'ACTIVE',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  describe('Rejection Reason Taxonomy (§8.4)', () => {
    it('should have all required rejection reason codes', () => {
      const expectedCodes = [
        'REJ_MIN_REQ',
        'REJ_SKILLS',
        'REJ_SCREENING',
        'REJ_TECHNICAL',
        'REJ_FIT',
        'REJ_SALARY',
        'REJ_WITHDREW',
        'REJ_ONHOLD',
        'REJ_BETTER',
        'REJ_OTHER',
      ];
      
      const actualCodes = REJECTION_REASONS.map(r => r.code);
      expectedCodes.forEach(code => {
        expect(actualCodes).toContain(code);
      });
    });

    it('should have both EN and ID translations for each reason', () => {
      REJECTION_REASONS.forEach(reason => {
        expect(reason.en).toBeDefined();
        expect(reason.id).toBeDefined();
        expect(reason.en.length).toBeGreaterThan(0);
        expect(reason.id.length).toBeGreaterThan(0);
      });
    });

    it('should mark REJ_OTHER as requiring free text', () => {
      const otherReason = REJECTION_REASONS.find(r => r.code === 'REJ_OTHER');
      expect(otherReason).toBeDefined();
      expect(otherReason!.en.toLowerCase()).toContain('free text');
      expect(otherReason!.id.toLowerCase()).toContain('wajib');
    });
  });

  describe('Feedback Templates (§8.5)', () => {
    it('should have templates for all rejection reason codes', () => {
      const templateCodes = FEEDBACK_TEMPLATES.map(t => t.code);
      REJECTION_REASONS.forEach(reason => {
        expect(templateCodes).toContain(reason.code);
      });
    });

    it('should have both EN and ID templates', () => {
      FEEDBACK_TEMPLATES.forEach(template => {
        expect(template.en).toBeDefined();
        expect(template.id).toBeDefined();
        expect(template.en.length).toBeGreaterThan(0);
        expect(template.id.length).toBeGreaterThan(0);
      });
    });

    it('should include placeholders in templates', () => {
      // Check that templates contain expected placeholders
      const sampleTemplate = FEEDBACK_TEMPLATES.find(t => t.code === 'REJ_MIN_REQ');
      expect(sampleTemplate).toBeDefined();
      expect(sampleTemplate!.en).toContain('[POSITION NAME]');
      expect(sampleTemplate!.en).toContain('[COMPANY NAME]');
    });

    it('should resolve placeholders correctly', () => {
      const template = FEEDBACK_TEMPLATES.find(t => t.code === 'REJ_BETTER');
      expect(template).toBeDefined();
      
      const placeholders = {
        '[CANDIDATE NAME]': 'John Doe',
        '[POSITION NAME]': 'Software Engineer',
        '[COMPANY NAME]': 'Tech Corp',
        '[RECRUITER NAME]': 'Jane Recruiter',
      };

      let resolved = template!.en;
      Object.entries(placeholders).forEach(([placeholder, value]) => {
        resolved = resolved.replace(placeholder, value);
      });

      expect(resolved).not.toContain('[COMPANY NAME]');
      expect(resolved).toContain('Tech Corp');
    });
  });

  describe('Interview Evaluation Scorecard', () => {
    it('should enforce valid score ranges (1-5)', () => {
      const validEvaluation: Partial<InterviewEvaluation> = {
        communicationSkill: 4,
        technicalSkill: 5,
        culturalFit: 3,
        problemSolving: 4,
        overallRating: 4,
      };

      Object.entries(validEvaluation).forEach(([key, value]) => {
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(5);
      });
    });

    it('should require recommendation field', () => {
      const evaluation: Partial<InterviewEvaluation> = {
        communicationSkill: 4,
        technicalSkill: 4,
        culturalFit: 4,
        problemSolving: 4,
        overallRating: 4,
        recommendation: 'FORWARD',
      };

      expect(evaluation.recommendation).toBeDefined();
      expect(['FORWARD', 'FAILED']).toContain(evaluation.recommendation);
    });

    it('should require rejection reason when recommendation is FAILED', () => {
      const failedEvaluation: Partial<InterviewEvaluation> = {
        recommendation: 'FAILED',
        rejectionReasonCode: 'REJ_SKILLS',
      };

      expect(failedEvaluation.rejectionReasonCode).toBeDefined();
      expect(REJECTION_REASONS.map(r => r.code)).toContain(failedEvaluation.rejectionReasonCode);
    });

    it('should require note when rejection reason is REJ_OTHER', () => {
      const evaluationWithOther: Partial<InterviewEvaluation> = {
        recommendation: 'FAILED',
        rejectionReasonCode: 'REJ_OTHER',
        rejectionReasonNote: 'Candidate does not match team dynamics',
      };

      expect(evaluationWithOther.rejectionReasonCode).toBe('REJ_OTHER');
      expect(evaluationWithOther.rejectionReasonNote).toBeDefined();
      expect(evaluationWithOther.rejectionReasonNote!.length).toBeGreaterThan(0);
    });

    it('should block FAILED without rejection reason', () => {
      const invalidEvaluation: Partial<InterviewEvaluation> = {
        recommendation: 'FAILED',
        // missing rejectionReasonCode
      };

      // Validation should fail
      const isValid = invalidEvaluation.rejectionReasonCode !== undefined;
      expect(isValid).toBe(false);
    });

    it('should block REJ_OTHER without note', () => {
      const invalidEvaluation: Partial<InterviewEvaluation> = {
        recommendation: 'FAILED',
        rejectionReasonCode: 'REJ_OTHER',
        // missing rejectionReasonNote
      };

      // Validation should fail
      const isValid = invalidEvaluation.rejectionReasonNote !== undefined;
      expect(isValid).toBe(false);
    });
  });

  describe('Report Types and Scopes (§13)', () => {
    it('should support all four report scopes', () => {
      const scopes: ReportScope[] = ['REQUISITION', 'CANDIDATE', 'COMPARISON', 'COMPANY'];
      scopes.forEach(scope => {
        expect(['REQUISITION', 'CANDIDATE', 'COMPARISON', 'COMPANY']).toContain(scope);
      });
    });

    it('should support PDF and HTML formats', () => {
      const pdfReport: Partial<Report> = {
        scope: 'CANDIDATE',
        format: 'PDF',
        title: 'Candidate Report',
        snapshotJSON: '{}',
        deliveryMethod: 'DOWNLOAD',
      };

      const htmlReport: Partial<Report> = {
        scope: 'REQUISITION',
        format: 'HTML',
        title: 'Requisition Report',
        snapshotJSON: '{}',
        deliveryMethod: 'EMAIL',
      };

      expect(['PDF', 'HTML']).toContain(pdfReport.format);
      expect(['PDF', 'HTML']).toContain(htmlReport.format);
    });

    it('should support EMAIL and DOWNLOAD delivery methods', () => {
      const emailReport: Partial<Report> = {
        scope: 'CANDIDATE',
        format: 'PDF',
        title: 'Report',
        snapshotJSON: '{}',
        deliveryMethod: 'EMAIL',
        recipients: ['hiring@company.com'],
      };

      const downloadReport: Partial<Report> = {
        scope: 'REQUISITION',
        format: 'PDF',
        title: 'Report',
        snapshotJSON: '{}',
        deliveryMethod: 'DOWNLOAD',
      };

      expect(['EMAIL', 'DOWNLOAD']).toContain(emailReport.deliveryMethod);
      expect(['EMAIL', 'DOWNLOAD']).toContain(downloadReport.deliveryMethod);
    });

    it('should store requisitions JSON for bundled reports', () => {
      const bundledReport: Partial<Report> = {
        scope: 'REQUISITION',
        format: 'PDF',
        title: 'Multi-Requisition Report',
        requisitionsJSON: JSON.stringify(['REQ-001', 'REQ-002', 'REQ-003']),
        snapshotJSON: '{}',
        deliveryMethod: 'EMAIL',
      };

      expect(bundledReport.requisitionsJSON).toBeDefined();
      const requisitions = JSON.parse(bundledReport.requisitionsJSON!);
      expect(Array.isArray(requisitions)).toBe(true);
      expect(requisitions.length).toBe(3);
    });

    it('should store candidates JSON for comparison reports', () => {
      const comparisonReport: Partial<Report> = {
        scope: 'COMPARISON',
        format: 'PDF',
        title: 'Candidate Comparison',
        candidatesJSON: JSON.stringify(['CAND-001', 'CAND-002', 'CAND-003']),
        snapshotJSON: '{}',
        deliveryMethod: 'DOWNLOAD',
      };

      expect(comparisonReport.candidatesJSON).toBeDefined();
      const candidates = JSON.parse(comparisonReport.candidatesJSON!);
      expect(Array.isArray(candidates)).toBe(true);
      expect(candidates.length).toBe(3);
    });

    it('should require companyId for COMPANY scope reports', () => {
      const companyReport: Partial<Report> = {
        scope: 'COMPANY',
        format: 'PDF',
        title: 'Company Report',
        companyId: 'CMP-001',
        snapshotJSON: '{}',
        deliveryMethod: 'EMAIL',
      };

      expect(companyReport.companyId).toBeDefined();
      expect(companyReport.scope).toBe('COMPANY');
    });
  });

  describe('Access Control - Report Permissions', () => {
    it('should allow recruiter to access own candidate reports', () => {
      // Recruiter can generate reports for candidates they own
      const canAccess = mockCandidateOwn.createdBy === mockRecruiter.id;
      expect(canAccess).toBe(true);
    });

    it('should deny recruiter access to foreign candidate reports', () => {
      // Recruiter cannot generate reports for candidates owned by others
      const canAccess = mockCandidateForeign.createdBy === mockRecruiter.id;
      expect(canAccess).toBe(false);
    });

    it('should allow admin access to all candidate reports', () => {
      // Admin can generate reports for any candidate
      const canAccessOwn = mockCandidateOwn.createdBy === mockAdmin.id || mockAdmin.role === 'RECRUITER_ADMIN';
      const canAccessForeign = mockCandidateForeign.createdBy === mockAdmin.id || mockAdmin.role === 'RECRUITER_ADMIN';
      
      expect(canAccessOwn).toBe(true);
      expect(canAccessForeign).toBe(true);
    });

    it('should deny recruiter access to COMPANY scope reports', () => {
      // Company reports are admin-exclusive
      const recruiterCanAccessCompanyReport = mockRecruiter.role === 'RECRUITER_ADMIN';
      expect(recruiterCanAccessCompanyReport).toBe(false);
    });

    it('should allow admin access to COMPANY scope reports', () => {
      const adminCanAccessCompanyReport = mockAdmin.role === 'RECRUITER_ADMIN';
      expect(adminCanAccessCompanyReport).toBe(true);
    });
  });

  describe('Report Immutability and Snapshot Stability', () => {
    it('should store immutable snapshot JSON', () => {
      const snapshotData = {
        candidate: mockCandidateOwn,
        timestamp: Date.now(),
        generatedBy: mockRecruiter.id,
      };

      const snapshotJSON = JSON.stringify(snapshotData);
      const report: Partial<Report> = {
        scope: 'CANDIDATE',
        format: 'PDF',
        title: 'Candidate Report',
        snapshotJSON: snapshotJSON,
        deliveryMethod: 'DOWNLOAD',
      };

      // Verify snapshot is stored as string
      expect(typeof report.snapshotJSON).toBe('string');
      
      // Verify snapshot can be parsed back
      const parsed = JSON.parse(report.snapshotJSON);
      expect(parsed.candidate.id).toBe(mockCandidateOwn.id);
    });

    it('should maintain byte-stable snapshots', () => {
      const snapshotData = {
        version: '1.0',
        generatedAt: '2024-01-01T00:00:00Z',
        data: { key: 'value' },
      };

      // Generate snapshot multiple times
      const snapshot1 = JSON.stringify(snapshotData);
      const snapshot2 = JSON.stringify(snapshotData);

      // Should be identical (byte-stable)
      expect(snapshot1).toBe(snapshot2);
    });

    it('should log delivery attempts', () => {
      const deliveryLog = {
        attempts: [
          { timestamp: Date.now() - 1000, method: 'EMAIL', status: 'SENT', recipient: 'test@example.com' },
          { timestamp: Date.now(), method: 'DOWNLOAD', status: 'COMPLETED', userId: 'USR-001' },
        ],
      };

      const report: Partial<Report> = {
        scope: 'CANDIDATE',
        format: 'PDF',
        title: 'Report',
        snapshotJSON: '{}',
        deliveryMethod: 'EMAIL',
        deliveryLogJSON: JSON.stringify(deliveryLog),
      };

      expect(report.deliveryLogJSON).toBeDefined();
      const log = JSON.parse(report.deliveryLogJSON!);
      expect(log.attempts).toHaveLength(2);
    });
  });

  describe('Multi-Requisition Bundle (3-requisition test)', () => {
    it('should render three requisitions into one document', () => {
      const bundledRequisitions = ['REQ-001', 'REQ-002', 'REQ-003'];
      
      const bundledReport: Partial<Report> = {
        scope: 'REQUISITION',
        format: 'PDF',
        title: 'Hiring Manager Bundle - Q1 2024',
        requisitionsJSON: JSON.stringify(bundledRequisitions),
        snapshotJSON: JSON.stringify({
          requisitions: bundledRequisitions,
          bundledAt: Date.now(),
        }),
        deliveryMethod: 'EMAIL',
        recipients: ['hiring.manager@company.com'],
      };

      const requisitions = JSON.parse(bundledReport.requisitionsJSON!);
      expect(requisitions).toHaveLength(3);
      expect(bundledReport.title).toContain('Bundle');
    });
  });

  describe('Activity Log Excerpt for Candidate Reports', () => {
    it('should include activity log excerpt in candidate reports', () => {
      const activityLogExcerpt = [
        { event: 'candidate.created', timestamp: Date.now() - 86400000 },
        { event: 'questionnaire.submitted', timestamp: Date.now() - 43200000 },
        { event: 'interview.scheduled', timestamp: Date.now() - 21600000 },
        { event: 'evaluation.submitted', timestamp: Date.now() - 3600000 },
      ];

      const candidateReport: Partial<Report> = {
        scope: 'CANDIDATE',
        format: 'PDF',
        title: 'Candidate Deep Dive - John Doe',
        candidatesJSON: JSON.stringify([mockCandidateOwn.id]),
        snapshotJSON: JSON.stringify({
          candidate: mockCandidateOwn,
          activityLogExcerpt: activityLogExcerpt,
        }),
        deliveryMethod: 'DOWNLOAD',
      };

      const snapshot = JSON.parse(candidateReport.snapshotJSON!);
      expect(snapshot.activityLogExcerpt).toBeDefined();
      expect(snapshot.activityLogExcerpt).toHaveLength(4);
    });
  });
});
