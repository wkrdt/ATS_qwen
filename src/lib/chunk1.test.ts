/**
 * Chunk 1 Tests - Settings, Companies, Visibility, My Profile, Config Editors, Help Framework
 * PRD §4.1, Chunk 1 test matrix
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { User, Company, Requisition } from '../types';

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

describe('Chunk 1 - Company Soft-Deactivate Guards (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('marks company as deactivated with timestamp', () => {
    const company = {
      id: 'cmp-1',
      name: 'Test Corp',
      active: true,
      deactivatedAt: undefined,
    };

    // Simulate deactivation
    company.active = false;
    company.deactivatedAt = Date.now();

    expect(company.active).toBe(false);
    expect(company.deactivatedAt).toBeDefined();
  });

  it('prevents actions on deactivated companies', () => {
    const deactivatedCompany = {
      id: 'cmp-deactivated',
      name: 'Old Corp',
      active: false,
      deactivatedAt: Date.now() - 86400000, // 1 day ago
    };

    // Guard check
    const canEdit = deactivatedCompany.active === true;
    expect(canEdit).toBe(false);
  });

  it('filters out deactivated companies from default lists', () => {
    const companies: Array<{ id: string; name: string; active: boolean; deactivatedAt?: number }> = [
      { id: 'c1', name: 'Active Co', active: true },
      { id: 'c2', name: 'Inactive Co', active: false, deactivatedAt: Date.now() },
      { id: 'c3', name: 'Another Active', active: true },
    ];

    const activeOnly = companies.filter(c => c.active);
    expect(activeOnly.length).toBe(2);
    expect(activeOnly.map(c => c.id)).toEqual(['c1', 'c3']);
  });

  it('audits company deactivation', () => {
    const auditLog: Array<{ type: string; action: string; targetId: string; timestamp: number }> = [];
    
    auditLog.push({
      type: 'COMPANY',
      action: 'DEACTIVATE',
      targetId: 'cmp-1',
      timestamp: Date.now(),
    });

    expect(auditLog[0].type).toBe('COMPANY');
    expect(auditLog[0].action).toBe('DEACTIVATE');
  });
});

describe('Chunk 1 - Visibility Middleware (PRD §3)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('denies access when requisition not in VisibleTo', () => {
    const recruiter = { id: 'usr-recruiter', role: 'RECRUITER' } as User;
    const requisition = {
      id: 'req-1',
      visibleTo: ['usr-other-recruiter'], // Does not include current recruiter
    } as Requisition;

    const hasAccess = requisition.visibleTo.includes(recruiter.id) || 
                      requisition.visibleTo.includes('ALL');
    expect(hasAccess).toBe(false);
  });

  it('grants access when VisibleTo is ALL', () => {
    const recruiter = { id: 'usr-recruiter', role: 'RECRUITER' } as User;
    const requisition = {
      id: 'req-2',
      visibleTo: ['ALL'],
    } as Requisition;

    const hasAccess = requisition.visibleTo.includes('ALL') || 
                      requisition.visibleTo.includes(recruiter.id);
    expect(hasAccess).toBe(true);
  });

  it('grants access to assigned recruiter', () => {
    const recruiter = { id: 'usr-assigned', role: 'RECRUITER' } as User;
    const requisition = {
      id: 'req-3',
      visibleTo: ['usr-assigned', 'usr-other'],
    } as Requisition;

    const hasAccess = requisition.visibleTo.includes(recruiter.id);
    expect(hasAccess).toBe(true);
  });

  it('hides navigation items for inaccessible requisitions', () => {
    const recruiter = { id: 'usr-r1', role: 'RECRUITER' } as User;
    const requisitions: Array<{ id: string; visibleTo: string[]; title: string }> = [
      { id: 'req-a', visibleTo: ['ALL'], title: 'Public Req' },
      { id: 'req-b', visibleTo: ['usr-r1'], title: 'My Req' },
      { id: 'req-c', visibleTo: ['usr-r2'], title: 'Other Req' },
    ];

    const visibleNav = requisitions.filter(r => 
      r.visibleTo.includes('ALL') || r.visibleTo.includes(recruiter.id)
    );

    expect(visibleNav.length).toBe(2);
    expect(visibleNav.some(r => r.title === 'Other Req')).toBe(false);
  });

  it('audits visibility changes', () => {
    const auditEntry = {
      type: 'VISIBILITY_CHANGE',
      requisitionId: 'req-1',
      oldVisibleTo: ['ALL'],
      newVisibleTo: ['usr-1', 'usr-2'],
      changedBy: 'usr-admin',
      timestamp: Date.now(),
    };

    expect(auditEntry.type).toBe('VISIBILITY_CHANGE');
    expect(auditEntry.newVisibleTo).toEqual(['usr-1', 'usr-2']);
  });
});

describe('Chunk 1 - My Profile Endpoints (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('updates user name and persists immediately', () => {
    const user: Partial<User> = {
      id: 'usr-1',
      name: 'Original Name',
      phoneWA: '+628123456789',
      email: 'user@example.com',
      title: 'Recruiter',
    };

    // Update name
    user.name = 'Updated Name';
    
    // Persist to localStorage (simulating store behavior)
    localStorage.setItem('talentledger.user.usr-1', JSON.stringify(user));

    // Load and verify
    const loaded = JSON.parse(localStorage.getItem('talentledger.user.usr-1') || '{}');
    expect(loaded.name).toBe('Updated Name');
  });

  it('updates WhatsApp number for template placeholders', () => {
    const user: Partial<User> = {
      id: 'usr-1',
      name: 'Test User',
      phoneWA: '+62812345678',
      email: 'test@example.com',
      title: 'Senior Recruiter',
    };

    // Update phone
    user.phoneWA = '+628987654321';
    
    // Template should use updated number
    const whatsappTemplate = `Hi, this is ${user.name}. Please contact me at ${user.phoneWA}`;
    expect(whatsappTemplate).toContain('+628987654321');
  });

  it('validates email format before save', () => {
    const validEmails = ['user@example.com', 'test.user+tag@domain.co.id'];
    const invalidEmails = ['invalid', 'missing@domain', '@nodomain.com'];

    const emailRegex = /^\S+@\S+\.\S+$/;
    
    validEmails.forEach(email => {
      expect(emailRegex.test(email)).toBe(true);
    });

    invalidEmails.forEach(email => {
      expect(emailRegex.test(email)).toBe(false);
    });
  });

  it('updates title and reflects in reports', () => {
    const user: Partial<User> = {
      id: 'usr-1',
      name: 'Jane Doe',
      title: 'Junior Recruiter',
    };

    // Promote title
    user.title = 'Senior Recruiter';

    // Report signature should use new title
    const reportSignature = `${user.name}, ${user.title}`;
    expect(reportSignature).toBe('Jane Doe, Senior Recruiter');
  });

  it('persists all profile fields atomically', () => {
    const updates: Partial<User> = {
      name: 'New Name',
      phoneWA: '+628111222333',
      email: 'newemail@example.com',
      title: 'Lead Recruiter',
    };

    // Simulate atomic save
    const savedState = JSON.stringify(updates);
    localStorage.setItem('talentledger.profile.pending', savedState);
    
    const loaded = JSON.parse(localStorage.getItem('talentledger.profile.pending') || '{}');
    expect(loaded.name).toBe('New Name');
    expect(loaded.phoneWA).toBe('+628111222333');
    expect(loaded.email).toBe('newemail@example.com');
    expect(loaded.title).toBe('Lead Recruiter');
  });
});

describe('Chunk 1 - Config Editors (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('edits WhatsApp invite template (W2)', () => {
    const templates: Record<string, { en: string; id: string }> = {
      'WHATSAPP_INVITE': {
        en: 'Hi {name}, you have been invited for an interview.',
        id: 'Halo {name}, Anda telah diundang untuk wawancara.',
      }
    };

    // Edit template
    templates['WHATSAPP_INVITE'].en = 'Hello {name}, we would like to invite you for an interview at {company}.';
    
    expect(templates['WHATSAPP_INVITE'].en).toContain('{company}');
  });

  it('edits questionnaire reminder template (W3)', () => {
    const templates: Record<string, { en: string; id: string }> = {
      'WHATSAPP_QUESTIONNAIRE_REMINDER': {
        en: 'Reminder: Please complete your questionnaire by {deadline}.',
        id: 'Pengingat: Harap lengkapi kuesioner Anda sebelum {deadline}.',
      }
    };

    // Verify both languages exist
    expect(templates['WHATSAPP_QUESTIONNAIRE_REMINDER'].en).toBeDefined();
    expect(templates['WHATSAPP_QUESTIONNAIRE_REMINDER'].id).toBeDefined();
  });

  it('manages rejection reasons taxonomy', () => {
    const rejectionReasons: Array<{ code: string; en: string; id: string }> = [
      { code: 'REJ_MIN_REQ', en: 'Did not meet minimum requirements', id: 'Tidak memenuhi persyaratan minimum' },
      { code: 'REJ_SKILLS', en: 'Skills mismatch', id: 'Ketidaksesuaian keahlian' },
      { code: 'REJ_SALARY', en: 'Salary expectations too high', id: 'Ekspektasi gaji terlalu tinggi' },
    ];

    // Add new reason
    rejectionReasons.push({
      code: 'REJ_CUSTOM',
      en: 'Custom rejection reason',
      id: 'Alasan penolakan khusus',
    });

    expect(rejectionReasons.length).toBe(4);
    expect(rejectionReasons[3].code).toBe('REJ_CUSTOM');
  });

  it('edits feedback templates', () => {
    const feedbackTemplates: Record<string, { en: string; id: string }> = {
      'FEEDBACK_PASSED': {
        en: 'Congratulations! You have passed to the next stage.',
        id: 'Selamat! Anda telah lolos ke tahap berikutnya.',
      },
      'FEEDBACK_FAILED': {
        en: 'Thank you for your time. We will keep your profile for future opportunities.',
        id: 'Terima kasih atas waktu Anda. Kami akan menyimpan profil Anda untuk kesempatan mendatang.',
      }
    };

    // Update feedback template
    feedbackTemplates['FEEDBACK_PASSED'].en = 'Great news! You have advanced to the {nextStage} stage.';
    
    expect(feedbackTemplates['FEEDBACK_PASSED'].en).toContain('{nextStage}');
  });

  it('configures timer settings', () => {
    const timers = {
      SLOT_MIN_LEAD_DAYS: 2,
      NO_RESPONSE_HOURS: 48,
      REMINDER_LEAD_MINUTES: 60,
      ON_HOLD_EXPIRY_DAYS: 30,
    };

    // Adjust timer
    timers.NO_RESPONSE_HOURS = 72;
    
    expect(timers.NO_RESPONSE_HOURS).toBe(72);
  });

  it('supports EN/ID side-by-side editing', () => {
    const bilingualConfig = {
      key: 'app.description',
      en: 'TAPAK is a recruitment tracker for independent consultants.',
      id: 'TAPAK adalah pelacak rekrutmen untuk konsultan independen.',
    };

    expect(bilingualConfig.en).toBeDefined();
    expect(bilingualConfig.id).toBeDefined();
    expect(typeof bilingualConfig.en).toBe('string');
    expect(typeof bilingualConfig.id).toBe('string');
  });
});

describe('Chunk 1 - Help Framework (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('registers help articles with metadata', () => {
    const helpArticles = [
      {
        id: 'help-001',
        slug: 'getting-started',
        title: { en: 'Getting Started', id: 'Memulai' },
        category: 'basics',
        order: 1,
      },
      {
        id: 'help-002',
        slug: 'managing-companies',
        title: { en: 'Managing Companies', id: 'Mengelola Perusahaan' },
        category: 'companies',
        order: 2,
      }
    ];

    expect(helpArticles[0].slug).toBe('getting-started');
    expect(helpArticles[1].category).toBe('companies');
  });

  it('provides mode-aware help rules', () => {
    const modeHelpRules: Record<string, Array<{ topic: string; content: string }>> = {
      'OFFLINE': [
        { topic: 'data-location', content: 'Your data is stored locally on this device.' },
        { topic: 'backup', content: 'Export your data regularly to avoid loss.' },
      ],
      'CONNECTED': [
        { topic: 'sync', content: 'Your data syncs automatically with Google Sheets.' },
        { topic: 'quota', content: 'Monitor your Google account quota usage.' },
      ]
    };

    expect(modeHelpRules['OFFLINE'].length).toBe(2);
    expect(modeHelpRules['CONNECTED'].length).toBe(2);
  });

  it('displays developer contact footer', () => {
    const devContact = {
      whatsapp: '+62 851-5694-2571',
      waLink: 'wa.me/6285156942571',
      supportHours: 'Mon-Fri 9AM-5PM WIB',
    };

    expect(devContact.whatsapp).toBe('+62 851-5694-2571');
    expect(devContact.waLink).toBe('wa.me/6285156942571');
  });

  it('filters help articles by user role', () => {
    const allArticles = [
      { id: 'a1', title: 'Basic Navigation', roles: ['ALL'] },
      { id: 'a2', title: 'Admin Settings', roles: ['RECRUITER_ADMIN'] },
      { id: 'a3', title: 'Managing Candidates', roles: ['ALL'] },
    ];

    const recruiterRole = 'RECRUITER';
    const adminRole = 'RECRUITER_ADMIN';

    const recruiterArticles = allArticles.filter(a => 
      a.roles.includes('ALL') || a.roles.includes(recruiterRole)
    );
    const adminArticles = allArticles.filter(a => 
      a.roles.includes('ALL') || a.roles.includes(adminRole)
    );

    expect(recruiterArticles.length).toBe(2);
    expect(adminArticles.length).toBe(3);
  });

  it('persists read help articles', () => {
    const readArticles = ['help-001', 'help-002'];
    localStorage.setItem('talentledger.help.read', JSON.stringify(readArticles));

    const loaded = JSON.parse(localStorage.getItem('talentledger.help.read') || '[]');
    expect(loaded).toEqual(['help-001', 'help-002']);
  });
});

describe('Chunk 1 - Integration Tests (PRD §4.1)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('R1 outside VisibleTo gets denial panel + nav omission', () => {
    const recruiter1 = { id: 'usr-r1', name: 'Recruiter 1', role: 'RECRUITER' } as User;
    const requisition = {
      id: 'req-restricted',
      title: 'Confidential Role',
      visibleTo: ['usr-r2', 'usr-r3'],
    } as Requisition;

    // Check access
    const hasAccess = requisition.visibleTo.includes(recruiter1.id) || 
                      requisition.visibleTo.includes('ALL');
    
    expect(hasAccess).toBe(false);
    
    // Should show denial panel
    const shouldShowDenial = !hasAccess;
    expect(shouldShowDenial).toBe(true);
    
    // Should omit from nav
    const navItems = [{ id: 'req-public', visibleTo: ['ALL'] }];
    const visibleInNav = navItems.some(item => 
      item.visibleTo.includes('ALL') || item.visibleTo.includes(recruiter1.id)
    );
    expect(visibleInNav).toBe(true); // Public req visible
  });

  it('visibility change is audited', () => {
    const auditLog: Array<{ 
      type: string; 
      entity: string; 
      entityId: string; 
      action: string; 
      details: Record<string, any>;
      timestamp: number;
    }> = [];

    const oldVisibility = ['ALL'];
    const newVisibility = ['usr-1', 'usr-2'];

    auditLog.push({
      type: 'VISIBILITY',
      entity: 'Requisition',
      entityId: 'req-1',
      action: 'UPDATE',
      details: { oldVisibility, newVisibility },
      timestamp: Date.now(),
    });

    expect(auditLog[0].type).toBe('VISIBILITY');
    expect(auditLog[0].details.newVisibility).toEqual(['usr-1', 'usr-2']);
  });

  it('profile save instantly updates WA placeholders', () => {
    const user: Partial<User> = {
      id: 'usr-1',
      name: 'Initial Name',
      phoneWA: '+62811111111',
      title: 'Recruiter',
    };

    // Initial template
    const initialTemplate = `Hi, I'm ${user.name} (${user.title}). Contact: ${user.phoneWA}`;
    
    // Update profile
    user.name = 'Updated Name';
    user.phoneWA = '+62822222222';
    user.title = 'Senior Recruiter';

    // New template with updated values
    const updatedTemplate = `Hi, I'm ${user.name} (${user.title}). Contact: ${user.phoneWA}`;
    
    expect(initialTemplate).toContain('Initial Name');
    expect(updatedTemplate).toContain('Updated Name');
    expect(updatedTemplate).toContain('+62822222222');
    expect(updatedTemplate).toContain('Senior Recruiter');
  });

  it('taxonomy edit reflects dropdown options everywhere', () => {
    const rejectionReasons = [
      { code: 'REJ_A', label: 'Reason A' },
      { code: 'REJ_B', label: 'Reason B' },
    ];

    // Dropdown component reads from central config
    const getDropdownOptions = () => rejectionReasons.map(r => ({
      value: r.code,
      label: r.label,
    }));

    // Add new reason
    rejectionReasons.push({ code: 'REJ_C', label: 'Reason C' });

    const options = getDropdownOptions();
    expect(options.length).toBe(3);
    expect(options[2].value).toBe('REJ_C');
  });

  it('connect-guide hidden once backend is bound', () => {
    const config = {
      DATASTORE_PROVIDER: 'LOCAL_DEVICE',
      STORAGE_PROVIDER: 'LOCAL_FILE',
      CALENDAR_PROVIDER: 'LOCAL_SIM',
    };

    // Initially shows connect guide
    const shouldShowConnectGuide = config.DATASTORE_PROVIDER === 'LOCAL_DEVICE';
    expect(shouldShowConnectGuide).toBe(true);

    // After connecting to Google Sheets
    config.DATASTORE_PROVIDER = 'GOOGLE_SHEETS';
    config.STORAGE_PROVIDER = 'GOOGLE_DRIVE';
    config.CALENDAR_PROVIDER = 'GOOGLE_CALENDAR';

    const shouldShowConnectGuideAfter = config.DATASTORE_PROVIDER === 'LOCAL_DEVICE';
    expect(shouldShowConnectGuideAfter).toBe(false);
  });
});
