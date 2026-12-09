"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Edit3,
  FileText,
  Loader2,
  Printer,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { ResumeSheet } from "@/components/ResumeSheet";
import { useAuth } from "@/hooks/useAuth";
import { api, ApiError } from "@/services/api";
import { PaperSize, Resume } from "@/types";

export default function ResumePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [resume, setResume] = useState<Resume | null>(null);
  const [paperSize, setPaperSize] = useState<PaperSize>("A4");
  const [atsSafe, setAtsSafe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    api
      .getResume(id)
      .then((res) => {
        setResume(res);
        setPaperSize(res.paper_size);
        setAtsSafe(res.ats_safe_mode);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load resume."))
      .finally(() => setLoading(false));
  }, [authLoading, user, id, router]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center gap-2 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" /> Loading Preview...
      </div>
    );
  }

  if (error || !resume) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-rose-600">{error || "Resume not found."}</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-semibold text-[#2563EB]">
          ← Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-200/70 pb-16">
      <div className="no-print sticky top-14 z-30 border-b border-[#E0DFDC] bg-white px-4 py-3 shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/builder/${resume.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Editor
            </Link>
            <div>
              <h1 className="text-sm font-bold text-[#1D2226]">{resume.title}</h1>
              <p className="text-[11px] text-[#5E6B77]">
                Print &amp; Export Preview ({paperSize})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-full border border-slate-300 bg-white text-xs font-semibold">
              {(["A4", "Letter"] as PaperSize[]).map((sz) => (
                <button
                  key={sz}
                  onClick={() => setPaperSize(sz)}
                  className={`px-3 py-1.5 ${
                    paperSize === sz ? "bg-[#0A66C2] text-white" : "text-[#5E6B77]"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <button
              onClick={() => setAtsSafe((p) => !p)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                atsSafe
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-white text-[#1D2226]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" /> ATS-Strict: {atsSafe ? "ON" : "OFF"}
            </button>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>

            <button
              onClick={() => api.downloadPdf(resume.id, false, paperSize, resume.title)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>

            <button
              onClick={() => api.downloadPdf(resume.id, true, paperSize, resume.title)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-[#EBF4FD] px-3.5 py-1.5 text-xs font-semibold text-[#0A66C2] hover:bg-blue-100"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> ATS PDF
            </button>

            <button
              onClick={() => api.downloadDocx(resume.id, atsSafe, paperSize, resume.title)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5" /> DOCX
            </button>

            <Link
              href={`/ats?resumeId=${resume.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0A66C2]"
            >
              <ScanSearch className="h-3.5 w-3.5" /> Run ATS Check
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 pt-8">
        <ResumeSheet
          content={resume.content}
          templateId={resume.template_id}
          paperSize={paperSize}
          atsSafeMode={atsSafe}
          sectionOrder={resume.section_order}
        />
      </div>
    </div>
  );
}
