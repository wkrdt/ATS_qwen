# Product Requirements Document

## TAPAK · Recruitment Tracker — Recruiter Workspace

**Platform:** Google Apps Script Web App · Google Sheets · Google Drive · Google Calendar (single **free** Google account) — plus an offline/demo mode requiring no backend at all
**Volume assumption:** < 10 sourced positions/month
**Support:** bug reports & support via WhatsApp **+62 851-5694-2571** (`wa.me/6285156942571`)
**Document type:** implementation-ready spec; chunks include technical + visual requirements and test matrices

---

## 1. Document Conventions

- Product name is **TAPAK** (Recruitment Tracker): header, page titles, emails, exports, Help content.
- **"Client" is called "company"** throughout the product.
- **Requisition** = a job requisition or recruitment request.
- **Recruiter / Recruiter Admin / Candidate** per §2.
- **Candidate interaction stays outside this app.** All candidate-facing requirements are collected in **Annex A** as reference for a future standalone Candidate Application; this workspace is fully functional without it.
- **Company reports** aggregate across companies; **requisition reports** scope to one or more requisitions.

---

## 2. Actors

| Actor | Description |
|---|---|
| Recruiter | Creates requisitions, manages candidates of **visible** requisitions and **own** candidates, schedules interviews, evaluates, sends reports |
| Recruiter Admin | Manages companies, assigns requisition visibility, company reports, backend connection & quota health; full recruiter access |
| Candidate *(external)* | Served by the future Candidate Application (Annex A): verifies identity, selects slots, fills questionnaires, checks status, requests reschedule |
| System / Calendar | Generates events with Meet links, enforces rules, sends confirmation emails, runs timers |

---

## 3. Roles & Permissions Matrix

Visibility model: **N recruiters** (Settings-managed). Every requisition carries `VisibleTo` = `ALL` or a recruiter subset assigned by an Admin.

| Capability | Recruiter | Recruiter Admin |
|---|---|---|
| Create requisition | ✅ | ✅ |
| Manage administrative processes for requisitions & candidates | ✅ visible requisitions only | ✅ all |
| View / check candidate records | Only candidates of visible requisitions | ✅ all |
| Candidate checking/verification rules | **Enforced system-wide** (no role may bypass) | ✅ |
| Edit own profile (name, WA number, email, title) | ✅ | ✅ |
| Add / deactivate company | ❌ | ✅ |
| Assign requisition visibility to any recruiter subset | ❌ | ✅ |
| Create interview slots | ✅ | ✅ |
| Invite / book / reschedule / reset a candidate | ✅ **own candidates only** | ✅ **own candidates only — Admin NOT exempt** (§10) |
| Evaluate screening interview → forward / failed | ✅ | ✅ |
| Copy pre-filled WhatsApp messages (all state variants §12) | ✅ | ✅ |
| Requisition report(s) incl. bundled multi-requisition | ✅ within visibility | ✅ all |
| Candidate report / Candidate comparison report | ✅ own candidates only | ✅ all |
| Company report | ❌ | ✅ Exclusive |
| Manage recruiters / global config / backend connection & quota health | ❌ | ✅ |

Guards:
- At least one active Recruiter Admin always exists; deactivated recruiters lose sign-in, audit history remains.
- **Ownership binding**: every candidate has exactly one owning recruiter (`Candidates.CreatedBy`) end-to-end. Scheduling/outreach actions execute only by that recruiter — there is **no delegation flow or feature** (§10). Admin retains read access and reporting across all candidates but cannot perform scheduling actions on foreign candidates.
- Access denial is silent-by-design where possible (hidden UI) and explicit ("no access") on direct URL access.

---

## 4. Architecture & Operating Modes

### 4.1 Adapter Layer (Bring Your Own Backend)
Business logic never calls `SpreadsheetApp/DriveApp/CalendarApp` directly — only provider classes do. All provider calls pass through a usage-instrumentation wrapper feeding quota counters (§5.3).

| Adapter | Essentials | Google Default Provider | Offline Provider |
|---|---|---|---|
| `DataStoreAdapter` | init/read/find/get/insert/update/delete, withLock | `GoogleSheetsStore` | `LocalDeviceStore` |
| `StorageAdapter` | ensureFolder/saveFile/getFile/deleteFile | `GoogleDriveStorage` | `LocalFileStore` |
| `CalendarAdapter` | createEvent(withMeet)/deleteEvent/getBusy | `GoogleCalendarProvider` | `LocalCalendarSim` |

### 4.2 Mode B — Offline / Demo (default first run)
No backend connected: data persists on-device (`LocalDeviceStore`), files stored locally (`LocalFileStore`), calendar simulated (`LocalCalendarSim`). **Full feature parity.** Ships seeded with sample data: **3 companies**, **10 candidates** spread across pipelines (+ matching requisitions, slots, applications, evaluations, reports).

### 4.3 Mode A — Backend Connected (single free Google account)
Owner connects a consumer `@gmail.com`; app self-provisions the Sheet database (§7), Drive folders (`ATS/Companies/{id}/Contracts`, `…/Requisitions/{id}/CVs`, `ATS/Reports/{id}`), Calendar usage. Web app deploys execute-as-owner.

### 4.4 Connection & Migration Prompt
On connecting after offline use: if local data differs from seed or holds post-seed transactions, prompt Admin with three choices — **Ignore** (discard local changes) / **Keep** (merge seed + transactions into backend, IDs mapped) / **Continue blank** (archive local JSON export, provision empty backend). Decision audited.

---

## 5. Technical Constraints & Free-Account Guarantee

