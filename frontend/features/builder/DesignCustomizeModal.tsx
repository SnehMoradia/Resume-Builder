"use client";

import React from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Palette,
  RotateCcw,
  Sliders,
  X,
} from "lucide-react";
import { DEFAULT_RESUME_DESIGN } from "@/lib/utils";
import {
  DEFAULT_SECTION_ORDER,
  DesignDensity,
  DesignFontFamily,
  DesignPhotoShape,
  ResumeDesignConfig,
  SectionKey,
} from "@/types";

const ACCENT_SWATCHES: Array<{ label: string; value: string }> = [
  { label: "Template Default", value: "" },
  { label: "LinkedIn Blue", value: "#0A66C2" },
  { label: "Deep Navy", value: "#1E3A8A" },
  { label: "Emerald", value: "#047857" },
  { label: "Executive Slate", value: "#1E293B" },
  { label: "Indigo", value: "#4338CA" },
  { label: "Burgundy", value: "#9F1239" },
];

const SECTION_NAMES: Record<SectionKey, string> = {
  personal_info: "Personal Information (Header)",
  professional_summary: "Professional Summary",
  work_experience: "Work Experience",
  education: "Education",
  technical_skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  achievements: "Achievements & Awards",
  languages: "Languages",
  additional_info: "Additional Information",
};

interface DesignCustomizeModalProps {
  open: boolean;
  design?: ResumeDesignConfig;
  sectionOrder: SectionKey[];
  atsSafeMode: boolean;
  hasProfilePhoto: boolean;
  onChangeDesign: (updated: ResumeDesignConfig) => void;
  onChangeSectionOrder: (order: SectionKey[]) => void;
  onClose: () => void;
}

