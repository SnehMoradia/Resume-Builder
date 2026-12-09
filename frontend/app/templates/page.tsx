"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { ResumeSheet } from "@/components/ResumeSheet";
import { SAMPLE_PREVIEW_RESUME } from "@/components/SampleResumeData";
import { useAuth } from "@/hooks/useAuth";
import { createDefaultLocalDraft, loadLocalDraft, saveLocalDraft } from "@/lib/localDraft";
import { api } from "@/services/api";
import { PaperSize, TemplateMeta } from "@/types";

export default function TemplatesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [filterAts, setFilterAts] = useState(false);
  const [selected, setSelected] = useState<TemplateMeta | null>(null);
  const [paperSize, setPaperSize] = useState<PaperSize>("A4");
  const [atsStrictPreview, setAtsStrictPreview] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api
      .getTemplates()
      .then((list) => {
        setTemplates(list);
        if (list.length) setSelected(list[0]);
      })
      .catch(() => {});
  }, []);

  const visibleTemplates = filterAts ? templates.filter((t) => t.ats_friendly) : templates;

  const handleUseTemplate = async (tpl: TemplateMeta) => {
    setCreating(true);
    try {
      if (!user) {
        const existing = loadLocalDraft() || createDefaultLocalDraft();
        saveLocalDraft({
          ...existing,
          template_id: tpl.id,
          paper_size: paperSize,
          ats_safe_mode: atsStrictPreview,
        });
        router.push("/");
        return;
      }

      const created = await api.createResume({
        title: `${tpl.name} Resume`,
        template_id: tpl.id,
        paper_size: paperSize,
        ats_safe_mode: atsStrictPreview,
        content: SAMPLE_PREVIEW_RESUME,
      });
      router.push(`/builder/${created.id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E0DFDC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)] md:flex-row md:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF4FD] px-3 py-1 text-xs font-semibold text-[#0A66C2]">
            <Layers className="h-3.5 w-3.5" /> 8 Recruiter-Tested Templates
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#1D2226] sm:text-3xl">
            Professional Resume Templates
          </h1>
          <p className="mt-1 text-sm text-[#5E6B77]">
            Preview any template live, switch between A4 and US Letter, and apply it directly to your resume.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setFilterAts((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              filterAts
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-slate-300 bg-white text-[#5E6B77] hover:bg-slate-50"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {filterAts ? "Showing Single-Column ATS Only" : "Filter: Single-Column ATS"}
          </button>
          <div className="flex overflow-hidden rounded-full border border-slate-300 bg-white text-xs font-semibold">
            {(["A4", "Letter"] as PaperSize[]).map((sz) => (
              <button
                key={sz}
                onClick={() => setPaperSize(sz)}
                className={`px-3.5 py-2 transition ${
                  paperSize === sz ? "bg-[#0A66C2] text-white" : "text-[#5E6B77] hover:bg-slate-50"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Template Selector List */}
        <div className="space-y-3 lg:col-span-5">
          {visibleTemplates.map((tpl) => {
            const isSelected = selected?.id === tpl.id;
            return (
              <div
                key={tpl.id}
                onClick={() => setSelected(tpl)}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  isSelected
                    ? "border-[#0A66C2] bg-[#EBF4FD]/40 ring-2 ring-[#0A66C2]/15"
                    : "border-[#E0DFDC] bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: tpl.accent_color }}
                      />
                      <h3 className="font-bold text-[#1D2226]">{tpl.name}</h3>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#5E6B77]">{tpl.description}</p>
                  </div>
                  {tpl.ats_friendly ? (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      ATS Single-Col
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[#EBF4FD] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A66C2]">
                      Two-Column
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {tpl.recommended_for.slice(0, 3).map((role) => (
                      <span
                        key={role}
                        className="rounded-full bg-[#F4F2EE] px-2.5 py-0.5 text-[10px] font-medium text-[#5E6B77]"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUseTemplate(tpl);
                    }}
                    disabled={creating}
                    className="inline-flex items-center gap-1 rounded-full bg-[#0A66C2] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Use Template
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Template Preview */}
        <div className="lg:col-span-7">
          {selected && (
            <div className="sticky top-20 rounded-xl border border-[#E0DFDC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-[#0A66C2]" />
                  <span className="text-sm font-bold text-[#1D2226]">
                    Live Preview: {selected.name} ({paperSize})
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#1D2226]">
                    <input
                      type="checkbox"
                      checked={atsStrictPreview}
                      onChange={(e) => setAtsStrictPreview(e.target.checked)}
                      className="rounded border-slate-300 text-[#0A66C2]"
                    />
                    ATS-Strict Mode
                  </label>
                  <button
                    onClick={() => handleUseTemplate(selected)}
                    disabled={creating}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0A66C2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004182]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {creating ? "Applying..." : "Use This Template"}
                  </button>
                </div>
              </div>

              <div className="max-h-[780px] overflow-y-auto rounded-lg border border-slate-200 bg-[#EAE6DF]/60 p-4">
                <ResumeSheet
                  content={SAMPLE_PREVIEW_RESUME}
                  templateId={selected.id}
                  paperSize={paperSize}
                  atsSafeMode={atsStrictPreview}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
