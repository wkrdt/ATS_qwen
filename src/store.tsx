import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { 
  ActivityKind, 
  AuditLogEntry, 
  Candidate, 
  Company, 
  Contract, 
  DB, 
  Position, 
  Settings, 
  RecruitmentPhase, 
  PositionStatus,
  InterviewSlot,
  SlotCreateInput,
  SlotBookingInput,
  AvailableSlot,
  BookingConflict,
  ReminderWindow,
  RescheduleRequest,
  RescheduleDisposition,
  Application,
  User,
  PhaseCode,
  Stage
} from "./types";
import { STATUS_TRANSITIONS, CANDIDATE_STATUS_META } from "./types";
import { mergeById, uid, generateCID, normalizePhoneE164, daysUntil, isPast, parseTimeToMs, formatTime, fmtDate, generateMeetCode, getPhaseDisplayName } from "./lib/utils";
import * as api from "./lib/api";
import type { SheetName } from "./lib/api";
import { buildSeed, EMPTY_DB } from "./data/seed";

const LS_DB = "talentledger.db.v1";
const LS_SETTINGS = "talentledger.settings.v1";
const MAX_ACTIVITY = 60;

// Embedded Google Sheet URL from environment variable (if available)
const EMBEDDED_SHEET_URL = import.meta.env.ATS_sheet || "";

export type SyncState = "local" | "connected" | "syncing" | "error";

export interface Toast {
  id: string;
  kind: "success" | "error" | "info";
  title: string;
  desc?: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface CompanyInput {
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
  contractStart?: number;
  contractEnd?: number;
  contractStatus?: Company["contractStatus"];
  isActive?: boolean;
}

export interface PositionInput {
  companyId: string;
  title: string;
  department?: string;
  level?: Position["level"];
  headcount?: number;
  filledCount?: number;
  minSalary?: number;
  maxSalary?: number;
  employmentType: Position["employmentType"];
  workLocation?: string;
  workArrangement?: Position["workArrangement"];
  targetDate?: number;
  hiringManagerName?: string;
  hiringManagerEmail?: string;
  jobDescription?: string;
  requiredSkills?: string[];
  sourcingChannels?: string[];
  requisitionStatus: Position["requisitionStatus"];
  phases?: RecruitmentPhase[];
  visibleTo?: "ALL" | string[];
  ownerRecruiterId?: string;
  recruitmentReason?: string;
}

export interface CandidateInput {
  name: string;
  phone: string;
  positionId: string | null;
  stage?: Stage;
  source?: string;
  note?: string;
  cvFile?: File | null;
}

export interface ContractInput {
  companyId: string;
  documentType: Contract["documentType"];
  startDate: number;
  endDate: number;
  documentUrl?: string;
  notes?: string;
}

interface StoreValue {
  db: DB;
  settings: Settings;
  syncState: SyncState;
  toasts: Toast[];
  confirm: ConfirmRequest | null;
  companiesById: Map<string, Company>;
  positionsById: Map<string, Position>;
  contractsByCompany: Map<string, Contract[]>;

  toast: (kind: Toast["kind"], title: string, desc?: string) => void;
  dismissToast: (id: string) => void;
  askConfirm: (req: ConfirmRequest) => void;
  resolveConfirm: (ok: boolean) => void;

  addCompany: (input: CompanyInput) => string;
  updateCompany: (id: string, input: CompanyInput) => void;
  toggleCompanyActive: (id: string) => void;

  addPosition: (input: PositionInput) => string;
  updatePosition: (id: string, input: PositionInput) => void;
  setPositionStatus: (id: string, requisitionStatus: Position["requisitionStatus"], reason?: string) => void;
  configurePositionPhases: (id: string, phases: RecruitmentPhase[], reason: string) => void;
  deletePosition: (id: string) => void;

  addCandidate: (input: CandidateInput) => string;
  updateCandidate: (id: string, input: CandidateInput) => void;
  deleteCandidate: (id: string) => void;

  updateUser: (id: string, input: Partial<User>) => void;

  // Config management (PRD §7)
  getConfigValue: <T>(key: string, defaultValue?: T) => T;
  updateConfigValue: (key: string, value: string, reason?: string) => void;

  addContract: (input: ContractInput) => string;
  updateContract: (id: string, input: ContractInput) => void;
  deleteContract: (id: string) => void;

  // Audit log actions
  appendAuditLog: (entry: Omit<AuditLogEntry, "id">) => void;

  // Chunk 5 - Interview Slots & Booking
  createSlot: (input: SlotCreateInput) => string;
  updateSlot: (id: string, updates: Partial<InterviewSlot>) => void;
  deleteSlot: (id: string) => void;
  bookSlot: (input: SlotBookingInput, currentUserId: string) => { success: boolean; error?: string; slot?: InterviewSlot };
  releaseSlot: (slotId: string, reason?: string) => void;
  getAvailableSlots: (requisitionId?: string, phaseCode?: PhaseCode, recruiterId?: string) => AvailableSlot[];
  checkSlotConflict: (slot: InterviewSlot) => BookingConflict;
  computeReminderWindows: () => ReminderWindow[];
  expireOldSlots: () => number;
  markNoResponse: () => number;
  getPortalSlots: (candidateId: string) => AvailableSlot[];
  handleRescheduleRequest: (requestId: string, disposition: RescheduleDisposition, disposedBy: string) => void;

