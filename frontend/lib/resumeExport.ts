import { ensureDefaultSkillCategories } from "@/lib/localDraft";
import { createEmptyResumeContent } from "@/lib/utils";
import { DEFAULT_SECTION_ORDER, PaperSize, ResumeContent, SectionKey } from "@/types";

export interface ResumeBackupPayload {
  title?: string;
  target_role?: string;
  template_id?: string;
  paper_size?: PaperSize;
  ats_safe_mode?: boolean;
  section_order?: SectionKey[];
  content: ResumeContent;
}

export function buildPlainTextResume(
  content: ResumeContent,
  sectionOrder: SectionKey[] = DEFAULT_SECTION_ORDER
): string {
  const hidden = new Set<SectionKey>(content.design?.hidden_sections || []);
  const lines: string[] = [];
  const p = content.personal_info;

  if (p.full_name) lines.push(p.full_name);
  if (p.target_title) lines.push(p.target_title);

  const contacts = [p.email, p.phone, p.location].filter(Boolean);
  if (contacts.length) lines.push(contacts.join(" | "));

  const links = [
    p.linkedin ? `LinkedIn: ${p.linkedin}` : "",
    p.github ? `GitHub: ${p.github}` : "",
    p.portfolio ? `Portfolio: ${p.portfolio}` : "",
    p.website ? `Website: ${p.website}` : "",
  ].filter(Boolean);
  if (links.length) lines.push(links.join(" | "));

  for (const key of sectionOrder) {
    if (key === "personal_info" || hidden.has(key)) continue;

    switch (key) {
      case "professional_summary":
        if (content.professional_summary?.trim()) {
          lines.push("", "PROFESSIONAL SUMMARY", content.professional_summary.trim());
        }
        break;
      case "work_experience": {
        const items = (content.work_experience || []).filter(
          (e) => e.job_title.trim() || e.company.trim() || e.bullets.some((b) => b.trim())
        );
        if (!items.length) break;
        lines.push("", "WORK EXPERIENCE");
        for (const exp of items) {
          const dates = `${exp.start_date} - ${exp.is_current ? "Present" : exp.end_date}`.replace(
            /^ - | - $/g,
            ""
          );
          lines.push(
            [
              `${exp.job_title || "Role"}${exp.company ? ` | ${exp.company}` : ""}`,
              exp.location,
              dates,
            ]
              .filter(Boolean)
              .join(" | ")
          );
          for (const b of exp.bullets || []) {
            if (b.trim()) lines.push(`- ${b.trim()}`);
          }
          if (exp.technologies?.length) {
            lines.push(`  Technologies: ${exp.technologies.join(", ")}`);
          }
        }
        break;
      }
      case "education": {
        const items = (content.education || []).filter(
          (e) => e.degree.trim() || e.institution.trim()
        );
        if (!items.length) break;
        lines.push("", "EDUCATION");
        for (const edu of items) {
          const dates = `${edu.start_date} - ${edu.end_date}`.replace(/^ - | - $/g, "");
          lines.push(
            [
              `${edu.degree}${edu.institution ? ` | ${edu.institution}` : ""}`,
              dates,
              edu.gpa ? `GPA: ${edu.gpa}` : "",
            ]
              .filter(Boolean)
              .join(" | ")
          );
        }
        break;
      }
      case "technical_skills": {
        const cats = (content.technical_skills || []).filter((c) => c.skills?.length > 0);
        if (!cats.length) break;
        lines.push("", "SKILLS");
        for (const cat of cats) {
          lines.push(`${cat.category_name}: ${cat.skills.join(", ")}`);
        }
        break;
      }
      case "projects": {
        const items = (content.projects || []).filter((pr) => pr.name.trim());
        if (!items.length) break;
        lines.push("", "PROJECTS");
        for (const proj of items) {
          lines.push([proj.name, proj.role, proj.url].filter(Boolean).join(" | "));
          if (proj.description?.trim()) lines.push(`  ${proj.description.trim()}`);
          for (const h of proj.highlights || []) {
            if (h.trim()) lines.push(`- ${h.trim()}`);
          }
          if (proj.technologies?.length) {
            lines.push(`  Technologies: ${proj.technologies.join(", ")}`);
          }
        }
        break;
      }
      case "certifications": {
        const items = (content.certifications || []).filter((c) => c.name.trim());
        if (!items.length) break;
        lines.push("", "CERTIFICATIONS");
        for (const cert of items) {
          lines.push(
            `- ${[cert.name, cert.issuer, cert.issue_date].filter(Boolean).join(" | ")}`
          );
        }
        break;
      }
      case "achievements": {
        const items = (content.achievements || []).filter((a) => a.title.trim());
        if (!items.length) break;
        lines.push("", "ACHIEVEMENTS & AWARDS");
        for (const ach of items) {
          lines.push(`- ${[ach.title, ach.issuer, ach.date].filter(Boolean).join(" | ")}`);
        }
        break;
      }
      case "languages": {
        const items = (content.languages || []).filter((l) => l.language.trim());
        if (!items.length) break;
        lines.push("", "LANGUAGES", items.map((l) => `${l.language} (${l.proficiency})`).join(", "));
        break;
      }
      case "additional_info": {
        const add = content.additional_info;
        const rows = [
          add?.volunteer ? `Volunteer: ${add.volunteer}` : "",
          add?.publications ? `Publications: ${add.publications}` : "",
          add?.interests ? `Interests: ${add.interests}` : "",
          add?.awards_note ? `Awards: ${add.awards_note}` : "",
          add?.availability ? `Availability: ${add.availability}` : "",
          add?.custom_notes || "",
        ].filter(Boolean);
        if (rows.length) lines.push("", "ADDITIONAL INFORMATION", ...rows);
        break;
      }
    }
  }

  return lines.join("\n").trim();
}

