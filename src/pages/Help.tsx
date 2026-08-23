import React from "react";
import { useStore } from "../store";
import { Btn, EmptyState } from "../components/ui";
import { IconBook, IconExternal, IconHelpCircle } from "../components/icons";

const ARTICLES = [
  {
    id: "connect-db",
    title: "Connect your database",
    summary: "Link TAPAK to a Google Sheet for persistent storage and multi-device access.",
    icon: "🗄️",
    modeOnly: "local", // Only shown when in LOCAL_DEVICE mode
  },
  {
    id: "usage-guide",
    title: "General application usage",
    summary: "Complete walkthrough for recruiters and admins: requisitions, candidates, slots, evaluations, and reports.",
    icon: "📘",
    modeOnly: null,
  },
  {
    id: "candidate-workflow",
    title: "Candidate workflow explained",
    summary: "End-to-end narrative of the candidate journey, including what they experience in the portal.",
    icon: "👤",
    modeOnly: null,
  },
];

export function HelpPage() {
  const { settings, toast } = useStore();
  const isLocalMode = !settings.connected;

  return (
    <div className="space-y-5">
      <header>
        <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-gold-600 uppercase">
          Help Center
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-ink md:text-[34px]">
          Help & Support
        </h1>
        <p className="mt-1 text-sm text-mist">
          Documentation, guides, and developer contact for bug reports.
        </p>
      </header>

      {/* Articles Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ARTICLES.filter((a) => !a.modeOnly || (a.modeOnly === "local" && isLocalMode)).map((article) => (
          <article
            key={article.id}
            className="group flex flex-col rounded-xl border border-line bg-card p-5 transition-all hover:border-pine-300 hover:shadow-lift"
          >
            <div className="flex items-start gap-3">
              <span className="text-2xl">{article.icon}</span>
              <div>
                <h3 className="font-display text-base font-bold text-ink group-hover:text-pine-700">
                  {article.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-mist">{article.summary}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Btn variant="ghost" size="sm" onClick={() => toast("info", "Coming soon", "Article content will be available soon.")}>
                <IconBook size={14} /> Read
              </Btn>
              <button
                onClick={() => toast("info", "Placeholder", "This is a placeholder for future functionality.")}
                className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-mist hover:text-ink"
              >
                <IconExternal size={12} />
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Developer Contact Card */}
      <section className="rounded-xl border border-pine-200 bg-pine-50 p-6">
        <div className="flex items-start gap-4">
          <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-pine-200 bg-pine-100 text-pine-700">
            <IconHelpCircle size={22} />
          </div>
          <div className="flex-1">
            <h2 className="font-display text-lg font-bold text-pine-900">Need help or found a bug?</h2>
            <p className="mt-1 text-sm leading-relaxed text-pine-800">
              Contact the developer directly via WhatsApp for support, bug reports, or feature requests.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href="https://wa.me/6285156942571?text=Halo%2C%20saya%20butuh%20bantuan%20untuk%20TAPAK%E2%80%A6"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-pine-700 px-4 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-pine-600"
              >
                <IconExternal size={14} />
                WhatsApp +62 851-5694-2571
              </a>
              <button
                onClick={() => toast("info", "Disclaimer", "TAPAK is provided free without warranty. Use at your own risk.")}
                className="text-sm font-medium text-pine-700 underline decoration-pine-300 underline-offset-4 hover:text-pine-900"
              >
                View disclaimer
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Empty state fallback if no articles match */}
      {ARTICLES.filter((a) => !a.modeOnly || (a.modeOnly === "local" && isLocalMode)).length === 0 && (
        <EmptyState
          icon={<IconBook size={24} />}
          title="No help articles available"
          desc="Check back later for documentation updates."
        />
      )}
    </div>
  );
}