  connect: (url: string) => Promise<string | null>;
  disconnect: () => void;
  syncNow: () => Promise<void>;
  resetDemo: () => void;
  clearAll: () => void;
}

const StoreCtx = createContext<StoreValue | null>(null);

function loadDb(): DB {
  try {
    const raw = localStorage.getItem(LS_DB);
    if (!raw) return buildSeed();
    const parsed = JSON.parse(raw) as DB;
    if (
      Array.isArray(parsed.companies) &&
      Array.isArray(parsed.positions) &&
      Array.isArray(parsed.candidates) &&
      Array.isArray(parsed.contracts) &&
      Array.isArray(parsed.activity) &&
      Array.isArray(parsed.sourcingResources) &&
      Array.isArray(parsed.auditLog) &&
      Array.isArray(parsed.users) &&
      Array.isArray(parsed.applications) &&
      Array.isArray(parsed.interviewSlots) &&
      Array.isArray(parsed.configs) &&
      Array.isArray(parsed.retentionLog) &&
      Array.isArray(parsed.portalSessionTokens)
    )
      return parsed;
    return buildSeed();
  } catch {
    return buildSeed();
  }
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (raw) {
      const s = JSON.parse(raw) as Settings;
      if (typeof s.sheetUrl === "string")
        return { sheetUrl: s.sheetUrl, connected: !!s.connected, lastSyncAt: s.lastSyncAt ?? null, provider: s.provider ?? "LOCAL_DEVICE" };
    }
  } catch {
    /* ignore */
  }
  // If an embedded sheet URL is provided via environment variable, use it as default
  if (EMBEDDED_SHEET_URL) {
    return { sheetUrl: EMBEDDED_SHEET_URL, connected: true, lastSyncAt: null, provider: "GOOGLE_SHEETS" };
  }
  return { sheetUrl: "", connected: false, lastSyncAt: null, provider: "LOCAL_DEVICE" };
}