Runs end-to-end on a **free consumer @gmail.com** — no Workspace/Enterprise lock. Prohibited by design: Shared Drives (use My Drive folders), Domain-Wide Delegation, Admin SDK policies, Secret Manager dependencies. Auth posture needs no OAuth-consent verification: execute-as-owner deployment; recruiter identity resolved server-side via `Session.getActiveUser().getEmail()` against `Users`; candidate app uses scoped tokens (Annex A).

Quota budget at target volume:

| Resource | Free-tier limit | Strategy |
|---|---|---|
| Gmail recipients | ~100/day | ≤ 2 mails/event; delivery falls back to manual download near quota |
| Apps Script runtime | 6 min/exec; triggers ~30 min/day total | Batch aggregation; dashboard cached snapshots |
| UrlFetch | 20k/day | Minimal external calls |
| Drive storage | 15 GB pooled | CVs ≤ 5 MB; file-retention sweeps (§17) |

### 5.3 Quota Instrumentation & Admin Health Widget
- Rolling counters persisted daily: **Gmail recipients sent today · Drive bytes stored · estimated script runtime (24 h)**.
- Admin-only **Health widget** (Settings → Backend): meters vs free limits, amber at 70 %, red at 90 %, with actions:
  - **Rebind spreadsheet** — point the app at another connected Google Sheet (schema check then switch).
  - **Run file-deletion sweep now** — executes retention/file cleanup on demand.
  - **Orphaned-file cleanup** — list storage files unreferenced by any table; delete selected.
- Offline mode shows device-storage estimates with equivalent local actions.

---

## 6. Candidate ID Generation (security spec)

```
Pattern : ^[0-9A-F]{4}-[A-Z0-9]{4}$
Example : B47C-K90O
```

- **Block 1** — exactly 4 hex chars `[0-9A-F]`: creation-date value equivalent to Sheets `=DEC2HEX(TODAY())` (date serial → uppercase hex). Five digits allowed only if serial ever exceeds `FFFF` (~year 2079).
- `-` literal separator.
- **Block 2** — exactly 4 random chars `[A-Z0-9]`, sampled by CSPRNG; collision-retry scoped within the same date prefix.
- Non-incremental: no counters anywhere (**CWE-385** — unobservable IDs prevent enumeration).
- Generated **server-side** at candidate creation; displayed once prominently with Copy affordance; rendered monospace so `0/O` remain distinguishable.

---

## 7. Data Model

Provider-neutral schema (Sheets tabs when connected; local tables offline).

#### `Users`
ID `USR-x` · Email (uq) · Role `RECRUITER|RECRUITER_ADMIN` · **Name · Phone(WA) · Email · Title** *(My Profile fields — feed `[RECRUITER NAME] [RECRUITER WA NUMBER]` placeholders and header chip)* · Locale `en|id` · ThemePref `day|night|system` · Active · InvitedBy · timestamps.

#### `Companies`
ID `CMP-x` · CompanyName · Website · PICName/Position/Email/PhoneWA · ContractDocID(ext→Storage) · Contract dates/status enum · ReportRecipients(JSON) · DeactivatedAt · Notes · Active.

#### `Requisitions`
Position/org fields (Department, Level, Headcount, FilledCount, RecruitmentReason, EmploymentType, WorkLocation, WorkArrangement, MinSalary, MaxSalary, TargetDate, JobDescription, RequiredQualifications/Experience/Skills, HiringManager contacts, SourcingChannels JSON, AdditionalNotes) · ID `REQ-x` · **CompanyID** · **VisibleTo** JSON (`'ALL'` | array of USR ids) · OwnerRecruiterID (informational) · RequisitionStatus enum · CreatedBy/timestamps/Active.

#### `RequisitionPhaseConfigs`
Per-phase rows: PhaseOrder · PhaseCode · Enabled · Required · ConfigJSON — edits require reason + audit.

#### `Candidates`
| Field | Filled by |
|---|---|
| ID = secure CID (§6) | System |
| FullName · Phone(normalized) · CVFileID/CVFileName/CVUploadedAt | Recruiter — **only these inputs** |
| GoogleEmail | Candidate (future app; nullable meanwhile) |
| Profile fields (Address, City, DOB, Gender, EducationLevel/Institution/Major, CurrentCompany/Title/Address, SupervisorTitle, DirectReports, CompanySize, SalaryExpectation, NoticePeriod…) | Candidate questionnaire per Annex A4 |
| ConsentJSON · **CreatedBy (= owning recruiter)** | mixed |

#### `Applications`
ID `APP-x` · CandidateID/RequisitionID fk (junction M:N) · CandidateStatus · CurrentPhaseCode · SourcingChannel · ApplicationDate · InvitationSentAt · LastInteractionAttemptAt · NoResponseAt · **SelectedSlotID** (single) · InterviewStatus enum `SCHEDULED|COMPLETED|NO_SHOW|CANCELLED|RESCHEDULE_REQUESTED` · RescheduleRequest/WithdrawalRequest JSON · QuestionnaireStatus/SubmittedVersionJSON · **RejectionReason `{code, note}`** (§8.4; mandatory on FAILED/WITHDRAWN) · ResetCount · timestamps/Active.

