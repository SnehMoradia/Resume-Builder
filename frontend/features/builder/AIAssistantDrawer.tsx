"use client";

import React, { useEffect, useState } from "react";
import { Check, Cpu, Loader2, ShieldAlert, Sparkles, X } from "lucide-react";
import { api, ApiError } from "@/services/api";
import { AISuggestionResult, OllamaStatus, ResumeContent } from "@/types";

interface AIAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  content: ResumeContent;
  targetRole: string;
  onApplySummary: (summary: string) => void;
}

export function AIAssistantDrawer({
  open,
  onClose,
  content,
  targetRole,
  onApplySummary,
}: AIAssistantDrawerProps) {
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const [jobDesc, setJobDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AISuggestionResult | null>(null);
  const [error, setError] = useState("");
  const [appliedSummary, setAppliedSummary] = useState(false);

  useEffect(() => {
    if (open) {
      api.getOllamaStatus().then(setStatus).catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const handleOptimize = async () => {
    if (jobDesc.trim().length < 20) {
      setError("Paste a job description (at least 20 characters) to generate tailored optimization advice.");
      return;
    }
    setLoading(true);
    setError("");
    setAppliedSummary(false);
    try {
      const res = await api.optimizeForJd({
        content,
        target_role: targetRole || content.personal_info.target_title,
        job_description: jobDesc,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Optimization failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#0A66C2] px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-blue-100" />
            <div>
              <h2 className="text-sm font-bold">AI Resume Optimization Studio</h2>
              <p className="text-[11px] text-blue-100">
                {status?.available
                  ? `Local Ollama Active (${status.configured_model})`
                  : "Local NLP Mode Ready"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-blue-100 hover:bg-white/15">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-slate-700">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong>Truthful AI Guarantee:</strong> Suggestions rewrite phrasing and surface relevant
              JD keywords without inventing fake experience, companies, or degrees.
            </span>
          </div>

          {status && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <Cpu className={`h-4 w-4 ${status.available ? "text-emerald-600" : "text-amber-500"}`} />
              <span className="text-slate-700">{status.message}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Target Job Description
            </label>
            <textarea
              rows={6}
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Paste the job posting you want to tailor this resume for..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed outline-none focus:border-[#2563EB]"
            />
            {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
            <button
              onClick={handleOptimize}
              disabled={loading}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Analyzing &amp; Generating Suggestions...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" /> Optimize Resume for This Job
                </>
              )}
            </button>
          </div>

          {result && (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              {result.result_text && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#101B35]">
                      Tailored Summary Suggestion
                    </span>
                    <button
                      onClick={() => {
                        onApplySummary(result.result_text);
                        setAppliedSummary(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#101B35] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      {appliedSummary ? (
                        <>
                          <Check className="h-3 w-3 text-[#00D4FF]" /> Applied
                        </>
                      ) : (
                        "Apply to Summary"
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{result.result_text}</p>
                </div>
              )}

              {result.missing_keywords.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Missing JD Keywords (Add Only If Accurate)
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {result.missing_keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {result.bullet_rewrites.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Suggested Bullet Improvements
                  </h4>
                  {result.bullet_rewrites.map((item, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 p-3 text-xs">
                      <p className="text-slate-400 line-through">{item.original}</p>
                      <p className="mt-1 font-medium text-slate-900">{item.improved}</p>
                    </div>
                  ))}
                </div>
              )}

              {result.notes.length > 0 && (
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <ul className="list-disc space-y-1 pl-4">
                    {result.notes.map((n, idx) => (
                      <li key={idx}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
