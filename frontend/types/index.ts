export type PaperSize = "A4" | "Letter";

export type SectionKey =
  | "personal_info"
  | "professional_summary"
  | "work_experience"
  | "education"
  | "technical_skills"
  | "projects"
  | "certifications"
  | "achievements"
  | "languages"
  | "additional_info";

export const DEFAULT_SECTION_ORDER: SectionKey[] = [
  "personal_info",
  "professional_summary",
  "work_experience",
  "education",
  "technical_skills",
  "projects",
  "certifications",
  "achievements",
  "languages",
  "additional_info",
];

export const SECTION_LABELS: Record<SectionKey, string> = {
  personal_info: "Personal Information",
  professional_summary: "Professional Summary",
  work_experience: "Work Experience",
  education: "Education",
  technical_skills: "Technical Skills",
  projects: "Projects",
  certifications: "Certifications",
  achievements: "Achievements",
  languages: "Languages",
  additional_info: "Additional Information",
};

export interface User {
  id: string;
  email: string;
  full_name: string;
  headline: string;
  target_role: string;
  default_template: string;
  default_paper_size: PaperSize;
  preferred_ollama_model: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface PersonalInfo {
  full_name: string;
  target_title: string;
  profile_photo?: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
  website: string;
}

export interface WorkExperienceItem {
  id: string;
  job_title: string;
  company: string;
  location: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  bullets: string[];
  technologies: string[];
}

export interface EducationItem {
  id: string;
  degree: string;
  institution: string;
  location: string;
  start_date: string;
  end_date: string;
  gpa: string;
  honors: string;
  coursework: string;
}

export interface SkillCategory {
  id: string;
  category_name: string;
  skills: string[];
}

export interface ProjectItem {
  id: string;
  name: string;
  role: string;
  url: string;
  start_date: string;
  end_date: string;
  description: string;
  highlights: string[];
  technologies: string[];
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  issue_date: string;
  expiry_date: string;
  credential_id: string;
  credential_url: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  issuer: string;
  date: string;
  description: string;
}

export interface LanguageItem {
  id: string;
  language: string;
  proficiency: string;
}

export interface AdditionalInfo {
  volunteer: string;
  publications: string;
  interests: string;
  awards_note: string;
  availability: string;
  custom_notes: string;
}

export type DesignFontFamily = "default" | "sans" | "serif";
export type DesignDensity = "compact" | "standard" | "relaxed";
export type DesignPhotoShape = "circle" | "rounded";

export interface ResumeDesignConfig {
  accent_color: string;
  font_family: DesignFontFamily;
  density: DesignDensity;
  show_photo: boolean;
  photo_shape: DesignPhotoShape;
  hidden_sections: SectionKey[];
}

export interface ResumeContent {
  personal_info: PersonalInfo;
  professional_summary: string;
  work_experience: WorkExperienceItem[];
  education: EducationItem[];
  technical_skills: SkillCategory[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
  achievements: AchievementItem[];
  languages: LanguageItem[];
  additional_info: AdditionalInfo;
  design?: ResumeDesignConfig;
}

export interface Resume {
  id: string;
  user_id: string;
  title: string;
  target_role: string;
  template_id: string;
  paper_size: PaperSize;
  ats_safe_mode: boolean;
  section_order: SectionKey[];
  content: ResumeContent;
  current_version: number;
  last_ats_score: number | null;
  created_at: string;
  updated_at: string;
}

export interface ResumeListItem {
  id: string;
  title: string;
  target_role: string;
  template_id: string;
  paper_size: PaperSize;
  ats_safe_mode: boolean;
  current_version: number;
  last_ats_score: number | null;
  updated_at: string;
  created_at: string;
  full_name: string;
}

export interface ResumeVersion {
  id: string;
  resume_id: string;
  version_number: number;
  label: string;
  template_id: string;
  paper_size: PaperSize;
  section_order: SectionKey[];
  content: ResumeContent;
  created_at: string;
}

export interface TemplateMeta {
  id: string;
  name: string;
  category: string;
  description: string;
  ats_friendly: boolean;
  layout_type: string;
  accent_color: string;
  recommended_for: string[];
  supports_ats_strict: boolean;
}

export interface CategoryScore {
  key: string;
  label: string;
  weight: number;
  score: number;
  weighted_points: number;
  status: "strong" | "moderate" | "needs_work";
  details: string;
}

export interface FormattingIssue {
  severity: "high" | "medium" | "low" | "info";
  title: string;
  description: string;
  fix_hint: string;
}

export interface RecommendationItem {
  id: string;
  priority: "high" | "medium" | "low";
  category: string;
  title: string;
  description: string;
  action_type: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  category: string;
  impact: string;
}

export interface ATSReport {
  id: string;
  user_id: string;
  resume_id: string | null;
  resume_title: string;
  source_type: string;
  original_filename: string | null;
  target_job_title: string;
  job_description: string;
  overall_score: number;
  category_scores: CategoryScore[];
  matched_keywords: string[];
  missing_keywords: string[];
  matched_skills: string[];
  missing_skills: string[];
  relevant_skills: string[];
  missing_sections: string[];
  formatting_issues: FormattingIssue[];
  recommendations: RecommendationItem[];
  checklist: ChecklistItem[];
  ai_summary: string;
  scoring_explanation: Record<string, unknown>;
  parsed_resume_snapshot: ResumeContent | null;
  created_at: string;
}

export interface ATSReportListItem {
  id: string;
  resume_id: string | null;
  resume_title: string;
  source_type: string;
  original_filename: string | null;
  target_job_title: string;
  overall_score: number;
  created_at: string;
}

export interface AISuggestionResult {
  result_text: string;
  alternatives: string[];
  recommended_skills: string[];
  missing_keywords: string[];
  bullet_rewrites: Array<{ original: string; improved: string }>;
  notes: string[];
  provider: string;
  model_used: string;
  grounding_notice: string;
}

export interface OllamaStatus {
  available: boolean;
  base_url: string;
  configured_model: string;
  installed_models: string[];
  message: string;
}

export interface DashboardStats {
  total_resumes: number;
  total_versions: number;
  total_ats_analyses: number;
  average_ats_score: number | null;
  best_ats_score: number | null;
}

export interface ActivityItem {
  id: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  description: string;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface DashboardData {
  stats: DashboardStats;
  recent_resumes: ResumeListItem[];
  recent_reports: ATSReportListItem[];
  recent_activity: ActivityItem[];
}

export interface LinkedInImportResult {
  status: "success" | "partial" | "authwall_blocked" | "network_error";
  source: string;
  message: string;
  imported_fields: string[];
  content: ResumeContent;
}

export interface LinkedInOAuthStatus {
  configured: boolean;
  authorize_url: string | null;
  message: string;
}
