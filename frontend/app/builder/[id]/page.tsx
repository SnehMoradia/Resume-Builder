"use client";

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  History,
  ListOrdered,
  Loader2,
  Palette,
  PenLine,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { ScaledResumePreview } from "@/components/ScaledResumePreview";
import { AIAssistantDrawer } from "@/features/builder/AIAssistantDrawer";
import { DesignCustomizeModal } from "@/features/builder/DesignCustomizeModal";
import { ExportMenuButton } from "@/features/builder/ExportMenuButton";
import { LinkedInImportModal } from "@/features/builder/LinkedInImportModal";
import { LinkedInResumeForm } from "@/features/builder/LinkedInResumeForm";
import { QuickATSDrawer } from "@/features/builder/QuickATSDrawer";
import { SectionOrderPanel } from "@/features/builder/SectionOrderPanel";
import { VersionHistoryModal } from "@/features/builder/VersionHistoryModal";
import { useAuth } from "@/hooks/useAuth";
import { analyzeQuickATS } from "@/lib/atsQuickScore";
import { ensureDefaultSkillCategories } from "@/lib/localDraft";
import {
  appendSkillToContent,
  buildPlainTextResume,
  downloadJsonBackup,
  parseJsonBackup,
} from "@/lib/resumeExport";
import { validateResumeContent } from "@/lib/resumeValidation";
import { DEFAULT_RESUME_DESIGN } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import {
  DEFAULT_SECTION_ORDER,
  PaperSize,
  Resume,
  ResumeContent,
  SectionKey,
  TemplateMeta,
} from "@/types";

