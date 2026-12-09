import { ResumeContent } from "@/types";

export type CoreFormSectionId =
  | "personal_info"
  | "professional_summary"
  | "work_experience"
  | "education"
  | "skills"
  | "projects"
  | "certifications"
  | "social_links";

export interface SectionValidationMeta {
  id: CoreFormSectionId;
  label: string;
  shortLabel: string;
  complete: boolean;
  errorCount: number;
}

export interface ResumeValidationResult {
  fieldErrors: Record<string, string>;
  sectionMeta: Record<CoreFormSectionId, SectionValidationMeta>;
  totalErrors: number;
  completionScore: number;
  completionLabel: string;
  isDownloadReady: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+\d][\d\s().-]{6,20}$/;

export function isValidWebUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (/\s/.test(val)) return false;
  const candidate = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(candidate);
    return Boolean(parsed.hostname && parsed.hostname.includes("."));
  } catch {
    return false;
  }
}

export function normalizeDisplayUrl(raw: string): string {
  const val = raw.trim();
  if (!val) return "";
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
}

export function isValidGpa(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  // Accepts "3.85", "3.85/4.0", "8.9 / 10", "92%", "First Class" etc. as long as reasonable length and not junk symbols
  return /^[A-Za-z0-9.\s/%+-]{1,24}$/.test(val);
}

