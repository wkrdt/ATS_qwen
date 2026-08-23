import React, { useState } from "react";
import { useStore } from "../store";
import type { InterviewSlot, PhaseCode } from "../types";
import { timeAgo, formatTime, parseTimeToMs, getPhaseDisplayName, daysUntil } from "../lib/utils";
import {
  IconCalendar,
  IconClock,
  IconCheck,
  IconX,
  IconPlus,
  IconUsers,
  IconBriefcase,
  IconBuilding,
  IconSearch,
  IconFilter,
  IconChevronDown,
  IconChevronRight,
} from "../components/icons";
import { Chip, EmptyState, Btn } from "../components/ui";

interface SlotFormData {
  requisitionId: string;
  phaseCode: PhaseCode;
  date: number; // timestamp
  startTime: string; // HH:mm format
  durationMinutes: number;
  interviewerUserId?: string;
}

export function InterviewsPage() {
  const { db, createSlot, deleteSlot, bookSlot, toast, companiesById, positionsById } = useStore();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<InterviewSlot | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [filterPhase, setFilterPhase] = useState<PhaseCode | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const slots = db.interviewSlots;
  
  const filteredSlots = slots.filter((slot) => {
    const matchesPhase = filterPhase === "ALL" || slot.phaseCode === filterPhase;
    const requisition = db.positions.find((p) => p.id === slot.requisitionId);
    const matchesSearch =
      searchQuery === "" ||
      requisition?.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesPhase && matchesSearch;
  });

  const openSlots = slots.filter((s) => s.assignmentStatus === "OPEN");
  const assignedSlots = slots.filter((s) => s.assignmentStatus === "ASSIGNED");
  const expiredSlots = slots.filter((s) => s.assignmentStatus === "EXPIRED");

  const upcomingInterviews = assignedSlots
    .filter((s) => {
      const slotDate = new Date(s.date);
      return slotDate.getTime() >= Date.now() - 86400000; // within last day
    })
    .sort((a, b) => a.date - b.date || a.startTime.localeCompare(b.startTime));

  const handleDeleteSlot = (id: string) => {
    deleteSlot(id);
    toast("success", "Slot deleted");
  };

  const PHASES: PhaseCode[] = [
    "SCREENING",
    "SCREENING_INTERVIEW",
    "PSIKOTEST",
    "TECHNICAL_SKILL_ASSESSMENT",
    "ADDITIONAL_ASSESSMENT",
    "ADDITIONAL_INTERVIEW",
    "REFERENCE_CHECK",
    "BACKGROUND_CHECK",
    "MCU_MEDICAL",
    "USER_INTERVIEW",
    "OFFER",
    "PLACED",
    "ONBOARDING",
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-pine-950">Interviews</h1>
          <p className="mt-1 text-sm text-pine-600">
            Manage interview slots and scheduled sessions
          </p>
        </div>
        <div className="flex gap-2">
          <div className="flex rounded-lg border border-linedark/70 bg-white p-1">
            <button
              onClick={() => setViewMode("list")}
              className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-pine-800 text-white"
                  : "text-pine-600 hover:bg-pine-50"
              }`}
            >
              List
            </button>
            <button
              onClick={() => setViewMode("calendar")}
              className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                viewMode === "calendar"
                  ? "bg-pine-800 text-white"
                  : "text-pine-600 hover:bg-pine-50"
              }`}
            >
              Calendar
            </button>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-pine-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-pine-900 active:scale-[0.98]"
          >
            <IconPlus size={18} />
            Create Slot
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard label="Total Slots" value={slots.length} />
        <StatCard label="Open" value={openSlots.length} variant="sea" />
        <StatCard label="Scheduled" value={assignedSlots.length} variant="pine" />
        <StatCard label="Expired" value={expiredSlots.length} variant="clay" />
      </div>

      {/* Upcoming Interviews */}
      {upcomingInterviews.length > 0 && (
        <section className="anim-rise rounded-xl border border-line bg-card p-5 shadow-lift">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">Upcoming Interviews</h2>
            <span className="font-mono text-[11px] text-faint">Next 7 days</span>
          </div>
          <div className="space-y-3">
            {upcomingInterviews.slice(0, 5).map((slot) => {
              const req = db.positions.find((p) => p.id === slot.requisitionId);
              const company = req ? companiesById.get(req.companyId) : null;
              const app = db.applications.find((a) => a.selectedSlotId === slot.id);
              const candidate = app ? db.candidates.find((c) => c.id === app.candidateId) : null;
              
              return (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-lg border border-linedark/50 bg-white p-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-pine-50">
                      <IconCalendar size={20} className="text-pine-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-pine-950">{req?.title || "Unknown Position"}</p>
                      <p className="text-sm text-pine-600">
                        {candidate?.fullName || "TBD"} ·{" "}
                        {getPhaseDisplayName(slot.phaseCode)}
                      </p>
                      <p className="mt-0.5 text-xs text-pine-500">
                        {new Date(slot.date).toLocaleDateString("en-GB", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {slot.startTime} ({slot.durationMinutes} min)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Chip tone="pine">Scheduled</Chip>
                    <Btn size="sm" variant="ghost" onClick={() => setSelectedSlot(slot)}>
                      View
                    </Btn>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <IconSearch
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-pine-400"
          />
          <input
            type="text"
            placeholder="Search by position..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-linedark/70 bg-white py-2.5 pl-10 pr-4 text-sm text-pine-950 placeholder:text-pine-400 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
          />
        </div>
        <select
          value={filterPhase}
          onChange={(e) => setFilterPhase(e.target.value as PhaseCode | "ALL")}
          className="rounded-lg border border-linedark/70 bg-white px-4 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
        >
          <option value="ALL">All Phases</option>
          {PHASES.map((phase) => (
            <option key={phase} value={phase}>
              {getPhaseDisplayName(phase)}
            </option>
          ))}
        </select>
      </div>

      {/* Slots Table */}
      <div className="overflow-hidden rounded-xl border border-linedark/70 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-linedark/50">
          <thead className="bg-pine-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Position
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Phase
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Date & Time
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Duration
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Candidate
              </th>
              <th className="w-10 px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-linedark/50">
            {filteredSlots.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-pine-50">
                    <IconCalendar size={24} className="text-pine-400" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-pine-950">No interview slots found</p>
                  <p className="mt-1 text-xs text-pine-500">
                    Create your first interview slot to get started
                  </p>
                </td>
              </tr>
            ) : (
              filteredSlots.map((slot) => {
                const req = db.positions.find((p) => p.id === slot.requisitionId);
                const company = req ? companiesById.get(req.companyId) : null;
                const app = db.applications.find((a) => a.selectedSlotId === slot.id);
                const candidate = app ? db.candidates.find((c) => c.id === app.candidateId) : null;
                
                const statusMeta = {
                  OPEN: { label: "Open", class: "bg-sea-100 text-sea-700 border-sea-200" },
                  ASSIGNED: { label: "Scheduled", class: "bg-pine-100 text-pine-700 border-pine-200" },
                  EXPIRED: { label: "Expired", class: "bg-clay-100 text-clay-700 border-clay-200" },
                }[slot.assignmentStatus];

                return (
                  <tr key={slot.id} className="group transition-colors hover:bg-pine-50/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-pine-950">{req?.title || "Unknown"}</div>
                      <div className="mt-0.5 text-xs text-pine-500">
                        {company?.name || "Unknown Company"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-pine-700">
                      {getPhaseDisplayName(slot.phaseCode)}
                    </td>
                    <td className="px-4 py-3 text-sm text-pine-700">
                      <div className="flex items-center gap-2">
                        <IconCalendar size={14} className="text-pine-400" />
                        {new Date(slot.date).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-pine-500">
                        <IconClock size={12} className="text-pine-400" />
                        {slot.startTime}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-pine-700">
                      {slot.durationMinutes} min
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.class}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-pine-700">
                      {candidate?.fullName || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        {slot.assignmentStatus === "OPEN" && (
                          <button
                            onClick={() => handleDeleteSlot(slot.id)}
                            className="rounded p-1 text-clay-600 hover:bg-clay-50"
                            title="Delete slot"
                          >
                            <IconX size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showCreateModal && (
        <CreateSlotModal
          requisitions={db.positions.filter((p) => p.requisitionStatus === "Open")}
          onClose={() => setShowCreateModal(false)}
          onCreate={(data) => {
            // Validate minimum duration
            if (data.durationMinutes < 45) {
              toast("error", "Invalid duration", "Minimum interview duration is 45 minutes.");
              return;
            }
            
            // Validate lead days (must be at least 2 days from today)
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const slotDate = new Date(data.date);
            const diffDays = Math.ceil((slotDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
            if (diffDays < 2) {
              toast("error", "Invalid date", "Interview slot must be at least 2 days from today.");
              return;
            }

            createSlot(data);
            toast("success", "Interview slot created");
            setShowCreateModal(false);
          }}
        />
      )}

      {selectedSlot && (
        <SlotDetailModal
          slot={selectedSlot}
          db={db}
          onClose={() => setSelectedSlot(null)}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, variant = "default" }: { label: string; value: number; variant?: "default" | "pine" | "sea" | "clay" | "gold" }) {
  const variants = {
    default: "bg-white",
    pine: "bg-pine-50",
    sea: "bg-sea-50",
    clay: "bg-clay-50",
    gold: "bg-gold-50",
  };

  return (
    <div className={`rounded-xl border border-linedark/50 ${variants[variant]} p-4`}>
      <p className="text-xs font-medium uppercase tracking-wide text-pine-600">{label}</p>
      <p className="mt-1 text-2xl font-bold text-pine-950">{value}</p>
    </div>
  );
}

function CreateSlotModal({
  requisitions,
  onClose,
  onCreate,
}: {
  requisitions: { id: string; title: string; companyId: string }[];
  onClose: () => void;
  onCreate: (data: SlotFormData) => void;
}) {
  const [formData, setFormData] = useState<SlotFormData>({
    requisitionId: requisitions[0]?.id || "",
    phaseCode: "SCREENING_INTERVIEW",
    date: Date.now() + 3 * 86400000, // 3 days from now
    startTime: "10:00",
    durationMinutes: 45,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate(formData);
  };

  const PHASES: PhaseCode[] = [
    "SCREENING",
    "SCREENING_INTERVIEW",
    "PSIKOTEST",
    "TECHNICAL_SKILL_ASSESSMENT",
    "ADDITIONAL_ASSESSMENT",
    "ADDITIONAL_INTERVIEW",
    "REFERENCE_CHECK",
    "BACKGROUND_CHECK",
    "MCU_MEDICAL",
    "USER_INTERVIEW",
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl anim-rise">
        <h2 className="text-lg font-bold text-pine-950">Create Interview Slot</h2>
        <p className="mt-1 text-sm text-pine-600">
          Set up a new interview slot for candidates to book
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-pine-700">Position</label>
            <select
              value={formData.requisitionId}
              onChange={(e) => setFormData({ ...formData, requisitionId: e.target.value })}
              className="mt-1 w-full rounded-lg border border-linedark/70 bg-white px-3 py-2 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
              required
            >
              {requisitions.map((req) => (
                <option key={req.id} value={req.id}>
                  {req.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-pine-700">Phase</label>
            <select
              value={formData.phaseCode}
              onChange={(e) => setFormData({ ...formData, phaseCode: e.target.value as PhaseCode })}
              className="mt-1 w-full rounded-lg border border-linedark/70 bg-white px-3 py-2 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
            >
              {PHASES.map((phase) => (
                <option key={phase} value={phase}>
                  {getPhaseDisplayName(phase)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-pine-700">Date</label>
            <input
              type="date"
              value={new Date(formData.date).toISOString().split("T")[0]}
              onChange={(e) => setFormData({ ...formData, date: new Date(e.target.value).getTime() })}
              className="mt-1 w-full rounded-lg border border-linedark/70 bg-white px-3 py-2 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
              required
              min={new Date(Date.now() + 2 * 86400000).toISOString().split("T")[0]}
            />
            <p className="mt-1 text-xs text-pine-500">Must be at least 2 days from today</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-pine-700">Start Time</label>
            <input
              type="time"
              value={formData.startTime}
              onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
              className="mt-1 w-full rounded-lg border border-linedark/70 bg-white px-3 py-2 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-pine-700">Duration (minutes)</label>
            <input
              type="number"
              min={45}
              value={formData.durationMinutes}
              onChange={(e) => setFormData({ ...formData, durationMinutes: parseInt(e.target.value) || 45 })}
              className="mt-1 w-full rounded-lg border border-linedark/70 bg-white px-3 py-2 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
              required
            />
            <p className="mt-1 text-xs text-pine-500">Minimum 45 minutes</p>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Btn type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Btn>
            <Btn type="submit" variant="primary">
              Create Slot
            </Btn>
          </div>
        </form>
      </div>
    </div>
  );
}

function SlotDetailModal({
  slot,
  db,
  onClose,
}: {
  slot: InterviewSlot;
  db: any;
  onClose: () => void;
}) {
  const req = db.positions.find((p: any) => p.id === slot.requisitionId);
  const company = req ? db.companies.find((c: any) => c.id === req.companyId) : null;
  const app = db.applications.find((a: any) => a.selectedSlotId === slot.id);
  const candidate = app ? db.candidates.find((c: any) => c.id === app.candidateId) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl anim-rise">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-pine-950">Slot Details</h2>
            <p className="mt-1 text-sm text-pine-600">{req?.title || "Unknown Position"}</p>
          </div>
          <button onClick={onClose} className="rounded p-1 text-pine-400 hover:bg-pine-50">
            <IconX size={20} />
          </button>
        </div>

        <div className="space-y-4">
          <InfoRow label="Company" value={company?.name || "Unknown"} />
          <InfoRow label="Phase" value={getPhaseDisplayName(slot.phaseCode)} />
          <InfoRow
            label="Date & Time"
            value={`${new Date(slot.date).toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })} at ${slot.startTime}`}
          />
          <InfoRow label="Duration" value={`${slot.durationMinutes} minutes`} />
          <InfoRow
            label="Status"
            value={
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  slot.assignmentStatus === "OPEN"
                    ? "bg-sea-100 text-sea-700 border-sea-200"
                    : slot.assignmentStatus === "ASSIGNED"
                    ? "bg-pine-100 text-pine-700 border-pine-200"
                    : "bg-clay-100 text-clay-700 border-clay-200"
                }`}
              >
                {slot.assignmentStatus}
              </span>
            }
          />
          
          {candidate && (
            <>
              <div className="border-t border-linedark/50 pt-4">
                <h3 className="text-sm font-semibold text-pine-950">Candidate</h3>
              </div>
              <InfoRow label="Name" value={candidate.fullName} />
              <InfoRow label="Phone" value={candidate.phone} />
              {app && (
                <InfoRow
                  label="Application Status"
                  value={app.candidateStatus}
                />
              )}
            </>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <Btn onClick={onClose}>Close</Btn>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between py-2">
      <span className="text-sm text-pine-600">{label}</span>
      <span className="text-sm font-medium text-pine-950">{value}</span>
    </div>
  );
}
