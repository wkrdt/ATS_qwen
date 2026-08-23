import React, { useState } from "react";
import { useStore } from "../store";
import { Btn, Field, TextInput, SlideOver } from "../components/ui";
import { IconUser, IconMail, IconPhone, IconBriefcase, IconPencil, IconDatabase, IconSettings } from "../components/icons";
import type { User, Config } from "../types";

export function SettingsPage() {
  const { db, toast, updateUser, getConfigValue } = useStore();
  const [panel, setPanel] = useState<{ mode: "editProfile"; user: User } | null>(null);

  // Get current user (first active user for demo)
  const currentUser = db.users.find((u) => u.active) || db.users[0];

  // Get backend connection status
  const backendProvider = getConfigValue("DATASTORE_PROVIDER", "LOCAL_DEVICE");
  const isBackendConnected = backendProvider === "GOOGLE_SHEETS";

  // Get config values for display
  const rejectionReasons = getConfigValue("REJECTION_REASONS", []);
  const feedbackTemplates = getConfigValue("FEEDBACK_TEMPLATES", []);
  const whatsappInviteTemplate = getConfigValue("WHATSAPP_INVITE_TEMPLATE", "");
  const whatsappQuestionnaireTemplate = getConfigValue("WHATSAPP_QUESTIONNAIRE_REMINDER_TEMPLATE", "");
  const whatsappInterviewReminderTemplate = getConfigValue("WHATSAPP_INTERVIEW_REMINDER_TEMPLATE", "");

  if (!currentUser) {
    return (
      <div className="space-y-5">
        <header>
          <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-gold-600 uppercase">
            Settings
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-ink md:text-[34px]">
            Settings
          </h1>
        </header>
        <div className="rounded-xl border border-line bg-card p-6 text-center">
          <p className="text-mist">No user profile found. Please contact administrator.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-gold-600 uppercase">
          Settings
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-ink md:text-[34px]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-mist">
          Manage your profile and application settings.
        </p>
      </header>

      {/* My Profile Card */}
      <section className="rounded-xl border border-line bg-card p-5">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">My Profile</h2>
            <p className="mt-1 text-sm text-mist">
              Your name, contact details, and title appear in WhatsApp templates and reports.
            </p>
          </div>
          <Btn variant="outline" size="sm" onClick={() => setPanel({ mode: "editProfile", user: currentUser })}>
            <IconPencil size={14} /> Edit
          </Btn>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-workspace p-3">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold-200 bg-gold-100 text-gold-700">
              <IconUser size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-mist">Full Name</p>
              <p className="truncate text-sm font-semibold text-ink">{currentUser.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-line bg-workspace p-3">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sea-200 bg-sea-100 text-sea-700">
              <IconMail size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-mist">Email</p>
              <p className="truncate text-sm font-semibold text-ink">{currentUser.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-line bg-workspace p-3">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-pine-200 bg-pine-100 text-pine-700">
              <IconPhone size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-mist">WhatsApp Number</p>
              <p className="truncate text-sm font-semibold text-ink">{currentUser.phoneWA}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-line bg-workspace p-3">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-clay-200 bg-clay-100 text-clay-700">
              <IconBriefcase size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-mist">Title</p>
              <p className="truncate text-sm font-semibold text-ink">{currentUser.title}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Configuration section (Admin only) */}
      {currentUser.role === "RECRUITER_ADMIN" && (
        <>
          <section className="rounded-xl border border-line bg-card p-5">
            <div className="flex items-center gap-2">
              <IconSettings size={18} className="text-gold-600" />
              <h2 className="font-display text-lg font-bold text-ink">Configuration</h2>
            </div>
            <p className="mt-1 text-sm text-mist">
              Global templates, rejection reasons, and timers (Admin only).
            </p>
            
            {/* Rejection Reasons */}
            <div className="mt-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-mist">Rejection Reasons</h3>
              <div className="rounded-lg border border-line bg-workspace p-3">
                {Array.isArray(rejectionReasons) && rejectionReasons.length > 0 ? (
                  <ul className="space-y-2">
                    {rejectionReasons.map((r: any) => (
                      <li key={r.code} className="flex items-start justify-between gap-3 rounded-md border border-line bg-card px-3 py-2">
                        <div>
                          <p className="text-xs font-semibold text-ink">{r.code}</p>
                          <p className="text-[11px] text-mist">{r.id}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-mist">No rejection reasons configured.</p>
                )}
              </div>
            </div>

            {/* Feedback Templates */}
            <div className="mt-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-mist">Feedback Templates</h3>
              <div className="rounded-lg border border-line bg-workspace p-3">
                {Array.isArray(feedbackTemplates) && feedbackTemplates.length > 0 ? (
                  <ul className="space-y-2">
                    {feedbackTemplates.slice(0, 5).map((t: any) => (
                      <li key={t.code} className="rounded-md border border-line bg-card px-3 py-2">
                        <p className="text-xs font-semibold text-ink">{t.code}</p>
                        <p className="mt-1 text-[11px] text-mist line-clamp-2">{t.id}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-mist">No feedback templates configured.</p>
                )}
              </div>
            </div>

            {/* WhatsApp Templates */}
            <div className="mt-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-mist">WhatsApp Templates</h3>
              <div className="space-y-2">
                <div className="rounded-lg border border-line bg-workspace p-3">
                  <p className="text-xs font-medium text-mist">Invite Template</p>
                  <p className="mt-1 text-[11px] text-pine-700 font-mono">{whatsappInviteTemplate || "Not configured"}</p>
                </div>
                <div className="rounded-lg border border-line bg-workspace p-3">
                  <p className="text-xs font-medium text-mist">Questionnaire Reminder</p>
                  <p className="mt-1 text-[11px] text-pine-700 font-mono">{whatsappQuestionnaireTemplate || "Not configured"}</p>
                </div>
                <div className="rounded-lg border border-line bg-workspace p-3">
                  <p className="text-xs font-medium text-mist">Interview Reminder</p>
                  <p className="mt-1 text-[11px] text-pine-700 font-mono">{whatsappInterviewReminderTemplate || "Not configured"}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-line bg-card p-5">
            <div className="flex items-center gap-2">
              <IconDatabase size={18} className={isBackendConnected ? "text-sea-600" : "text-mist"} />
              <h2 className="font-display text-lg font-bold text-ink">Backend Connection</h2>
            </div>
            <p className="mt-1 text-sm text-mist">
              Google Sheets connection and quota health.
            </p>
            
            <div className="mt-4 rounded-lg border border-line bg-workspace p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {isBackendConnected ? "Connected to Google Sheets" : "Using Local Storage"}
                  </p>
                  <p className="text-xs text-mist">
                    {isBackendConnected 
                      ? "Data is synced with Google Sheets backend" 
                      : "Data stored locally on this device"}
                  </p>
                </div>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  isBackendConnected 
                    ? "bg-sea-100 text-sea-800" 
                    : "bg-gold-100 text-gold-800"
                }`}>
                  {isBackendConnected ? "Connected" : "Offline Mode"}
                </span>
              </div>
              
              {isBackendConnected && (
                <div className="mt-3 pt-3 border-t border-line">
                  <p className="text-xs text-mist">Provider: Google Sheets</p>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      <SlideOver
        open={panel !== null}
        onClose={() => setPanel(null)}
        kicker="Edit profile"
        title="My Profile"
      >
        {panel?.mode === "editProfile" && (
          <ProfileForm
            user={currentUser}
            onSave={(updates) => {
              db.users.find((u) => u.id === currentUser.id) && 
                updateUser(currentUser.id, updates);
              toast("success", "Profile updated", "Your details have been saved.");
              setPanel(null);
            }}
          />
        )}
      </SlideOver>
    </div>
  );
}

interface ProfileFormProps {
  user: User;
  onSave: (updates: Partial<User>) => void;
}

function ProfileForm({ user, onSave }: ProfileFormProps) {
  const [form, setForm] = useState({
    name: user.name,
    email: user.email,
    phoneWA: user.phoneWA,
    title: user.title,
  });
  const [errors, setErrors] = useState<{ name?: string; email?: string; phoneWA?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!form.name.trim()) next.name = "Name is required.";
    if (!form.email.trim()) next.email = "Email is required.";
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = "Invalid email format.";
    if (!form.phoneWA.trim()) next.phoneWA = "WhatsApp number is required.";

    setErrors(next);
    if (Object.keys(next).length) return;

    onSave({
      name: form.name.trim(),
      email: form.email.trim(),
      phoneWA: form.phoneWA.trim(),
      title: form.title.trim(),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Full Name" error={errors.name}>
        <TextInput
          id="profile-name"
          name="name"
          autoFocus
          value={form.name}
          invalid={!!errors.name}
          onChange={(e) => {
            setForm((f) => ({ ...f, name: e.target.value }));
            setErrors((er) => ({ ...er, name: undefined }));
          }}
          placeholder="e.g. Dana Reyes"
        />
      </Field>

      <Field label="Email" error={errors.email}>
        <TextInput
          id="profile-email"
          name="email"
          value={form.email}
          invalid={!!errors.email}
          onChange={(e) => {
            setForm((f) => ({ ...f, email: e.target.value }));
            setErrors((er) => ({ ...er, email: undefined }));
          }}
          placeholder="name@example.com"
          inputMode="email"
        />
      </Field>

      <Field label="WhatsApp Number" error={errors.phoneWA} hint="Include country code, e.g. +62...">
        <TextInput
          id="profile-phone"
          name="phoneWA"
          value={form.phoneWA}
          invalid={!!errors.phoneWA}
          onChange={(e) => {
            setForm((f) => ({ ...f, phoneWA: e.target.value }));
            setErrors((er) => ({ ...er, phoneWA: undefined }));
          }}
          placeholder="+62 8xx xxxx xxxx"
          inputMode="tel"
        />
      </Field>

      <Field label="Title" hint="Your professional title">
        <TextInput
          id="profile-title"
          name="title"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="e.g. Independent hiring consultant"
        />
      </Field>

      <div className="rounded-lg border border-pine-200 bg-pine-50 px-3 py-2.5 text-xs leading-relaxed text-pine-700">
        These details populate placeholders like{" "}
        <span className="font-mono font-semibold">[RECRUITER NAME]</span> and{" "}
        <span className="font-mono font-semibold">[RECRUITER WA NUMBER]</span> in WhatsApp templates.
      </div>

      <div className="flex justify-end border-t border-line pt-4">
        <Btn type="submit">Save changes</Btn>
      </div>
    </form>
  );
}