export function downloadJsonBackup(title: string, payload: ResumeBackupPayload) {
  const safeName = (title || "resume").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}-backup.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseJsonBackup(rawText: string): ResumeBackupPayload {
  const parsed = JSON.parse(rawText) as Partial<ResumeBackupPayload>;
  if (!parsed || typeof parsed !== "object" || !parsed.content) {
    throw new Error("Invalid resume JSON backup file (missing 'content').");
  }
  const base = createEmptyResumeContent();
  const mergedContent = ensureDefaultSkillCategories({
    ...base,
    ...parsed.content,
    personal_info: {
      ...base.personal_info,
      ...(parsed.content.personal_info || {}),
    },
    additional_info: {
      ...base.additional_info,
      ...(parsed.content.additional_info || {}),
    },
    design: {
      ...base.design!,
      ...(parsed.content.design || {}),
    },
  });

  return {
    title: parsed.title,
    target_role: parsed.target_role,
    template_id: parsed.template_id,
    paper_size: parsed.paper_size === "Letter" ? "Letter" : "A4",
    ats_safe_mode: typeof parsed.ats_safe_mode === "boolean" ? parsed.ats_safe_mode : undefined,
    section_order: Array.isArray(parsed.section_order) ? parsed.section_order : undefined,
    content: mergedContent,
  };
}

export function appendSkillToContent(content: ResumeContent, skill: string): ResumeContent {
  const trimmed = skill.trim();
  if (!trimmed) return content;
  const alreadyPresent = (content.technical_skills || []).some((cat) =>
    cat.skills.some((s) => s.trim().toLowerCase() === trimmed.toLowerCase())
  );
  if (alreadyPresent) return content;

  const withCategories = ensureDefaultSkillCategories(content);
  const categories = [...withCategories.technical_skills];
  const targetIdx = categories.findIndex((c) =>
    c.category_name.toLowerCase().includes("technical")
  );
  const idx = targetIdx >= 0 ? targetIdx : 0;
  categories[idx] = {
    ...categories[idx],
    skills: [...categories[idx].skills, trimmed],
  };

  return {
    ...withCategories,
    technical_skills: categories,
  };
}
