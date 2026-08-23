/**
 * TAPAK · Recruitment Tracker — Main Entry Exports
 * 
 * Product Requirements Document (PRD) §18 Chunk 0 — Foundation
 * This index.ts provides the core exports for the TAPAK application foundation:
 * - Theme Engine (day/night/system themes per PRD §7 Users.themePref)
 * - i18n Engine (EN/ID localization per PRD §14 Visual Design System)
 * - Adapter Layer (DataStore, Storage, Calendar providers per PRD §4.1)
 * - CID Generator (secure candidate ID generation per PRD §6)
 * - Audit Logger (append-only audit trail per PRD §17)
 * - Utils (validation, formatting, helpers)
 * - Disclaimer Modal Service (first-run acceptance per PRD §15.2)
 * - Migration Service (offline→backend migration per PRD §4.4)
 */

// Theme Engine - PRD §7 Users.themePref, §14 Visual Design System
export { themeEngine, useTheme } from './lib/theme';
export type { ThemePreference, ActiveTheme } from './lib/theme';

// i18n Engine - PRD §14 locale parity requirement
export { i18n, useTranslation } from './lib/i18n';
export type { Locale, TranslationMap } from './lib/i18n';

// Adapter Layer - PRD §4.1 Six provider classes behind instrumentation
export {
  InstrumentedDataStore,
  LocalDeviceStore,
  LocalFileStore,
  LocalCalendarSim,
} from './lib/adapters';
export type {
  DataStoreAdapter,
  StorageAdapter,
  CalendarAdapter,
  QuotaCounters,
  QuotaHealth,
} from './lib/adapters';

// CID Generator - PRD §6 Candidate ID Generation (security spec)
export { cidGenerator, SecureCIDGenerator } from './lib/cid-generator';
export type { CIDGenerator } from './lib/cid-generator';

// Audit Logger - PRD §17 Security, Audit & Retention
export { auditLogger } from './lib/audit-logger';
export type { AuditEntry, AuditLogEntry as AuditLogEntryType } from './lib/audit-logger';

// Utils - validation, formatting, helpers per PRD §16 Validation & Error Messages
export {
  uid,
  timeAgo,
  fmtDate,
  fmtClock,
  isThisMonth,
  weekBuckets,
  mergeById,
  normalizeUrl,
  hostOf,
  initialsOf,
  addedThisWeek,
  fmtJtIDR,
  parseSalaryInput,
  daysUntil,
  isPast,
  formatCurrency,
  generateCID,
  isValidCID,
  normalizePhoneE164,
  formatPhoneDisplay,
  makeWhatsAppLink,
  findDuplicateCandidates,
  parseTimeToMs,
  formatTimeFromMs,
  formatTime,
  generateMeetCode,
  getPhaseDisplayName,
} from './lib/utils';
export type { HasId, TimeToFillMetric, StageConversionMetric, SourceEffectivenessMetric } from './lib/utils';

// API Client - backend communication
export { ping } from './lib/api';
export type { RemoteDB } from './lib/api';

// Apps Script Backend - Google Apps Script integration
export { APPS_SCRIPT_CODE } from './lib/appsscript';

// Disclaimer Modal Service - PRD §15.2 First-Run Disclaimer Modal
export { disclaimerService } from './lib/disclaimer';
export type { DisclaimerState } from './lib/disclaimer';

// Migration Service - PRD §4.4 Connection & Migration Prompt
export { migrationService } from './lib/migration';
export type { MigrationChoice, MigrationResult } from './lib/migration';

// Types - Core TypeScript interfaces per PRD §7 Data Model
export type {
  // Actors - PRD §2
  User,
  UserRole,
  
  // Companies - PRD §7
  Company,
  
  // Requisitions (Positions) - PRD §7
  Position,
  PositionType,
  PositionStatus,
  PositionLevel,
  WorkArrangement,
  RecruitmentPhase,
  PhaseCode,
  
  // Candidates - PRD §6, §7
  Candidate,
  CandidateStatus,
  
  // Applications - PRD §7, §8
  Application,
  
  // Interview Slots - PRD §11
  InterviewSlot,
  SlotBookingInput,
  SlotCreateInput,
  AvailableSlot,
  BookingConflict,
  ReminderWindow,
  RescheduleDisposition,
  RescheduleRequest,
  
  // Interviews & Evaluations - PRD §7
  // Note: Interview and InterviewEvaluation are not yet defined in types.ts
  
  // Questionnaires - PRD §7
  // Note: QuestionnaireDefinition and QuestionnaireResponse are not yet defined in types.ts
  
  // Documents & Reports - PRD §13
  // Note: Document type is not yet defined in types.ts
  Contract,
  DocumentType,
  
  // Audit & Retention - PRD §17
  AuditLogEntry,
  RetentionLogEntry,
  Activity,
  ActivityKind,
  
  // Portal Sessions - PRD §9.4, Annex A
  PortalSessionToken,
  
  // Config - PRD §7 Config keys
  Config,
  
  // Sourcing Resources
  SourcingResource,
  
  // Database
  DB,
  
  // Settings
  Settings,
  
  // Page routing
  Page,
} from './types';

// Status metadata and constants from types
export {
  STATUS_TRANSITIONS,
  DEFAULT_PHASE_FLOW,
  CANDIDATE_STATUS_META,
  POSITION_TYPES,
  POSITION_STATUSES,
  STATUS_META,
  REJECTION_REASONS,
  ACTIVE_STAGES,
  STAGE_META,
} from './types';

// Store - Global state management
export { useStore } from './store';
export type { SyncState } from './store';

// Default export for convenience
export default {
  themeEngine: themeEngine,
  i18n: i18n,
  auditLogger: auditLogger,
  disclaimerService: disclaimerService,
  migrationService: migrationService,
  cidGenerator: cidGenerator,
};