export function DesignCustomizeModal({
  open,
  design,
  sectionOrder,
  atsSafeMode,
  hasProfilePhoto,
  onChangeDesign,
  onChangeSectionOrder,
  onClose,
}: DesignCustomizeModalProps) {
  if (!open) return null;

  const current: ResumeDesignConfig = {
    ...DEFAULT_RESUME_DESIGN,
    ...(design || {}),
    hidden_sections: design?.hidden_sections || [],
  };

  const hiddenSet = new Set<SectionKey>(current.hidden_sections);
  const bodySections = (sectionOrder.length ? sectionOrder : DEFAULT_SECTION_ORDER).filter(
    (s) => s !== "personal_info"
  );

  const toggleSectionVisibility = (key: SectionKey) => {
    const next = new Set(hiddenSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChangeDesign({ ...current, hidden_sections: Array.from(next) });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= bodySections.length) return;
    const nextBody = [...bodySections];
    const [moved] = nextBody.splice(index, 1);
    nextBody.splice(targetIdx, 0, moved);
    onChangeSectionOrder(["personal_info", ...nextBody]);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col bg-[#F4F2EE] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E0DFDC] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A66C2] text-white">
              <Palette className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#1D2226]">Design & Layout Studio</h2>
              <p className="text-xs text-[#666666]">
                Customize colors, typography, spacing, and section order
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close design customizer"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {atsSafeMode && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <strong>ATS Mode is ON:</strong> Colors, custom fonts, photos, and tight margins are
              overridden in ATS-Safe preview/export. Turn ATS Mode OFF in the top bar to see visual
              styling live.
            </div>
          )}

          {/* Accent Color */}
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D2226]">
                Accent Color
              </h3>
              <button
                type="button"
                onClick={() => onChangeDesign({ ...DEFAULT_RESUME_DESIGN })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A66C2] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Design
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {ACCENT_SWATCHES.map((swatch) => {
                const isSelected = current.accent_color.toUpperCase() === swatch.value.toUpperCase();
                return (
                  <button
                    key={swatch.label}
                    type="button"
                    title={swatch.label}
                    onClick={() => onChangeDesign({ ...current, accent_color: swatch.value })}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      isSelected
                        ? "border-[#0A66C2] bg-[#EDF3F8] text-[#0A66C2] ring-1 ring-[#0A66C2]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {swatch.value ? (
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: swatch.value }}
                      />
                    ) : (
                      <Sliders className="h-3 w-3 text-slate-500" />
                    )}
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2.5">
              <label className="text-xs font-medium text-[#555555]">Custom Hex:</label>
              <input
                type="color"
                value={current.accent_color || "#0A66C2"}
                onChange={(e) =>
                  onChangeDesign({ ...current, accent_color: e.target.value.toUpperCase() })
                }
                className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
              />
              <input
                type="text"
                maxLength={7}
                value={current.accent_color}
                onChange={(e) => onChangeDesign({ ...current, accent_color: e.target.value })}
                placeholder="#0A66C2"
                className="w-28 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-[#1D2226] focus:border-[#0A66C2] focus:outline-none"
              />
            </div>
          </div>

          {/* Font Family & Density */}
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D2226]">
                Typography
              </h3>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "default", label: "Template Default" },
                    { id: "sans", label: "Modern Sans" },
                    { id: "serif", label: "Editorial Serif" },
                  ] as Array<{ id: DesignFontFamily; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDesign({ ...current, font_family: opt.id })}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                      current.font_family === opt.id
                        ? "border-[#0A66C2] bg-[#EDF3F8] text-[#0A66C2]"
                        : "border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D2226]">
                Page Density & Spacing
              </h3>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "compact", label: "Compact", hint: "Fits 1 page" },
                    { id: "standard", label: "Standard", hint: "Balanced" },
                    { id: "relaxed", label: "Relaxed", hint: "Airy margins" },
                  ] as Array<{ id: DesignDensity; label: string; hint: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDesign({ ...current, density: opt.id })}
                    className={`rounded-lg border px-2.5 py-2 text-left transition ${
                      current.density === opt.id
                        ? "border-[#0A66C2] bg-[#EDF3F8] text-[#0A66C2]"
                        : "border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] opacity-75">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D2226]">
                Profile Photo Display
              </h3>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1D2226]">
                  <input
                    type="checkbox"
                    checked={current.show_photo}
                    onChange={(e) => onChangeDesign({ ...current, show_photo: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-[#0A66C2]"
                  />
                  Show photo on resume {!hasProfilePhoto ? "(upload one in Step 1)" : ""}
                </label>

                <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
                  {(["circle", "rounded"] as DesignPhotoShape[]).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => onChangeDesign({ ...current, photo_shape: shape })}
                      className={`rounded-md px-2.5 py-1 font-medium capitalize ${
                        current.photo_shape === shape
                          ? "bg-[#0A66C2] text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {shape}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Section Order & Visibility */}
          <div className="rounded-xl border border-[#E0DFDC] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D2226]">
                  Section Order & Visibility
                </h3>
                <p className="text-[11px] text-[#666666]">
                  Reorder resume sections or hide sections from preview & export
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSectionOrder([...DEFAULT_SECTION_ORDER])}
                className="text-xs font-semibold text-[#0A66C2] hover:underline"
              >
                Reset Order
              </button>
            </div>

            <div className="mt-3 space-y-1.5">
              {bodySections.map((key, idx) => {
                const isHidden = hiddenSet.has(key);
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                      isHidden
                        ? "border-slate-200 bg-slate-50 text-slate-400"
                        : "border-slate-200 bg-white text-[#1D2226]"
                    }`}
                  >
                    <span className={`font-medium ${isHidden ? "line-through" : ""}`}>
                      {SECTION_NAMES[key] || key}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        title="Move section up"
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === bodySections.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        title="Move section down"
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSectionVisibility(key)}
                        title={isHidden ? "Show section" : "Hide section"}
                        className={`rounded p-1 ${
                          isHidden
                            ? "text-amber-600 hover:bg-amber-50"
                            : "text-[#0A66C2] hover:bg-blue-50"
                        }`}
                      >
                        {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
