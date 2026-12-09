"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileText,
  FileUp,
  Info,
  Loader2,
  ScanSearch,
  Sparkles,
  Type,
  Zap,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { api, ApiError } from "@/services/api";
import { ResumeListItem } from "@/types";

function ATSAnalyzerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedResumeId = searchParams.get("resumeId") || "";

  const { user, loading: authLoading, loginDemo } = useAuth();
  const [mode, setMode] = useState<"saved" | "upload" | "text">(
    preselectedResumeId ? "saved" : "upload"
  );
  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState(preselectedResumeId);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [targetJobTitle, setTargetJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [samples, setSamples] = useState<Array<{ title: string; description: string }>>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getSampleJds().then(setSamples).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    api
      .listResumes()
      .then((list) => {
        setResumes(list);
        if (preselectedResumeId) {
          setSelectedResumeId(preselectedResumeId);
          setMode("saved");
          const match = list.find((r) => r.id === preselectedResumeId);
          if (match?.target_role) {
            setTargetJobTitle((prev) => prev || match.target_role);
          }
        } else if (list.length > 0) {
          setSelectedResumeId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});
  }, [user, preselectedResumeId]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!user) {
      setError("Please sign in or launch the instant demo account to run and save ATS reports.");
      return;
    }

    setAnalyzing(true);
    try {
      let report;
      if (mode === "upload") {
        if (!uploadFile) {
          setError("Please choose a PDF or DOCX resume file to upload.");
          setAnalyzing(false);
          return;
        }
        report = await api.analyzeUpload(uploadFile, targetJobTitle, jobDescription);
      } else if (mode === "saved") {
        if (!selectedResumeId) {
          setError("Please select one of your saved resumes.");
          setAnalyzing(false);
          return;
        }
        report = await api.analyzeResume({
          resume_id: selectedResumeId,
          target_job_title: targetJobTitle,
          job_description: jobDescription,
        });
      } else {
        if (rawText.trim().length < 40) {
          setError("Please paste at least 40 characters of resume text.");
          setAnalyzing(false);
          return;
        }
        report = await api.analyzeResume({
          resume_text: rawText,
          target_job_title: targetJobTitle,
          job_description: jobDescription,
        });
      }
      router.push(`/ats/report/${report.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error && err.message) {
        setError(`Could not complete ATS check (${err.message}). Confirm backend is running on port 8000.`);
      } else {
        setError("Failed to analyze resume.");
      }
      setAnalyzing(false);
    }
  };

  const handleDemoSignin = async () => {
    await loginDemo();
  };

  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#2563EB]">
            <ScanSearch className="h-3.5 w-3.5" /> Real NLP + Weighted ATS Engine
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#101B35]">
            ATS Score Checker &amp; Job Matcher
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a PDF/DOCX or select a builder resume and compare it against a specific job posting.
          </p>
        </div>
      </div>

      {!user && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50 p-4">
          <div className="text-sm text-slate-700">
            <strong>Sign in required to save ATS reports:</strong> Try the 1-click demo account or sign in.
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleDemoSignin}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Zap className="h-3.5 w-3.5" /> Launch Demo Account
            </button>
            <Link
              href="/login"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Sign In
            </Link>
          </div>
        </div>
      )}

      <form onSubmit={handleAnalyze} className="mt-8 space-y-6">
        {/* Source Tabs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            1. Select Resume Source
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { id: "upload", label: "Upload PDF / DOCX", icon: FileUp },
              { id: "saved", label: "Saved Builder Resume", icon: FileText },
              { id: "text", label: "Paste Resume Text", icon: Type },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id as "saved" | "upload" | "text")}
                  className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-sm font-semibold transition ${
                    active
                      ? "border-[#2563EB] bg-blue-50/70 text-[#101B35] ring-2 ring-[#2563EB]/15"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-[#2563EB]" : "text-slate-400"}`} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="mt-5">
            {mode === "upload" && (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center transition hover:border-[#2563EB] hover:bg-blue-50/30">
                <FileUp className="h-9 w-9 text-[#2563EB]" />
                <span className="mt-3 text-sm font-semibold text-[#101B35]">
                  {uploadFile ? uploadFile.name : "Click to upload PDF or DOCX (max 10MB)"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Parsed locally via PyMuPDF and python-docx with layout diagnostics
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            )}

            {mode === "saved" && (
              <div>
                {resumes.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No saved resumes found yet.{" "}
                    <Link href="/builder" className="font-semibold text-[#2563EB] underline">
                      Create one in the Builder
                    </Link>{" "}
                    or upload a file above.
                  </p>
                ) : (
                  <select
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-800 outline-none focus:border-[#2563EB]"
                  >
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} {r.target_role ? `(${r.target_role})` : ""} — v{r.current_version}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {mode === "text" && (
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste your full resume text here..."
                className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed outline-none focus:border-[#2563EB]"
              />
            )}
          </div>
        </div>

        {/* Job Description Matching */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              2. Target Job Title &amp; Job Description
            </h2>
            {samples.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">Load sample JD:</span>
                {samples.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => {
                      setTargetJobTitle(s.title);
                      setJobDescription(s.description);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
                  >
                    {s.title.split("—")[0].trim()}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Target Job Title
              </label>
              <input
                type="text"
                value={targetJobTitle}
                onChange={(e) => setTargetJobTitle(e.target.value)}
                placeholder="e.g. Senior Full-Stack Software Engineer"
                className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Paste Job Description (Highly Recommended for Accurate Keyword &amp; Skill Matching)
              </label>
              <textarea
                rows={7}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the full job responsibilities, required technical skills, and qualifications..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong>Transparent Scoring Note:</strong> Our weighted matrix evaluates Keyword Matching
              (30%), Skills (20%), Work Experience Relevance (15%), Education (10%), Structure (10%),
              Formatting (10%), and Action Verbs (5%). Results represent estimated compatibility, not a
              specific employer&apos;s proprietary ATS filter.
            </span>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#101B35] to-[#2563EB] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110 disabled:opacity-60"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Running NLP &amp; Semantic ATS Engine...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#00D4FF]" /> Analyze ATS Compatibility
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ATSAnalyzerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
        </div>
      }
    >
      <ATSAnalyzerContent />
    </Suspense>
  );
}
