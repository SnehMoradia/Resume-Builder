"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  FileArchive,
  FileUp,
  Globe,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ensureDefaultSkillCategories } from "@/lib/localDraft";
import { processProfilePhoto } from "@/lib/resumeValidation";
import { api, ApiError } from "@/services/api";
import { LinkedInImportResult, LinkedInOAuthStatus, ResumeContent } from "@/types";

interface LinkedInImportModalProps {
  open: boolean;
  currentContent: ResumeContent;
  onClose: () => void;
  onApply: (
    nextContent: ResumeContent,
    summaryMessage: string,
    status?: LinkedInImportResult["status"]
  ) => void;
}

type ImportTab = "file" | "paste" | "url";

export function mergeImportedResumeContent(
  existing: ResumeContent,
  imported: ResumeContent,
  mode: "merge" | "replace"
): ResumeContent {
  if (mode === "replace") {
    return ensureDefaultSkillCategories({
      ...imported,
      personal_info: {
        ...imported.personal_info,
        profile_photo: imported.personal_info.profile_photo || existing.personal_info.profile_photo || "",
      },
    });
  }

  const pick = (a?: string, b?: string) => (a && a.trim() ? a : b || "");

  // Merge skills by category name (case-insensitive)
  const mergedSkillsMap = new Map<string, { id: string; category_name: string; skills: string[] }>();
  for (const cat of existing.technical_skills) {
    mergedSkillsMap.set(cat.category_name.toLowerCase(), { ...cat, skills: [...cat.skills] });
  }
  for (const cat of imported.technical_skills) {
    if (!cat.skills.length) continue;
    const key = cat.category_name.toLowerCase();
    const prev = mergedSkillsMap.get(key);
    if (prev) {
      prev.skills = Array.from(new Set([...prev.skills, ...cat.skills]));
    } else {
      mergedSkillsMap.set(key, { ...cat, skills: [...cat.skills] });
    }
  }

  return ensureDefaultSkillCategories({
    personal_info: {
      full_name: pick(imported.personal_info.full_name, existing.personal_info.full_name),
      target_title: pick(imported.personal_info.target_title, existing.personal_info.target_title),
      profile_photo: pick(imported.personal_info.profile_photo, existing.personal_info.profile_photo),
      email: pick(imported.personal_info.email, existing.personal_info.email),
      phone: pick(imported.personal_info.phone, existing.personal_info.phone),
      location: pick(imported.personal_info.location, existing.personal_info.location),
      linkedin: pick(imported.personal_info.linkedin, existing.personal_info.linkedin),
      github: pick(imported.personal_info.github, existing.personal_info.github),
      portfolio: pick(imported.personal_info.portfolio, existing.personal_info.portfolio),
      website: pick(imported.personal_info.website, existing.personal_info.website),
    },
    professional_summary: pick(imported.professional_summary, existing.professional_summary),
    work_experience:
      imported.work_experience.length > 0 ? imported.work_experience : existing.work_experience,
    education: imported.education.length > 0 ? imported.education : existing.education,
    technical_skills: Array.from(mergedSkillsMap.values()),
    projects: imported.projects.length > 0 ? imported.projects : existing.projects,
    certifications:
      imported.certifications.length > 0 ? imported.certifications : existing.certifications,
    achievements: imported.achievements.length > 0 ? imported.achievements : existing.achievements,
    languages: imported.languages.length > 0 ? imported.languages : existing.languages,
    additional_info: existing.additional_info,
  });
}

