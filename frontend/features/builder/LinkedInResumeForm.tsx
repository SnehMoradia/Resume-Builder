"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Award,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FolderGit2,
  Globe,
  GraduationCap,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
  Wand2,
} from "lucide-react";
import {
  CoreFormSectionId,
  processProfilePhoto,
  ResumeValidationResult,
} from "@/lib/resumeValidation";
import { analyzeBulletImpact, SUGGESTED_POWER_VERBS } from "@/lib/atsQuickScore";
import { uid } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { ResumeContent } from "@/types";

interface LinkedInResumeFormProps {
  content: ResumeContent;
  targetRole: string;
  validation: ResumeValidationResult;
  showAllValidationErrors?: boolean;
  enableAI?: boolean;
  onChange: (updated: ResumeContent) => void;
  onImportLinkedIn?: () => void;
  onLoadSample?: () => void;
  onResetForm?: () => void;
}

function moveArrayItem<T>(items: T[], idx: number, delta: -1 | 1): T[] {
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(idx, 1);
  copy.splice(nextIdx, 0, moved);
  return copy;
}

const QUICK_SKILL_SUGGESTIONS: Record<string, string[]> = {
  "Technical Skills": ["React", "Next.js", "Node.js", "FastAPI", "PostgreSQL", "Docker", "AWS", "Git"],
  "Programming Languages": ["Python", "TypeScript", "JavaScript", "Java", "C++", "SQL", "Go"],
  "Soft Skills": ["Team Leadership", "Communication", "Problem Solving", "Agile Delivery", "Mentoring"],
};

const CORE_SECTIONS_NAV: Array<{ id: CoreFormSectionId; num: number; label: string }> = [
  { id: "personal_info", num: 1, label: "Personal" },
  { id: "professional_summary", num: 2, label: "Summary" },
  { id: "work_experience", num: 3, label: "Experience" },
  { id: "education", num: 4, label: "Education" },
  { id: "skills", num: 5, label: "Skills" },
  { id: "projects", num: 6, label: "Projects" },
  { id: "certifications", num: 7, label: "Certifications" },
  { id: "social_links", num: 8, label: "Social Links" },
];