export default function ResumeBuilderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [resume, setResume] = useState<Resume | null>(null);
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [activeSection, setActiveSection] = useState<SectionKey>("personal_info");
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [error, setError] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [atsOpen, setAtsOpen] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [linkedInOpen, setLinkedInOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"editor" | "preview">("editor");
  const [zoomMode, setZoomMode] = useState<"fit" | "75" | "100">("fit");
  const [showErrors, setShowErrors] = useState(false);
  const [validationNotice, setValidationNotice] = useState("");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/");
      return;
    }

    Promise.all([api.getResume(id), api.getTemplates()])
      .then(([res, tpls]) => {
        setResume({
          ...res,
          content: ensureDefaultSkillCategories(res.content),
          section_order:
            res.section_order && res.section_order.length
              ? res.section_order
              : DEFAULT_SECTION_ORDER,
        });
        setTemplates(tpls);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load resume."))
      .finally(() => setLoading(false));
  }, [authLoading, user, id, router]);

  const scheduleAutosave = useCallback((nextResume: Resume) => {
    setSaveState("dirty");
    try {
      localStorage.setItem(`resume_cloud_backup_${nextResume.id}`, JSON.stringify(nextResume));
    } catch {
      // Ignore storage errors
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      setSaveState("saving");
      try {
        await api.updateResume(nextResume.id, {
          title: nextResume.title,
          target_role: nextResume.target_role,
          template_id: nextResume.template_id,
          paper_size: nextResume.paper_size,
          ats_safe_mode: nextResume.ats_safe_mode,
          section_order: nextResume.section_order,
          content: nextResume.content,
        });
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 600);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const updateResumeState = (patch: Partial<Resume>) => {
    if (!resume) return;
    const next = { ...resume, ...patch };
    setResume(next);
    scheduleAutosave(next);
  };

  const handleContentChange = (content: ResumeContent) => {
    updateResumeState({ content });
  };

  const validation = useMemo(
    () => (resume ? validateResumeContent(resume.content) : null),
    [resume]
  );

  const quickAts = useMemo(
    () =>
      resume
        ? analyzeQuickATS(
            resume.content,
            resume.target_role || resume.content.personal_info.target_title,
            jobDescription
          )
        : null,
    [resume, jobDescription]
  );

  const handleExportPdf = async (atsSafeOverride?: boolean) => {
    if (!resume || !validation) return;
    setValidationNotice("");
    if (!validation.isDownloadReady) {
      setShowErrors(true);
      setValidationNotice(
        "Please fill required fields (Full Name & valid Email) and fix highlighted fields before downloading."
      );
      return;
    }
    const effectiveAts =
      typeof atsSafeOverride === "boolean" ? atsSafeOverride : resume.ats_safe_mode;
    try {
      await api.downloadPdf(resume.id, effectiveAts, resume.paper_size, resume.title);
    } catch {
      window.print();
    }
  };

  const handleExportDocx = async () => {
    if (!resume || !validation) return;
    if (!validation.isDownloadReady) {
      setShowErrors(true);
      setValidationNotice(
        "Please fill required fields (Full Name & valid Email) and fix highlighted fields before downloading."
      );
      return;
    }
    await api.downloadDocx(resume.id, resume.ats_safe_mode, resume.paper_size, resume.title);
  };

  const handleCopyPlainText = async () => {
    if (!resume) return;
    try {
      const text = buildPlainTextResume(resume.content, resume.section_order);
      await navigator.clipboard.writeText(text);
    } catch {
      setValidationNotice("Clipboard copy failed. Please allow browser clipboard access.");
    }
  };

  const handleExportJson = () => {
    if (!resume) return;
    downloadJsonBackup(resume.title, {
      title: resume.title,
      target_role: resume.target_role,
      template_id: resume.template_id,
      paper_size: resume.paper_size,
      ats_safe_mode: resume.ats_safe_mode,
      section_order: resume.section_order,
      content: resume.content,
    });
  };

  const handleImportJsonFile = async (file: File) => {
    if (!resume) return;
    try {
      const raw = await file.text();
      const restored = parseJsonBackup(raw);
      setShowErrors(false);
      setValidationNotice("");
      updateResumeState({
        title: (restored.title || resume.title).slice(0, 200),
        target_role: (restored.target_role ?? resume.target_role ?? "").slice(0, 160),
        template_id: restored.template_id || resume.template_id,
        paper_size: restored.paper_size || resume.paper_size,
        ats_safe_mode:
          typeof restored.ats_safe_mode === "boolean"
            ? restored.ats_safe_mode
            : resume.ats_safe_mode,
        section_order: restored.section_order || resume.section_order,
        content: restored.content,
      });
    } catch (err) {
      setValidationNotice(
        err instanceof Error ? err.message : "Could not restore resume JSON backup."
      );
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center gap-2 text-[#5E6B77]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0A66C2]" />
        <span className="text-sm font-medium">Loading Resume Builder...</span>
      </div>
    );
  }

  if (error || !resume || !validation) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-rose-600">{error || "Resume not found."}</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-semibold text-[#0A66C2]">
          ← Back to My Resumes
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#F4F2EE] pb-16">
      {/* Builder Top Toolbar */}
      <div className="no-print sticky top-14 z-30 border-b border-[#E0DFDC] bg-white/95 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/dashboard"
              className="rounded-full p-1.5 text-[#5E6B77] hover:bg-slate-100 hover:text-[#1D2226]"
              title="Back to My Resumes"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <input
                type="text"
                value={resume.title}
                onChange={(e) => updateResumeState({ title: e.target.value })}
                className="w-52 truncate rounded-md border border-transparent px-2 py-0.5 text-sm font-bold text-[#1D2226] hover:border-slate-300 focus:border-[#0A66C2] focus:outline-none sm:w-64"
              />
              <div className="flex items-center gap-2 px-2 text-[11px] text-[#5E6B77]">
                {saveState === "saving" && (
                  <span className="flex items-center gap-1 text-[#0A66C2]">
                    <Loader2 className="h-3 w-3 animate-spin" /> Syncing...
                  </span>
                )}
                {saveState === "saved" && (
                  <span className="flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> Auto-saved locally &amp; cloud
                  </span>
                )}
                {saveState === "dirty" && <span>Saving changes...</span>}
                {saveState === "error" && (
                  <span className="text-amber-700">Saved locally (cloud offline)</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={resume.template_id}
              onChange={(e) => updateResumeState({ template_id: e.target.value })}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] outline-none"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={resume.paper_size}
              onChange={(e) => updateResumeState({ paper_size: e.target.value as PaperSize })}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] outline-none"
            >
              <option value="A4">A4</option>
              <option value="Letter">US Letter</option>
            </select>

            <button
              type="button"
              onClick={() => updateResumeState({ ats_safe_mode: !resume.ats_safe_mode })}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                resume.ats_safe_mode
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-white text-[#5E6B77] hover:bg-slate-50"
              }`}
              title="Force strict single-column ATS-safe formatting"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              ATS Mode: {resume.ats_safe_mode ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={() => setDesignOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <Palette className="h-3.5 w-3.5 text-[#0A66C2]" /> Design
            </button>

            <button
              type="button"
              onClick={() => setOrderOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <ListOrdered className="h-3.5 w-3.5 text-[#0A66C2]" /> Order
            </button>

            <button
              type="button"
              onClick={() => setVersionsOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5" /> v{resume.current_version}
            </button>

            <button
              type="button"
              onClick={() => setLinkedInOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#0A66C2] bg-[#EBF4FD] px-3 py-1.5 text-xs font-semibold text-[#0A66C2] hover:bg-blue-100"
            >
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-xs bg-[#0A66C2] text-[10px] font-extrabold text-white">
                in
              </span>
              Import LinkedIn
            </button>

            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#0A66C2] bg-[#EBF4FD] px-3 py-1.5 text-xs font-semibold text-[#0A66C2] hover:bg-blue-100"
            >
              <Sparkles className="h-3.5 w-3.5" /> AI Optimize
            </button>

            <button
              type="button"
              onClick={() => setAtsOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#C6DDF5] bg-[#EDF3F8] px-3 py-1.5 text-xs font-semibold text-[#0A66C2] hover:bg-blue-100"
            >
              <Target className="h-3.5 w-3.5" /> ATS {quickAts?.score ?? 0}%
            </button>

            <Link
              href={`/ats?resumeId=${resume.id}`}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] hover:bg-slate-50"
            >
              <ScanSearch className="h-3.5 w-3.5 text-[#0A66C2]" /> Deep ATS
            </Link>

            <ExportMenuButton
              onDownloadPdf={handleExportPdf}
              onDownloadDocx={handleExportDocx}
              onCopyPlainText={handleCopyPlainText}
              onExportJson={handleExportJson}
              onImportJsonFile={handleImportJsonFile}
              onPrint={() => window.print()}
            />
          </div>
        </div>

        {/* Mobile switcher */}
        <div className="mt-2 flex gap-2 border-t border-slate-100 pt-2 lg:hidden">
          <button
            onClick={() => setMobileView("editor")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold ${
              mobileView === "editor" ? "bg-[#0A66C2] text-white" : "bg-slate-100 text-[#5E6B77]"
            }`}
          >
            <PenLine className="h-3.5 w-3.5" /> Edit Details
          </button>
          <button
            onClick={() => setMobileView("preview")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold ${
              mobileView === "preview" ? "bg-[#0A66C2] text-white" : "bg-slate-100 text-[#5E6B77]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> Live Preview
          </button>
        </div>
      </div>

      {validationNotice && (
        <div className="no-print mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{validationNotice}</span>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 pt-5 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div
          className={`no-print lg:col-span-6 ${mobileView === "preview" ? "hidden lg:block" : ""}`}
        >
          <LinkedInResumeForm
            content={resume.content}
            targetRole={resume.target_role}
            validation={validation}
            showAllValidationErrors={showErrors}
            enableAI={true}
            onChange={handleContentChange}
            onImportLinkedIn={() => setLinkedInOpen(true)}
          />
        </div>

        <div className={`lg:col-span-6 ${mobileView === "editor" ? "hidden lg:block" : ""}`}>
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] lg:sticky lg:top-32 print:border-none print:p-0 print:shadow-none">
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#0A66C2]" />
                <span className="text-xs font-bold text-[#1D2226]">Live Preview</span>
                <span className="rounded-full bg-[#F4F2EE] px-2 py-0.5 text-[11px] font-medium text-[#5E6B77]">
                  {resume.paper_size} •{" "}
                  {resume.ats_safe_mode
                    ? "ATS Strict Mode"
                    : templates.find((t) => t.id === resume.template_id)?.name || resume.template_id}
                  {quickAts ? ` • ${quickAts.stats.wordCount}w (~${quickAts.stats.estimatedPages}p)` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(["fit", "75", "100"] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomMode(z)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      zoomMode === z ? "bg-[#0A66C2] text-white" : "bg-slate-100 text-[#5E6B77]"
                    }`}
                  >
                    {z === "fit" ? "Fit" : `${z}%`}
                  </button>
                ))}
                <Link
                  href={`/preview/${resume.id}`}
                  className="ml-1 text-[11px] font-semibold text-[#0A66C2] hover:underline"
                >
                  Full View →
                </Link>
              </div>
            </div>
            <div className="rounded-lg bg-[#EAE6DF]/60 p-3 sm:p-4 lg:max-h-[calc(100vh-12.5rem)] lg:overflow-y-auto print:max-h-none print:overflow-visible print:bg-white print:p-0">
              <ScaledResumePreview
                content={resume.content}
                templateId={resume.template_id}
                paperSize={resume.paper_size}
                atsSafeMode={resume.ats_safe_mode}
                sectionOrder={resume.section_order}
                zoomMode={zoomMode}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Section Order Modal */}
      {orderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#1D2226]">Reorder Resume Sections</h3>
              <button
                onClick={() => setOrderOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SectionOrderPanel
              sectionOrder={resume.section_order}
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              onReorder={(newOrder) => updateResumeState({ section_order: newOrder })}
            />
          </div>
        </div>
      )}

      <AIAssistantDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        content={resume.content}
        targetRole={resume.target_role}
        onApplySummary={(summary) =>
          handleContentChange({ ...resume.content, professional_summary: summary })
        }
      />

      <VersionHistoryModal
        open={versionsOpen}
        resumeId={resume.id}
        onClose={() => setVersionsOpen(false)}
        onRestored={(restored) => setResume(restored)}
      />

      <LinkedInImportModal
        open={linkedInOpen}
        currentContent={resume.content}
        onClose={() => setLinkedInOpen(false)}
        onApply={(nextContent) => {
          setShowErrors(false);
          updateResumeState({
            target_role: (nextContent.personal_info.target_title || resume.target_role || "").slice(0, 160),
            content: nextContent,
          });
        }}
      />

      <DesignCustomizeModal
        open={designOpen}
        design={resume.content.design || DEFAULT_RESUME_DESIGN}
        sectionOrder={resume.section_order}
        atsSafeMode={resume.ats_safe_mode}
        hasProfilePhoto={Boolean(resume.content.personal_info.profile_photo)}
        onChangeDesign={(updatedDesign) =>
          updateResumeState({ content: { ...resume.content, design: updatedDesign } })
        }
        onChangeSectionOrder={(order) => updateResumeState({ section_order: order })}
        onClose={() => setDesignOpen(false)}
      />

      <QuickATSDrawer
        open={atsOpen}
        content={resume.content}
        targetRole={resume.target_role}
        jobDescription={jobDescription}
        onChangeJobDescription={setJobDescription}
        onAddSkill={(skill) =>
          updateResumeState({ content: appendSkillToContent(resume.content, skill) })
        }
        onClose={() => setAtsOpen(false)}
      />
    </div>
  );
}