#### `InterviewSlots`
ID `SLT-x` · RequisitionID/PhaseCode · Date/StartTime/**DurationMinutes(≥45)** · InterviewerUserID · **CreatedByRecruiterID (slot owner — drives portal visibility §10)** · AssignmentStatus `OPEN|ASSIGNED|EXPIRED` · AssignedApplicationID (capacity fixed **1**) · GCalEventID/GMeetLink(ext; manual-entry fallback allowed).

#### Other tables
`Interviews` (SlotID unique, 1:1) · `InterviewEvaluations` (InterviewID 0..1) · `QuestionnaireDefinitions` / `QuestionnaireResponses` (recruiter-correctable, audited) · `Documents` · `Reports` (Scope enum §13; RequisitionsJSON/CandidatesJSON for bundles) · `AuditLog` (append-only) · `RetentionLog` (**file deletions only**, §17) · `PortalSessionTokens`.

#### `Config` keys (excerpt)
`DATASTORE_PROVIDER=LOCAL_DEVICE|GOOGLE_SHEETS` · `STORAGE_PROVIDER` · `CALENDAR_PROVIDER` · `SLOT_MIN_LEAD_DAYS=2` · `MIN_DURATION_MINUTES=45` · `NO_RESPONSE_HOURS=48` · `REMINDER_LEAD_MINUTES=60` · `ON_HOLD_EXPIRY_DAYS=30` · `COOLDOWN_BLOCK_YEARS=2` · `COOLDOWN_WARN_YEARS=1` · `FILE_RETENTION_FINAL_HOURS=48` · `FILE_RETENTION_NORESPONSE_HOURS=120` · `APP_DEFAULT_LOCALE=id` · `APP_DEFAULT_THEME=system` · `WHATSAPP_INVITE_TEMPLATE` · `WHATSAPP_QUESTIONNAIRE_REMINDER_TEMPLATE` · `WHATSAPP_INTERVIEW_REMINDER_TEMPLATE` · `REJECTION_REASONS` (§8.4) · `FEEDBACK_TEMPLATES` (§8.5) · `PORTAL_BASE_URL`

---

## 8. Enums & Status Rules

### 8.1 Candidate Status
`ACTIVE` · `RESERVED` · `FAILED` · `WITHDRAWN` · `NO_RESPONSE` (48 h invitation timeout; booking locked until reset) · `NO_SHOW` · `TALENT_POOL` · `HIRED`.

### 8.2 Phases
Required: `SCREENING`, `SCREENING_INTERVIEW`. Optional: `PSIKOTEST, TECHNICAL_SKILL_ASSESSMENT, ADDITIONAL_ASSESSMENT, ADDITIONAL_INTERVIEW, REFERENCE_CHECK, BACKGROUND_CHECK, MCU_MEDICAL, USER_INTERVIEW, OFFER, PLACED, ONBOARDING`. Default flow: `SCREENING → SCREENING_INTERVIEW → USER_INTERVIEW → OFFER → PLACED → ONBOARDING`.

### 8.3 Status-per-phase matrix

| From phase | Allowed statuses |
|---|---|
| SCREENING | ACTIVE, FAILED, WITHDRAWN, NO_RESPONSE |
| SCREENING_INTERVIEW | ACTIVE, FAILED, WITHDRAWN, NO_SHOW, TALENT_POOL |
| PSIKOTEST | ACTIVE, FAILED, WITHDRAWN, RESERVED |
| TECHNICAL_SKILL_ASSESSMENT / ADDITIONAL_* | ACTIVE, FAILED, WITHDRAWN, RESERVED, TALENT_POOL |
| REFERENCE_CHECK / BACKGROUND_CHECK / MCU_MEDICAL | ACTIVE, FAILED, WITHDRAWN, RESERVED |
| USER_INTERVIEW | ACTIVE, FAILED, WITHDRAWN, RESERVED, TALENT_POOL |
| OFFER | ACTIVE, WITHDRAWN, RESERVED, TALENT_POOL |
| PLACED | HIRED |

Manual reason required for `WITHDRAWN`, `FAILED`, `TALENT_POOL`, `RESERVED→OFFER`. Auto-close requisition at `FilledCount == Headcount`; `ON_HOLD > 30 days → CANCELLED` (daily trigger); cross-requisition/company transfers follow consent attestation.

### 8.4 Rejection Reason Taxonomy (configurable, EN ⇄ ID)

Stored in `Config.REJECTION_REASONS` (Admin-editable). **Dropdown mandatory** on every FAILED/WITHDRAWN decision (replaces bare free-text; REJ_OTHER requires a note).

| Code | English | Bahasa Indonesia |
|---|---|---|
| REJ_MIN_REQ | Did not meet minimum requirements | Tidak memenuhi persyaratan minimum |
| REJ_SKILLS | Skills / experience mismatch | Ketidaksesuaian keahlian/pengalaman |
| REJ_SCREENING | Failed screening interview | Gagal interview screening |
| REJ_TECHNICAL | Failed technical assessment | Gagal asesmen teknis |
| REJ_FIT | Cultural / soft-skills fit | Kecocokan budaya / soft skills |
| REJ_SALARY | Salary expectations too high | Ekspektasi gaji terlalu tinggi |
| REJ_WITHDREW | Candidate withdrew | Kandidat mengundurkan diri |
| REJ_ONHOLD | Position put on hold / cancelled | Posisi ditunda / dibatalkan |
| REJ_BETTER | Better candidate selected | Kandidat lain lebih sesuai |
| REJ_OTHER | Other (free text required) | Lainnya (wajib isi bebas) |

Saved to `Applications.RejectionReason {code, note}`; audit carries previous/new code.

### 8.5 Standardized Candidate Feedback Templates

`Config.FEEDBACK_TEMPLATES` maps each reason code to a professional copy-ready message (EN+ID). Seeded examples:

> *"Thank you for your interest. After careful review, we have decided to move forward with other candidates whose experience more closely matches the requirements…"*

> *"We appreciated the conversation. Unfortunately the role requires stronger experience in [X]…"*

Placeholders: `[CANDIDATE NAME] [POSITION NAME] [COMPANY NAME] [RECRUITER NAME]`. UI: **Copy feedback** drawer opens immediately after a failed/withdrawn decision and remains available in the candidate drawer.

---

## 9. Functional Requirements

### 9.1 Recruiter
- Creates requisitions (visible to self until Admin widens).
- Manages administrative processes for requisitions/candidates within VisibleTo scope; checking rules system-enforced.
- Adds candidates with exactly three inputs: **Full name, Phone, CV file** — CID auto-generated (§6).
- Candidates list provides per-row **WhatsApp action column** (state-based buttons §12) plus fallback link; invite guarded by slot-preparedness check (§11).
- Opens the **full candidate questionnaire page** for any candidate and updates/corrects responses later if needed (every change audited prev→new).
- Creates interview slots for any phase (§11 constraints); books candidates manually (own candidates only).
- Evaluates screening interviews → forward / failed (rejection taxonomy mandatory).
- Resets own candidate back to screening (reason; §9.5).
- Copies pre-filled WhatsApp messages for all applicable states.
- Creates/sends requisition report(s) incl. bundles; generates candidate & comparison reports for **own candidates**.

### 9.2 Recruiter Admin
All Recruiter abilities, except scheduling actions remain bound to own candidates (§10). Additionally: companies add/deactivate; visibility assignment; recruiters management; global config editors (templates, rejection taxonomy, feedback templates, timers); backend connect/rebind & quota Health widget; **company reports** (exclusive); candidate/comparison reports for any candidate.

### 9.3 System / Calendar
Generates calendar event **with Meet link** whenever a slot becomes assigned (manual booking today; portal later — same code path). Event contains **one owner (slot creator)** and **the candidate email**; **if the acting recruiter differs from the event owner, the acting recruiter's email is added as an additional attendee**. Sends confirmation email post-creation (quota-aware fallback flags manual share). Enforces slot date/duration rules. Loads candidate-visible slots as `OPEN` future-dated **and owned by the candidate's recruiter** (§10). Runs 48 h no-response timer.

### 9.4 Integration Hooks for Future Candidate App
Token issuance (`PortalSessionTokens` purpose SESSION) and deep-link builder `{PORTAL_BASE_URL}?token=…`; slot listing/atomic-assign endpoints honoring Annex A4 contract (owner-filtered reads); questionnaire read/write endpoints; candidate-driven mutations limited to the contract set.

### 9.5 No-Response & Reset Flow
WhatsApp copied/token issued → `InvitationSentAt`. No interaction within `NO_RESPONSE_HOURS` (default 48 h) → status `NO_RESPONSE` (booking locked). Owning recruiter may **Reset back to screening**: reason required → status `ACTIVE`, phase `SCREENING`, scheduled interview cancelled, slot released, `ResetCount++`; audited; fresh invitation follows.

---

## 10. Candidate Ownership Model & Duplication Control

### 10.1 Ownership Principle — one candidate, one recruiter
- `Candidates.CreatedBy` is the **owning recruiter** for the candidate's entire lifecycle.
- **No delegation flow or feature exists.** Invite, booking, reschedule disposition, questionnaire correction, evaluation submission and reset-to-screening execute **only by the owning recruiter** — including Recruiter Admins (Admin exemption does not apply here).
- Admin retains read visibility and reporting for all candidates.
- Guided duplication-transfer reassigns ownership to the acting recruiter (audited event `ownership.transferred` with prev/new recruiter).
- Portal slot listings show **only slots whose `CreatedByRecruiterID == Candidates.CreatedBy`**, regardless of role or admin status.

### 10.2 Duplication Control (system-wide, all roles)

Triggered whenever any recruiter submits a phone matching an existing candidate.

| Existing status | Action | Recruiter experience |
|---|---|---|
| `ACTIVE` (any phase) | Strong warning + guided action | Modal: *"This candidate is currently active on **[Requisition Name]** (Stage: **User Interview**). What do you want to do?"* Options: **Open existing record** · **Transfer to this requisition** (reassigns ownership) · Cancel |
| `RESERVED` / `OFFER` | Same, higher severity | Identical modal plus double-offer risk caution banner; explicit acknowledge checkbox before transfer proceeds |
| `HIRED` | Warning + reason required | Proceed only with documented reason (rehire / different company / different role); creates new application under chosen requisition |
| `TALENT_POOL` | Soft warning + one-click reuse | Single button **"Add to this requisition"** reusing the existing record instantly (ownership moves to actor if different) |
| `FAILED` / `WITHDRAWN` | Cooldown warning | Warning + mandatory reason within `COOLDOWN_WARN_YEARS` (1 y); silent beyond |
| `NO_RESPONSE` / `NO_SHOW` | Hard block | Blocked entirely within `COOLDOWN_BLOCK_YEARS` (2 y) |

**Cross-recruiter variant:** when the existing record belongs to a **different recruiter(s)**, the same matrix applies but messaging becomes *"This candidate is currently being processed by **[Recruiter Name]** ([Company])…"* — resolved regardless of visibility (name + company only; internal notes never exposed).

---

## 11. Calendar, Slots & Booking Rules

| Rule | Applies To | Constraint |
|---|---|---|
| Slot creation | Recruiter | Not same-day/previous-day/tomorrow — **≥ +2 days from today** (`SLOT_MIN_LEAD_DAYS`) |
| Slot selection *(future app)* | Candidate | No same-day or past slots |
| Minimum duration | All interviews | **45 minutes** minimum; less rejected |
| Calendar event | System | One owner (slot creator) + candidate email; acting recruiter added as extra attendee when ≠ owner |
| Slot source | System | `InterviewSlots`; candidates see `OPEN` future-dated slots **owned by their own recruiter only** (§10) |
| Capacity | System | Fixed **1 candidate per slot**; atomic `OPEN→ASSIGNED` under lock |
| Expiry | System | Daily sweep marks past-date `OPEN` slots `EXPIRED` |

### Slot-preparedness guard
At invite press (W1) the system checks the target requisition:
1. **Zero OPEN future slots** → advisory modal *"No interview slots are prepared yet."* with create-slot CTA; proceed possible only via acknowledge checkbox; logs `invite.slot_gap_warned`.
2. **Active invitations > OPEN slots** → advisory toast + persistent Dashboard alert chip until rebalanced.

---

## 12. WhatsApp Outreach — State-Based Actions

Identity placeholders resolve from the **acting (owning) recruiter's My Profile** (`[RECRUITER NAME]`, `[RECRUITER WA NUMBER]`). Buttons render in the Candidates list row-action column; each also shows a visible **wa.me fallback hyperlink** (URL-encoded body). Sending is manual copy/tap. All templates editable in Settings (Bahasa Indonesia defaults).

| # | Condition | Button | Template key | Default body |
|---|---|---|---|---|
| **W1** | `ACTIVE` ∧ phase `SCREENING` ∧ no assigned slot | *Undang interview* / Invite | `WHATSAPP_INVITE_TEMPLATE` | Greeting + position/company intro + scheduler link block (line removable while portal absent) |
| **W2** | Interview `SCHEDULED` ∧ `QuestionnaireStatus ≠ SUBMITTED` | *Ingatkan kuesioner* / Remind questionnaire | `WHATSAPP_QUESTIONNAIRE_REMINDER_TEMPLATE` | "mengingatkan kembali akan interview anda untuk **[POSITION NAME]** di **[COMPANY NAME]**, mohon untuk melengkapi questionnaire wawancara anda sebelum **[INTERVIEW SCHEDULE]** untuk membantu kelancaran dalam wawancara dan proses perekrutan. terima kasih" |
| **W3** | `QuestionnaireStatus = SUBMITTED` ∧ interview upcoming | *Pengingat interview* / Interview reminder | `WHATSAPP_INTERVIEW_REMINDER_TEMPLATE` | "pengingat, jadwal interview anda akan dimulai **[MINUTES_TO_INTERVIEW]** menit lagi" |

Rules: exactly one variant visible at a time; hidden in every other state (reactivation goes through reset first). W3 visible from questionnaire submission until interview start; `[MINUTES_TO_INTERVIEW]` computed live at tap time; highlighted "due soon" styling inside `REMINDER_LEAD_MINUTES` (default 60). Pressing stamps `LastInteractionAttemptAt`.

---

## 13. Reports

| Type | Who | Content |
|---|---|---|
| **Requisition report(s)** | Recruiter (visibility-scoped) · Admin (any) | One **or more** requisitions combined into a single snapshot — e.g., one hiring manager with several positions receives one document |
| **Candidate report** | Recruiter (**own candidates**) · Admin (any) | Single-candidate deep dive: profile, CID, CV reference, questionnaire summary, interview/evaluation results, status timeline + **activity log excerpt** (AuditLog filtered to candidate/application) |
| **Candidate comparison report** | same scoping | Multi-selected candidates side-by-side grid (profile, stage, scores, availability, strengths/concerns) as **handout/reference for the hiring manager during interviews and decision making** |
| **Company report** | **Admin exclusive** | Aggregates across companies |

Mechanics: wizard type-step → entity multi-select (server-side scoping) → period/recipients → preview → deliver. Bundled requisition snapshots store `RequisitionsJSON[]`; recipients default to union of involved companies' PIC contacts (editable). Snapshots immutable (`SnapshotJSON` + PDF/HTML artifact in storage); delivery via email (quota-aware) or manual download-for-WhatsApp; generate/send/download logged. Candidate info appears only at `USER_INTERVIEW`+; client-bound outputs exclude internal notes, other companies' data, sourcing credentials, pre-interview candidates.

---

## 14. Visual Design System

- Dual day/night CSS-variable token sets switched via `<html data-theme="day|night">`; default follows OS preference; persists to device **and** `Users.ThemePref`.
- Semantic status colors bound to enums (OPEN green, ON_HOLD amber, NO_RESPONSE red, FAILED slate, HIRED emerald…), AA contrast ≥ 4.5:1 in both themes (DoD gate).
- Material Symbols icons; 4-px spacing grid; type scale 12/13/14/16/20/28 px; radii 8/12 px.
- Component inventory with default/hover/focus/disabled/error/loading/empty states: buttons, inputs w/ helper text, selects/multi-select pickers, constrained date-time pickers, sortable sticky-header tables, cards, status badges, modals/confirmations, slide-over panels, toasts, kanban board, charts (funnel/bar/sparkline) re-themed live, skeleton loaders, empty states w/ CTA, breadcrumbs.
- Responsive: desktop-first ≥1280; tablet ≥768 (collapsible sidebar); mobile ≤767 read-mostly (widgets stack; kanban horizontal scroll).
- i18n `t(key)` bundles `en.json`+`id.json` ship complete — zero missing keys is a DoD gate. Locale resolution: `Users.Locale` → `APP_DEFAULT_LOCALE` (id) → browser hint. Datetimes Asia/Jakarta localized.

---

## 15. Interface Standards

### 15.1 App Shell
Sidebar: **Dashboard · Requisitions · Candidates · Interviews · Reports · Companies (Admin) · Settings · Help**. Header: global search, theme 🌓 toggle, locale switcher, user chip showing name+title from My Profile. Role-gated items not rendered server-side.
**About dialog:** version, developer support card — **WhatsApp +62 851-5694-2571** button with prefilled message ("Halo, saya butuh bantuan untuk TAPAK…") — and *View disclaimer* link.

### 15.2 First-Run Disclaimer Modal
Shown once on first load (per device + profile; returns only if disclaimer version bumps):
> TAPAK disediakan gratis tanpa jaminan apa pun. Pengembang tidak bertanggung jawab atas penyalahgunaan, kehilangan data, ataupun kerugian akibat penggunaan aplikasi ini. Seluruh risiko penggunaan ditanggung pengguna.

Buttons: **[Saya mengerti]** dismiss+persist · About/support links.

### 15.3 Dashboard & Pipeline Visualization
Kanban board: columns = enabled phases from `RequisitionPhaseConfigs`; cards = candidates (name, CID, company/requisition chips, days-in-stage badge, alert dots); drag-and-drop between columns opens the mandatory reason modal (illegal targets disabled w/ tooltip); WIP counters per column.
Widgets: KPI stat cards; phase funnel; requisition progress bars (filled/headcount); upcoming interviews (7 d); NO_RESPONSE alerts panel (deep-link to reset); recent activity feed (AuditLog); **slot-gap alert chip** (§11.2).
**Productivity metrics** (fixed definitions):
- **Time-to-fill**: mean days ApplicationDate→CLOSED per requisition/company.
- **Stage conversion**: % advancing between consecutive phases, drop-off highlighting.
- **Source effectiveness**: per `SourcingChannel` — applications → interviewed → hired + hire-rate badge.
- **Pipeline health index**: composite 0–100 (aging/stalled candidates, slot coverage ratio, NO_RESPONSE rate) + trend arrow.
- **Time-in-stage averages** per phase.
Aggregation cached (`CacheService` TTL ≈5 min) + manual refresh; queries visibility-scoped (recruiter subset; admin rollups). Full theme/locale support.

### 15.4 Help Center
Articles (EN/ID, screenshot placeholders, callouts, prev/next pager):
1. **Connect your database** — Settings → Backend card → Connect Google → authorize scopes → provisioning → migration prompt explained. **Rendered only while `DATASTORE_PROVIDER=LOCAL_DEVICE`** (nav omitted once connected; direct URL shows already-connected notice).
2. **General application usage** — recruiter/admin walkthroughs: requisitions, candidates, slots & rules, WhatsApp copying, evaluations, reports, dashboard reading.
3. **Candidate workflow explained** — end-to-end narrative incl. what the candidate experiences (references Annex A) so users understand the full loop.

Help landing footer: **developer contact card — WhatsApp +62 851-5694-2571** for bug reports/support (prefilled deep link).

### 15.5 Recruiter Console
Requisitions list/detail (status chips, phase-config editor) · **Candidates list with row-action WhatsApp column; full-questionnaire viewer/editor (audited corrections)** · Interviews (slot calendar/list views, availability legend OPEN/ASSIGNED/EXPIRED, booking dialogs, evaluations scorecard) · Reports wizard · **My Profile page**: Name, Contact number (WA), Email, Title — saves to `Users`, instantly reflected in placeholders/header chip.

### 15.6 Recruiter Admin Console additions
Companies management (add/deactivate w/ confirm) · Visibility picker inside requisition detail · Global candidate search · Company report builder · Settings: recruiters management, config editors (templates incl. W2/W3, rejection taxonomy, feedback templates, timers), backend card (Connect/Rebind) + **Health widget** (meters + Run sweep + Orphaned-file cleanup).

---

## 16. Validation & Error Messages (EN ⇄ ID)

| Validation | English | Bahasa Indonesia |
|---|---|---|
| Slot before +2 days | "Interview slot must be at least 2 days from today." | "Slot wawancara harus minimal 2 hari dari hari ini." |
| Duration <45 min | "Minimum interview duration is 45 minutes." | "Durasi wawancara minimal 45 menit." |
| Duplicate slot assignment | "This slot is no longer available." | "Slot ini sudah tidak tersedia." |
| Invalid Google email | "Please enter a valid Google email address." | "Masukkan alamat Google email yang valid." |
| Visibility denial | "You do not have access to this requisition." | "Anda tidak memiliki akses ke lowongan ini." |
| Missing reason (guarded actions) | "A reason is required for this action." | "Alasan wajib diisi untuk aksi ini." |
| Invalid phone | "Enter a valid phone number." | "Masukkan nomor telepon yang valid." |
| No slots prepared (invite attempt) | "No interview slots are prepared for this requisition yet." | "Belum ada slot wawancara yang disiapkan untuk lowongan ini." |
| Invites exceed slots | "Active invitations exceed available slots." | "Jumlah undangan aktif melebihi slot yang tersedia." |
| Rejection reason missing | "Select a rejection reason to continue." | "Pilih alasan penolakan untuk melanjutkan." |
| Duplicate acknowledge missing | "Please acknowledge the warning before proceeding." | "Mohon centang konfirmasi sebelum melanjutkan." |
| Foreign candidate action | "Only the candidate's recruiter can perform this action." | "Hanya recruiter kandidat ini yang dapat melakukan aksi ini." |

Candidate-side strings live in Annex A5.

---

## 17. Security, Audit & Retention

Authorization middleware: user → role → VisibleTo → **ownership check (§10)** → permission; server-side only. Private storage via `/file` logged route; input sanitization; token-endpoint rate limiting.

**Audit events:** login/logout/failed · recruiter added/role-changed/deactivated · company added/deactivated · config change (incl. provider switch & migration decision) · requisition create/edit/visibility-changed/status · phase-config change · candidate created/**ownership.transferred**/status/**reset-to-screening** · duplicate override · CV upload/access/download · slot created/closed/expired · booking assigned/rescheduled · event created/manual-link fallback · token issued/revoked · evaluation submitted · **questionnaire.corrected** · **rejection.recorded(code)** · **feedback.copied** · **profile.updated** · **invite.slot_gap_warned** · **sheet.rebound** · **retention.swept(manual)** · disclaimer acceptance stamp.

### Retention — Files Only
Daily trigger evaluates eligibility: FAILED/WITHDRAWN → `FILE_RETENTION_FINAL_HOURS` after linked requisition closes/cancels; NO_RESPONSE/NO_SHOW → `FILE_RETENTION_NORESPONSE_HOURS` after status change.
- Deletes **only stored files** (CV/documents) via `StorageAdapter.deleteFile`; clears FileID pointers; writes `RetentionLog {fileId, deletedAt, reason}`.
- **Data rows are never deleted** — records persist so a recruiter can later reuse existing data, or the candidate can access their record via the future portal and amend accordingly.
- Manual sweep from Health widget shares the pipeline. `HIRED/RESERVED/TALENT_POOL/ACTIVE` files untouched.

---

## 18. Build Chunks (Technical + Visual requirements & test matrices)

### Chunk 0 — Foundation, Adapters, Modes, Theming/i18n
**Tech:** six provider classes (Google ×3, LocalDevice ×3) behind instrumentation wrapper (quota counters §5.3); schema init; LockService/web-lock wrapper; audit logger; auth gate (bootstrap first user as ADMIN); sample seed loader (3 companies/10 candidates + supporting rows); migration service (Ignore/Keep/Blank); theme engine ([data-theme], device+profile persistence); i18n engine; routing; **first-run disclaimer modal service (version-stamped acceptance)**; **CID generator (§6 pattern, frozen-clock testable)**.
**Visual:** app shell; login gate; toast system; empty/error/skeleton states; disclaimer modal (both locales/themes, Accept, About reopen).
**Tests:** offline CRUD persists; connect+Keep merges with mapped IDs; locale/theme parity checks pass; unauthenticated gate blocks; disclaimer shows once, suppressed after Accept, returns on version bump; counters increment on seeded activity; generated IDs match `^[0-9A-F]{4}-[A-Z0-9]{4}$` with correct date block under frozen clock.

### Chunk 1 — Settings, Companies, Visibility, My Profile, Config Editors, Help Framework
**Tech:** company soft-deactivate guards; visibility middleware; profile endpoints (Name/Phone(WA)/Email/Title); config editors (templates incl. W2/W3, taxonomy, feedback, timers); help-article registry w/ mode-aware rule.
**Visual:** Companies table + confirm dialog; visibility chips picker; My Profile form w/ live placeholder preview; taxonomy & feedback template editors (EN/ID side-by-side); Help layouts + dev-contact footer card.
**Tests:** R1 outside VisibleTo gets denial panel + nav omission; visibility change audited; profile save instantly updates WA placeholders; taxonomy edit reflects dropdown options everywhere; connect-guide hidden once bound.

### Chunk 2 — Requisitions & Phase Configuration
**Tech:** requisition CRUD (VisibleTo defaults creator); phase engine; transition validator + reason capture; ON_HOLD>30 d trigger; auto-close at headcount; transfer flow w/ consent attestation.
**Visual:** grouped form + sticky save bar; drag-order phase list w/ reason modal; status timeline chips; disabled-control tooltips.
**Tests:** day-31 auto-cancel audited; headcount fill closes req; reorder without reason blocked.

### Chunk 3 — Candidate Intake, CID, WhatsApp States, Questionnaire Editor, Duplication Matrix
**Tech:** 3-field create + CID generation; phone normalization; duplication matrix engine (§10 incl. cross-recruiter messaging, acknowledge flows, talent-pool one-click, ownership reassignment on transfer); CV dual-path upload validation; WA state machine resolving W1/W2/W3 + fallback links + `LastInteractionAttemptAt`; questionnaire full-page viewer/editor with audited corrections; invite-time slot-preparedness checks; **ownership guards on every scheduling/outreach mutation**.
**Visual:** create modal; CID success screen w/ monospace Copy; duplicate interstitials per matrix severity styles; row-action column w/ state-appropriate button + wa.me link; questionnaire reader/editor with correction diffs; slot-gap advisory modal/toasts.
**Tests:** each duplication-matrix row produces its scripted experience; cross-recruiter message names other recruiter; non-owner (incl. Admin) attempt on foreign candidate blocked with §16 message; W-state transitions correct across lifecycle; correction writes audit prev/new; invite with 0 slots triggers guard; CID uniqueness + format.

### Chunk 4 — Dashboard, Kanban & Productivity Metrics
**Tech:** cached aggregation service; kanban guarded transitions; metric computations per §15.3 definitions; slot-gap alert chip query.
**Visual:** widget grid; metric tooltips explaining formulas; funnel/conversion/source-effectiveness visuals both themes; horizontal-scroll board mobile.
**Tests:** time-to-fill matches fixture math; conversion drop-offs highlighted; source ranking works; health index reacts to seeded aging/no-response; visibility scoping verified for two recruiters.

### Chunk 5 — Slots, Booking, Calendar Rules, Reminders Window
**Tech:** validators (lead-days/duration); conflict detection via `getBusy` + overlap scan; race-safe manual booking (own candidate + own slot only); event creation one owner + candidate email **(+ acting recruiter guest when ≠ owner)**; Meet conference; manual-link fallback; confirmation email quota-aware; EXPIRED daily sweep; NO_RESPONSE trigger; reminder-window resolution server-side (live minutes computation); reschedule queue dispositions; **portal slot listing endpoint filtered by owning recruiter regardless of role**.
**Visual:** dual slot views + availability legend; constrained pickers (dates <+2 disabled; duration stepper min 45); booking-preview dialog (owner, attendee(s), time, Meet); due-soon highlight on W3; banners wired to §16.
**Tests:** lead/duration violations rejected; double-booking race yields one winner; calendar-failure fallback completes; 49 h-old invite flips NO_RESPONSE; admin books foreign candidate → denied; portal listing excludes other recruiters' slots even for Admin accounts; event attendee set correct when booker==owner and in simulated ≠owner path.

### Chunk 6 — Evaluations, Rejection Taxonomy, Reports
**Tech:** scorecard persistence; forward/failed decisions enforcing taxonomy dropdown (REJ_OTHER⇒note); feedback drawer from FEEDBACK_TEMPLATES; report wizard covering all four types: bundled multi-requisition step, **candidate single-detail w/ activity-log excerpt**, **comparison grid builder**, company-scope admin-only guard; immutability asserts; delivery logging.
**Visual:** scorecard grid; verdict flow w/ dropdown+note; copy-feedback drawer (EN/ID toggle); wizard screens per type; comparison column/category toggles; A4 preview; delivery-log badges.
**Tests:** FAILED without reason blocked; OTHER without note blocked; feedback resolves placeholders per code; recruiter cannot select foreign candidate for candidate/comparison reports (API-level too); 3-requisition bundle renders one doc; company-scope denied for recruiter; snapshot byte-stability.

### Chunk 7 — File-Only Retention, Security Hardening, Health Widget
**Tech:** daily file-purge trigger per §17 (files only; pointers cleared; log written); manual sweep endpoint; orphaned-file detector; `/file` auth+logging; sanitization; token rate limiting; Health widget endpoints (meters, rebind spreadsheet w/ schema check, run-sweep, cleanup).
**Visual:** audit explorer (filters); retention-log viewer (file deletions); Health meters w/ thresholds + action buttons; destructive-action confirmations.
**Tests:** eligible CV file removed while ALL rows intact and pointers nulled; HIRED file untouched; orphan detection accurate; rebind switches store preserving schema integrity; meters reflect seeded usage; recruiter denied Health endpoints; rate limiter trips at threshold.

---

## 19. Definition of Done (per chunk)

- Stories implemented; test matrices pass in **both modes** where applicable.
- Persistence exclusively via adapters; instrumentation counters active.
- Writes lock-protected + audited; reason-mandated actions enforce reasons (incl. rejection taxonomy).
- **Free-account gate:** verified end-to-end on consumer @gmail.com; zero Workspace-only APIs.
- **Locale parity:** zero missing en/id keys. **Theme parity:** AA contrast day+night.
- Ownership model enforced wherever candidate mutations occur.
- Client-bound outputs honor exclusions; no internal leakage.

---

## 20. Open Questions

| Item | MVP approach | Future |
|---|---|---|
| Candidate Application | Out of scope — Annex A reference | Separate PRD consuming §9.4 hooks |
| WhatsApp sending | Manual taps (wa.me) | Business API; scheduled auto-reminders |
| PDF generation | Print/static HTML | Server-side renderer |
| Non-Google providers | Adapters reserved | Airtable/S3/Outlook + migration tools |
| DEC2HEX overflow | 5-digit hex fallback documented | — |

---

## 21. Annex A — Future Candidate Application (Reference Spec, non-binding)

**A1. Status & purpose.** Standalone app developed separately; the workspace is fully functional without it (manual booking covers scheduling). This annex fixes the shared contract.

**A2. Identity & access.** Login = Phone number + Candidate ID (`DDDD-DDDD` per §6) verified against Candidates/Applications; generic failure message only. Session = single scoped `PortalSessionTokens` row issued by the workspace, expiring, revocable.

**A3. Normative journey.** WhatsApp invitation → open link → verify credentials → capture Google email (validated before slot list; stored to `Candidates.GoogleEmail`) → view slots: `OPEN`, unassigned, future-dated, **owned by the candidate's own recruiter** → select **one** slot → availability validated → confirm-or-change prompt → calendar event (owner + this candidate email) + confirmation email → questionnaire (Candidates gaps + requisition-defined questions; reflects recruiter corrections) → approved schedule screen → join Google Meet → status check page (phone+CID ⇒ generic response only) → optional reschedule request → owning-recruiter disposition (fail w/ taxonomy / reset-to-screening → new invitation).

**A4. Shared data contract.**

| Table | Workspace | Candidate App |
|---|---|---|
| InterviewSlots | create/update/close | read OPEN-future **filtered to owning recruiter**; atomic assign under lock |
| Interviews | manage | insert on reservation |
| Applications | create; all statuses | set QuestionnaireStatus/SubmittedVersionJSON/GoogleEmail-touch; append Reschedule/Withdrawal requests |
| Candidates | create (name/phone/CV) | update own profile fields; upload CV via StorageAdapter |
| QuestionnaireDefinitions / Responses | author/version · correct (audited) | read Active · insert on submit |
| PortalSessionTokens | issue/revoke | validate; stamp LastUsedAt |

Lock keys: `LOCK_SLOT_{SlotID}` · `LOCK_APP_{ApplicationID}` · `LOCK_CAND_PHONE_{normalizedPhone}`. Candidate app never mutates `CandidateStatus`/`CurrentPhaseCode`; dispositions stay recruiter-owned.

**A5. Candidate-side strings (EN ⇄ ID).**
Invalid credentials → "Invalid credentials. Please try again." / "Kredensial tidak valid. Silakan coba lagi."
Past/today slot → "Selected slot is not available." / "Slot yang dipilih tidak tersedia."
Duration <45 → "Minimum interview duration is 45 minutes." / "Durasi wawancara minimal 45 menit."
Duplicate assignment → "This slot is no longer available." / "Slot ini sudah tidak tersedia."
Invalid Google email → "Please enter a valid Google email address." / "Masukkan alamat Google email yang valid."

**A6. Interface sketches.** Verify (phone+CID) · Email capture · Slot cards (past disabled; own-recruiter slots only) · Confirm-or-change dialog · Questionnaire (local draft autosave; submit = source of truth) · Approved schedule (Meet + add-to-calendar) · Generic status page.

---

**End of Document**