export function LinkedInResumeForm({
  content,
  targetRole,
  validation,
  showAllValidationErrors = false,
  enableAI = false,
  onChange,
  onImportLinkedIn,
  onLoadSample,
  onResetForm,
}: LinkedInResumeFormProps) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showExtras, setShowExtras] = useState<boolean>(
    Boolean(
      content.achievements.length ||
        content.languages.length ||
        content.additional_info.volunteer ||
        content.additional_info.publications ||
        content.additional_info.interests ||
        content.additional_info.custom_notes
    )
  );
  const [photoError, setPhotoError] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoUrlDraft, setPhotoUrlDraft] = useState("");
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [projTechDrafts, setProjTechDrafts] = useState<Record<string, string>>({});
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [aiHint, setAiHint] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const markTouched = (fieldKey: string) => {
    setTouched((prev) => (prev[fieldKey] ? prev : { ...prev, [fieldKey]: true }));
  };

  const getError = (fieldKey: string): string | undefined => {
    if (showAllValidationErrors || touched[fieldKey]) {
      return validation.fieldErrors[fieldKey];
    }
    return undefined;
  };

  const inputClass = (hasError?: string) =>
    `w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#1D2226] placeholder:text-slate-400 outline-none transition ${
      hasError
        ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
        : "border-slate-300 hover:border-slate-400 focus:border-[#0A66C2] focus:ring-2 focus:ring-[#0A66C2]/15"
    }`;

  const updatePersonal = (field: keyof ResumeContent["personal_info"], val: string) => {
    onChange({
      ...content,
      personal_info: { ...content.personal_info, [field]: val },
    });
  };

  const scrollToSection = (sectionId: CoreFormSectionId) => {
    setCollapsed((prev) => ({ ...prev, [sectionId]: false }));
    const el = document.getElementById(`resume-section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const toggleCollapse = (sectionId: string) => {
    setCollapsed((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError("");
    setPhotoBusy(true);
    try {
      const dataUrl = await processProfilePhoto(file);
      updatePersonal("profile_photo", dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      setPhotoBusy(false);
      e.target.value = "";
    }
  };

  const handlePhotoPaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith("image/"));
    if (imgItem) {
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (!file) return;
      setPhotoError("");
      setPhotoBusy(true);
      try {
        const dataUrl = await processProfilePhoto(file);
        updatePersonal("profile_photo", dataUrl);
      } catch (err) {
        setPhotoError(err instanceof Error ? err.message : "Could not process pasted image.");
      } finally {
        setPhotoBusy(false);
      }
    }
  };

  const handleFetchPhotoFromUrl = async () => {
    if (!photoUrlDraft.trim()) return;
    setPhotoError("");
    setPhotoBusy(true);
    try {
      const res = await api.importLinkedInPhotoUrl(photoUrlDraft.trim());
      updatePersonal("profile_photo", res.profile_photo);
      setPhotoUrlDraft("");
    } catch (err) {
      setPhotoError(err instanceof ApiError ? err.message : "Could not load photo from URL.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const addSkillsToCategory = (catId: string, rawText: string) => {
    const vals = rawText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!vals.length) return;
    onChange({
      ...content,
      technical_skills: content.technical_skills.map((c) =>
        c.id === catId ? { ...c, skills: Array.from(new Set([...c.skills, ...vals])) } : c
      ),
    });
    setSkillDrafts((prev) => ({ ...prev, [catId]: "" }));
  };

  const addTechToProject = (projId: string, rawText: string) => {
    const vals = rawText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!vals.length) return;
    onChange({
      ...content,
      projects: content.projects.map((p) =>
        p.id === projId
          ? { ...p, technologies: Array.from(new Set([...p.technologies, ...vals])) }
          : p
      ),
    });
    setProjTechDrafts((prev) => ({ ...prev, [projId]: "" }));
  };

  // Optional AI helpers when signed in
  const handleGenerateSummary = async () => {
    setAiBusyKey("summary-gen");
    setAiHint("");
    try {
      const res = await api.generateSummary({
        content,
        target_role: targetRole || content.personal_info.target_title,
      });
      onChange({ ...content, professional_summary: res.result_text });
      setAiHint(`Summary drafted via ${res.provider} (${res.model_used}).`);
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "Could not generate summary.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleGrammarSummary = async () => {
    if (!content.professional_summary.trim()) return;
    setAiBusyKey("summary-grammar");
    setAiHint("");
    try {
      const res = await api.checkGrammar({
        text: content.professional_summary,
        context: "professional summary",
      });
      onChange({ ...content, professional_summary: res.result_text });
      setAiHint(res.notes[0] || "Summary polished.");
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "Grammar check failed.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleRewriteBullet = async (
    expId: string,
    bulletIdx: number,
    bulletText: string,
    roleTitle: string,
    company: string,
    technologies: string[],
    mode: "achievement" | "metrics" | "grammar"
  ) => {
    if (!bulletText.trim()) return;
    setAiBusyKey(`${expId}-${bulletIdx}-${mode}`);
    setAiHint("");
    try {
      const res = await api.rewriteBullet({
        bullet: bulletText,
        role_title: roleTitle,
        company,
        technologies,
        mode,
      });
      onChange({
        ...content,
        work_experience: content.work_experience.map((e) => {
          if (e.id !== expId) return e;
          const bullets = [...e.bullets];
          bullets[bulletIdx] = res.result_text;
          return { ...e, bullets };
        }),
      });
      setAiHint(`Responsibility updated (${res.model_used}).`);
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "AI rewrite failed.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const allCollapsed = useMemo(
    () => CORE_SECTIONS_NAV.every((s) => collapsed[s.id]),
    [collapsed]
  );

  const toggleAll = () => {
    const nextState = !allCollapsed;
    const map: Record<string, boolean> = {};
    CORE_SECTIONS_NAV.forEach((s) => {
      map[s.id] = nextState;
    });
    setCollapsed(map);
  };

  const renderSectionHeader = (
    id: CoreFormSectionId,
    numberLabel: string,
    title: string,
    subtitle: string,
    icon: React.ReactNode
  ) => {
    const meta = validation.sectionMeta[id];
    const isCollapsed = Boolean(collapsed[id]);
    const hasErr = meta.errorCount > 0 && (showAllValidationErrors || Object.keys(touched).some((k) => k.startsWith(id === "social_links" ? "personal_info." : id)));
    return (
      <div
        onClick={() => toggleCollapse(id)}
        className="flex cursor-pointer items-start justify-between gap-3 select-none"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EBF4FD] text-[#0A66C2]">
            {icon}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0A66C2]">
                Step {numberLabel}
              </span>
              {meta.complete && !hasErr && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Complete
                </span>
              )}
              {hasErr && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                  <AlertCircle className="h-3 w-3" /> Needs attention
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-[#1D2226]">{title}</h2>
            <p className="text-xs text-[#5E6B77]">{subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          aria-label={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}
          className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* LinkedIn-Style Profile Strength & Quick Jump Card */}
      <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5E6B77]">
                Profile Completeness
              </span>
              <span className="rounded-full bg-[#EBF4FD] px-2.5 py-0.5 text-[11px] font-bold text-[#0A66C2]">
                {validation.completionScore}% • {validation.completionLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#5E6B77]">
              Fill out the 8 sections below. All changes auto-save locally in your browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onImportLinkedIn && (
              <button
                type="button"
                onClick={onImportLinkedIn}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#004182]"
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-xs bg-white text-[10px] font-extrabold text-[#0A66C2]">
                  in
                </span>
                Import from LinkedIn
              </button>
            )}
            {onLoadSample && (
              <button
                type="button"
                onClick={onLoadSample}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] px-3 py-1.5 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
              >
                <Sparkles className="h-3.5 w-3.5" /> Load Sample
              </button>
            )}
            {onResetForm && (
              <button
                type="button"
                onClick={onResetForm}
                className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#5E6B77] transition hover:bg-slate-100 hover:text-[#1D2226]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            )}
            <button
              type="button"
              onClick={toggleAll}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              {allCollapsed ? "Expand All" : "Collapse All"}
            </button>
          </div>
        </div>

        {/* LinkedIn Progress Bar */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#0A66C2] transition-all duration-300"
            style={{ width: `${validation.completionScore}%` }}
          />
        </div>

        {/* 8-Section Quick Navigation Pills */}
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {CORE_SECTIONS_NAV.map((item) => {
            const meta = validation.sectionMeta[item.id];
            const showErr = showAllValidationErrors && meta.errorCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                  showErr
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : meta.complete
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70"
                    : "border-[#E0DFDC] bg-[#F8FAFC] text-[#5E6B77] hover:border-[#0A66C2] hover:text-[#0A66C2]"
                }`}
              >
                <span className="text-[10px] opacity-75">{item.num}.</span>
                <span>{item.label}</span>
                {meta.complete && !showErr && <Check className="h-3 w-3 text-emerald-600" />}
                {showErr && <AlertCircle className="h-3 w-3 text-rose-600" />}
              </button>
            );
          })}
        </div>

        {aiHint && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-[#EBF4FD] px-3 py-2 text-xs font-medium text-[#0A66C2]">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{aiHint}</span>
          </div>
        )}
      </div>

      {/* 1. PERSONAL INFORMATION */}
      <section
        id="resume-section-personal_info"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "personal_info",
          "1 of 8",
          "Personal Information",
          "Your full name, optional profile photo, email, phone number, and city.",
          <User className="h-4 w-4" />
        )}

        {!collapsed.personal_info && (
          <div className="mt-5 space-y-5 border-t border-slate-100 pt-5">
            {/* Profile Photo Upload Row */}
            <div
              onPaste={handlePhotoPaste}
              tabIndex={0}
              className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 outline-none focus-within:border-[#0A66C2]"
            >
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#0A66C2]/30 bg-white shadow-xs">
                {content.personal_info.profile_photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={content.personal_info.profile_photo}
                    alt="Profile"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-lg font-bold text-[#0A66C2]">
                    {content.personal_info.full_name
                      ? content.personal_info.full_name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()
                      : "CV"}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#1D2226]">Profile Photo (Optional)</p>
                <p className="mt-0.5 text-[11px] text-[#5E6B77]">
                  Upload JPG/PNG/WebP, paste an image here (<strong>Ctrl+V</strong>), or paste a LinkedIn photo URL.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={photoBusy}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-3 py-1 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD] disabled:opacity-50"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {photoBusy
                      ? "Processing..."
                      : content.personal_info.profile_photo
                      ? "Change Photo"
                      : "Upload Photo"}
                  </button>
                  <div className="flex min-w-[200px] flex-1 items-center gap-1.5">
                    <input
                      type="url"
                      value={photoUrlDraft}
                      onChange={(e) => setPhotoUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleFetchPhotoFromUrl();
                        }
                      }}
                      placeholder="Or paste photo image URL (media.licdn.com/...)"
                      className="flex-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] outline-none focus:border-[#0A66C2]"
                    />
                    <button
                      type="button"
                      onClick={handleFetchPhotoFromUrl}
                      disabled={photoBusy || !photoUrlDraft.trim()}
                      className="rounded-full bg-[#1D2226] px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Fetch
                    </button>
                  </div>
                  {content.personal_info.profile_photo && (
                    <button
                      type="button"
                      onClick={() => updatePersonal("profile_photo", "")}
                      className="rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
                {photoError && <p className="mt-1.5 text-xs font-medium text-rose-600">{photoError}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={content.personal_info.full_name}
                  onChange={(e) => updatePersonal("full_name", e.target.value)}
                  onBlur={() => markTouched("personal_info.full_name")}
                  placeholder="e.g. Jordan Vance"
                  className={inputClass(getError("personal_info.full_name"))}
                />
                {getError("personal_info.full_name") && (
                  <p className="mt-1 text-xs text-rose-600">
                    {getError("personal_info.full_name")}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                  Professional Headline / Target Title
                </label>
                <input
                  type="text"
                  value={content.personal_info.target_title}
                  onChange={(e) => updatePersonal("target_title", e.target.value)}
                  placeholder="e.g. Senior Full-Stack Software Engineer"
                  className={inputClass()}
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1D2226]">
                  <Mail className="h-3.5 w-3.5 text-[#5E6B77]" />
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={content.personal_info.email}
                  onChange={(e) => updatePersonal("email", e.target.value)}
                  onBlur={() => markTouched("personal_info.email")}
                  placeholder="jordan@example.com"
                  className={inputClass(getError("personal_info.email"))}
                />
                {getError("personal_info.email") && (
                  <p className="mt-1 text-xs text-rose-600">{getError("personal_info.email")}</p>
                )}
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1D2226]">
                  <Phone className="h-3.5 w-3.5 text-[#5E6B77]" />
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={content.personal_info.phone}
                  onChange={(e) => updatePersonal("phone", e.target.value)}
                  onBlur={() => markTouched("personal_info.phone")}
                  placeholder="+1 (415) 555-0148"
                  className={inputClass(getError("personal_info.phone"))}
                />
                {getError("personal_info.phone") && (
                  <p className="mt-1 text-xs text-rose-600">{getError("personal_info.phone")}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1D2226]">
                  <MapPin className="h-3.5 w-3.5 text-[#5E6B77]" />
                  Location
                </label>
                <input
                  type="text"
                  value={content.personal_info.location}
                  onChange={(e) => updatePersonal("location", e.target.value)}
                  placeholder="San Francisco, CA (or Remote)"
                  className={inputClass()}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. PROFESSIONAL SUMMARY */}
      <section
        id="resume-section-professional_summary"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "professional_summary",
          "2 of 8",
          "Professional Summary",
          "A short 2–4 sentence introduction about your experience, strengths, and career goals.",
          <Sparkles className="h-4 w-4" />
        )}

        {!collapsed.professional_summary && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            {enableAI && (
              <div className="mb-2.5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleGrammarSummary}
                  disabled={aiBusyKey !== null || !content.professional_summary.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-[#1D2226] hover:bg-slate-50 disabled:opacity-50"
                >
                  {aiBusyKey === "summary-grammar" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5 text-[#0A66C2]" />
                  )}
                  Fix Grammar
                </button>
                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  disabled={aiBusyKey !== null}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-3 py-1 text-xs font-semibold text-white hover:bg-[#004182] disabled:opacity-50"
                >
                  {aiBusyKey === "summary-gen" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Draft with AI
                </button>
              </div>
            )}
            <textarea
              rows={4}
              value={content.professional_summary}
              onChange={(e) => onChange({ ...content, professional_summary: e.target.value })}
              onBlur={() => markTouched("professional_summary")}
              placeholder="Results-driven software engineer with 5+ years of experience building scalable web applications..."
              className={inputClass(getError("professional_summary"))}
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <span className="text-rose-600">{getError("professional_summary") || ""}</span>
              <span className="text-[#5E6B77]">
                {content.professional_summary.trim().length} / 1,500 chars
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 3. EXPERIENCE */}
      <section
        id="resume-section-work_experience"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "work_experience",
          "3 of 8",
          "Experience",
          "Add your roles, companies, employment durations, and key responsibilities.",
          <Briefcase className="h-4 w-4" />
        )}

        {!collapsed.work_experience && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            {content.work_experience.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center">
                <p className="text-xs font-medium text-[#5E6B77]">
                  No work experience added yet. Add internships, full-time roles, or freelance work.
                </p>
              </div>
            )}

            {content.work_experience.map((exp, expIdx) => {
              const titleErr = getError(`work_experience.${exp.id}.job_title`);
              const compErr = getError(`work_experience.${exp.id}.company`);
              const startErr = getError(`work_experience.${exp.id}.start_date`);
              return (
                <div
                  key={exp.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D2226]">
                      Experience #{expIdx + 1}
                      {exp.job_title ? ` — ${exp.job_title}` : ""}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={expIdx === 0}
                        onClick={() =>
                          onChange({
                            ...content,
                            work_experience: moveArrayItem(content.work_experience, expIdx, -1),
                          })
                        }
                        title="Move experience up"
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={expIdx === content.work_experience.length - 1}
                        onClick={() =>
                          onChange({
                            ...content,
                            work_experience: moveArrayItem(content.work_experience, expIdx, 1),
                          })
                        }
                        title="Move experience down"
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...content,
                            work_experience: content.work_experience.filter((x) => x.id !== exp.id),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Job Title <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={exp.job_title}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, job_title: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`work_experience.${exp.id}.job_title`)}
                        placeholder="e.g. Senior Software Engineer"
                        className={inputClass(titleErr)}
                      />
                      {titleErr && <p className="mt-1 text-xs text-rose-600">{titleErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Company Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, company: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`work_experience.${exp.id}.company`)}
                        placeholder="e.g. LinkedIn / Acme Corp"
                        className={inputClass(compErr)}
                      />
                      {compErr && <p className="mt-1 text-xs text-rose-600">{compErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Employment Duration (Start Date) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={exp.start_date}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, start_date: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`work_experience.${exp.id}.start_date`)}
                        placeholder="e.g. Jan 2022"
                        className={inputClass(startErr)}
                      />
                      {startErr && <p className="mt-1 text-xs text-rose-600">{startErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        End Date
                      </label>
                      <input
                        type="text"
                        disabled={exp.is_current}
                        value={exp.is_current ? "Present" : exp.end_date}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, end_date: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="e.g. Dec 2024"
                        className={`${inputClass()} disabled:bg-slate-100 disabled:text-slate-500`}
                      />
                    </div>

                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1D2226]">
                        <input
                          type="checkbox"
                          checked={exp.is_current}
                          onChange={(e) =>
                            onChange({
                              ...content,
                              work_experience: content.work_experience.map((x) =>
                                x.id === exp.id ? { ...x, is_current: e.target.checked } : x
                              ),
                            })
                          }
                          className="rounded border-slate-300 text-[#0A66C2] focus:ring-[#0A66C2]"
                        />
                        I currently work in this role
                      </label>
                      <input
                        type="text"
                        value={exp.location}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, location: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Location (optional, e.g. Remote)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#0A66C2] sm:w-56"
                      />
                    </div>
                  </div>

                  {/* Responsibilities */}
                  <div className="mt-4 space-y-2">
                    <label className="block text-xs font-semibold text-[#1D2226]">
                      Responsibilities &amp; Key Achievements
                    </label>
                    {exp.bullets.map((b, bIdx) => {
                      const bulletInfo = analyzeBulletImpact(b);
                      return (
                      <div key={bIdx} className="space-y-1.5">
                        <div className="flex gap-2">
                          <textarea
                            rows={2}
                            value={b}
                            onChange={(e) => {
                              const bullets = [...exp.bullets];
                              bullets[bIdx] = e.target.value;
                              onChange({
                                ...content,
                                work_experience: content.work_experience.map((x) =>
                                  x.id === exp.id ? { ...x, bullets } : x
                                ),
                              });
                            }}
                            placeholder="Led development of... resulting in 35% faster load times."
                            className="flex-1 rounded-lg border border-slate-300 bg-white p-2 text-xs leading-relaxed text-[#1D2226] outline-none focus:border-[#0A66C2]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const bullets = exp.bullets.filter((_, i) => i !== bIdx);
                              onChange({
                                ...content,
                                work_experience: content.work_experience.map((x) =>
                                  x.id === exp.id
                                    ? { ...x, bullets: bullets.length ? bullets : [""] }
                                    : x
                                ),
                              });
                            }}
                            title="Delete responsibility"
                            className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Inline Impact & Action Verb Coach */}
                        {!b.trim() ? (
                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            <span className="font-medium text-slate-500">Quick verbs:</span>
                            {SUGGESTED_POWER_VERBS.map((verb) => (
                              <button
                                key={verb}
                                type="button"
                                onClick={() => {
                                  const bullets = [...exp.bullets];
                                  bullets[bIdx] = `${verb} `;
                                  onChange({
                                    ...content,
                                    work_experience: content.work_experience.map((x) =>
                                      x.id === exp.id ? { ...x, bullets } : x
                                    ),
                                  });
                                }}
                                className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#0A66C2] transition hover:border-[#0A66C2] hover:bg-[#EDF3F8]"
                              >
                                + {verb}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 font-semibold ${
                                  bulletInfo.hasMetric
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                {bulletInfo.hasMetric ? "Quantified ✓" : "Tip: add %, $, or scale"}
                              </span>
                              {bulletInfo.startsWithStrongVerb ? (
                                <span className="rounded-full border border-blue-200 bg-[#EDF3F8] px-2 py-0.5 font-semibold text-[#0A66C2]">
                                  Strong verb ✓
                                </span>
                              ) : bulletInfo.hasWeakPhrase ? (
                                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                                  Avoid &ldquo;{bulletInfo.hasWeakPhrase}&rdquo;
                                </span>
                              ) : null}
                            </div>
                            <span className="text-slate-400">{bulletInfo.wordCount} words</span>
                          </div>
                        )}

                        {enableAI && (
                          <div className="flex flex-wrap gap-1.5">
                            {(
                              [
                                ["achievement", "AI Rewrite"],
                                ["metrics", "Suggest Metrics"],
                                ["grammar", "Fix Grammar"],
                              ] as const
                            ).map(([mode, lbl]) => (
                              <button
                                key={mode}
                                type="button"
                                disabled={aiBusyKey !== null || !b.trim()}
                                onClick={() =>
                                  handleRewriteBullet(
                                    exp.id,
                                    bIdx,
                                    b,
                                    exp.job_title,
                                    exp.company,
                                    exp.technologies,
                                    mode
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-[#EBF4FD] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A66C2] hover:bg-blue-100 disabled:opacity-40"
                              >
                                <Sparkles className="h-3 w-3" /> {lbl}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...content,
                          work_experience: content.work_experience.map((x) =>
                            x.id === exp.id ? { ...x, bullets: [...x.bullets, ""] } : x
                          ),
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A66C2] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Responsibility
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...content,
                  work_experience: [
                    ...content.work_experience,
                    {
                      id: uid("exp"),
                      job_title: "",
                      company: "",
                      location: "",
                      start_date: "",
                      end_date: "",
                      is_current: false,
                      bullets: [""],
                      technologies: [],
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 py-2 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
            >
              <Plus className="h-4 w-4" /> Add Experience
            </button>
          </div>
        )}
      </section>

      {/* 4. EDUCATION */}
      <section
        id="resume-section-education"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "education",
          "4 of 8",
          "Education",
          "Add your degree, university, graduation year, and CGPA / GPA.",
          <GraduationCap className="h-4 w-4" />
        )}

        {!collapsed.education && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            {content.education.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center">
                <p className="text-xs font-medium text-[#5E6B77]">
                  No education entries yet. Add your university degree or diploma.
                </p>
              </div>
            )}

            {content.education.map((edu, eduIdx) => {
              const degErr = getError(`education.${edu.id}.degree`);
              const instErr = getError(`education.${edu.id}.institution`);
              const gpaErr = getError(`education.${edu.id}.gpa`);
              return (
                <div
                  key={edu.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D2226]">
                      Education #{eduIdx + 1}
                      {edu.degree ? ` — ${edu.degree}` : ""}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={eduIdx === 0}
                        onClick={() =>
                          onChange({
                            ...content,
                            education: moveArrayItem(content.education, eduIdx, -1),
                          })
                        }
                        title="Move education up"
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={eduIdx === content.education.length - 1}
                        onClick={() =>
                          onChange({
                            ...content,
                            education: moveArrayItem(content.education, eduIdx, 1),
                          })
                        }
                        title="Move education down"
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...content,
                            education: content.education.filter((x) => x.id !== edu.id),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Degree <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={edu.degree}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            education: content.education.map((x) =>
                              x.id === edu.id ? { ...x, degree: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`education.${edu.id}.degree`)}
                        placeholder="e.g. B.S. in Computer Science"
                        className={inputClass(degErr)}
                      />
                      {degErr && <p className="mt-1 text-xs text-rose-600">{degErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        University / Institution <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={edu.institution}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            education: content.education.map((x) =>
                              x.id === edu.id ? { ...x, institution: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`education.${edu.id}.institution`)}
                        placeholder="e.g. University of California, Berkeley"
                        className={inputClass(instErr)}
                      />
                      {instErr && <p className="mt-1 text-xs text-rose-600">{instErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Graduation Year
                      </label>
                      <input
                        type="text"
                        value={edu.end_date}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            education: content.education.map((x) =>
                              x.id === edu.id ? { ...x, end_date: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="e.g. 2024 (or Expected May 2026)"
                        className={inputClass()}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        CGPA / GPA
                      </label>
                      <input
                        type="text"
                        value={edu.gpa}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            education: content.education.map((x) =>
                              x.id === edu.id ? { ...x, gpa: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`education.${edu.id}.gpa`)}
                        placeholder="e.g. 3.85 / 4.0 or 8.9 / 10"
                        className={inputClass(gpaErr)}
                      />
                      {gpaErr && <p className="mt-1 text-xs text-rose-600">{gpaErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Start Year (Optional)
                      </label>
                      <input
                        type="text"
                        value={edu.start_date}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            education: content.education.map((x) =>
                              x.id === edu.id ? { ...x, start_date: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="e.g. 2020"
                        className={inputClass()}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Location (Optional)
                      </label>
                      <input
                        type="text"
                        value={edu.location}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            education: content.education.map((x) =>
                              x.id === edu.id ? { ...x, location: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="e.g. Berkeley, CA"
                        className={inputClass()}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...content,
                  education: [
                    ...content.education,
                    {
                      id: uid("edu"),
                      degree: "",
                      institution: "",
                      location: "",
                      start_date: "",
                      end_date: "",
                      gpa: "",
                      honors: "",
                      coursework: "",
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 py-2 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
            >
              <Plus className="h-4 w-4" /> Add Education
            </button>
          </div>
        )}
      </section>

      {/* 5. SKILLS */}
      <section
        id="resume-section-skills"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "skills",
          "5 of 8",
          "Skills",
          "Organize your technical skills, programming languages, and soft skills.",
          <Code2 className="h-4 w-4" />
        )}

        {!collapsed.skills && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            {content.technical_skills.map((cat) => {
              const suggestions = (QUICK_SKILL_SUGGESTIONS[cat.category_name] || []).filter(
                (s) => !cat.skills.some((ex) => ex.toLowerCase() === s.toLowerCase())
              );
              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cat.category_name}
                      onChange={(e) =>
                        onChange({
                          ...content,
                          technical_skills: content.technical_skills.map((c) =>
                            c.id === cat.id ? { ...c, category_name: e.target.value } : c
                          ),
                        })
                      }
                      placeholder="Category Name (e.g. Technical Skills)"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-[#1D2226] outline-none focus:border-[#0A66C2]"
                    />
                    {content.technical_skills.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...content,
                            technical_skills: content.technical_skills.filter(
                              (c) => c.id !== cat.id
                            ),
                          })
                        }
                        title="Remove Category"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Added Skill Chips */}
                  {cat.skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {cat.skills.map((sk, idx) => (
                        <span
                          key={`${sk}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#B6D4F4] bg-[#EBF4FD] px-3 py-1 text-xs font-semibold text-[#0A66C2]"
                        >
                          {sk}
                          <button
                            type="button"
                            onClick={() =>
                              onChange({
                                ...content,
                                technical_skills: content.technical_skills.map((c) =>
                                  c.id === cat.id
                                    ? { ...c, skills: c.skills.filter((_, i) => i !== idx) }
                                    : c
                                ),
                              })
                            }
                            aria-label={`Remove ${sk}`}
                            className="rounded-full text-[#0A66C2]/70 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Add Input */}
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={skillDrafts[cat.id] || ""}
                      onChange={(e) =>
                        setSkillDrafts({ ...skillDrafts, [cat.id]: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addSkillsToCategory(cat.id, skillDrafts[cat.id] || "");
                        }
                      }}
                      placeholder={`Add ${cat.category_name.toLowerCase()} (comma-separated, press Enter)...`}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#0A66C2]"
                    />
                    <button
                      type="button"
                      onClick={() => addSkillsToCategory(cat.id, skillDrafts[cat.id] || "")}
                      className="rounded-full bg-[#0A66C2] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
                    >
                      Add
                    </button>
                  </div>

                  {/* Quick Suggestions */}
                  {suggestions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#5E6B77]">Quick add:</span>
                      {suggestions.slice(0, 6).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => addSkillsToCategory(cat.id, s)}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5E6B77] transition hover:border-[#0A66C2] hover:text-[#0A66C2]"
                        >
                          + {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...content,
                  technical_skills: [
                    ...content.technical_skills,
                    { id: uid("sk"), category_name: "Tools & Frameworks", skills: [] },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 py-2 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
            >
              <Plus className="h-4 w-4" /> Add Skill Category
            </button>
          </div>
        )}
      </section>

      {/* 6. PROJECTS */}
      <section
        id="resume-section-projects"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "projects",
          "6 of 8",
          "Projects",
          "Showcase key projects with descriptions, technologies used, and live or GitHub links.",
          <FolderGit2 className="h-4 w-4" />
        )}

        {!collapsed.projects && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            {content.projects.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center">
                <p className="text-xs font-medium text-[#5E6B77]">
                  No projects added yet. Add academic, personal, or open-source projects.
                </p>
              </div>
            )}

            {content.projects.map((proj, projIdx) => {
              const nameErr = getError(`projects.${proj.id}.name`);
              const urlErr = getError(`projects.${proj.id}.url`);
              return (
                <div
                  key={proj.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D2226]">
                      Project #{projIdx + 1}
                      {proj.name ? ` — ${proj.name}` : ""}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={projIdx === 0}
                        onClick={() =>
                          onChange({
                            ...content,
                            projects: moveArrayItem(content.projects, projIdx, -1),
                          })
                        }
                        title="Move project up"
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={projIdx === content.projects.length - 1}
                        onClick={() =>
                          onChange({
                            ...content,
                            projects: moveArrayItem(content.projects, projIdx, 1),
                          })
                        }
                        title="Move project down"
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...content,
                            projects: content.projects.filter((x) => x.id !== proj.id),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Project Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={proj.name}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            projects: content.projects.map((x) =>
                              x.id === proj.id ? { ...x, name: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`projects.${proj.id}.name`)}
                        placeholder="e.g. AI Resume Analyzer"
                        className={inputClass(nameErr)}
                      />
                      {nameErr && <p className="mt-1 text-xs text-rose-600">{nameErr}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Project Link (GitHub / Live Demo)
                      </label>
                      <input
                        type="url"
                        value={proj.url}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            projects: content.projects.map((x) =>
                              x.id === proj.id ? { ...x, url: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`projects.${proj.id}.url`)}
                        placeholder="https://github.com/username/project"
                        className={inputClass(urlErr)}
                      />
                      {urlErr && <p className="mt-1 text-xs text-rose-600">{urlErr}</p>}
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Project Description
                      </label>
                      <textarea
                        rows={2}
                        value={proj.description}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            projects: content.projects.map((x) =>
                              x.id === proj.id ? { ...x, description: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Explain the problem solved, architecture, and measurable outcome..."
                        className={inputClass()}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Technologies Used
                      </label>
                      {proj.technologies.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {proj.technologies.map((t, tIdx) => (
                            <span
                              key={`${t}-${tIdx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium text-[#1D2226]"
                            >
                              {t}
                              <button
                                type="button"
                                onClick={() =>
                                  onChange({
                                    ...content,
                                    projects: content.projects.map((x) =>
                                      x.id === proj.id
                                        ? {
                                            ...x,
                                            technologies: x.technologies.filter(
                                              (_, i) => i !== tIdx
                                            ),
                                          }
                                        : x
                                    ),
                                  })
                                }
                                className="text-slate-400 hover:text-rose-600"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={projTechDrafts[proj.id] || ""}
                          onChange={(e) =>
                            setProjTechDrafts({ ...projTechDrafts, [proj.id]: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addTechToProject(proj.id, projTechDrafts[proj.id] || "");
                            }
                          }}
                          placeholder="e.g. React, TypeScript, FastAPI (comma-separated, press Enter)"
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#0A66C2]"
                        />
                        <button
                          type="button"
                          onClick={() => addTechToProject(proj.id, projTechDrafts[proj.id] || "")}
                          className="rounded-full bg-[#0A66C2] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...content,
                  projects: [
                    ...content.projects,
                    {
                      id: uid("proj"),
                      name: "",
                      role: "",
                      url: "",
                      start_date: "",
                      end_date: "",
                      description: "",
                      highlights: [],
                      technologies: [],
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 py-2 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
            >
              <Plus className="h-4 w-4" /> Add Project
            </button>
          </div>
        )}
      </section>

      {/* 7. CERTIFICATIONS */}
      <section
        id="resume-section-certifications"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "certifications",
          "7 of 8",
          "Certifications",
          "Add professional licenses and certificates with issuing organization and date.",
          <Award className="h-4 w-4" />
        )}

        {!collapsed.certifications && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            {content.certifications.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                <p className="text-xs font-medium text-[#5E6B77]">
                  No certifications added yet. Add cloud, security, or course certificates.
                </p>
              </div>
            )}

            {content.certifications.map((cert, cIdx) => {
              const nameErr = getError(`certifications.${cert.id}.name`);
              return (
                <div
                  key={cert.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1D2226]">
                      Certificate #{cIdx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...content,
                          certifications: content.certifications.filter((x) => x.id !== cert.id),
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-1">
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Certificate Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={cert.name}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            certifications: content.certifications.map((x) =>
                              x.id === cert.id ? { ...x, name: e.target.value } : x
                            ),
                          })
                        }
                        onBlur={() => markTouched(`certifications.${cert.id}.name`)}
                        placeholder="AWS Solutions Architect"
                        className={inputClass(nameErr)}
                      />
                      {nameErr && <p className="mt-1 text-xs text-rose-600">{nameErr}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Issuing Organization
                      </label>
                      <input
                        type="text"
                        value={cert.issuer}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            certifications: content.certifications.map((x) =>
                              x.id === cert.id ? { ...x, issuer: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Amazon Web Services"
                        className={inputClass()}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#1D2226]">
                        Date
                      </label>
                      <input
                        type="text"
                        value={cert.issue_date}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            certifications: content.certifications.map((x) =>
                              x.id === cert.id ? { ...x, issue_date: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="e.g. Mar 2024"
                        className={inputClass()}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...content,
                  certifications: [
                    ...content.certifications,
                    {
                      id: uid("cert"),
                      name: "",
                      issuer: "",
                      issue_date: "",
                      expiry_date: "",
                      credential_id: "",
                      credential_url: "",
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 py-2 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
            >
              <Plus className="h-4 w-4" /> Add Certification
            </button>
          </div>
        )}
      </section>

      {/* 8. SOCIAL LINKS */}
      <section
        id="resume-section-social_links"
        className="scroll-mt-32 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-6"
      >
        {renderSectionHeader(
          "social_links",
          "8 of 8",
          "Social Links",
          "Connect your LinkedIn, GitHub, portfolio, and personal website.",
          <Link2 className="h-4 w-4" />
        )}

        {!collapsed.social_links && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            {(
              [
                ["linkedin", "LinkedIn", "https://linkedin.com/in/yourname", Link2],
                ["github", "GitHub", "https://github.com/yourname", FolderGit2],
                ["portfolio", "Portfolio", "https://yourportfolio.dev", Briefcase],
                ["website", "Personal Website", "https://yourwebsite.com", Globe],
              ] as const
            ).map(([field, label, placeholder, Icon]) => {
              const err = getError(`personal_info.${field}`);
              return (
                <div key={field}>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1D2226]">
                    <Icon className="h-3.5 w-3.5 text-[#0A66C2]" />
                    {label}
                  </label>
                  <input
                    type="url"
                    value={content.personal_info[field] || ""}
                    onChange={(e) => updatePersonal(field, e.target.value)}
                    onBlur={() => markTouched(`personal_info.${field}`)}
                    placeholder={placeholder}
                    className={inputClass(err)}
                  />
                  {err && <p className="mt-1 text-xs text-rose-600">{err}</p>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Optional Additional Sections Toggle (Languages & Achievements) */}
      <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          onClick={() => setShowExtras((p) => !p)}
          className="flex w-full items-center justify-between text-left"
        >
          <div>
            <p className="text-xs font-bold text-[#1D2226]">
              Optional Sections (Languages &amp; Achievements)
            </p>
            <p className="text-[11px] text-[#5E6B77]">
              Add spoken languages or awards if relevant to your target role.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#1D2226]">
            {showExtras ? "Hide" : "Show"}
          </span>
        </button>

        {showExtras && (
          <div className="mt-4 space-y-5 border-t border-slate-100 pt-4">
            {/* Languages */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-[#1D2226]">Languages</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      languages: [
                        ...content.languages,
                        { id: uid("lang"), language: "", proficiency: "Professional Working" },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-[#0A66C2] hover:underline"
                >
                  + Add Language
                </button>
              </div>
              <div className="space-y-2">
                {content.languages.map((lang) => (
                  <div key={lang.id} className="flex gap-2">
                    <input
                      type="text"
                      value={lang.language}
                      onChange={(e) =>
                        onChange({
                          ...content,
                          languages: content.languages.map((x) =>
                            x.id === lang.id ? { ...x, language: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Language (e.g. English)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-[#0A66C2]"
                    />
                    <select
                      value={lang.proficiency}
                      onChange={(e) =>
                        onChange({
                          ...content,
                          languages: content.languages.map((x) =>
                            x.id === lang.id ? { ...x, proficiency: e.target.value } : x
                          ),
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option>Native</option>
                      <option>Fluent</option>
                      <option>Professional Working</option>
                      <option>Conversational</option>
                      <option>Elementary</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...content,
                          languages: content.languages.filter((x) => x.id !== lang.id),
                        })
                      }
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Achievements */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-[#1D2226]">Achievements &amp; Awards</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      achievements: [
                        ...content.achievements,
                        { id: uid("ach"), title: "", issuer: "", date: "", description: "" },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-[#0A66C2] hover:underline"
                >
                  + Add Achievement
                </button>
              </div>
              <div className="space-y-2">
                {content.achievements.map((ach) => (
                  <div key={ach.id} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      value={ach.title}
                      onChange={(e) =>
                        onChange({
                          ...content,
                          achievements: content.achievements.map((x) =>
                            x.id === ach.id ? { ...x, title: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Award Title"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={ach.issuer}
                      onChange={(e) =>
                        onChange({
                          ...content,
                          achievements: content.achievements.map((x) =>
                            x.id === ach.id ? { ...x, issuer: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Organization"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={ach.date}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            achievements: content.achievements.map((x) =>
                              x.id === ach.id ? { ...x, date: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Year"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...content,
                            achievements: content.achievements.filter((x) => x.id !== ach.id),
                          })
                        }
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
