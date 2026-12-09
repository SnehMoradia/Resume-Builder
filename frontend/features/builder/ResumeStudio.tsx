"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Eye,
  FileText,
  Layers,
  Loader2,
  Palette,
  PenLine,
  Redo2,
  ShieldCheck,
  Target,
  Undo2,
  ZoomIn,
} from "lucide-react";
import { SAMPLE_PREVIEW_RESUME } from "@/components/SampleResumeData";
import { ScaledResumePreview } from "@/components/ScaledResumePreview";
import { DesignCustomizeModal } from "@/features/builder/DesignCustomizeModal";
import { ExportMenuButton } from "@/features/builder/ExportMenuButton";
import {
  LinkedInImportModal,
  mergeImportedResumeContent,
} from "@/features/builder/LinkedInImportModal";
import { LinkedInResumeForm } from "@/features/builder/LinkedInResumeForm";
import { QuickATSDrawer } from "@/features/builder/QuickATSDrawer";
import { useAuth } from "@/hooks/useAuth";
import { analyzeQuickATS } from "@/lib/atsQuickScore";
import {
  createDefaultLocalDraft,
  loadLocalDraft,
  LocalResumeDraft,
  saveLocalDraft,
} from "@/lib/localDraft";
import {
  appendSkillToContent,
  buildPlainTextResume,
  downloadJsonBackup,
  parseJsonBackup,
} from "@/lib/resumeExport";
import { validateResumeContent } from "@/lib/resumeValidation";
import { DEFAULT_RESUME_DESIGN } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { DEFAULT_SECTION_ORDER, PaperSize, ResumeContent, TemplateMeta } from "@/types";

const FALLBACK_TEMPLATES: TemplateMeta[] = [
  {
    id: "modern-professional",
    name: "LinkedIn Modern",
    category: "All-Purpose",
    description: "LinkedIn-inspired clean hierarchy with blue accents and optional profile photo.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#0A66C2",
    recommended_for: ["Software Engineers", "Product Managers"],
    supports_ats_strict: true,
  },
  {
    id: "creative-professional",
    name: "Creative Professional",
    category: "Design & Product",
    description: "Two-column LinkedIn banner layout with clean ATS single-column toggle.",
    ats_friendly: false,
    layout_type: "two-column-optional",
    accent_color: "#0077B5",
    recommended_for: ["Designers", "Product Leads"],
    supports_ats_strict: true,
  },
  {
    id: "minimal-ats",
    name: "Minimal ATS",
    category: "ATS Optimized",
    description: "Zero-frills single-column layout for strict legacy ATS parsers.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#0F172A",
    recommended_for: ["Enterprise", "Finance"],
    supports_ats_strict: true,
  },
  {
    id: "software-developer",
    name: "Software Developer",
    category: "Technology",
    description: "Highlights technical skills, GitHub links, and engineering projects.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#0A66C2",
    recommended_for: ["Full-Stack", "Backend", "DevOps"],
    supports_ats_strict: true,
  },
  {
    id: "executive",
    name: "Executive",
    category: "Leadership",
    description: "Authoritative serif typography with centered header.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#1E3A8A",
    recommended_for: ["Directors", "VPs", "Managers"],
    supports_ats_strict: true,
  },
  {
    id: "fresh-graduate",
    name: "Fresh Graduate",
    category: "Early Career",
    description: "Highlights degree, CGPA, projects, and certifications cleanly.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#0284C7",
    recommended_for: ["Graduates", "Interns"],
    supports_ats_strict: true,
  },
  {
    id: "technical-engineer",
    name: "Technical Engineer",
    category: "Engineering",
    description: "Structured precision layout for cloud, QA, and systems specialists.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#1D4ED8",
    recommended_for: ["Systems", "Data", "Cloud"],
    supports_ats_strict: true,
  },
  {
    id: "corporate-classic",
    name: "Corporate Classic",
    category: "Traditional",
    description: "Timeless formal typography suited for consulting and finance.",
    ats_friendly: true,
    layout_type: "single-column",
    accent_color: "#334155",
    recommended_for: ["Consulting", "Operations"],
    supports_ats_strict: true,
  },
];