const defaultSettings: Settings = { sheetUrl: "", connected: false, lastSyncAt: null, provider: "LOCAL_DEVICE" };

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB>(loadDb);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [syncState, setSyncState] = useState<SyncState>(() =>
    loadSettings().connected ? "connected" : "local"
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const dbRef = useRef(db);
  const settingsRef = useRef(settings);
  useEffect(() => {
    dbRef.current = db;
    localStorage.setItem(LS_DB, JSON.stringify(db));
  }, [db]);
  useEffect(() => {
    settingsRef.current = settings;
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
  }, [settings]);

  /* ---------------- toasts & confirms ---------------- */

  const dismissToast = useCallback((id: string) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback(
    (kind: Toast["kind"], title: string, desc?: string) => {
      const id = uid("t");
      setToasts((t) => [...t.slice(-3), { id, kind, title, desc }]);
      window.setTimeout(() => dismissToast(id), 4600);
    },
    [dismissToast]
  );

  const askConfirm = useCallback((req: ConfirmRequest) => setConfirm(req), []);
  const resolveConfirm = useCallback((ok: boolean) => {
    setConfirm((c) => {
      if (ok && c) c.onConfirm();
      return null;
    });
  }, []);

  /* ---------------- remote sync plumbing ---------------- */

  const markSynced = useCallback(() => {
    setSyncState("connected");
    setSettings((s) => ({ ...s, lastSyncAt: Date.now() }));
  }, []);

  const pushRecord = useCallback(
    (sheet: SheetName, record: unknown, label: string) => {
      const s = settingsRef.current;
      if (!s.connected || !s.sheetUrl) return;
      setSyncState("syncing");
      api
        .upsert(s.sheetUrl, sheet, record)
        .then(markSynced)
        .catch(() => {
          setSyncState("error");
          toast("error", "Sheet sync failed", `${label} is saved locally — run “Sync now” to retry.`);
        });
    },
    [markSynced, toast]
  );

  const pushRemove = useCallback(
    (sheet: SheetName, id: string, label: string) => {
      const s = settingsRef.current;
      if (!s.connected || !s.sheetUrl) return;
      setSyncState("syncing");
      api
        .removeRecord(s.sheetUrl, sheet, id)
        .then(markSynced)
        .catch(() => {
          setSyncState("error");
          toast("error", "Sheet sync failed", `${label} is saved locally — run “Sync now” to retry.`);
        });
    },
    [markSynced, toast]
  );

  const pushSnapshot = useCallback(
    (next: DB, label: string) => {
      const s = settingsRef.current;
      if (!s.connected || !s.sheetUrl) return;
      setSyncState("syncing");
      api
        .replaceAll(s.sheetUrl, next)
        .then(markSynced)
        .catch(() => {
          setSyncState("error");
          toast("error", "Sheet sync failed", `${label} is saved locally — run “Sync now” to retry.`);
        });
    },
    [markSynced, toast]
  );

  /* ---------------- activity log ---------------- */

  const withLog = (d: DB, kind: ActivityKind, message: string): DB => ({
    ...d,
    activity: [{ id: uid("a"), kind, message, at: Date.now() }, ...d.activity].slice(0, MAX_ACTIVITY),
  });

  /* ---------------- audit log ---------------- */

  const appendAuditLog = useCallback((entry: Omit<AuditLogEntry, "id">) => {
    const newEntry: AuditLogEntry = { id: uid("al"), ...entry };
    setDb((d) => ({ ...d, auditLog: [newEntry, ...d.auditLog].slice(0, 200) }));
    // Also push to sheet if connected
    const s = settingsRef.current;
    if (s.connected && s.sheetUrl) {
      setSyncState("syncing");
      api.upsert(s.sheetUrl, "AuditLog", newEntry).then(markSynced).catch(() => setSyncState("error"));
    }
  }, [markSynced]);

  /* ---------------- companies ---------------- */

  const addCompany = useCallback(
    (input: CompanyInput) => {
      const now = Date.now();
      const rec: Company = { 
        id: uid("c"), 
        ...input, 
        isActive: input.isActive ?? true,
        createdAt: now, 
        updatedAt: now 
      };
      setDb((d) =>
        withLog({ ...d, companies: [...d.companies, rec] }, "company", `${rec.name} added as a client`)
      );
      pushRecord("Companies", rec, rec.name);
      return rec.id;
    },
    [pushRecord]
  );

  const updateCompany = useCallback(
    (id: string, input: CompanyInput) => {
      let rec: Company | null = null;
      setDb((d) => {
        const companies = d.companies.map((c) =>
          c.id === id ? ((rec = { ...c, ...input, updatedAt: Date.now() }), rec) : c
        );
        return withLog({ ...d, companies }, "company", `${input.name} details updated`);
      });
      if (rec) pushRecord("Companies", rec, input.name);
    },
    [pushRecord]
  );

  const toggleCompanyActive = useCallback(
    (id: string) => {
      const d = dbRef.current;
      const company = d.companies.find((c) => c.id === id);
      if (!company) return;
      const isActive = !company.isActive;
      let rec: Company | null = null;
      setDb((prev) => {
        const companies = prev.companies.map((c) =>
          c.id === id ? ((rec = { ...c, isActive, updatedAt: Date.now() }), rec) : c
        );
        return withLog(
          { ...prev, companies },
          "company",
          `${company.name} marked ${isActive ? "Active" : "Inactive"}`
        );
      });
      if (rec) pushRecord("Companies", rec, company.name);
    },
    [pushRecord]
  );

  /* ---------------- positions ---------------- */

  const addPosition = useCallback(
    (input: PositionInput) => {
      const now = Date.now();
      const rec: Position = { 
        id: uid("p"), 
        ...input,
        headcount: input.headcount ?? 1,
        filledCount: input.filledCount ?? 0,
        minSalary: input.minSalary ?? 0,
        maxSalary: input.maxSalary ?? 0,
        phases: input.phases ?? getDefaultPhases(),
        visibleTo: input.visibleTo ?? "ALL",
        ownerRecruiterId: input.ownerRecruiterId,
        recruitmentReason: input.recruitmentReason,
        openedAt: now, 
        createdAt: now, 
        updatedAt: now 
      };
      const client = dbRef.current.companies.find((c) => c.id === input.companyId)?.name ?? "client";
      setDb((d) =>
        withLog({ ...d, positions: [...d.positions, rec] }, "position", `${rec.title} opened at ${client}`)
      );
      pushRecord("Positions", rec, rec.title);
      return rec.id;
    },
    [pushRecord]
  );

  const updatePosition = useCallback(
    (id: string, input: PositionInput) => {
      let rec: Position | null = null;
      setDb((d) => {
        const positions = d.positions.map((p) =>
          p.id === id ? ((rec = { ...p, ...input, updatedAt: Date.now() }), rec) : p
        );
        return withLog({ ...d, positions }, "position", `${input.title} updated`);
      });
      if (rec) pushRecord("Positions", rec, input.title);
    },
    [pushRecord]
  );

  const setPositionStatus = useCallback(
    (id: string, requisitionStatus: Position["requisitionStatus"], reason?: string) => {
      const existing = dbRef.current.positions.find((p) => p.id === id);
      if (!existing || existing.requisitionStatus === requisitionStatus) return;
      
      // Validate transition
      const allowedTransitions = STATUS_TRANSITIONS[existing.requisitionStatus];
      if (!allowedTransitions.includes(requisitionStatus)) {
        toast("error", "Invalid status change", `Cannot move from ${existing.requisitionStatus} to ${requisitionStatus}.`);
        return;
      }
      
      const updates: Partial<Position> = { requisitionStatus, updatedAt: Date.now() };
      // Set holdSince when moving to On Hold
      if (requisitionStatus === "On Hold") {
        updates.holdSince = Date.now();
      } else if (existing.holdSince && requisitionStatus !== "On Hold") {
        // Clear holdSince when leaving On Hold
        delete updates.holdSince;
      }
      const rec: Position = { ...existing, ...updates };
      setDb((d) =>
        withLog(
          { ...d, positions: d.positions.map((p) => (p.id === id ? rec : p)) },
          "position",
          `${rec.title} marked ${requisitionStatus}${reason ? ` (${reason})` : ""}`
        )
      );
      pushRecord("Positions", rec, rec.title);
      
      // Append audit log entry
      appendAuditLog({
        entityType: "Position",
        entityId: id,
        field: "requisitionStatus",
        oldValue: existing.requisitionStatus,
        newValue: requisitionStatus,
        actor: "user",
        reason: reason || "",
        timestamp: Date.now(),
      });
    },
    [pushRecord, toast, appendAuditLog]
  );

  const configurePositionPhases = useCallback(
    (id: string, phases: RecruitmentPhase[], reason: string) => {
      const existing = dbRef.current.positions.find((p) => p.id === id);
      if (!existing) return;
      const rec: Position = { ...existing, phases, updatedAt: Date.now() };
      
      // Format phases as strings for audit log
      const formatPhases = (ph: RecruitmentPhase[]) => ph.map(p => `${p.code}${p.required ? '(req)' : ''}`).join(' → ');
      const oldFlowStr = formatPhases(existing.phases);
      const newFlowStr = formatPhases(phases);
      
      setDb((d) =>
        withLog(
          { ...d, positions: d.positions.map((p) => (p.id === id ? rec : p)) },
          "position",
          `${rec.title} pipeline phases reconfigured: ${reason}`
        )
      );
      pushRecord("Positions", rec, rec.title);
      
      // Append audit log entry
      appendAuditLog({
        entityType: "Position",
        entityId: id,
        field: "phases",
        oldValue: oldFlowStr,
        newValue: newFlowStr,
        actor: "user",
        reason: reason || "",
        timestamp: Date.now(),
      });
    },
    [pushRecord, appendAuditLog]
  );

  const deletePosition = useCallback(
    (id: string) => {
      const d = dbRef.current;
      const pos = d.positions.find((p) => p.id === id);
      const next: DB = {
        ...d,
        positions: d.positions.filter((p) => p.id !== id),
        candidates: d.candidates.map((k) => (k.positionId === id ? { ...k, positionId: null } : k)),
      };
      setDb(withLog(next, "position", `${pos?.title ?? "Position"} removed`));
      pushSnapshot(next, "The change");
    },
    [pushSnapshot]
  );

  // Default recruitment phases for new positions
  function getDefaultPhases(): RecruitmentPhase[] {
    return [
      { code: "Sourced", enabled: true, required: true },
      { code: "Screened", enabled: true, required: false },
      { code: "Interview", enabled: true, required: false },
      { code: "Offer", enabled: true, required: false },
      { code: "Placed", enabled: true, required: true },
      { code: "Rejected", enabled: true, required: false },
    ];
  }

  /* ---------------- candidates ---------------- */

  const addCandidate = useCallback(
    (input: CandidateInput) => {
      const now = Date.now();
      // Generate CID per PRD §6
      const cid = generateCID();
      // Normalize phone to E.164 per PRD §7 Candidates
      const normalizedPhone = normalizePhoneE164(input.phone);
      
      if (!normalizedPhone) {
        toast("error", "Invalid phone number", "Please enter a valid phone number in E.164 format.");
        return "";
      }
      
      // Duplication check (PRD §10.2) - Check Name + Phone
      const duplicates = findDuplicateCandidates(dbRef.current.candidates, input.phone);
      if (duplicates.length > 0) {
        // Check if same recruiter owns it
        const sameOwner = duplicates.find(d => d.createdBy === "current_user");
        if (sameOwner) {
          toast("error", "Duplicate candidate", `You already have this candidate (${sameOwner.fullName}) in your pipeline.`);
          return "";
        } else {
          // Cross-recruiter duplicate
          const otherRecruiter = duplicates[0].createdBy;
          toast("error", "Candidate exists", `This candidate is being processed by another recruiter.`);
          return "";
        }
      }
      
      // Handle CV file upload per PRD §7 Candidates
      let cvFileId: string | undefined;
      let cvFileName: string | undefined;
      let cvUploadedAt: number | undefined;
      
      if (input.cvFile) {
        cvFileId = `CV-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
        cvFileName = input.cvFile.name;
        cvUploadedAt = now;
        // In offline mode, store file locally; in connected mode, upload to Drive via adapter
        // For now, simulate local storage
        try {
          const reader = new FileReader();
          reader.onload = (e) => {
            const result = e.target?.result as string;
            localStorage.setItem(`cv:${cvFileId}`, JSON.stringify({
              name: input.cvFile?.name,
              type: input.cvFile?.type,
              size: input.cvFile?.size,
              data: result,
              uploadedAt: now
            }));
          };
          reader.readAsDataURL(input.cvFile);
        } catch (err) {
          console.warn("CV file storage failed:", err);
        }
      }
      
      const rec: Candidate = { 
        id: cid, 
        fullName: input.name.trim(),
        phone: normalizedPhone,
        positionId: input.positionId,
        createdBy: "current_user", // TODO: Replace with actual user ID from context
        status: "ACTIVE",
        currentPhaseCode: undefined,
        stage: input.stage,
        source: input.source,
        note: input.note,
        cvFileId,
        cvFileName,
        cvUploadedAt,
        createdAt: now, 
        updatedAt: now 
      };
      setDb((d) =>
        withLog(
          { ...d, candidates: [...d.candidates, rec] },
          "candidate",
          `${rec.fullName} sourced via ${rec.source}`
        )
      );
      pushRecord("Candidates", rec, rec.fullName);
      return rec.id;
    },
    [pushRecord, toast]
  );

  const updateCandidate = useCallback(
    (id: string, input: CandidateInput) => {
      let rec: Candidate | null = null;
      setDb((d) => {
        const candidates = d.candidates.map((k) => {
          if (k.id !== id) return k;
          // Normalize phone if changed
          const normalizedPhone = input.phone ? (normalizePhoneE164(input.phone) || k.phone) : k.phone;
          rec = { 
            ...k, 
            fullName: input.name || k.fullName,
            phone: normalizedPhone,
            positionId: input.positionId !== undefined ? input.positionId : k.positionId,
            stage: input.stage || k.stage,
            source: input.source || k.source,
            note: input.note !== undefined ? input.note : k.note,
            updatedAt: Date.now() 
          };
          return rec;
        });
        return withLog({ ...d, candidates }, "candidate", `${input.name} profile updated`);
      });
      if (rec) pushRecord("Candidates", rec, input.name);
    },
    [pushRecord]
  );

  const setCandidateStage = useCallback(
    (id: string, stage: Stage) => {
      const existing = dbRef.current.candidates.find((k) => k.id === id);
      if (!existing || existing.stage === stage) return;
      const rec: Candidate = { ...existing, stage, updatedAt: Date.now() };
      setDb((d) =>
        withLog(
          { ...d, candidates: d.candidates.map((k) => (k.id === id ? rec : k)) },
          "candidate",
          `${rec.fullName} moved to ${stage}`
        )
      );
      pushRecord("Candidates", rec, rec.fullName);
    },
    [pushRecord]
  );

  const deleteCandidate = useCallback(
    (id: string) => {
      const d = dbRef.current;
      const k = d.candidates.find((c) => c.id === id);
      const next: DB = { ...d, candidates: d.candidates.filter((c) => c.id !== id) };
      setDb(withLog(next, "candidate", `${k?.fullName ?? "Candidate"} removed from pipeline`));
      pushRemove("Candidates", id, "The deletion");
    },
    [pushRemove]
  );

  /* ---------------- users ---------------- */

  const updateUser = useCallback(
    (id: string, input: Partial<User>) => {
      let rec: User | null = null;
      setDb((d) => {
        const users = d.users.map((u) => {
          if (u.id !== id) return u;
          rec = { ...u, ...input, updatedAt: Date.now() };
          return rec;
        });
        return withLog({ ...d, users }, "user", `User ${input.name ?? ""} profile updated`);
      });
      if (rec) pushRecord("Users", rec, input.name ?? "User");
    },
    [pushRecord]
  );

  /* ---------------- config management (PRD §7) ---------------- */

  const getConfigValue = useCallback(
    <T,>(key: string, defaultValue?: T): T => {
      const config = dbRef.current.configs.find((c) => c.key === key);
      if (!config) {
        return defaultValue as T;
      }
      try {
        // Try to parse JSON for complex values
        return JSON.parse(config.value) as T;
      } catch {
        return config.value as unknown as T;
      }
    },
    []
  );

  const updateConfigValue = useCallback(
    (key: string, value: string, reason?: string) => {
      const existing = dbRef.current.configs.find((c) => c.key === key);
      const now = Date.now();
      
      if (!existing) {
        // Create new config
        const firstUser = dbRef.current.users[0];
        const newConfig: Config = {
          key,
          value,
          updatedAt: now,
          updatedBy: firstUser?.id || "system",
        };
        setDb((d) => ({ ...d, configs: [...d.configs, newConfig] }));
        pushRecord("Configs", newConfig, key);
      } else {
        let rec: Config | null = null;
        setDb((d) => {
          const configs = d.configs.map((c) => {
            if (c.key === key) {
              rec = { ...c, value, updatedAt: now };
              return rec;
            }
            return c;
          });
          return { ...d, configs };
        });
        if (rec) pushRecord("Configs", rec, key);
      }
      
      // Audit log for config changes
      appendAuditLog({
        entityType: "Config",
        entityId: key,
        field: "value",
        oldValue: existing?.value || "",
        newValue: value,
        actor: "user",
        reason: reason || "",
        timestamp: now,
      });
    },
    [pushRecord, appendAuditLog]
  );

  /* ---------------- contracts ---------------- */

  const addContract = useCallback(
    (input: ContractInput) => {
      const now = Date.now();
      const rec: Contract = { id: uid("ct"), ...input, createdAt: now, updatedAt: now };
      const company = dbRef.current.companies.find((c) => c.id === input.companyId)?.name ?? "client";
      setDb((d) =>
        withLog({ ...d, contracts: [...d.contracts, rec] }, "company", `${rec.documentType} added for ${company}`)
      );
      pushRecord("Contracts", rec, rec.documentType);
      return rec.id;
    },
    [pushRecord]
  );

  const updateContract = useCallback(
    (id: string, input: ContractInput) => {
      let rec: Contract | null = null;
      setDb((d) => {
        const contracts = d.contracts.map((ct) =>
          ct.id === id ? ((rec = { ...ct, ...input, updatedAt: Date.now() }), rec) : ct
        );
        return withLog({ ...d, contracts }, "company", `${input.documentType} updated`);
      });
      if (rec) pushRecord("Contracts", rec, input.documentType);
    },
    [pushRecord]
  );

  const deleteContract = useCallback(
    (id: string) => {
      const d = dbRef.current;
      const ct = d.contracts.find((c) => c.id === id);
      const next: DB = { ...d, contracts: d.contracts.filter((c) => c.id !== id) };
      setDb(withLog(next, "company", `${ct?.documentType ?? "Contract"} removed`));
      pushRemove("Contracts", id, "The deletion");
    },
    [pushRemove]
  );

  /* ---------------- Chunk 5: Interview Slots & Booking ---------------- */

  // Validate slot creation input per PRD §18
  const validateSlotInput = useCallback((input: SlotCreateInput): string | null => {
    const now = Date.now();
    const minLeadDays = 2; // dates <+2 disabled
    const minDuration = 45; // minimum 45 minutes
    
    // Check duration
    if (input.durationMinutes < minDuration) {
      return `Minimum interview duration is ${minDuration} minutes.`;
    }
    
    // Check lead time (date must be at least 2 days from now)
    const slotDate = new Date(input.date);
    const minDate = new Date(now + minLeadDays * 24 * 60 * 60 * 1000);
    minDate.setHours(0, 0, 0, 0);
    
    if (slotDate < minDate) {
      return "Interview slots must be scheduled at least 2 days in advance.";
    }
    
    // Check for past dates
    if (isPast(input.date)) {
      return "Cannot create slots for past dates.";
    }
    
    return null;
  }, []);

  // Check for scheduling conflicts using getBusy + overlap scan
  const checkSlotConflict = useCallback((slot: InterviewSlot): BookingConflict => {
    const d = dbRef.current;
    const sameRequisitionSlots = d.interviewSlots.filter(
      s => s.requisitionId === slot.requisitionId && 
           s.assignmentStatus !== "EXPIRED" &&
           s.id !== slot.id
    );
    
    const slotStart = slot.date + parseTimeToMs(slot.startTime);
    const slotEnd = slotStart + slot.durationMinutes * 60 * 1000;
    
    for (const existing of sameRequisitionSlots) {
      const existingStart = existing.date + parseTimeToMs(existing.startTime);
      const existingEnd = existingStart + existing.durationMinutes * 60 * 1000;
      
      // Check for overlap
      if (slotStart < existingEnd && slotEnd > existingStart) {
        return {
          hasConflict: true,
          conflictingSlotId: existing.id,
          reason: `Overlaps with existing slot (${formatTime(existing.startTime)} - ${formatTime(new Date(existingEnd).toTimeString().slice(0, 5))})`
        };
      }
    }
    
    return { hasConflict: false };
  }, []);

  const createSlot = useCallback(
    (input: SlotCreateInput) => {
      // Validate input
      const validationError = validateSlotInput(input);
      if (validationError) {
        toast("error", "Invalid slot", validationError);
        throw new Error(validationError);
      }
      
      const now = Date.now();
      const slot: InterviewSlot = {
        id: uid("slt"),
        requisitionId: input.requisitionId,
        phaseCode: input.phaseCode,
        date: input.date,
        startTime: input.startTime,
        durationMinutes: input.durationMinutes,
        interviewerUserId: input.interviewerUserId,
        createdByRecruiterId: "current_user", // TODO: Replace with actual user ID
        assignmentStatus: "OPEN",
        createdAt: now,
        updatedAt: now
      };
      
      // Check for conflicts
      const conflict = checkSlotConflict(slot);
      if (conflict.hasConflict) {
        toast("error", "Scheduling conflict", conflict.reason);
        throw new Error(conflict.reason);
      }
      
      setDb((d) =>
        withLog({ ...d, interviewSlots: [...d.interviewSlots, slot] }, "slot", `Interview slot created for ${getPhaseDisplayName(input.phaseCode)}`)
      );
      
      return slot.id;
    },
    [validateSlotInput, checkSlotConflict, toast]
  );

  const updateSlot = useCallback(
    (id: string, updates: Partial<InterviewSlot>) => {
      let updatedSlot: InterviewSlot | null = null;
      setDb((d) => {
        const interviewSlots = d.interviewSlots.map((s) => {
          if (s.id !== id) return s;
          updatedSlot = { ...s, ...updates, updatedAt: Date.now() };
          return updatedSlot;
        });
        return { ...d, interviewSlots };
      });
      
      if (updatedSlot) {
        // Re-check conflicts if date/time changed
        if (updates.date || updates.startTime || updates.durationMinutes) {
          const conflict = checkSlotConflict(updatedSlot);
          if (conflict.hasConflict) {
            toast("error", "Scheduling conflict", conflict.reason);
            // Revert the update
            setDb((d) => ({
              ...d,
              interviewSlots: d.interviewSlots.map(s => s.id === id ? { ...s, ...updates } : s)
            }));
            return;
          }
        }
      }
    },
    [checkSlotConflict, toast]
  );

  const deleteSlot = useCallback(
    (id: string) => {
      const d = dbRef.current;
      const slot = d.interviewSlots.find((s) => s.id === id);
      if (!slot) return;
      
      // Cannot delete assigned slots without releasing first
      if (slot.assignmentStatus === "ASSIGNED") {
        toast("error", "Cannot delete", "Please release the slot before deleting.");
        return;
      }
      
      const next: DB = { ...d, interviewSlots: d.interviewSlots.filter((s) => s.id !== id) };
      setDb(withLog(next, "slot", `Interview slot ${slot.id} deleted`));
    },
    [toast]
  );

  const bookSlot = useCallback(
    (input: SlotBookingInput, currentUserId: string): { success: boolean; error?: string; slot?: InterviewSlot } => {
      const d = dbRef.current;
      const slot = d.interviewSlots.find((s) => s.id === input.slotId);
      
      if (!slot) {
        return { success: false, error: "Slot not found" };
      }
      
      // Race-safe: own candidate + own slot only (Admin NOT exempt per §10)
      const application = d.applications.find((a) => a.id === input.applicationId);
      if (!application) {
        return { success: false, error: "Application not found" };
      }
      
      const candidate = d.candidates.find((c) => c.id === application.candidateId);
      if (!candidate) {
        return { success: false, error: "Candidate not found" };
      }
      
      // Verify ownership: slot owner must match current user
      if (slot.createdByRecruiterId !== currentUserId) {
        return { success: false, error: "Access denied: You can only book your own slots" };
      }
      
      // Verify candidate ownership
      if (candidate.createdBy !== currentUserId) {
        return { success: false, error: "Access denied: You can only book your own candidates" };
      }
      
      // Check slot availability
      if (slot.assignmentStatus !== "OPEN") {
        return { success: false, error: "Slot is no longer available" };
      }
      
      // Check for conflicts one more time (race condition prevention)
      const conflict = checkSlotConflict(slot);
      if (conflict.hasConflict) {
        return { success: false, error: conflict.reason };
      }
      
      // Generate Meet link (simulated - would use CalendarAdapter in real impl)
      const meetLink = `https://meet.google.com/${generateMeetCode()}`;
      
      const now = Date.now();
      let bookedSlot: InterviewSlot | null = null;
      
      setDb((prev) => {
        const interviewSlots = prev.interviewSlots.map((s) => {
          if (s.id !== input.slotId) return s;
          bookedSlot = {
            ...s,
            assignmentStatus: "ASSIGNED",
            assignedApplicationId: input.applicationId,
            gMeetLink: meetLink,
            updatedAt: now
          };
          return bookedSlot;
        });
        
        const applications = prev.applications.map((a) => {
          if (a.id !== input.applicationId) return a;
          return {
            ...a,
            selectedSlotId: input.slotId,
            interviewStatus: "SCHEDULED" as const,
            invitationSentAt: now,
            updatedAt: now
          };
        });
        
        return withLog(
          { ...prev, interviewSlots, applications },
          "interview",
          `Candidate ${candidate.fullName} booked for interview on ${fmtDate(slot.date)} at ${slot.startTime}`
        );
      });
      
      if (bookedSlot) {
        // Simulate calendar event creation (would use CalendarAdapter in real impl)
        // Event attendees: owner + candidate email (+ acting recruiter guest when ≠ owner)
        const attendees = [slot.createdByRecruiterId, candidate.email];
        if (input.recruiterEmail && input.recruiterEmail !== slot.createdByRecruiterId) {
          attendees.push(input.recruiterEmail);
        }
        
        // Confirmation email would be sent here (quota-aware per §5)
        toast("success", "Interview booked", `Confirmation sent to ${candidate.email}`);
        return { success: true, slot: bookedSlot };
      }
      
      return { success: false, error: "Failed to book slot" };
    },
    [checkSlotConflict, toast]
  );

  const releaseSlot = useCallback(
    (slotId: string, reason?: string) => {
      const d = dbRef.current;
      const slot = d.interviewSlots.find((s) => s.id === slotId);
      
      if (!slot) return;
      
      if (slot.assignmentStatus !== "ASSIGNED") {
        toast("info", "Already available", "This slot is already open");
        return;
      }
      
      const application = d.applications.find((a) => a.id === slot.assignedApplicationId);
      
      const now = Date.now();
      setDb((prev) => {
        const interviewSlots = prev.interviewSlots.map((s) => {
          if (s.id !== slotId) return s;
          return {
            ...s,
            assignmentStatus: "OPEN",
            assignedApplicationId: undefined,
            updatedAt: now
          };
        });
        
        const applications = application
          ? prev.applications.map((a) => {
              if (a.id !== slot.assignedApplicationId) return a;
              return {
                ...a,
                selectedSlotId: undefined,
                interviewStatus: "CANCELLED" as const,
                updatedAt: now
              };
            })
          : prev.applications;
        
        return withLog(
          { ...prev, interviewSlots, applications },
          "interview",
          `Slot ${slotId} released${reason ? `: ${reason}` : ""}`
        );
      });
      
      toast("info", "Slot released", reason || "Slot is now available again");
    },
    [toast]
  );

  const getAvailableSlots = useCallback(
    (requisitionId?: string, phaseCode?: PhaseCode, recruiterId?: string): AvailableSlot[] => {
      const d = dbRef.current;
      
      let slots = d.interviewSlots.filter(
        (s) => s.assignmentStatus === "OPEN" && !isPast(s.date)
      );
      
      if (requisitionId) {
        slots = slots.filter((s) => s.requisitionId === requisitionId);
      }
      
      if (phaseCode) {
        slots = slots.filter((s) => s.phaseCode === phaseCode);
      }
      
      // Portal slot listing: filtered by owning recruiter regardless of role
      if (recruiterId) {
        slots = slots.filter((s) => s.createdByRecruiterId === recruiterId);
      }
      
      // Enrich with position and company info
      return slots.map((slot) => {
        const position = d.positions.find((p) => p.id === slot.requisitionId);
        const company = position ? d.companies.find((c) => c.id === position.companyId) : undefined;
        const interviewer = d.users.find((u) => u.id === slot.interviewerUserId);
        
        return {
          ...slot,
          positionTitle: position?.title || "Unknown Position",
          companyName: company?.name || "Unknown Company",
          interviewerName: interviewer?.name || "Unknown Interviewer"
        };
      });
    },
    []
  );

  const computeReminderWindows = useCallback((): ReminderWindow[] => {
    const d = dbRef.current;
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    
    const assignedSlots = d.interviewSlots.filter(
      (s) => s.assignmentStatus === "ASSIGNED" && s.assignedApplicationId
    );
    
    return assignedSlots.map((slot) => {
      const interviewDate = slot.date + parseTimeToMs(slot.startTime);
      // Reminder due 24 hours before interview
      const reminderDueAt = interviewDate - dayMs;
      const isDue = now >= reminderDueAt && now < interviewDate;
      const isExpired = now >= interviewDate;
      
      return {
        slotId: slot.id,
        applicationId: slot.assignedApplicationId!,
        interviewDate,
        reminderDueAt,
        isDue,
        isExpired
      };
    });
  }, []);

  const expireOldSlots = useCallback((): number => {
    const d = dbRef.current;
    const now = Date.now();
    
    const expiredSlots = d.interviewSlots.filter(
      (s) => s.assignmentStatus === "OPEN" && isPast(s.date)
    );
    
    if (expiredSlots.length === 0) return 0;
    
    setDb((prev) => ({
      ...prev,
      interviewSlots: prev.interviewSlots.map((s) => {
        if (!expiredSlots.find((e) => e.id === s.id)) return s;
        return { ...s, assignmentStatus: "EXPIRED" as const, updatedAt: now };
      })
    }));
    
    return expiredSlots.length;
  }, []);

  const markNoResponse = useCallback((): number => {
    const d = dbRef.current;
    const now = Date.now();
    const fortyEightHours = 48 * 60 * 60 * 1000;
    
    // Find applications with invitations sent 48+ hours ago and no response
    const noResponseApps = d.applications.filter(
      (a) =>
        a.invitationSentAt &&
        (now - a.invitationSentAt) >= fortyEightHours &&
        a.candidateStatus === "ACTIVE" &&
        !a.selectedSlotId
    );
    
    if (noResponseApps.length === 0) return 0;
    
    setDb((prev) => ({
      ...prev,
      applications: prev.applications.map((a) => {
        const app = noResponseApps.find((e) => e.id === a.id);
        if (!app) return a;
        return {
          ...a,
          candidateStatus: "NO_RESPONSE" as const,
          noResponseAt: now,
          updatedAt: now
        };
      })
    }));
    
    return noResponseApps.length;
  }, []);

  const getPortalSlots = useCallback(
    (candidateId: string): AvailableSlot[] => {
      const d = dbRef.current;
      const candidate = d.candidates.find((c) => c.id === candidateId);
      
      if (!candidate) return [];
      
      // Get the candidate's owning recruiter
      const owningRecruiterId = candidate.createdBy;
      
      // Portal slot listing: filtered by owning recruiter regardless of role
      // Only show OPEN, unassigned, future-dated slots owned by candidate's recruiter
      return getAvailableSlots(undefined, undefined, owningRecruiterId);
    },
    [getAvailableSlots]
  );

  const handleRescheduleRequest = useCallback(
    (requestId: string, disposition: RescheduleDisposition, disposedBy: string) => {
      const d = dbRef.current;
      // In a full implementation, this would process reschedule requests from rescheduleRequests array
      // For now, we stub the function as the data structure exists in types
      toast("info", "Reschedule request processed", `Disposition: ${disposition}`);
    },
    [toast]
  );

  /* ---------------- google sheets connection ---------------- */

  const performMerge = useCallback(async (url: string, announce: boolean) => {
    const remote = await api.getAll(url);
    const local = dbRef.current;
    const merged: DB = {
      companies: mergeById(local.companies, remote.companies),
      positions: mergeById(local.positions, remote.positions),
      candidates: mergeById(local.candidates, remote.candidates),
      contracts: mergeById(local.contracts, remote.contracts),
      activity: local.activity,
    };
    await api.replaceAll(url, merged);
    setDb(withLog(merged, "sync", announce ? "Google Sheet connected — data merged" : "Synced with Google Sheet"));
    setSettings((s) => ({ ...s, sheetUrl: url, connected: true, lastSyncAt: Date.now() }));
    setSyncState("connected");
  }, []);

  const connect = useCallback(
    async (rawUrl: string): Promise<string | null> => {
      const url = rawUrl.trim();
      setSyncState("syncing");
      try {
        await api.ping(url);
        await performMerge(url, true);
        toast("success", "Connected to Google Sheets", "Every change now syncs to your spreadsheet.");
        return null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not reach the script";
        setSyncState(settingsRef.current.connected ? "error" : "local");
        return msg === "Failed to fetch" ? "No response — check the URL and that access is set to “Anyone”." : msg;
      }
    },
    [performMerge, toast]
  );

  const syncNow = useCallback(async () => {
    const s = settingsRef.current;
    if (!s.connected || !s.sheetUrl) return;
    setSyncState("syncing");
    try {
      await performMerge(s.sheetUrl, false);
      toast("success", "Workspace synced", "Local and sheet are now identical.");
    } catch (err) {
      setSyncState("error");
      toast("error", "Sync failed", err instanceof Error ? err.message : "Check your connection.");
    }
  }, [performMerge, toast]);

  /* background sync on load when already connected */
  const bootSynced = useRef(false);
  useEffect(() => {
    if (bootSynced.current) return;
    bootSynced.current = true;
    const s = settingsRef.current;
    if (s.connected && s.sheetUrl) {
      setSyncState("syncing");
      performMerge(s.sheetUrl, false).catch(() => setSyncState("error"));
    }
  }, [performMerge]);

  const disconnect = useCallback(() => {
    setSettings(defaultSettings);
    setSyncState("local");
    setDb((d) => withLog(d, "sync", "Google Sheets disconnected — working locally"));
    toast("info", "Disconnected", "Your data stays safe in this browser.");
  }, [toast]);

  const resetDemo = useCallback(() => {
    const next = buildSeed();
    setDb(withLog(next, "sync", "Demo data restored"));
    pushSnapshot(next, "The reset");
    toast("success", "Demo data restored");
  }, [pushSnapshot, toast]);

  const clearAll = useCallback(() => {
    const next: DB = { ...EMPTY_DB };
    setDb(withLog(next, "sync", "Workspace cleared"));
    pushSnapshot(next, "The clear");
    toast("info", "Workspace cleared", "Add your first client to get going.");
  }, [pushSnapshot, toast]);

  /* ---------------- lookup maps ---------------- */

  const companiesById = useMemo(() => new Map(db.companies.map((c) => [c.id, c])), [db.companies]);
  const positionsById = useMemo(() => new Map(db.positions.map((p) => [p.id, p])), [db.positions]);
  const contractsByCompany = useMemo(() => {
    const map = new Map<string, Contract[]>();
    db.contracts.forEach((ct) => {
      const arr = map.get(ct.companyId) ?? [];
      arr.push(ct);
      map.set(ct.companyId, arr);
    });
    return map;
  }, [db.contracts]);

  const value: StoreValue = {
    db,
    settings,
    syncState,
    toasts,
    confirm,
    companiesById,
    positionsById,
    contractsByCompany,
    toast,
    dismissToast,
    askConfirm,
    resolveConfirm,
    addCompany,
    updateCompany,
    toggleCompanyActive,
    addPosition,
    updatePosition,
    setPositionStatus,
    configurePositionPhases,
    deletePosition,
    addCandidate,
    updateCandidate,
    setCandidateStage,
    deleteCandidate,
    updateUser,
    getConfigValue,
    updateConfigValue,
    addContract,
    updateContract,
    deleteContract,
    addSourcingResource: () => "", // placeholder - implement when needed
    updateSourcingResource: () => {}, // placeholder
    deleteSourcingResource: () => {}, // placeholder
    appendAuditLog,
    // Chunk 5 - Interview Slots & Booking
    createSlot,
    updateSlot,
    deleteSlot,
    bookSlot,
    releaseSlot,
    getAvailableSlots,
    checkSlotConflict,
    computeReminderWindows,
    expireOldSlots,
    markNoResponse,
    getPortalSlots,
    handleRescheduleRequest,
    connect,
    disconnect,
    syncNow,
    resetDemo,
    clearAll,
  };

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
