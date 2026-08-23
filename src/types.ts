export interface Company {
  id: string;
  name: string;
  address: string;
  contact: string;
  contactEmail?: string;
  contactPhone?: string;
  website: string;
  // PIC details
  picName?: string;
  picPosition?: string;
  picEmail?: string;
  picPhoneWA?: string;
  // Contract details
  contractStart?: number; // ISO timestamp
  contractEnd?: number; // ISO timestamp
  contractStatus?: "SIGNED" | "PENDING" | "EXPIRED" | "TERMINATED";
  contractFileName?: string;
  contractDriveFileId?: string;
  contractLocalCacheId?: string;
  // Report recipients (PRD §7 Companies - JSON array of emails)
  reportRecipients?: string[];
  // Active state (soft-delete replacement)
  isActive: boolean;
  deactivatedAt?: number; // PRD §7 Companies - timestamp when deactivated
  notes?: string; // PRD §7 Companies - general notes field
  createdAt: number;
  updatedAt: number;
}

// Audit log entry for tracking changes
export interface AuditLogEntry {
  id: string;
  entityType: "Position" | "Company" | "Candidate" | "User" | "Config" | "Slot" | "Application" | "Interview" | "File";
  entityId: string;
  field: string;
  oldValue: string;
  newValue: string;
  actor: string;
  reason: string;
  timestamp: number;
}

export type DocumentType = "Main Contract" | "Addendum" | "Revision" | "Extension" | "Other";

