"use client";

import React, { useMemo } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  FileText,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { analyzeQuickATS } from "@/lib/atsQuickScore";
import { ResumeContent } from "@/types";

const PRESET_JDS: Array<{ label: string; title: string; jd: string }> = [
  {
    label: "Full-Stack Engineer",
    title: "Senior Full-Stack Software Engineer",
    jd: "We are hiring a Senior Full-Stack Engineer experienced in TypeScript, React, Next.js, Python, FastAPI, PostgreSQL, Docker, AWS, CI/CD, and REST API design. You will lead architecture, optimize query performance, collaborate across product engineering teams, and mentor engineers.",
  },
  {
    label: "Frontend Engineer",
    title: "Senior Frontend / UI Engineer",
    jd: "Looking for a Senior Frontend Engineer skilled in React, Next.js, TypeScript, JavaScript, Tailwind CSS, HTML, CSS, Figma, Jest, Playwright, and Accessibility. Focus on design systems, Web Vitals optimization, and scalable state architecture.",
  },
  {
    label: "AI / ML Engineer",
    title: "Applied AI & NLP Engineer",
    jd: "Seeking an Applied AI Engineer proficient in Python, PyTorch, LLM evaluation, RAG pipelines, FastAPI, PostgreSQL, Docker, Kubernetes, GCP or AWS, and microservices. Build production AI workflows with measurable latency and quality improvements.",
  },
];

interface QuickATSDrawerProps {
  open: boolean;
  content: ResumeContent;
  targetRole: string;
  jobDescription: string;
  onChangeJobDescription: (jd: string) => void;
  onAddSkill: (skill: string) => void;
  onClose: () => void;
}

export function QuickATSDrawer({
  open,
  content,
  targetRole,
  jobDescription,
  onChangeJobDescription,
  onAddSkill,
  onClose,
}: QuickATSDrawerProps) {
  const analysis = useMemo(
    () => analyzeQuickATS(content, targetRole || content.personal_info.target_title, jobDescription),
    [content, targetRole, jobDescription]
  );

  if (!open) return null;

  const scoreTone =
    analysis.score >= 80
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : analysis.score >= 60
      ? "text-[#0A66C2] bg-[#EDF3F8] border-[#C6DDF5]"
      : "text-amber-700 bg-amber-50 border-amber-200";

  const barTone =
    analysis.score >= 80
      ? "bg-emerald-600"
      : analysis.score >= 60
      ? "bg-[#0A66C2]"
      : "bg-amber-500";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col bg-[#F4F2EE] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E0DFDC] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A66C2] text-white">
              <Target className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#1D2226]">Live ATS Readiness & JD Matcher</h2>
              <p className="text-xs text-[#666666]">
                Instant feedback updates as you edit bullets and skills
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ATS matcher"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Top Score Summary Card */}
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#666666]">
                  Overall ATS Readiness
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-[#1D2226]">{analysis.score}%</span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${scoreTone}`}>
                    {analysis.score >= 80
                      ? "Strong Match"
                      : analysis.score >= 60
                      ? "Competitive"
                      : "Needs Work"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-[#555555]">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium">
                  <FileText className="h-3.5 w-3.5 text-[#0A66C2]" />
                  {analysis.stats.wordCount} words
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium">
                  <Award className="h-3.5 w-3.5 text-[#0A66C2]" />
                  ~{analysis.stats.estimatedPages} page{analysis.stats.estimatedPages > 1 ? "s" : ""}
                </span>
              </div>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                style={{ width: `${analysis.score}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {analysis.breakdown.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#1D2226]">
                    <span>{item.label}</span>
                    <span className="text-[#0A66C2]">
                      {item.score}/{item.maxScore}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#666666]">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Target Job Description */}
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#1D2226]">
                Target Job Description
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_JDS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChangeJobDescription(preset.jd)}
                    className="rounded-full border border-[#0A66C2]/30 bg-[#EDF3F8] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A66C2] transition hover:bg-[#dceaf7]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => onChangeJobDescription(e.target.value)}
              placeholder="Paste a target job description here to compare required skills & keywords live..."
              className="mt-2.5 w-full rounded-lg border border-[#D4D2CE] bg-white px-3 py-2 text-xs text-[#1D2226] focus:border-[#0A66C2] focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/15"
            />
            {jobDescription.trim().length > 0 && (
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => onChangeJobDescription("")}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  Clear job description
                </button>
              </div>
            )}
          </div>

          {/* Missing Skills + 1-Click Add */}
          {analysis.hasJobDescription && (
            <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0A66C2]" />
                <h3 className="text-sm font-bold text-[#1D2226]">JD Skill & Keyword Gap</h3>
              </div>

              {analysis.missingSkills.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-amber-800">
                    Missing Technical Skills — click to add to your resume if accurate:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {analysis.missingSkills.map((sk) => (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => onAddSkill(sk)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                      >
                        <Plus className="h-3 w-3" />
                        {sk}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {analysis.matchedKeywords.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-emerald-800">
                    Matched ({analysis.matchedKeywords.length}):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {analysis.matchedKeywords.slice(0, 18).map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {analysis.missingKeywords.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-slate-600">
                    Other JD Terms Not Found ({analysis.missingKeywords.length}):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {analysis.missingKeywords.slice(0, 10).map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Strengths & Recommendations */}
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#0A66C2]" />
              <h3 className="text-sm font-bold text-[#1D2226]">Actionable Recommendations</h3>
            </div>
            <div className="mt-3 space-y-2">
              {analysis.improvements.map((tip, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{tip}</span>
                </div>
              ))}
              {analysis.strengths.map((str, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{str}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
