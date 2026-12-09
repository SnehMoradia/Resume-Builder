import { createEmptyResumeContent } from "@/lib/utils";
import { DEFAULT_SECTION_ORDER, PaperSize, ResumeContent, SectionKey } from "@/types";

export const LOCAL_RESUME_DRAFT_KEY = "linkedin_resume_builder_draft_v1";

export interface LocalResumeDraft {
  title: string;
  target_role: string;
  template_id: string;
  paper_size: PaperSize;
  ats_safe_mode: boolean;
  section_order: SectionKey[];
  content: ResumeContent;
  updated_at: string;
}

export function ensureDefaultSkillCategories(content: ResumeContent): ResumeContent {
  const existing = content.technical_skills || [];
  if (existing.length > 0) {
    return content;
  }
  return {
    ...content,
    technical_skills: [
      { id: "sk-tech", category_name: "Technical Skills", skills: [] },
      { id: "sk-lang", category_name: "Programming Languages", skills: [] },
      { id: "sk-soft", category_name: "Soft Skills", skills: [] },
    ],
  };
}

export function createDefaultLocalDraft(): LocalResumeDraft {
  return {
    title: "My Professional Resume",
    target_role: "",
    template_id: "modern-professional",
    paper_size: "A4",
    ats_safe_mode: false,
    section_order: [...DEFAULT_SECTION_ORDER],
    content: createEmptyResumeContent(),
    updated_at: new Date().toISOString(),
  };
}

export function loadLocalDraft(): LocalResumeDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOCAL_RESUME_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalResumeDraft>;
    if (!parsed || !parsed.content) return null;
    const base = createDefaultLocalDraft();
    return {
      title: parsed.title || base.title,
      target_role: parsed.target_role || "",
      template_id: parsed.template_id || base.template_id,
      paper_size: parsed.paper_size === "Letter" ? "Letter" : "A4",
      ats_safe_mode: Boolean(parsed.ats_safe_mode),
      section_order:
        Array.isArray(parsed.section_order) && parsed.section_order.length > 0
          ? parsed.section_order
          : base.section_order,
      content: ensureDefaultSkillCategories({
        ...base.content,
        ...parsed.content,
        personal_info: {
          ...base.content.personal_info,
          ...(parsed.content.personal_info || {}),
        },
        additional_info: {
          ...base.content.additional_info,
          ...(parsed.content.additional_info || {}),
        },
        design: {
          ...(base.content.design || {
            accent_color: "",
            font_family: "default",
            density: "standard",
            show_photo: true,
            photo_shape: "circle",
            hidden_sections: [],
          }),
          ...(parsed.content.design || {}),
        },
      }),
      updated_at: parsed.updated_at || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveLocalDraft(draft: LocalResumeDraft): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      LOCAL_RESUME_DRAFT_KEY,
      JSON.stringify({
        ...draft,
        updated_at: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearLocalDraft(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(LOCAL_RESUME_DRAFT_KEY);
  } catch {
    // Ignore
  }
}