export interface Contract {
  id: string;
  companyId: string;
  documentType: DocumentType;
  startDate: number;
  endDate: number;
  documentUrl?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type PositionType = "Full-time" | "Part-time" | "Contract";
export type PositionStatus = "Open" | "On Hold" | "Filled" | "Cancelled";
export type PositionLevel = "Junior" | "Mid" | "Senior" | "Lead" | "Manager";
export type WorkArrangement = "On-site" | "Hybrid" | "Remote";

// Phase in recruitment pipeline - PRD §8.2
export type PhaseCode = 
  | "SCREENING" 
  | "SCREENING_INTERVIEW" 
  | "PSIKOTEST" 
  | "TECHNICAL_SKILL_ASSESSMENT" 
  | "ADDITIONAL_ASSESSMENT" 
  | "ADDITIONAL_INTERVIEW" 
  | "REFERENCE_CHECK" 
  | "BACKGROUND_CHECK" 
  | "MCU_MEDICAL" 
  | "USER_INTERVIEW" 
  | "OFFER" 
  | "PLACED" 
  | "ONBOARDING";

export interface RecruitmentPhase {
  phaseOrder: number;
  phaseCode: PhaseCode;
  enabled: boolean;
  required: boolean;
  configJSON?: string;
}

export interface Position {
  id: string;
  companyId: string;
  title: string;
  // PRD §7 Requisitions fields
  department?: string;
  level?: PositionLevel;
  headcount: number;
  filledCount: number;
  recruitmentReason?: string;
  employmentType: PositionType;
  workLocation?: string;
  workArrangement?: WorkArrangement;
  minSalary: number; // full integer IDR
  maxSalary: number; // full integer IDR
  targetDate?: number; // ISO timestamp
  hiringManagerName?: string;
  hiringManagerEmail?: string;
  hiringManagerPhone?: string;
  jobDescription?: string;
  requiredQualifications?: string;
  requiredExperience?: string;
  requiredSkills?: string[];
  sourcingChannels?: string[]; // JSON array
  additionalNotes?: string;
  // Visibility model §3
  visibleTo: "ALL" | string[]; // 'ALL' or array of USR ids
  ownerRecruiterId?: string; // informational
  requisitionStatus: PositionStatus;
  // Status tracking
  holdSince?: number; // ISO timestamp when moved to On Hold
  // Pipeline phases
  phases: RecruitmentPhase[];
  // Legacy salary field for backward compatibility (display only)
  salary?: string;
  // Timestamps
  openedAt: number;
  createdAt: number;
  updatedAt: number;
  isActive: boolean;
}

// Allowed status transitions matrix
export const STATUS_TRANSITIONS: Record<PositionStatus, PositionStatus[]> = {
  Open: ["On Hold", "Filled", "Cancelled"],
  "On Hold": ["Open", "Cancelled"],
  Filled: ["Open"],
  Cancelled: ["Open"],
};

// PRD §8.1 Candidate Status
export type CandidateStatus = 
  | "ACTIVE" 
  | "RESERVED" 
  | "FAILED" 
  | "WITHDRAWN" 
  | "NO_RESPONSE" 
  | "NO_SHOW" 
  | "TALENT_POOL" 
  | "HIRED";

// PRD §8.2 Default flow
export const DEFAULT_PHASE_FLOW: PhaseCode[] = [
  "SCREENING",
  "SCREENING_INTERVIEW",
  "USER_INTERVIEW",
  "OFFER",
  "PLACED",
  "ONBOARDING"
];

export interface Candidate {
  id: string; // CID per §6 pattern: ^[0-9A-F]{4}-[A-Z0-9]{4}$
  fullName: string;
  phone: string; // normalized
  email?: string;
  positionId: string | null;
  // CV fields
  cvFileId?: string;
  cvFileName?: string;
  cvUploadedAt?: number;
  // Profile fields (from questionnaire §7 Candidates)
  address?: string;
  city?: string;
  dateOfBirth?: number;
  gender?: string;
  educationLevel?: string;
  educationInstitution?: string;
  educationMajor?: string;
  currentCompany?: string;
  currentTitle?: string;
  currentCompanyAddress?: string;
  supervisorTitle?: string;
  directReports?: number;
  companySize?: string;
  salaryExpectation?: number;
  noticePeriod?: string;
  // System fields
  googleEmail?: string; // from candidate app
  consentJSON?: string;
  createdBy: string; // owning recruiter USR id
  // Status tracking
  status: CandidateStatus;
  currentPhaseCode?: PhaseCode;
  // Timestamps
  createdAt: number;
  updatedAt: number;
}

// PRD §7 Applications table
export interface Application {
  id: string; // APP-x
  candidateId: string;
  requisitionId: string;
  candidateStatus: CandidateStatus;
  currentPhaseCode: PhaseCode;
  sourcingChannel?: string;
  applicationDate: number;
  invitationSentAt?: number;
  lastInteractionAttemptAt?: number;
  noResponseAt?: number;
  selectedSlotId?: string;
  interviewStatus: "SCHEDULED" | "COMPLETED" | "NO_SHOW" | "CANCELLED" | "RESCHEDULE_REQUESTED";
  rescheduleRequestJSON?: string;
  withdrawalRequestJSON?: string;
  questionnaireStatus?: "PENDING" | "SUBMITTED" | "CORRECTED";
  submittedVersionJSON?: string;
  rejectionReason?: { code: string; note: string };
  resetCount: number;
  createdAt: number;
  updatedAt: number;
  isActive: boolean;
}

// PRD §7 InterviewSlots
export interface InterviewSlot {
  id: string; // SLT-x
  requisitionId: string;
  phaseCode: PhaseCode;
  date: number; // ISO timestamp
  startTime: string; // HH:mm
  durationMinutes: number; // >= 45
  interviewerUserId: string;
  createdByRecruiterId: string; // slot owner
  assignmentStatus: "OPEN" | "ASSIGNED" | "EXPIRED";
  assignedApplicationId?: string;
  gCalEventId?: string;
  gMeetLink?: string;
  manualMeetLink?: string; // fallback when calendar fails
  createdAt: number;
  updatedAt: number;
}

// PRD §7 Interviews table (1:1 with InterviewSlots)
export interface Interview {
  id: string; // INT-x
  slotId: string; // unique FK to InterviewSlots
  applicationId: string;
  interviewDate: number;
  interviewerUserId: string;
  status: "SCHEDULED" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
  createdAt: number;
  updatedAt: number;
}

// PRD §7 InterviewEvaluations table (0..1 per Interview)
export interface InterviewEvaluation {
  id: string; // EVAL-x
  interviewId: string; // unique FK to Interviews
  evaluatorUserId: string;
  // Scorecard criteria (PRD §8.3 screening interview evaluation)
  communicationSkill: number; // 1-5 scale
  technicalSkill: number; // 1-5 scale
  culturalFit: number; // 1-5 scale
  problemSolving: number; // 1-5 scale
  overallRating: number; // 1-5 scale
  strengths: string; // free text
  concerns: string; // free text
  recommendation: "FORWARD" | "FAILED"; // verdict
  rejectionReasonCode?: string; // required if FAILED - maps to REJECTION_REASONS
  rejectionReasonNote?: string; // required if rejectionReasonCode === 'REJ_OTHER'
  submittedAt: number;
  createdAt: number;
  updatedAt: number;
}

// PRD §8.5 Feedback Templates
export interface FeedbackTemplate {
  code: string; // maps to rejection reason code
  en: string; // English template
  id: string; // Indonesian template
}

// PRD §13 Reports table
export type ReportScope = "REQUISITION" | "CANDIDATE" | "COMPARISON" | "COMPANY";
export type ReportFormat = "PDF" | "HTML";
export type ReportDeliveryMethod = "EMAIL" | "DOWNLOAD";

export interface Report {
  id: string; // RPT-x
  scope: ReportScope;
  format: ReportFormat;
  title: string;
  // Entity references (JSON arrays for bundles)
  requisitionsJSON?: string; // for REQUISITION scope
  candidatesJSON?: string; // for CANDIDATE/COMPARISON scope
  companyId?: string; // for COMPANY scope
  // Content snapshot (immutable)
  snapshotJSON: string;
  // Delivery
  recipients?: string[]; // email addresses
  deliveryMethod: ReportDeliveryMethod;
  deliveredAt?: number;
  deliveryLogJSON?: string; // audit trail of delivery attempts
  // Metadata
  createdBy: string; // USR-id
  createdAt: number;
  expiresAt?: number; // optional expiry
}

// Slot booking input
export interface SlotBookingInput {
  slotId: string;
  applicationId: string;
  candidateEmail: string;
  recruiterEmail?: string; // acting recruiter if different from slot owner
}

// Slot creation input
export interface SlotCreateInput {
  requisitionId: string;
  phaseCode: PhaseCode;
  date: number;
  startTime: string;
  durationMinutes: number;
  interviewerUserId: string;
}

// Available slot query result
export interface AvailableSlot extends InterviewSlot {
  positionTitle: string;
  companyName: string;
  interviewerName: string;
}

// Booking conflict result
export interface BookingConflict {
  hasConflict: boolean;
  conflictingSlotId?: string;
  reason?: string;
}

// Reminder window computation result
export interface ReminderWindow {
  slotId: string;
  applicationId: string;
  interviewDate: number;
  reminderDueAt: number;
  isDue: boolean;
  isExpired: boolean;
}

// Reschedule request disposition
export type RescheduleDisposition = "APPROVED" | "DENIED" | "PENDING" | "RESET_TO_SCREENING";

export interface RescheduleRequest {
  id: string;
  applicationId: string;
  currentSlotId: string;
  requestedSlotId?: string;
  reason: string;
  status: RescheduleDisposition;
  requestedAt: number;
  disposedAt?: number;
  disposedBy?: string;
}

export type ActivityKind = "company" | "position" | "candidate" | "sync" | "user" | "config" | "slot" | "interview" | "file";

export interface Activity {
  id: string;
  kind: ActivityKind;
  message: string;
  at: number;
}

// PRD §7 Users table
export type UserRole = "RECRUITER" | "RECRUITER_ADMIN";

export interface User {
  id: string; // USR-x
  email: string; // unique
  role: UserRole;
  name: string;
  phoneWA: string;
  title: string;
  locale: "en" | "id";
  themePref: "day" | "night" | "system";
  active: boolean;
  invitedBy?: string;
  createdAt: number;
  updatedAt: number;
}

// PRD §7 Config keys
export interface Config {
  key: string;
  value: string; // JSON string for complex values
  updatedAt: number;
  updatedBy: string;
}

// Retention log §17
export interface RetentionLogEntry {
  id: string;
  fileId: string;
  deletedAt: number;
  reason: string;
}

// Portal session tokens §9.4
export interface PortalSessionToken {
  id: string;
  candidateId: string;
  purpose: "SESSION";
  expiresAt: number;
  lastUsedAt?: number;
  revoked: boolean;
  createdAt: number;
}

// PRD §7 SourcingResource table
export interface SourcingResource {
  id: string;
  companyId: string;
  resourceName: string;
  resourceType: string;
  url: string;
  accountUsername: string;
  credentialReference: string;
  accessStatus: "ACTIVE" | "PENDING";
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DB {
  companies: Company[];
  positions: Position[];
  candidates: Candidate[];
  contracts: Contract[];
  activity: Activity[];
  auditLog: AuditLogEntry[];
  users: User[];
  applications: Application[];
  interviewSlots: InterviewSlot[];
  interviews: Interview[];
  interviewEvaluations: InterviewEvaluation[];
  reports: Report[];
  configs: Config[];
  retentionLog: RetentionLogEntry[];
  portalSessionTokens: PortalSessionToken[];
  sourcingResources: SourcingResource[];
}

export interface Settings {
  sheetUrl: string;
  connected: boolean;
  lastSyncAt: number | null;
  provider: "LOCAL_DEVICE" | "GOOGLE_SHEETS";
}

export type Page = 
  | "dashboard" 
  | "companies" 
  | "requisitions" 
  | "candidates" 
  | "interviews" 
  | "reports" 
  | "settings" 
  | "help"
  | "setup";

/* ---------------- display metadata ---------------- */

// PRD §8.1 Candidate Status meta
export const CANDIDATE_STATUS_META: Record<CandidateStatus, { chip: string; dot: string }> = {
  ACTIVE: { chip: "bg-pine-100 text-pine-700 border-pine-200", dot: "bg-pine-500" },
  RESERVED: { chip: "bg-gold-100 text-gold-700 border-gold-200", dot: "bg-gold-500" },
  FAILED: { chip: "bg-clay-100 text-clay-700 border-clay-200", dot: "bg-clay-500" },
  WITHDRAWN: { chip: "bg-mist-100 text-mist-700 border-mist-200", dot: "bg-mist-500" },
  NO_RESPONSE: { chip: "bg-orange-100 text-orange-700 border-orange-200", dot: "bg-orange-500" },
  NO_SHOW: { chip: "bg-red-100 text-red-700 border-red-200", dot: "bg-red-500" },
  TALENT_POOL: { chip: "bg-sea-100 text-sea-700 border-sea-200", dot: "bg-sea-500" },
  HIRED: { chip: "bg-emerald-100 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
};

export const POSITION_TYPES: PositionType[] = ["Full-time", "Part-time", "Contract"];
export const POSITION_STATUSES: PositionStatus[] = ["Open", "On Hold", "Filled", "Cancelled"];

export const STATUS_META: Record<PositionStatus, string> = {
  Open: "bg-pine-100 text-pine-700 border-pine-200",
  "On Hold": "bg-gold-100 text-gold-700 border-gold-200",
  Filled: "bg-sea-100 text-sea-700 border-sea-200",
  Cancelled: "bg-[#ecebe2] text-mist border-linedark/70",
};

// PRD §8.4 Rejection Reason Taxonomy
export const REJECTION_REASONS = [
  { code: "REJ_MIN_REQ", en: "Did not meet minimum requirements", id: "Tidak memenuhi persyaratan minimum" },
  { code: "REJ_SKILLS", en: "Skills / experience mismatch", id: "Ketidaksesuaian keahlian/pengalaman" },
  { code: "REJ_SCREENING", en: "Failed screening interview", id: "Gagal interview screening" },
  { code: "REJ_TECHNICAL", en: "Failed technical assessment", id: "Gagal asesmen teknis" },
  { code: "REJ_FIT", en: "Cultural / soft-skills fit", id: "Kecocokan budaya / soft skills" },
  { code: "REJ_SALARY", en: "Salary expectations too high", id: "Ekspektasi gaji terlalu tinggi" },
  { code: "REJ_WITHDREW", en: "Candidate withdrew", id: "Kandidat mengundurkan diri" },
  { code: "REJ_ONHOLD", en: "Position put on hold / cancelled", id: "Posisi ditunda / dibatalkan" },
  { code: "REJ_BETTER", en: "Better candidate selected", id: "Kandidat lain lebih sesuai" },
  { code: "REJ_OTHER", en: "Other (free text required)", id: "Lainnya (wajib isi bebas)" },
];

// PRD §8.5 Feedback Templates - seeded defaults per rejection reason code
export const FEEDBACK_TEMPLATES: FeedbackTemplate[] = [
  {
    code: "REJ_MIN_REQ",
    en: "Thank you for your interest in [POSITION NAME] at [COMPANY NAME]. After careful review, we have decided to move forward with other candidates whose experience more closely matches the minimum requirements for this role.",
    id: "Terima kasih atas minat Anda pada posisi [POSITION NAME] di [COMPANY NAME]. Setelah pertimbangan matang, kami memutuskan untuk melanjutkan dengan kandidat lain yang pengalamannya lebih sesuai dengan persyaratan minimum untuk posisi ini."
  },
  {
    code: "REJ_SKILLS",
    en: "We appreciated the opportunity to review your background. Unfortunately, the role requires stronger experience in key areas that are essential for success in this position.",
    id: "Kami menghargai kesempatan untuk meninjau latar belakang Anda. Sayangnya, posisi ini memerlukan pengalaman yang lebih kuat dalam bidang-bidang kunci yang esensial untuk kesuksesan di posisi ini."
  },
  {
    code: "REJ_SCREENING",
    en: "Thank you for taking the time to speak with us. Based on our screening conversation, we have decided to pursue other candidates whose qualifications better align with the position requirements.",
    id: "Terima kasih telah meluangkan waktu untuk berbicara dengan kami. Berdasarkan percakapan screening kami, kami memutuskan untuk mengejar kandidat lain yang kualifikasinya lebih sesuai dengan persyaratan posisi."
  },
  {
    code: "REJ_TECHNICAL",
    en: "We appreciate your effort in completing the technical assessment. After evaluation, we have decided to move forward with candidates whose technical skills more closely match the role's requirements.",
    id: "Kami menghargai usaha Anda dalam menyelesaikan asesmen teknis. Setelah evaluasi, kami memutuskan untuk melanjutkan dengan kandidat yang keterampilan teknisnya lebih sesuai dengan persyaratan posisi."
  },
  {
    code: "REJ_FIT",
    en: "Thank you for sharing your background with us. While you have strong qualifications, we have decided to pursue candidates whose experience and working style are a closer fit for our team culture.",
    id: "Terima kasih telah membagikan latar belakang Anda kepada kami. Meskipun Anda memiliki kualifikasi yang kuat, kami memutuskan untuk mengejar kandidat yang pengalaman dan gaya kerjanya lebih cocok dengan budaya tim kami."
  },
  {
    code: "REJ_SALARY",
    en: "We appreciate your transparency regarding compensation expectations. Unfortunately, we have decided to move forward with candidates whose salary expectations are more aligned with the budget for this role.",
    id: "Kami menghargai transparansi Anda mengenai ekspektasi kompensasi. Sayangnya, kami memutuskan untuk melanjutkan dengan kandidat yang ekspektasi gajinya lebih sesuai dengan anggaran untuk posisi ini."
  },
  {
    code: "REJ_WITHDREW",
    en: "Thank you for informing us of your decision to withdraw from the process. We wish you the best in your job search and future endeavors.",
    id: "Terima kasih telah menginformasikan keputusan Anda untuk mundur dari proses ini. Kami berharap yang terbaik untuk pencarian kerja dan usaha masa depan Anda."
  },
  {
    code: "REJ_ONHOLD",
    en: "Due to internal circumstances, the [POSITION NAME] position has been put on hold/cancelled. We appreciate your interest and will keep your profile on file should the position reopen.",
    id: "Karena keadaan internal, posisi [POSITION NAME] telah ditunda/dibatalkan. Kami menghargai minat Anda dan akan menyimpan profil Anda jika posisi dibuka kembali."
  },
  {
    code: "REJ_BETTER",
    en: "Thank you for your interest in [COMPANY NAME]. After careful consideration, we have decided to move forward with another candidate whose experience more closely matches our current needs.",
    id: "Terima kasih atas minat Anda di [COMPANY NAME]. Setelah pertimbangan matang, kami memutuskan untuk melanjutkan dengan kandidat lain yang pengalamannya lebih sesuai dengan kebutuhan kami saat ini."
  },
  {
    code: "REJ_OTHER",
    en: "Thank you for your interest in [POSITION NAME] at [COMPANY NAME]. After careful review, we have decided to pursue other opportunities at this time.",
    id: "Terima kasih atas minat Anda pada posisi [POSITION NAME] di [COMPANY NAME]. Setelah pertimbangan matang, kami memutuskan untuk mengejar peluang lain pada saat ini."
  }
];

// Legacy Stage type for backward compatibility (pre-PhaseCode system)
export type Stage = "Sourced" | "Screened" | "Interview" | "Offer" | "Placed" | "Rejected";

export const ACTIVE_STAGES: Stage[] = ["Sourced", "Screened", "Interview", "Offer"];

export const STAGE_META: Record<Stage, { chip: string; dot: string; bar: string; head: string }> = {
  Sourced: { chip: "bg-mist-100 text-mist-700 border-mist-200", dot: "bg-mist-500", bar: "bg-mist-400", head: "" },
  Screened: { chip: "bg-sea-100 text-sea-700 border-sea-200", dot: "bg-sea-500", bar: "bg-sea-400", head: "" },
  Interview: { chip: "bg-gold-100 text-gold-700 border-gold-200", dot: "bg-gold-500", bar: "bg-gold-400", head: "" },
  Offer: { chip: "bg-pine-100 text-pine-700 border-pine-200", dot: "bg-pine-500", bar: "bg-pine-400", head: "" },
  Placed: { chip: "bg-emerald-100 text-emerald-700 border-emerald-200", dot: "bg-emerald-500", bar: "bg-emerald-400", head: "" },
  Rejected: { chip: "bg-clay-100 text-clay-700 border-clay-200", dot: "bg-clay-500", bar: "bg-clay-400", head: "" },
};
