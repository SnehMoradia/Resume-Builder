import { ResumeContent, ResumeDesignConfig } from "@/types";

export const DEFAULT_RESUME_DESIGN: ResumeDesignConfig = {
  accent_color: "",
  font_family: "default",
  density: "standard",
  show_photo: true,
  photo_shape: "circle",
  hidden_sections: [],
};

export function uid(prefix = "id"): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyResumeContent(): ResumeContent {
  return {
    personal_info: {
      full_name: "",
      target_title: "",
      profile_photo: "",
      email: "",
      phone: "",
      location: "",
      linkedin: "",
      github: "",
      portfolio: "",
      website: "",
    },
    professional_summary: "",
    work_experience: [],
    education: [],
    technical_skills: [
      { id: "sk-tech", category_name: "Technical Skills", skills: [] },
      { id: "sk-lang", category_name: "Programming Languages", skills: [] },
      { id: "sk-soft", category_name: "Soft Skills", skills: [] },
    ],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    additional_info: {
      volunteer: "",
      publications: "",
      interests: "",
      awards_note: "",
      availability: "",
      custom_notes: "",
    },
    design: { ...DEFAULT_RESUME_DESIGN },
  };
}

export function scoreColor(score: number): string {
  if (score >= 78) return "#10B981";
  if (score >= 55) return "#F59E0B";
  return "#EF4444";
}

export function scoreBadgeClass(score: number): string {
  if (score >= 78) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 55) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export function formatRelativeDate(iso: string): string {
  try {
    const date = new Date(iso);
    const diffMs = Date.now() - date.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return "";
  }
}