export function LinkedInImportModal({
  open,
  currentContent,
  onClose,
  onApply,
}: LinkedInImportModalProps) {
  const [tab, setTab] = useState<ImportTab>("file");
  const [profileUrl, setProfileUrl] = useState(currentContent.personal_info.linkedin || "");
  const [pastedText, setPastedText] = useState("");
  const [photoUrlInput, setPhotoUrlInput] = useState("");
  const [importedPhoto, setImportedPhoto] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoHint, setPhotoHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LinkedInImportResult | null>(null);
  const [applyMode, setApplyMode] = useState<"merge" | "replace">("merge");
  const [oauthStatus, setOauthStatus] = useState<LinkedInOAuthStatus | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError("");
    setPhotoHint("");
    setImportedPhoto("");
    api
      .getLinkedInOAuthStatus()
      .then(setOauthStatus)
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const activePhoto =
    importedPhoto || result?.content.personal_info.profile_photo || currentContent.personal_info.profile_photo || "";

  const handlePhotoFile = async (file: File) => {
    setPhotoBusy(true);
    setError("");
    setPhotoHint("");
    try {
      const dataUrl = await processProfilePhoto(file);
      setImportedPhoto(dataUrl);
      setPhotoHint("Profile photo ready! Click Apply below to add it to your resume.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read photo.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleModalPaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith("image/"));
    if (imgItem) {
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (file) {
        await handlePhotoFile(file);
      }
    }
  };

  const handleFetchPhotoUrl = async () => {
    if (!photoUrlInput.trim()) return;
    setPhotoBusy(true);
    setError("");
    setPhotoHint("");
    try {
      const res = await api.importLinkedInPhotoUrl(photoUrlInput.trim());
      setImportedPhoto(res.profile_photo);
      setPhotoUrlInput("");
      setPhotoHint(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not import photo from URL.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await api.importLinkedInFile(file);
      setResult(res);
      if (res.content.personal_info.profile_photo) {
        setImportedPhoto(res.content.personal_info.profile_photo);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not parse LinkedIn file.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const handleUrlFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileUrl.trim()) {
      setError("Enter your LinkedIn profile URL (e.g. https://www.linkedin.com/in/username).");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await api.importLinkedInUrl(profileUrl.trim());
      setResult(res);
      if (res.content.personal_info.profile_photo) {
        setImportedPhoto(res.content.personal_info.profile_photo);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not fetch LinkedIn URL.");
    } finally {
      setBusy(false);
    }
  };

  const handlePasteParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pastedText.trim().length < 20) {
      setError("Paste your LinkedIn profile text (at least 20 characters).");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await api.importLinkedInPaste(pastedText);
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not parse pasted text.");
    } finally {
      setBusy(false);
    }
  };

  const handleApplyToBuilder = () => {
    if (result) {
      const contentWithPhoto: ResumeContent = {
        ...result.content,
        personal_info: {
          ...result.content.personal_info,
          profile_photo: importedPhoto || result.content.personal_info.profile_photo || "",
        },
      };
      const next = mergeImportedResumeContent(currentContent, contentWithPhoto, applyMode);
      onApply(next, result.message, result.status);
      onClose();
      return;
    }
    if (importedPhoto) {
      onApply(
        {
          ...currentContent,
          personal_info: { ...currentContent.personal_info, profile_photo: importedPhoto },
        },
        "LinkedIn profile photo imported and added to your resume.",
        "success"
      );
      onClose();
    }
  };

  return (
    <div
      onPaste={handleModalPaste}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E0DFDC] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E0DFDC] bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0A66C2] text-sm font-extrabold text-white">
              in
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1D2226]">
                Auto-Fill Resume &amp; Photo from LinkedIn
              </h2>
              <p className="text-xs text-[#5E6B77]">
                Import your profile photo, experience, education, skills, certifications, and links.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Official OAuth Pill if configured */}
          {oauthStatus?.configured && oauthStatus.authorize_url && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B6D4F4] bg-[#EBF4FD] p-3.5">
              <div className="text-xs text-[#1D2226]">
                <strong>Sign in with LinkedIn:</strong> Fetch verified Name, Email, and Profile Photo directly via official LinkedIn OAuth.
              </div>
              <a
                href={oauthStatus.authorize_url}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
              >
                Connect LinkedIn <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {/* Method Tabs */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setTab("file");
                setError("");
              }}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                tab === "file"
                  ? "border-[#0A66C2] bg-[#EBF4FD] text-[#0A66C2]"
                  : "border-[#E0DFDC] bg-white text-[#5E6B77] hover:bg-slate-50"
              }`}
            >
              <FileArchive className="h-4 w-4 shrink-0" />
              <div>
                <div>PDF / Data Export</div>
                <div className="text-[10px] font-normal opacity-80">Recommended • All 8 sections</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("paste");
                setError("");
              }}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                tab === "paste"
                  ? "border-[#0A66C2] bg-[#EBF4FD] text-[#0A66C2]"
                  : "border-[#E0DFDC] bg-white text-[#5E6B77] hover:bg-slate-50"
              }`}
            >
              <ClipboardPaste className="h-4 w-4 shrink-0" />
              <div>
                <div>Copy &amp; Paste Profile</div>
                <div className="text-[10px] font-normal opacity-80">Instant • Ctrl+A, Ctrl+C</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("url");
                setError("");
              }}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                tab === "url"
                  ? "border-[#0A66C2] bg-[#EBF4FD] text-[#0A66C2]"
                  : "border-[#E0DFDC] bg-white text-[#5E6B77] hover:bg-slate-50"
              }`}
            >
              <Globe className="h-4 w-4 shrink-0" />
              <div>
                <div>LinkedIn Profile URL</div>
                <div className="text-[10px] font-normal opacity-80">Public metadata check</div>
              </div>
            </button>
          </div>

          {/* TAB 1: LinkedIn PDF / ZIP / CSV */}
          {tab === "file" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs text-[#5E6B77]">
                <p className="font-bold text-[#1D2226]">How to export all details from LinkedIn in 10 seconds:</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                  <li>
                    Go to your LinkedIn profile → click <strong>Resources</strong> (or <strong>More</strong>) → <strong>Save to PDF</strong>, then upload <code className="rounded bg-slate-200/70 px-1">Profile.pdf</code> below (also extracts embedded photos if present in a PDF resume!).
                  </li>
                  <li>
                    Or upload your LinkedIn Data Archive (<code className="rounded bg-slate-200/70 px-1">.zip</code> or <code className="rounded bg-slate-200/70 px-1">.csv</code> from <em>Settings &amp; Privacy → Get a copy of your data</em>).
                  </li>
                </ol>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#0A66C2]/40 bg-[#EBF4FD]/30 px-6 py-7 text-center transition hover:border-[#0A66C2] hover:bg-[#EBF4FD]/60">
                {busy ? (
                  <Loader2 className="h-8 w-8 animate-spin text-[#0A66C2]" />
                ) : (
                  <FileUp className="h-8 w-8 text-[#0A66C2]" />
                )}
                <span className="mt-2.5 text-sm font-bold text-[#1D2226]">
                  {busy ? "Extracting LinkedIn sections & photo..." : "Choose LinkedIn Profile.pdf, .zip, or .csv"}
                </span>
                <span className="mt-1 text-xs text-[#5E6B77]">
                  Extracts contact, photo (if embedded), summary, experience, education, skills, projects &amp; certifications
                </span>
                <input
                  type="file"
                  accept=".pdf,.zip,.csv"
                  onChange={handleFileChange}
                  disabled={busy}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* TAB 2: Copy & Paste LinkedIn Profile */}
          {tab === "paste" && (
            <form onSubmit={handlePasteParse} className="space-y-3">
              <p className="text-xs text-[#5E6B77]">
                Open your LinkedIn profile in another tab, press <strong>Ctrl+A</strong> then <strong>Ctrl+C</strong>, and paste below. To copy your LinkedIn photo too, right-click your photo → <strong>Copy image</strong> and press <strong>Ctrl+V</strong> anywhere in this dialog!
              </p>
              <textarea
                rows={6}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste your copied LinkedIn profile text here..."
                className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed text-[#1D2226] outline-none focus:border-[#0A66C2] focus:ring-2 focus:ring-[#0A66C2]/15"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-5 py-2 text-xs font-semibold text-white hover:bg-[#004182] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Extract All Sections
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: LinkedIn URL */}
          {tab === "url" && (
            <form onSubmit={handleUrlFetch} className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <strong>Note on LinkedIn Privacy:</strong> LinkedIn requires authentication for full profile sections and often returns a login wall to automated URL fetches. When blocked, use <strong>PDF / Data Export</strong> or <strong>Copy &amp; Paste</strong>, and copy/paste your LinkedIn photo below.
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={profileUrl}
                  onChange={(e) => setProfileUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/in/your-username"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-[#1D2226] outline-none focus:border-[#0A66C2]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0A66C2] px-5 py-2 text-xs font-semibold text-white hover:bg-[#004182] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
                  Fetch Public Profile
                </button>
              </div>
            </form>
          )}

          {/* Profile Photo Import Card (Always available: Paste Ctrl+V, Image URL, or Upload) */}
          <div className="rounded-xl border border-[#E0DFDC] bg-[#F8FAFC] p-3.5">
            <div className="flex flex-wrap items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#0A66C2]/30 bg-white">
                {activePhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={activePhoto} alt="Imported profile" className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-5 w-5 text-slate-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#1D2226]">
                  Profile Photo Import (Paste Image, Image URL, or File)
                </p>
                <p className="mt-0.5 text-[11px] text-[#5E6B77]">
                  Right-click your photo on LinkedIn → <strong>Copy image</strong> and press <strong>Ctrl+V</strong> here, paste its <strong>image address</strong>, or upload a file.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoFile(f);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={photoBusy}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0A66C2] bg-white px-3 py-1 text-[11px] font-semibold text-[#0A66C2] hover:bg-[#EBF4FD]"
                  >
                    <Camera className="h-3 w-3" /> Upload Photo
                  </button>
                  <div className="flex flex-1 min-w-[200px] items-center gap-1.5">
                    <input
                      type="url"
                      value={photoUrlInput}
                      onChange={(e) => setPhotoUrlInput(e.target.value)}
                      placeholder="Paste LinkedIn photo URL (media.licdn.com/...)"
                      className="flex-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] outline-none focus:border-[#0A66C2]"
                    />
                    <button
                      type="button"
                      onClick={handleFetchPhotoUrl}
                      disabled={photoBusy || !photoUrlInput.trim()}
                      className="rounded-full bg-[#1D2226] px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      {photoBusy ? "..." : "Fetch"}
                    </button>
                  </div>
                  {importedPhoto && (
                    <button
                      type="button"
                      onClick={() => setImportedPhoto("")}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" /> Clear
                    </button>
                  )}
                </div>
                {photoHint && <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">{photoHint}</p>}
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Extraction Preview */}
          {result && (
            <div
              className={`rounded-xl border p-4 ${
                result.status === "success"
                  ? "border-emerald-200 bg-emerald-50/50"
                  : result.status === "partial"
                  ? "border-blue-200 bg-[#EBF4FD]/60"
                  : "border-amber-200 bg-amber-50/70"
              }`}
            >
              <div className="flex items-start gap-2">
                {result.status === "success" || result.status === "partial" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#1D2226]">{result.message}</p>
                  {result.imported_fields.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {result.imported_fields.map((f) => (
                        <span
                          key={f}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1D2226]"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {result.status === "authwall_blocked" && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {result.content.personal_info.linkedin && (
                        <a
                          href={result.content.personal_info.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-[#1D2226] hover:bg-slate-50"
                        >
                          Open Profile on LinkedIn <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setTab("file")}
                        className="rounded-full bg-[#0A66C2] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#004182]"
                      >
                        Upload LinkedIn PDF / Export →
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab("paste")}
                        className="rounded-full border border-[#0A66C2] bg-white px-3 py-1 text-[11px] font-semibold text-[#0A66C2]"
                      >
                        Paste Profile Text →
                      </button>
                    </div>
                  )}

                  {result.content.personal_info.full_name && (
                    <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-[#5E6B77]">
                      {activePhoto && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activePhoto}
                          alt={result.content.personal_info.full_name}
                          className="h-9 w-9 rounded-full object-cover"
                        />
                      )}
                      <div>
                        <span className="font-bold text-[#1D2226]">
                          {result.content.personal_info.full_name}
                        </span>
                        {result.content.personal_info.target_title &&
                          ` • ${result.content.personal_info.target_title}`}
                        {result.content.personal_info.location &&
                          ` • ${result.content.personal_info.location}`}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
                    <div className="flex items-center gap-3 text-xs text-[#1D2226]">
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="radio"
                          checked={applyMode === "merge"}
                          onChange={() => setApplyMode("merge")}
                          className="text-[#0A66C2]"
                        />
                        Merge with current form
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="radio"
                          checked={applyMode === "replace"}
                          onChange={() => setApplyMode("replace")}
                          className="text-[#0A66C2]"
                        />
                        Replace all fields
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyToBuilder}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Apply to Resume Form
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Allow applying just a pasted/uploaded photo even before PDF/Text import */}
          {!result && importedPhoto && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleApplyToBuilder}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004182]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Apply Photo to Resume
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
