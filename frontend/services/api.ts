import {
  AISuggestionResult,
  ATSReport,
  ATSReportListItem,
  DashboardData,
  LinkedInImportResult,
  LinkedInOAuthStatus,
  OllamaStatus,
  PaperSize,
  Resume,
  ResumeContent,
  ResumeListItem,
  ResumeVersion,
  TemplateMeta,
  TokenResponse,
  User,
} from "@/types";

const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000/api/v1";
const API_BASE = RAW_API_URL.endsWith("/api/v1") ? RAW_API_URL : `${RAW_API_URL}/api/v1`;

const TOKEN_KEY = "resumepulse_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  isFormData = false
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const detail =
      (data && typeof data.detail === "string" && data.detail) ||
      `Request failed with status ${res.status}`;
    throw new ApiError(detail, res.status);
  }

  return data as T;
}

async function downloadBinary(
  path: string,
  fallbackFilename: string,
  init: RequestInit = {}
): Promise<void> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    throw new ApiError(`Download failed (${res.status})`, res.status);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  // Auth & Profile
  register: (payload: { email: string; full_name: string; password: string }) =>
    request<TokenResponse>("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<TokenResponse>("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  demoLogin: () => request<TokenResponse>("/auth/demo", { method: "POST" }),
  me: () => request<User>("/auth/me"),
  updateProfile: (payload: Partial<User>) =>
    request<User>("/auth/me", { method: "PATCH", body: JSON.stringify(payload) }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Dashboard
  getDashboard: () => request<DashboardData>("/dashboard"),

  // Templates
  getTemplates: () => request<TemplateMeta[]>("/templates"),

  // Resumes
  listResumes: () => request<ResumeListItem[]>("/resumes"),
  createResume: (payload: {
    title: string;
    target_role?: string;
    template_id?: string;
    paper_size?: PaperSize;
    ats_safe_mode?: boolean;
    section_order?: string[];
    content?: ResumeContent;
  }) => request<Resume>("/resumes", { method: "POST", body: JSON.stringify(payload) }),
  getResume: (id: string) => request<Resume>(`/resumes/${id}`),
  updateResume: (id: string, payload: Partial<Resume>) =>
    request<Resume>(`/resumes/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteResume: (id: string) => request<void>(`/resumes/${id}`, { method: "DELETE" }),
  duplicateResume: (id: string) =>
    request<Resume>(`/resumes/${id}/duplicate`, { method: "POST" }),
  importResume: (file: File, title?: string, templateId = "modern-professional") => {
    const fd = new FormData();
    fd.append("file", file);
    if (title) fd.append("title", title);
    fd.append("template_id", templateId);
    return request<Resume>("/resumes/import", { method: "POST", body: fd }, true);
  },

  // Versions
  listVersions: (resumeId: string) =>
    request<ResumeVersion[]>(`/resumes/${resumeId}/versions`),
  createVersion: (resumeId: string, label: string) =>
    request<ResumeVersion>(`/resumes/${resumeId}/versions`, {
      method: "POST",
      body: JSON.stringify({ label }),
    }),
  restoreVersion: (resumeId: string, versionId: string) =>
    request<Resume>(`/resumes/${resumeId}/versions/${versionId}/restore`, {
      method: "POST",
    }),

  // Exports
  downloadPdf: (resumeId: string, atsSafe: boolean, paperSize: PaperSize, title: string) =>
    downloadBinary(
      `/resumes/${resumeId}/export/pdf?ats_safe=${atsSafe}&paper_size=${paperSize}`,
      `${title || "resume"}.pdf`
    ),
  downloadDocx: (resumeId: string, atsSafe: boolean, paperSize: PaperSize, title: string) =>
    downloadBinary(
      `/resumes/${resumeId}/export/docx?ats_safe=${atsSafe}&paper_size=${paperSize}`,
      `${title || "resume"}.docx`
    ),
  exportStatelessPdf: (payload: {
    title: string;
    template_id: string;
    paper_size: PaperSize;
    ats_safe_mode: boolean;
    section_order: string[];
    content: ResumeContent;
  }) =>
    downloadBinary(`/resumes/export/pdf`, `${payload.content.personal_info.full_name || payload.title || "resume"}.pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  exportStatelessDocx: (payload: {
    title: string;
    template_id: string;
    paper_size: PaperSize;
    ats_safe_mode: boolean;
    section_order: string[];
    content: ResumeContent;
  }) =>
    downloadBinary(`/resumes/export/docx`, `${payload.content.personal_info.full_name || payload.title || "resume"}.docx`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // ATS Analyzer & Reports
  getSampleJds: () => request<Array<{ title: string; description: string }>>("/ats/samples"),
  analyzeResume: (payload: {
    resume_id?: string;
    resume_text?: string;
    target_job_title: string;
    job_description: string;
  }) => request<ATSReport>("/ats/analyze", { method: "POST", body: JSON.stringify(payload) }),
  analyzeUpload: (file: File, targetJobTitle: string, jobDescription: string) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("target_job_title", targetJobTitle);
    fd.append("job_description", jobDescription);
    return request<ATSReport>("/ats/analyze-upload", { method: "POST", body: fd }, true);
  },
  listReports: () => request<ATSReportListItem[]>("/ats/reports"),
  getReport: (id: string) => request<ATSReport>(`/ats/reports/${id}`),
  deleteReport: (id: string) => request<void>(`/ats/reports/${id}`, { method: "DELETE" }),

  // AI Assistant
  getOllamaStatus: () => request<OllamaStatus>("/ai/status"),
  generateSummary: (payload: {
    content: ResumeContent;
    target_role?: string;
    job_description?: string;
    tone?: string;
  }) => request<AISuggestionResult>("/ai/summary", { method: "POST", body: JSON.stringify(payload) }),
  rewriteBullet: (payload: {
    bullet: string;
    role_title?: string;
    company?: string;
    technologies?: string[];
    job_description?: string;
    mode?: string;
  }) =>
    request<AISuggestionResult>("/ai/rewrite-bullet", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  checkGrammar: (payload: { text: string; context?: string }) =>
    request<AISuggestionResult>("/ai/grammar", { method: "POST", body: JSON.stringify(payload) }),
  recommendSkills: (payload: {
    content: ResumeContent;
    target_role?: string;
    job_description?: string;
  }) =>
    request<AISuggestionResult>("/ai/recommend-skills", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  optimizeForJd: (payload: {
    content: ResumeContent;
    target_role?: string;
    job_description: string;
  }) =>
    request<AISuggestionResult>("/ai/optimize-jd", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // LinkedIn Import
  importLinkedInUrl: async (profile_url: string) => {
    try {
      return await request<LinkedInImportResult>("/linkedin/import-url", {
        method: "POST",
        body: JSON.stringify({ profile_url }),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        throw err;
      }
      // Fallback to Next.js Route Handler if backend is restarting or missing the route
      const res = await fetch("/api/linkedin/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_url }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new ApiError(
          (data && typeof data.detail === "string" && data.detail) || "Failed to fetch LinkedIn URL.",
          res.status
        );
      }
      return data as LinkedInImportResult;
    }
  },
  importLinkedInFile: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<LinkedInImportResult>("/linkedin/import-file", { method: "POST", body: fd }, true);
  },
  importLinkedInPaste: (raw_text: string) =>
    request<LinkedInImportResult>("/linkedin/import-text", {
      method: "POST",
      body: JSON.stringify({ raw_text }),
    }),
  getLinkedInOAuthStatus: () => request<LinkedInOAuthStatus>("/linkedin/oauth/status"),
  exchangeLinkedInOAuth: (code: string, redirect_uri?: string) =>
    request<LinkedInImportResult>("/linkedin/oauth/exchange", {
      method: "POST",
      body: JSON.stringify({ code, redirect_uri }),
    }),
  importLinkedInPhotoUrl: async (image_url: string) => {
    try {
      return await request<{ profile_photo: string; message: string }>("/linkedin/import-photo-url", {
        method: "POST",
        body: JSON.stringify({ image_url }),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        throw err;
      }
      const res = await fetch("/api/linkedin/import-photo-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_url }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new ApiError(
          (data && typeof data.detail === "string" && data.detail) || "Could not import photo.",
          res.status
        );
      }
      return data as { profile_photo: string; message: string };
    }
  },
};
