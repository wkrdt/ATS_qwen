import React, { useState } from "react";
import { useStore } from "../store";
import type { Position, PositionStatus } from "../types";
import { STAGE_META, POSITION_STATUSES, STATUS_META } from "../types";
import { timeAgo, formatCurrency } from "../lib/utils";
import { ConfirmDialog } from "../components/ui";
import {
  IconArrowRight,
  IconBriefcase,
  IconBuilding,
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconDollarSign,
  IconMapPin,
  IconMoreVertical,
  IconPlus,
  IconSearch,
  IconUsers,
  IconX,
} from "../components/icons";

interface PositionFormData {
  title: string;
  companyId: string;
  department?: string;
  level?: "Junior" | "Mid" | "Senior" | "Lead" | "Manager" | undefined;
  headcount: number;
  filledCount: number;
  minSalary: number;
  maxSalary: number;
  employmentType: "Full-time" | "Part-time" | "Contract";
  workLocation?: string;
  workArrangement?: "On-site" | "Hybrid" | "Remote" | undefined;
  targetDate?: number;
  hiringManagerName?: string;
  hiringManagerEmail?: string;
  jobDescription?: string;
  requiredSkills?: string[];
  sourcingChannels?: string[];
  requisitionStatus: PositionStatus;
  phases?: { code: string; enabled: boolean; required: boolean }[];
  visibleTo?: "ALL" | string[];
  ownerRecruiterId?: string;
  recruitmentReason?: string;
}

const DEFAULT_PHASES = [
  { code: "SCREENING", enabled: true, required: true },
  { code: "SCREENING_INTERVIEW", enabled: true, required: true },
  { code: "USER_INTERVIEW", enabled: true, required: false },
  { code: "OFFER", enabled: true, required: false },
  { code: "PLACED", enabled: true, required: false },
  { code: "ONBOARDING", enabled: true, required: false },
];