export function validateResumeContent(content: ResumeContent): ResumeValidationResult {
  const fieldErrors: Record<string, string> = {};
  const p = content.personal_info;

  // 1. Personal Information
  if (!p.full_name.trim()) {
    fieldErrors["personal_info.full_name"] = "Full name is required.";
  } else if (p.full_name.trim().length < 2) {
    fieldErrors["personal_info.full_name"] = "Please enter at least 2 characters.";
  }

  if (!p.email.trim()) {
    fieldErrors["personal_info.email"] = "Email address is required.";
  } else if (!EMAIL_REGEX.test(p.email.trim())) {
    fieldErrors["personal_info.email"] = "Enter a valid email address (e.g. name@example.com).";
  }

  if (p.phone.trim() && !PHONE_REGEX.test(p.phone.trim())) {
    fieldErrors["personal_info.phone"] = "Enter a valid phone number (7–20 digits).";
  }

  // 2. Professional Summary
  const summaryLen = content.professional_summary.trim().length;
  if (summaryLen > 0 && summaryLen < 25) {
    fieldErrors["professional_summary"] =
      "Add a bit more detail (at least 25 characters) for a stronger summary.";
  } else if (summaryLen > 1500) {
    fieldErrors["professional_summary"] = "Keep your summary concise (under 1,500 characters).";
  }

  // 3. Experience
  for (const exp of content.work_experience) {
    const hasAny =
      exp.job_title.trim() ||
      exp.company.trim() ||
      exp.start_date.trim() ||
      exp.end_date.trim() ||
      exp.bullets.some((b) => b.trim());
    if (hasAny) {
      if (!exp.job_title.trim()) {
        fieldErrors[`work_experience.${exp.id}.job_title`] = "Job title is required.";
      }
      if (!exp.company.trim()) {
        fieldErrors[`work_experience.${exp.id}.company`] = "Company name is required.";
      }
      if (!exp.start_date.trim()) {
        fieldErrors[`work_experience.${exp.id}.start_date`] = "Start date is required.";
      }
    }
  }

  // 4. Education
  for (const edu of content.education) {
    const hasAny =
      edu.degree.trim() ||
      edu.institution.trim() ||
      edu.end_date.trim() ||
      edu.gpa.trim();
    if (hasAny) {
      if (!edu.degree.trim()) {
        fieldErrors[`education.${edu.id}.degree`] = "Degree name is required.";
      }
      if (!edu.institution.trim()) {
        fieldErrors[`education.${edu.id}.institution`] = "University / institution is required.";
      }
      if (edu.gpa.trim() && !isValidGpa(edu.gpa)) {
        fieldErrors[`education.${edu.id}.gpa`] = "Enter a valid CGPA / GPA (e.g. 3.85/4.0 or 8.9/10).";
      }
    }
  }

  // 6. Projects
  for (const proj of content.projects) {
    const hasAny =
      proj.name.trim() ||
      proj.description.trim() ||
      proj.url.trim() ||
      proj.technologies.length > 0;
    if (hasAny) {
      if (!proj.name.trim()) {
        fieldErrors[`projects.${proj.id}.name`] = "Project name is required.";
      }
      if (proj.url.trim() && !isValidWebUrl(proj.url)) {
        fieldErrors[`projects.${proj.id}.url`] = "Enter a valid project link (e.g. https://github.com/...).";
      }
    }
  }

  // 7. Certifications
  for (const cert of content.certifications) {
    const hasAny = cert.name.trim() || cert.issuer.trim() || cert.issue_date.trim();
    if (hasAny && !cert.name.trim()) {
      fieldErrors[`certifications.${cert.id}.name`] = "Certificate name is required.";
    }
    if (cert.credential_url?.trim() && !isValidWebUrl(cert.credential_url)) {
      fieldErrors[`certifications.${cert.id}.credential_url`] = "Enter a valid credential URL.";
    }
  }

  // 8. Social Links
  const socialFields: Array<["linkedin" | "github" | "portfolio" | "website", string]> = [
    ["linkedin", "LinkedIn URL"],
    ["github", "GitHub URL"],
    ["portfolio", "Portfolio URL"],
    ["website", "Personal Website URL"],
  ];
  for (const [key, label] of socialFields) {
    const value = p[key] || "";
    if (value.trim() && !isValidWebUrl(value)) {
      fieldErrors[`personal_info.${key}`] = `Enter a valid ${label} (e.g. https://example.com).`;
    }
  }

  const countErrorsForPrefix = (prefixes: string[]) =>
    Object.keys(fieldErrors).filter((k) => prefixes.some((pre) => k.startsWith(pre))).length;

  const personalErrors = Object.keys(fieldErrors).filter((k) =>
    ["personal_info.full_name", "personal_info.email", "personal_info.phone"].includes(k)
  ).length;
  const summaryErrors = countErrorsForPrefix(["professional_summary"]);
  const expErrors = countErrorsForPrefix(["work_experience."]);
  const eduErrors = countErrorsForPrefix(["education."]);
  const projErrors = countErrorsForPrefix(["projects."]);
  const certErrors = countErrorsForPrefix(["certifications."]);
  const socialErrors = Object.keys(fieldErrors).filter((k) =>
    [
      "personal_info.linkedin",
      "personal_info.github",
      "personal_info.portfolio",
      "personal_info.website",
    ].includes(k)
  ).length;

  const totalSkillsCount = content.technical_skills.reduce((acc, c) => acc + c.skills.length, 0);
  const validExpCount = content.work_experience.filter(
    (e) => e.job_title.trim() && e.company.trim()
  ).length;
  const validEduCount = content.education.filter(
    (e) => e.degree.trim() && e.institution.trim()
  ).length;
  const validProjCount = content.projects.filter((pr) => pr.name.trim()).length;
  const validCertCount = content.certifications.filter((c) => c.name.trim()).length;
  const hasSocial = Boolean(
    p.linkedin.trim() || p.github.trim() || p.portfolio.trim() || p.website.trim()
  );

  const sectionMeta: Record<CoreFormSectionId, SectionValidationMeta> = {
    personal_info: {
      id: "personal_info",
      label: "Personal Information",
      shortLabel: "Personal",
      complete: Boolean(p.full_name.trim() && p.email.trim() && personalErrors === 0),
      errorCount: personalErrors,
    },
    professional_summary: {
      id: "professional_summary",
      label: "Professional Summary",
      shortLabel: "Summary",
      complete: summaryLen >= 25 && summaryErrors === 0,
      errorCount: summaryErrors,
    },
    work_experience: {
      id: "work_experience",
      label: "Experience",
      shortLabel: "Experience",
      complete: validExpCount > 0 && expErrors === 0,
      errorCount: expErrors,
    },
    education: {
      id: "education",
      label: "Education",
      shortLabel: "Education",
      complete: validEduCount > 0 && eduErrors === 0,
      errorCount: eduErrors,
    },
    skills: {
      id: "skills",
      label: "Skills",
      shortLabel: "Skills",
      complete: totalSkillsCount >= 3,
      errorCount: 0,
    },
    projects: {
      id: "projects",
      label: "Projects",
      shortLabel: "Projects",
      complete: validProjCount > 0 && projErrors === 0,
      errorCount: projErrors,
    },
    certifications: {
      id: "certifications",
      label: "Certifications",
      shortLabel: "Certs",
      complete: validCertCount > 0 && certErrors === 0,
      errorCount: certErrors,
    },
    social_links: {
      id: "social_links",
      label: "Social Links",
      shortLabel: "Links",
      complete: hasSocial && socialErrors === 0,
      errorCount: socialErrors,
    },
  };

  // Weighted LinkedIn-style Profile Strength Score
  let score = 0;
  if (sectionMeta.personal_info.complete) score += 20;
  if (p.phone.trim() && p.location.trim()) score += 5;
  if (sectionMeta.professional_summary.complete) score += 15;
  if (sectionMeta.work_experience.complete) score += 20;
  if (sectionMeta.education.complete) score += 15;
  if (sectionMeta.skills.complete) score += 10;
  if (sectionMeta.projects.complete) score += 5;
  if (sectionMeta.certifications.complete) score += 5;
  if (sectionMeta.social_links.complete) score += 5;

  const completionLabel =
    score >= 85
      ? "All-Star Profile"
      : score >= 60
      ? "Strong Resume"
      : score >= 35
      ? "Intermediate"
      : "Getting Started";

  const totalErrors = Object.keys(fieldErrors).length;
  const isDownloadReady = Boolean(p.full_name.trim() && p.email.trim() && totalErrors === 0);

  return {
    fieldErrors,
    sectionMeta,
    totalErrors,
    completionScore: Math.min(100, score),
    completionLabel,
    isDownloadReady,
  };
}

export async function processProfilePhoto(file: File): Promise<string> {
  const validTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!validTypes.includes(file.type)) {
    throw new Error("Please upload a JPG, PNG, or WebP image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Profile photo must be smaller than 5 MB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Browser canvas unavailable."));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}