export function ResumeStudio() {
  const router = useRouter();
  const { user } = useAuth();

  const [draft, setDraft] = useState<LocalResumeDraft>(() => createDefaultLocalDraft());
  const [hydrated, setHydrated] = useState(false);
  const [templates, setTemplates] = useState<TemplateMeta[]>(FALLBACK_TEMPLATES);
  const [saveLabel, setSaveLabel] = useState("Auto-saved locally");
  const [mobileView, setMobileView] = useState<"editor" | "preview">("editor");
  const [zoomMode, setZoomMode] = useState<"fit" | "75" | "100">("fit");
  const [showErrors, setShowErrors] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [linkedInOpen, setLinkedInOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [atsOpen, setAtsOpen] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [undoStack, setUndoStack] = useState<LocalResumeDraft[]>([]);
  const [redoStack, setRedoStack] = useState<LocalResumeDraft[]>([]);
  const [notice, setNotice] = useState<{
    type: "info" | "warning" | "error";
    text: string;
    reopenLinkedIn?: boolean;
  } | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef<LocalResumeDraft>(draft);
  const lastSnapshotAtRef = useRef<number>(0);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    const existing = loadLocalDraft();
    if (existing) {
      setDraft(existing);
      setSaveLabel("Restored from local storage");
    } else {
      const initial = createDefaultLocalDraft();
      setDraft(initial);
      saveLocalDraft(initial);
    }
    setHydrated(true);

    api
      .getTemplates()
      .then((list) => {
        if (list.length) setTemplates(list);
      })
      .catch(() => {});

    // Handle optional LinkedIn OpenID Connect callback (?code=...)
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      if (code) {
        window.history.replaceState({}, "", window.location.pathname);
        api
          .exchangeLinkedInOAuth(code, window.location.origin)
          .then((res) => {
            setDraft((prev) => {
              const merged = mergeImportedResumeContent(prev.content, res.content, "merge");
              const next = { ...prev, content: merged };
              saveLocalDraft(next);
              return next;
            });
            setNotice({ type: "info", text: res.message });
          })
          .catch((err) => {
            setNotice({
              type: "error",
              text: err instanceof ApiError ? err.message : "LinkedIn sign-in failed.",
            });
          });
      }
    }
  }, []);

  const persistDraft = useCallback((next: LocalResumeDraft) => {
    setSaveLabel("Saving locally...");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveLocalDraft(next);
      const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      setSaveLabel(`Auto-saved locally • ${timeStr}`);
    }, 250);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const updateDraft = useCallback(
    (patch: Partial<LocalResumeDraft>, forceSnapshot = false) => {
      const prev = draftRef.current;
      const now = Date.now();
      if (forceSnapshot || now - lastSnapshotAtRef.current > 650) {
        setUndoStack((stack) => [...stack.slice(-29), prev]);
        lastSnapshotAtRef.current = now;
      }
      setRedoStack([]);
      const next = { ...prev, ...patch };
      draftRef.current = next;
      setDraft(next);
      persistDraft(next);
    },
    [persistDraft]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (!stack.length) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((r) => [...r.slice(-29), draftRef.current]);
      draftRef.current = previous;
      setDraft(previous);
      persistDraft(previous);
      return stack.slice(0, -1);
    });
  }, [persistDraft]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (!stack.length) return stack;
      const nextDraft = stack[stack.length - 1];
      setUndoStack((u) => [...u.slice(-29), draftRef.current]);
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      persistDraft(nextDraft);
      return stack.slice(0, -1);
    });
  }, [persistDraft]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) return;

      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const handleContentChange = (content: ResumeContent) => {
    updateDraft({ content });
  };

  const validation = useMemo(() => validateResumeContent(draft.content), [draft.content]);
  const quickAts = useMemo(
    () =>
      analyzeQuickATS(
        draft.content,
        draft.target_role || draft.content.personal_info.target_title,
        jobDescription
      ),
    [draft.content, draft.target_role, jobDescription]
  );

  const ensureReadyForExport = (): boolean => {
    setNotice(null);
    if (validation.isDownloadReady) return true;
    setShowErrors(true);
    setNotice({
      type: "error",
      text: "Please complete required fields (Full Name & valid Email) and fix highlighted inputs before downloading.",
    });
    const firstErrKey = Object.keys(validation.fieldErrors)[0];
    if (firstErrKey) {
      const sec = firstErrKey.split(".")[0];
      const targetId =
        sec === "personal_info" &&
        ["linkedin", "github", "portfolio", "website"].some((s) => firstErrKey.endsWith(s))
          ? "resume-section-social_links"
          : `resume-section-${sec === "technical_skills" ? "skills" : sec}`;
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return false;
  };

  const handleDownloadPdf = async (atsSafeOverride?: boolean) => {
    if (!ensureReadyForExport()) return;
    const effectiveAts =
      typeof atsSafeOverride === "boolean" ? atsSafeOverride : draft.ats_safe_mode;

    setPdfBusy(true);
    try {
      await api.exportStatelessPdf({
        title: draft.title,
        template_id: draft.template_id,
        paper_size: draft.paper_size,
        ats_safe_mode: effectiveAts,
        section_order: draft.section_order || DEFAULT_SECTION_ORDER,
        content: draft.content,
      });
      setNotice({
        type: "info",
        text: effectiveAts
          ? "ATS-Safe PDF resume downloaded successfully!"
          : "PDF resume downloaded successfully!",
      });
    } catch {
      // Seamless fallback to native browser print-to-PDF if API server is unavailable
      setNotice({
        type: "info",
        text: "Opening print dialog — choose 'Save as PDF' for instant export.",
      });
      setTimeout(() => window.print(), 150);
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!ensureReadyForExport()) return;
    setPdfBusy(true);
    try {
      await api.exportStatelessDocx({
        title: draft.title,
        template_id: draft.template_id,
        paper_size: draft.paper_size,
        ats_safe_mode: draft.ats_safe_mode,
        section_order: draft.section_order || DEFAULT_SECTION_ORDER,
        content: draft.content,
      });
      setNotice({ type: "info", text: "Word (.docx) resume downloaded successfully!" });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not export DOCX right now.",
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const handleCopyPlainText = async () => {
    try {
      const text = buildPlainTextResume(draft.content, draft.section_order);
      await navigator.clipboard.writeText(text);
      setNotice({ type: "info", text: "ATS plain-text resume copied to clipboard!" });
    } catch {
      setNotice({ type: "error", text: "Clipboard copy failed. Please allow clipboard access." });
    }
  };

  const handleExportJson = () => {
    downloadJsonBackup(draft.title, {
      title: draft.title,
      target_role: draft.target_role,
      template_id: draft.template_id,
      paper_size: draft.paper_size,
      ats_safe_mode: draft.ats_safe_mode,
      section_order: draft.section_order,
      content: draft.content,
    });
    setNotice({ type: "info", text: "Resume JSON backup exported." });
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const raw = await file.text();
      const restored = parseJsonBackup(raw);
      setShowErrors(false);
      updateDraft(
        {
          title: restored.title || draft.title,
          target_role: restored.target_role ?? draft.target_role,
          template_id: restored.template_id || draft.template_id,
          paper_size: restored.paper_size || draft.paper_size,
          ats_safe_mode:
            typeof restored.ats_safe_mode === "boolean"
              ? restored.ats_safe_mode
              : draft.ats_safe_mode,
          section_order: restored.section_order || draft.section_order,
          content: restored.content,
        },
        true
      );
      setNotice({ type: "info", text: `Restored resume backup from ${file.name}.` });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not read JSON backup.",
      });
    }
  };

  const handleSaveToCloud = async () => {
    if (!user) {
      saveLocalDraft(draft);
      router.push("/login");
      return;
    }
    setCloudBusy(true);
    setNotice(null);
    try {
      const created = await api.createResume({
        title: (draft.title || draft.content.personal_info.full_name || "My Professional Resume").slice(0, 200),
        target_role: (draft.content.personal_info.target_title || draft.target_role || "").slice(0, 160),
        template_id: draft.template_id,
        paper_size: draft.paper_size,
        ats_safe_mode: draft.ats_safe_mode,
        section_order: draft.section_order,
        content: draft.content,
      });
      router.push(`/builder/${created.id}`);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not save resume to cloud.",
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleLoadSample = () => {
    setShowErrors(false);
    setNotice(null);
    updateDraft({
      title: "Jordan Vance — Software Engineer",
      target_role: SAMPLE_PREVIEW_RESUME.personal_info.target_title,
      content: JSON.parse(JSON.stringify(SAMPLE_PREVIEW_RESUME)) as ResumeContent,
    });
  };

  const handleResetForm = () => {
    if (!confirm("Clear all form fields and start fresh?")) return;
    setShowErrors(false);
    setNotice(null);
    const fresh = createDefaultLocalDraft();
    setDraft(fresh);
    saveLocalDraft(fresh);
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center gap-2 text-[#5E6B77]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0A66C2]" />
        <span className="text-sm font-medium">Loading your resume workspace...</span>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#F4F2EE] pb-20 lg:pb-10">
      {/* LinkedIn-Inspired Action Toolbar */}
      <div className="no-print sticky top-14 z-30 border-b border-[#E0DFDC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EBF4FD] text-[#0A66C2]">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <input
                type="text"
                value={draft.title}
                onChange={(e) => updateDraft({ title: e.target.value })}
                aria-label="Resume title"
                className="w-48 truncate rounded-md border border-transparent px-1.5 py-0.5 text-sm font-bold text-[#1D2226] hover:border-slate-300 focus:border-[#0A66C2] focus:outline-none sm:w-64"
              />
              <div className="flex items-center gap-1.5 px-1.5 text-[11px] text-emerald-700">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                <span className="truncate font-medium">{saveLabel}</span>
              </div>
            </div>
          </div>

          {/* Template, Paper, ATS & Export Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1">
              <Layers className="h-3.5 w-3.5 text-[#0A66C2]" />
              <select
                aria-label="Resume template"
                value={draft.template_id}
                onChange={(e) => updateDraft({ template_id: e.target.value })}
                className="bg-transparent text-xs font-semibold text-[#1D2226] outline-none"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Paper size"
              value={draft.paper_size}
              onChange={(e) => updateDraft({ paper_size: e.target.value as PaperSize })}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] outline-none"
            >
              <option value="A4">A4</option>
              <option value="Letter">US Letter</option>
            </select>

            <div className="flex items-center rounded-full border border-slate-300 bg-white p-0.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Undo last change"
                className="rounded-full p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Redo change"
                className="rounded-full p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDesignOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D2226] transition hover:bg-slate-50"
              title="Customize accent colors, font, spacing, and section order"
            >
              <Palette className="h-3.5 w-3.5 text-[#0A66C2]" />
              Design
            </button>

            <button
              type="button"
              onClick={() => setAtsOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                quickAts.score >= 80
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : quickAts.score >= 60
                  ? "border-[#C6DDF5] bg-[#EDF3F8] text-[#0A66C2] hover:bg-blue-100"
                  : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
              title="Open Live ATS Readiness & JD Matcher"
            >
              <Target className="h-3.5 w-3.5" />
              ATS {quickAts.score}%
            </button>

            <button
              type="button"
              onClick={() => updateDraft({ ats_safe_mode: !draft.ats_safe_mode }, true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                draft.ats_safe_mode
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-white text-[#5E6B77] hover:bg-slate-50"
              }`}
              title="Strict single-column text formatting for ATS compatibility"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              ATS Mode: {draft.ats_safe_mode ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={() => setLinkedInOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-[#EBF4FD] px-3.5 py-1.5 text-xs font-semibold text-[#0A66C2] transition hover:bg-blue-100"
            >
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-xs bg-[#0A66C2] text-[10px] font-extrabold text-white">
                in
              </span>
              Import LinkedIn
            </button>

            <button
              type="button"
              onClick={handleSaveToCloud}
              disabled={cloudBusy}
              className="hidden items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D2226] transition hover:bg-slate-50 sm:inline-flex"
            >
              <CloudUpload className="h-3.5 w-3.5 text-[#0A66C2]" />
              {cloudBusy ? "Saving..." : user ? "Save to Account" : "Cloud Sync"}
            </button>

            <ExportMenuButton
              busy={pdfBusy}
              onDownloadPdf={handleDownloadPdf}
              onDownloadDocx={handleDownloadDocx}
              onCopyPlainText={handleCopyPlainText}
              onExportJson={handleExportJson}
              onImportJsonFile={handleImportJsonFile}
              onPrint={() => window.print()}
            />
          </div>
        </div>

        {/* Mobile View Switcher */}
        <div className="mx-auto flex max-w-[1440px] gap-2 border-t border-slate-100 px-4 py-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileView("editor")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition ${
              mobileView === "editor"
                ? "bg-[#0A66C2] text-white"
                : "bg-slate-100 text-[#5E6B77]"
            }`}
          >
            <PenLine className="h-3.5 w-3.5" /> Edit Details
          </button>
          <button
            type="button"
            onClick={() => setMobileView("preview")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition ${
              mobileView === "preview"
                ? "bg-[#0A66C2] text-white"
                : "bg-slate-100 text-[#5E6B77]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> Live Preview
          </button>
        </div>
      </div>

      {/* Validation / Export Notice */}
      {notice && (
        <div className="no-print mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
              notice.type === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : notice.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-blue-200 bg-[#EBF4FD] text-[#0A66C2]"
            }`}
          >
            <span className="flex items-center gap-2">
              {notice.type === "error" || notice.type === "warning" ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              {notice.text}
            </span>
            <div className="flex items-center gap-2">
              {notice.reopenLinkedIn && (
                <button
                  type="button"
                  onClick={() => setLinkedInOpen(true)}
                  className="rounded-full bg-[#0A66C2] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#004182]"
                >
                  Open Import LinkedIn
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="rounded-full px-2 py-0.5 text-[11px] hover:bg-black/5"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 pt-5 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left: Clean LinkedIn 8-Section Form */}
        <div
          className={`no-print lg:col-span-6 ${
            mobileView === "preview" ? "hidden lg:block" : ""
          }`}
        >
          <LinkedInResumeForm
            content={draft.content}
            targetRole={draft.target_role}
            validation={validation}
            showAllValidationErrors={showErrors}
            enableAI={Boolean(user)}
            onChange={handleContentChange}
            onImportLinkedIn={() => setLinkedInOpen(true)}
            onLoadSample={handleLoadSample}
            onResetForm={handleResetForm}
          />
        </div>

        {/* Right: Sticky Live Resume Preview */}
        <div
          className={`lg:col-span-6 ${mobileView === "editor" ? "hidden lg:block" : ""}`}
        >
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] lg:sticky lg:top-32 print:border-none print:p-0 print:shadow-none">
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#0A66C2]" />
                <span className="text-xs font-bold text-[#1D2226]">Live Resume Preview</span>
                <span className="rounded-full bg-[#F4F2EE] px-2 py-0.5 text-[11px] font-medium text-[#5E6B77]">
                  {templates.find((t) => t.id === draft.template_id)?.name || draft.template_id} •{" "}
                  {draft.paper_size} • {quickAts.stats.wordCount}w (~{quickAts.stats.estimatedPages}p)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <ZoomIn className="h-3.5 w-3.5 text-[#5E6B77]" />
                {(["fit", "75", "100"] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomMode(z)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      zoomMode === z
                        ? "bg-[#0A66C2] text-white"
                        : "bg-slate-100 text-[#5E6B77] hover:bg-slate-200"
                    }`}
                  >
                    {z === "fit" ? "Fit" : `${z}%`}
                  </button>
                ))}
                <Link
                  href="/templates"
                  className="ml-1 text-[11px] font-semibold text-[#0A66C2] hover:underline"
                >
                  Gallery →
                </Link>
              </div>
            </div>

            <div className="rounded-lg bg-[#EAE6DF]/60 p-3 sm:p-4 lg:max-h-[calc(100vh-12.5rem)] lg:overflow-y-auto print:max-h-none print:overflow-visible print:bg-white print:p-0">
              <ScaledResumePreview
                content={draft.content}
                templateId={draft.template_id}
                paperSize={draft.paper_size}
                atsSafeMode={draft.ats_safe_mode}
                sectionOrder={draft.section_order}
                zoomMode={zoomMode}
              />
            </div>
          </div>
        </div>
      </div>
      <LinkedInImportModal
        open={linkedInOpen}
        currentContent={draft.content}
        onClose={() => setLinkedInOpen(false)}
        onApply={(nextContent, summaryMsg, importStatus) => {
          setShowErrors(false);
          updateDraft(
            {
              title: nextContent.personal_info.full_name
                ? `${nextContent.personal_info.full_name} — Resume`
                : draft.title,
              target_role: nextContent.personal_info.target_title || draft.target_role,
              content: nextContent,
            },
            true
          );
          setNotice({
            type: importStatus === "authwall_blocked" ? "warning" : "info",
            text:
              importStatus === "authwall_blocked"
                ? "Your LinkedIn link was added. Because LinkedIn blocked automated URL scraping (HTTP 999), upload your LinkedIn 'Save to PDF' file or paste your profile/photo to fill all sections."
                : summaryMsg,
            reopenLinkedIn: importStatus === "authwall_blocked",
          });
        }}
      />

      <DesignCustomizeModal
        open={designOpen}
        design={draft.content.design || DEFAULT_RESUME_DESIGN}
        sectionOrder={draft.section_order || DEFAULT_SECTION_ORDER}
        atsSafeMode={draft.ats_safe_mode}
        hasProfilePhoto={Boolean(draft.content.personal_info.profile_photo)}
        onChangeDesign={(updatedDesign) =>
          updateDraft({ content: { ...draft.content, design: updatedDesign } }, true)
        }
        onChangeSectionOrder={(order) => updateDraft({ section_order: order }, true)}
        onClose={() => setDesignOpen(false)}
      />

      <QuickATSDrawer
        open={atsOpen}
        content={draft.content}
        targetRole={draft.target_role}
        jobDescription={jobDescription}
        onChangeJobDescription={setJobDescription}
        onAddSkill={(skill) => {
          updateDraft({ content: appendSkillToContent(draft.content, skill) }, true);
          setNotice({ type: "info", text: `Added "${skill}" to Technical Skills.` });
        }}
        onClose={() => setAtsOpen(false)}
      />
    </div>
  );
}
