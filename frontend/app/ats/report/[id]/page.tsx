"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileWarning,
  Info,
  Loader2,
  ScanSearch,
  Sparkles,
  XCircle,
} from "lucide-react";
import { CircularScoreGauge } from "@/components/CircularScoreGauge";
import { useAuth } from "@/hooks/useAuth";
import { formatRelativeDate, scoreColor } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { ATSReport } from "@/types";

export default function ATSReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [report, setReport] = useState<ATSReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>({});
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    api
      .getReport(id)
      .then((res) => {
        setReport(res);
        const initChecks: Record<string, boolean> = {};
        res.checklist.forEach((c) => {
          initChecks[c.id] = c.passed;
        });
        setManualChecks(initChecks);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load ATS report."))
      .finally(() => setLoading(false));
  }, [authLoading, user, id, router]);

  const handleOpenInBuilder = async () => {
    if (!report) return;
    if (report.resume_id) {
      router.push(`/builder/${report.resume_id}`);
      return;
    }
    if (!report.parsed_resume_snapshot) return;
    setImporting(true);
    try {
      const created = await api.createResume({
        title: (report.resume_title.replace(/\.(pdf|docx)$/i, "") || "Imported ATS Resume").slice(0, 200),
        target_role: (report.target_job_title || "").slice(0, 160),
        content: report.parsed_resume_snapshot,
      });
      router.push(`/builder/${created.id}`);
    } finally {
      setImporting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center gap-2 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" /> Loading ATS Analysis Report...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-rose-600">{error || "ATS report not found."}</p>
        <Link href="/ats" className="mt-4 inline-block text-sm font-semibold text-[#2563EB]">
          ← Back to ATS Checker
        </Link>
      </div>
    );
  }

  const disclaimer =
    typeof report.scoring_explanation?.disclaimer === "string"
      ? report.scoring_explanation.disclaimer
      : "This ATS score is an estimated compatibility score calculated from transparent NLP, keyword, structure, and readability checks—not an actual score from a specific employer's ATS platform.";

  const semanticEngine = String(report.scoring_explanation?.semantic_engine || "nlp");
  const wordCount = Number(report.scoring_explanation?.word_count || 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-[#101B35]">ATS Compatibility Report</h1>
            <p className="text-xs text-slate-500">
              {report.resume_title} • Target: {report.target_job_title || "General Assessment"} •{" "}
              {formatRelativeDate(report.created_at)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(report.resume_id || report.parsed_resume_snapshot) && (
            <button
              onClick={handleOpenInBuilder}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {importing
                ? "Opening..."
                : report.resume_id
                  ? "Fix in Resume Builder"
                  : "Import to Resume Builder"}
            </button>
          )}
          <Link
            href="/ats"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ScanSearch className="h-3.5 w-3.5" /> Run Another Check
          </Link>
        </div>
      </div>

      {/* Transparent Disclaimer */}
      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <div>
          <span className="font-bold text-[#101B35]">Estimated Compatibility Score Disclosure: </span>
          {disclaimer}
        </div>
      </div>

      {/* Hero Score & Category Breakdown */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-4">
          <CircularScoreGauge score={report.overall_score} />

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#101B35]">
              <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" /> AI Executive Summary
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{report.ai_summary}</p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="font-bold text-[#101B35]">{wordCount}</p>
              <p className="text-[11px] text-slate-500">Words Extracted</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="font-bold text-[#101B35]">{semanticEngine}</p>
              <p className="text-[11px] text-slate-500">Semantic Engine</p>
            </div>
          </div>
        </div>

        {/* Category Breakdown Bar Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#101B35]">7-Category Score Breakdown</h2>
              <p className="text-xs text-slate-500">
                Weighted sum across keyword, skills, semantic relevance, structure, and readability metrics
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {report.category_scores.map((cat) => {
              const barColor = scoreColor(cat.score);
              return (
                <div key={cat.key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#101B35]">{cat.label}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        Weight {cat.weight}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500">
                        +{cat.weighted_points} / {cat.weight} pts
                      </span>
                      <span className="font-bold" style={{ color: barColor }}>
                        {Math.round(cat.score)}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${Math.min(100, cat.score)}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{cat.details}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Keywords & Skills Comparison */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Keywords */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#101B35]">Matched vs. Missing Keywords</h2>
          <div className="mt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Matched Keywords ({report.matched_keywords.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {report.matched_keywords.length ? (
                report.matched_keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
                  >
                    <CheckCircle2 className="h-3 w-3" /> {kw}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">No priority JD keywords matched yet.</span>
              )}
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Missing Keywords ({report.missing_keywords.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {report.missing_keywords.length ? (
                report.missing_keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-800"
                  >
                    <XCircle className="h-3 w-3" /> {kw}
                  </span>
                ))
              ) : (
                <span className="text-xs text-emerald-700">
                  All top priority keywords were detected!
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Skills Comparison */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#101B35]">Skills Alignment</h2>
          <div className="mt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Matched Target Skills ({report.matched_skills.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {report.matched_skills.length ? (
                report.matched_skills.map((sk) => (
                  <span
                    key={sk}
                    className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                  >
                    {sk}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">No target skills matched.</span>
              )}
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Target Skills Not Detected ({report.missing_skills.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {report.missing_skills.length ? (
                report.missing_skills.map((sk) => (
                  <span
                    key={sk}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800"
                  >
                    {sk}
                  </span>
                ))
              ) : (
                <span className="text-xs text-emerald-700">100% of extracted JD skills matched!</span>
              )}
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              All Relevant Skills Detected in Resume ({report.relevant_skills.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {report.relevant_skills.map((sk) => (
                <span
                  key={sk}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {sk}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Checklist, Formatting Issues, Recommendations */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Improvement Checklist */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="text-lg font-bold text-[#101B35]">ATS Readiness Checklist</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Track structural and readability checks before submitting your application.
          </p>
          <div className="mt-4 space-y-2.5">
            {report.checklist.map((item) => {
              const checked = manualChecks[item.id] ?? item.passed;
              return (
                <label
                  key={item.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs transition ${
                    checked
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-slate-200 bg-slate-50/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setManualChecks({ ...manualChecks, [item.id]: e.target.checked })
                    }
                    className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
                  />
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800">{item.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.category} • Impact: {item.impact}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Recommendations & Formatting Analysis */}
        <div className="space-y-6 lg:col-span-7">
          {/* Missing Sections & Formatting Issues */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#101B35]">
              Formatting &amp; Structure Diagnostics
            </h2>

            {report.missing_sections.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Missing Standard Sections:</strong>{" "}
                {report.missing_sections.map((s) => s.replace(/_/g, " ").toUpperCase()).join(", ")}
              </div>
            )}

            {report.formatting_issues.length === 0 ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                No major ATS formatting blockers detected. Selectable single-column text structure looks great!
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {report.formatting_issues.map((issue, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-xs"
                  >
                    {issue.severity === "high" ? (
                      <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    )}
                    <div>
                      <p className="font-bold text-[#101B35]">{issue.title}</p>
                      <p className="mt-0.5 text-slate-600">{issue.description}</p>
                      <p className="mt-1 font-medium text-[#2563EB]">Fix: {issue.fix_hint}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Recommendations */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#101B35]">Actionable Improvement Plan</h2>
            <div className="mt-4 space-y-3">
              {report.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#101B35]">{rec.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        rec.priority === "high"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-blue-100 text-[#2563EB]"
                      }`}
                    >
                      {rec.priority} priority
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-600">{rec.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