export function RequisitionsPage() {
  const { db, addPosition, updatePosition, deletePosition, toast } = useStore();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<PositionStatus | "ALL">("ALL");

  const filteredRequisitions = db.positions.filter((pos) => {
    const matchesSearch =
      searchQuery === "" ||
      pos.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pos.department?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || pos.requisitionStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getCompany = (companyId: string) => db.companies.find((c) => c.id === companyId);

  const toggleRow = (id: string) => {
    const next = new Set(expandedRows);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setExpandedRows(next);
  };

  const handleDelete = (id: string) => {
    deletePosition(id);
    toast("default", "Position deleted");
  };

  const openCount = db.positions.filter((p) => p.requisitionStatus === "Open").length;
  const onHoldCount = db.positions.filter((p) => p.requisitionStatus === "On Hold").length;
  const filledCount = db.positions.filter((p) => p.requisitionStatus === "Filled").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-pine-950">Requisitions</h1>
          <p className="mt-1 text-sm text-pine-600">
            Manage job requisitions and track hiring progress
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-pine-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-pine-900 active:scale-[0.98]"
        >
          <IconPlus size={18} />
          New Position
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard label="Total" value={db.positions.length} />
        <StatCard label="Open" value={openCount} variant="pine" />
        <StatCard label="On Hold" value={onHoldCount} variant="gold" />
        <StatCard label="Filled" value={filledCount} variant="sea" />
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <IconSearch
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-pine-400"
          />
          <input
            id="position-search"
            name="positionSearch"
            type="text"
            placeholder="Search positions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-linedark/70 bg-white py-2.5 pl-10 pr-4 text-sm text-pine-950 placeholder:text-pine-400 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
          />
        </div>
        <select
          id="position-status-filter"
          name="positionStatusFilter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as PositionStatus | "ALL")}
          className="rounded-lg border border-linedark/70 bg-white px-4 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
        >
          <option value="ALL">All Statuses</option>
          {POSITION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-linedark/70 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-linedark/50">
          <thead className="bg-pine-50">
            <tr>
              <th className="w-10 px-4 py-3" />
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Position
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Company
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Department
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Headcount
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Salary Range
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-pine-600">
                Created
              </th>
              <th className="w-10 px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-linedark/50">
            {filteredRequisitions.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-pine-50">
                    <IconBriefcase size={24} className="text-pine-400" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-pine-950">No positions found</p>
                  <p className="mt-1 text-xs text-pine-500">
                    {searchQuery || statusFilter !== "ALL"
                      ? "Try adjusting your filters"
                      : "Create your first position to get started"}
                  </p>
                </td>
              </tr>
            ) : (
              filteredRequisitions.map((pos) => {
                const company = getCompany(pos.companyId);
                const isExpanded = expandedRows.has(pos.id);
                return (
                  <React.Fragment key={pos.id}>
                    <tr className="group transition-colors hover:bg-pine-50/50">
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleRow(pos.id)}
                          className="rounded p-1 text-pine-400 transition-colors hover:bg-pine-100 hover:text-pine-600"
                        >
                          {isExpanded ? (
                            <IconChevronDown size={16} />
                          ) : (
                            <IconChevronRight size={16} />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-pine-950">{pos.title}</div>
                        {pos.level && (
                          <div className="mt-0.5 text-xs text-pine-500">{pos.level}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-sm text-pine-700">
                          <IconBuilding size={14} className="text-pine-400" />
                          {company?.name || "Unknown"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-pine-700">
                        {pos.department || "-"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-sm text-pine-700">
                          <IconUsers size={14} className="text-pine-400" />
                          {pos.filledCount}/{pos.headcount}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-pine-700">
                        {formatCurrency(pos.minSalary)} - {formatCurrency(pos.maxSalary)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                            STATUS_META[pos.requisitionStatus]
                          }`}
                        >
                          {pos.requisitionStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-pine-600">
                        {timeAgo(pos.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="relative">
                          <button className="rounded p-1 text-pine-400 opacity-0 transition-all group-hover:opacity-100 hover:bg-pine-100 hover:text-pine-600">
                            <IconMoreVertical size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={9} className="bg-pine-50/30 px-4 py-4">
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <InfoField
                              icon={<IconMapPin size={14} />}
                              label="Work Location"
                              value={pos.workLocation || "Not specified"}
                            />
                            <InfoField
                              icon={<IconBriefcase size={14} />}
                              label="Employment Type"
                              value={pos.employmentType}
                            />
                            <InfoField
                              icon={<IconClock size={14} />}
                              label="Target Date"
                              value={pos.targetDate ? timeAgo(pos.targetDate) : "Not set"}
                            />
                            <InfoField
                              icon={<IconUsers size={14} />}
                              label="Hiring Manager"
                              value={
                                pos.hiringManagerName
                                  ? `${pos.hiringManagerName}${pos.hiringManagerEmail ? ` (${pos.hiringManagerEmail})` : ""}`
                                  : "Not specified"
                              }
                            />
                            <InfoField
                              icon={<IconDollarSign size={14} />}
                              label="Sourcing Channels"
                              value={
                                pos.sourcingChannels?.join(", ") || "Not specified"
                              }
                            />
                            <InfoField
                              icon={<IconCheck size={14} />}
                              label="Required Skills"
                              value={pos.requiredSkills?.join(", ") || "Not specified"}
                            />
                            <InfoField
                              icon={<IconBriefcase size={14} />}
                              label="Recruitment Reason"
                              value={pos.recruitmentReason || "Not specified"}
                            />
                            <InfoField
                              icon={<IconClock size={14} />}
                              label="Hold Since"
                              value={pos.holdSince ? timeAgo(pos.holdSince) : "N/A"}
                            />
                            <InfoField
                              icon={<IconUsers size={14} />}
                              label="Visible To"
                              value={pos.visibleTo === "ALL" ? "All Recruiters" : "Specific Users"}
                            />
                          </div>
                          {pos.jobDescription && (
                            <div className="mt-4 rounded-lg border border-linedark/50 bg-white p-4">
                              <h4 className="text-xs font-semibold uppercase tracking-wide text-pine-600">
                                Job Description
                              </h4>
                              <p className="mt-2 text-sm text-pine-700 whitespace-pre-wrap">
                                {pos.jobDescription}
                              </p>
                            </div>
                          )}
                          <div className="mt-4 flex gap-2">
                            <button
                              onClick={() => {}}
                              className="rounded-lg border border-linedark/70 bg-white px-3 py-1.5 text-xs font-medium text-pine-700 transition-colors hover:bg-pine-50"
                            >
                              Edit Position
                            </button>
                            <button
                              onClick={() => handleDelete(pos.id)}
                              className="rounded-lg border border-clay-200 bg-white px-3 py-1.5 text-xs font-medium text-clay-600 transition-colors hover:bg-clay-50"
                            >
                              Delete Position
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showCreateModal && (
        <CreatePositionModal
          companies={db.companies.filter((c) => c.isActive)}
          onClose={() => setShowCreateModal(false)}
          onCreate={(data) => {
            addPosition({
              ...data,
              id: `POS-${Date.now()}`,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              openedAt: Date.now(),
              phases: DEFAULT_PHASES,
            });
            setShowCreateModal(false);
            toast("success", "Position created successfully");
          }}
        />
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: number;
  variant?: "default" | "pine" | "gold" | "sea";
}) {
  const variants = {
    default: "bg-white",
    pine: "bg-pine-50",
    gold: "bg-gold-50",
    sea: "bg-sea-50",
  };

  return (
    <div className={`rounded-xl border border-linedark/50 p-4 ${variants[variant]}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-pine-600">{label}</p>
      <p className="mt-2 text-3xl font-bold text-pine-950">{value}</p>
    </div>
  );
}

function InfoField({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 text-pine-400">{icon}</span>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-pine-500">{label}</p>
        <p className="mt-1 text-sm text-pine-700">{value}</p>
      </div>
    </div>
  );
}

interface CreatePositionModalProps {
  companies: { id: string; name: string }[];
  onClose: () => void;
  onCreate: (data: Omit<Position, "id" | "createdAt" | "updatedAt" | "openedAt">) => void;
}

function CreatePositionModal({ companies, onClose, onCreate }: CreatePositionModalProps) {
  const { toast } = useStore();
  const [formData, setFormData] = useState<PositionFormData>({
    title: "",
    companyId: companies[0]?.id || "",
    department: "",
    level: "Mid",
    headcount: 1,
    filledCount: 0,
    minSalary: 0,
    maxSalary: 0,
    employmentType: "Full-time",
    workLocation: "",
    workArrangement: "On-site",
    requisitionStatus: "Open",
    hiringManagerName: "",
    hiringManagerEmail: "",
    jobDescription: "",
    requiredSkills: [],
    sourcingChannels: [],
    visibleTo: "ALL",
    recruitmentReason: "",
  });
  const [skillInput, setSkillInput] = useState("");
  const [channelInput, setChannelInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.companyId) {
      toast("error", "Please fill in required fields");
      return;
    }
    onCreate(formData);
  };

  const addSkill = () => {
    if (skillInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        requiredSkills: [...(prev.requiredSkills || []), skillInput.trim()],
      }));
      setSkillInput("");
    }
  };

  const removeSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      requiredSkills: prev.requiredSkills?.filter((_, i) => i !== index),
    }));
  };

  const addChannel = () => {
    if (channelInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        sourcingChannels: [...(prev.sourcingChannels || []), channelInput.trim()],
      }));
      setChannelInput("");
    }
  };

  const removeChannel = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      sourcingChannels: prev.sourcingChannels?.filter((_, i) => i !== index),
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl">
        <form onSubmit={handleSubmit}>
          <div className="sticky top-0 border-b border-linedark/50 bg-white px-6 py-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-pine-950">Create New Position</h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-pine-400 transition-colors hover:bg-pine-100 hover:text-pine-600"
              >
                <IconX size={20} />
              </button>
            </div>
          </div>

          <div className="px-6 py-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-title">Position Title *</label>
                <input
                  id="position-title"
                  name="positionTitle"
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                  placeholder="e.g., Senior Software Engineer"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-company-select">Company *</label>
                <select
                  id="position-company-select"
                  name="positionCompany"
                  required
                  value={formData.companyId}
                  onChange={(e) => setFormData((prev) => ({ ...prev, companyId: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                >
                  <option value="">Select company</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-department">Department</label>
                <input
                  id="position-department"
                  name="department"
                  type="text"
                  value={formData.department || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, department: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                  placeholder="e.g., Engineering"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-level-select">Level</label>
                <select
                  id="position-level-select"
                  name="positionLevel"
                  value={formData.level || "Mid"}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      level: e.target.value as PositionFormData["level"],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                >
                  <option value="Junior">Junior</option>
                  <option value="Mid">Mid</option>
                  <option value="Senior">Senior</option>
                  <option value="Lead">Lead</option>
                  <option value="Manager">Manager</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-headcount">Headcount</label>
                <input
                  id="position-headcount"
                  name="headcount"
                  type="number"
                  min={1}
                  value={formData.headcount}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, headcount: parseInt(e.target.value) || 1 }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-employment-type">Employment Type</label>
                <select
                  id="position-employment-type"
                  name="positionEmploymentType"
                  value={formData.employmentType}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      employmentType: e.target.value as PositionFormData["employmentType"],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                >
                  <option value="Full-time">Full-time</option>
                  <option value="Part-time">Part-time</option>
                  <option value="Contract">Contract</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-min-salary">Min Salary</label>
                <input
                  id="position-min-salary"
                  name="minSalary"
                  type="number"
                  min={0}
                  value={formData.minSalary}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      minSalary: parseInt(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-max-salary">Max Salary</label>
                <input
                  id="position-max-salary"
                  name="maxSalary"
                  type="number"
                  min={0}
                  value={formData.maxSalary}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      maxSalary: parseInt(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-work-location">Work Location</label>
                <input
                  id="position-work-location"
                  name="workLocation"
                  type="text"
                  value={formData.workLocation || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, workLocation: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                  placeholder="e.g., Jakarta, Indonesia"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-work-arrangement">Work Arrangement</label>
                <select
                  id="position-work-arrangement"
                  name="positionWorkArrangement"
                  value={formData.workArrangement || "On-site"}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      workArrangement: e.target.value as PositionFormData["workArrangement"],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                >
                  <option value="On-site">On-site</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-status-select">Status</label>
                <select
                  id="position-status-select"
                  name="positionStatus"
                  value={formData.requisitionStatus}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      requisitionStatus: e.target.value as PositionStatus,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                >
                  {POSITION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-recruitment-reason">Recruitment Reason</label>
                <input
                  id="position-recruitment-reason"
                  name="recruitmentReason"
                  type="text"
                  value={formData.recruitmentReason || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, recruitmentReason: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                  placeholder="e.g., New hire, Replacement, Expansion"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-hiring-manager-name">Hiring Manager Name</label>
                <input
                  id="position-hiring-manager-name"
                  name="hiringManagerName"
                  type="text"
                  value={formData.hiringManagerName || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, hiringManagerName: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-hiring-manager-email">Hiring Manager Email</label>
                <input
                  id="position-hiring-manager-email"
                  name="hiringManagerEmail"
                  type="email"
                  value={formData.hiringManagerEmail || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, hiringManagerEmail: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-job-description">Job Description</label>
                <textarea
                  id="position-job-description"
                  name="jobDescription"
                  rows={4}
                  value={formData.jobDescription || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, jobDescription: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                  placeholder="Describe the role and responsibilities..."
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-required-skills">Required Skills</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="position-required-skills"
                    name="requiredSkills"
                    type="text"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSkill())}
                    className="flex-1 rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                    placeholder="Add a skill"
                  />
                  <button
                    type="button"
                    onClick={addSkill}
                    className="rounded-lg bg-pine-100 px-4 py-2.5 text-sm font-medium text-pine-700 transition-colors hover:bg-pine-200"
                  >
                    Add
                  </button>
                </div>
                {formData.requiredSkills && formData.requiredSkills.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {formData.requiredSkills.map((skill, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-pine-100 px-3 py-1 text-xs font-medium text-pine-700"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => removeSkill(i)}
                          className="text-pine-400 hover:text-pine-600"
                        >
                          <IconX size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-pine-700" htmlFor="position-sourcing-channels">Sourcing Channels</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="position-sourcing-channels"
                    name="sourcingChannels"
                    type="text"
                    value={channelInput}
                    onChange={(e) => setChannelInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addChannel())}
                    className="flex-1 rounded-lg border border-linedark/70 px-3 py-2.5 text-sm text-pine-950 focus:border-pine-800 focus:outline-none focus:ring-1 focus:ring-pine-800"
                    placeholder="Add a channel"
                  />
                  <button
                    type="button"
                    onClick={addChannel}
                    className="rounded-lg bg-pine-100 px-4 py-2.5 text-sm font-medium text-pine-700 transition-colors hover:bg-pine-200"
                  >
                    Add
                  </button>
                </div>
                {formData.sourcingChannels && formData.sourcingChannels.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {formData.sourcingChannels.map((channel, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-sea-100 px-3 py-1 text-xs font-medium text-sea-700"
                      >
                        {channel}
                        <button
                          type="button"
                          onClick={() => removeChannel(i)}
                          className="text-sea-400 hover:text-sea-600"
                        >
                          <IconX size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 border-t border-linedark/50 bg-pine-50 px-6 py-4">
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-linedark/70 bg-white px-4 py-2.5 text-sm font-medium text-pine-700 transition-colors hover:bg-pine-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-pine-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-pine-900"
              >
                Create Position
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
