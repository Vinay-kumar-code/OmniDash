"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Share2, Check, Printer, RefreshCw, Sparkles, AlertTriangle } from "lucide-react";
import { parseSafeResponse, getClientErrorMessage } from "@/lib/clientUtils";

interface DashboardToolbarProps {
  displayName: string;
  slug: string;
}

export default function DashboardToolbar({ displayName, slug }: DashboardToolbarProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setErrorMsg(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMsg("Could not copy the link. You can copy it from the address bar.");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleRegenerate = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      let res: Response;
      try {
        res = await fetch("/api/research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: displayName }),
        });
      } catch {
        res = await fetch("/api/research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: displayName, fastTrack: true }),
        });
      }

      if (res.status === 504 || res.status === 502) {
        res = await fetch("/api/research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: displayName, fastTrack: true }),
        });
      }

      const data = await parseSafeResponse<{ researchId?: number; slug?: string; error?: string }>(
        res,
        "Regenerate Research"
      );
      if (!res.ok || !data.researchId) {
        throw new Error(data.error || "Failed to refresh research data.");
      }

      const genRes = await fetch("/api/dashboard/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ researchId: data.researchId, topicId: data.slug || slug }),
      });
      const genData = await parseSafeResponse<{ success?: boolean; error?: string }>(
        genRes,
        "Regenerate Dashboard"
      );
      if (!genRes.ok || !genData.success) {
        throw new Error(genData.error || "Failed to rebuild dashboard.");
      }

      router.refresh();
    } catch (err: unknown) {
      console.error("Failed to regenerate dashboard:", err);
      setErrorMsg(getClientErrorMessage(err, "Failed to regenerate dashboard."));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="sticky top-16 z-30">
      <div className="bg-[var(--color-surface)]/90 backdrop-blur-md border-b border-[var(--color-rule)] px-4 sm:px-6 py-3 flex items-center justify-between shadow-sm transition-colors">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/browse"
            className="text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 p-2 rounded-xl transition-colors flex items-center gap-1.5 font-sans text-xs font-bold"
            title="Back to All Dashboards"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Browse</span>
          </Link>
          <div className="h-4 w-px bg-[var(--color-rule)] hidden sm:block" />
          <h1 className="font-sans font-black text-base sm:text-lg text-[var(--color-ink)] truncate capitalize">
            {displayName}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--color-rule)] bg-[var(--color-bg)] hover:bg-[var(--color-rule)]/40 text-[var(--color-ink)]/80 font-sans text-xs font-semibold transition-colors cursor-pointer"
            title="Copy shareable link"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-[var(--color-secondary)]" />
                <span className="hidden md:inline">Share</span>
              </>
            )}
          </button>

          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--color-rule)] bg-[var(--color-bg)] hover:bg-[var(--color-rule)]/40 text-[var(--color-ink)]/80 font-sans text-xs font-semibold transition-colors cursor-pointer"
            title="Print or Save as PDF"
          >
            <Printer className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span className="hidden md:inline">Export PDF</span>
          </button>

          <button
            onClick={handleRegenerate}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/20 text-[var(--color-primary)] font-sans text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
            title="Re-run research swarm & update dashboard"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{refreshing ? "Refreshing..." : "Regenerate"}</span>
          </button>

          <Link
            href="/"
            className="flex items-center gap-1.5 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary-dark)] text-white px-3.5 py-1.5 rounded-xl font-sans text-xs font-bold shadow-sm hover:shadow transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Research</span>
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-500/10 border-b border-red-500/30 px-4 py-2 text-xs text-red-600 dark:text-red-400 flex items-center justify-center gap-2 font-sans">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
