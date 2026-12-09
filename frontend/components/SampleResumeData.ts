import { ResumeContent } from "@/types";

export const SAMPLE_PREVIEW_RESUME: ResumeContent = {
  personal_info: {
    full_name: "Jordan Vance",
    target_title: "Senior Full-Stack Software Engineer",
    profile_photo: "",
    email: "jordan.vance@example.com",
    phone: "+1 (415) 555-0148",
    location: "San Francisco, CA",
    linkedin: "https://linkedin.com/in/jordanvance",
    github: "https://github.com/jordanvance",
    portfolio: "https://jordanvance.dev",
    website: "https://notes.jordanvance.dev",
  },
  professional_summary:
    "Full-Stack Engineer with 6+ years building high-scale React, TypeScript, Python, and PostgreSQL web platforms. Led API performance initiatives cutting P95 latency by 40% while mentoring cross-functional product teams.",
  work_experience: [
    {
      id: "s-exp-1",
      job_title: "Senior Software Engineer",
      company: "CloudScale Systems",
      location: "San Francisco, CA",
      start_date: "Feb 2022",
      end_date: "Present",
      is_current: true,
      bullets: [
        "Architected a Next.js and FastAPI analytics suite serving 50,000+ monthly active users.",
        "Optimized PostgreSQL indexing and Redis caching layers, reducing P95 query latency by 40%.",
        "Automated CI/CD deployment pipelines using Docker and GitHub Actions across 12 microservices.",
      ],
      technologies: ["Next.js", "TypeScript", "Python", "FastAPI", "PostgreSQL", "Docker"],
    },
    {
      id: "s-exp-2",
      job_title: "Software Engineer",
      company: "FinStream Inc.",
      location: "Seattle, WA",
      start_date: "Jun 2019",
      end_date: "Jan 2022",
      is_current: false,
      bullets: [
        "Developed REST APIs and reconciliation services handling $15M+ in monthly transaction volume.",
        "Created accessible React UI modules with 92% automated test coverage via Jest and Pytest.",
      ],
      technologies: ["React", "Python", "Django", "PostgreSQL", "REST APIs"],
    },
  ],
  education: [
    {
      id: "s-edu-1",
      degree: "B.S. in Computer Science",
      institution: "University of California, Berkeley",
      location: "Berkeley, CA",
      start_date: "2015",
      end_date: "2019",
      gpa: "3.85/4.0",
      honors: "Dean's Honors List",
      coursework: "Distributed Systems, Algorithms, Natural Language Processing",
    },
  ],
  technical_skills: [
    { id: "s-sk-1", category_name: "Technical Skills", skills: ["React", "Next.js", "FastAPI", "PostgreSQL", "Redis", "Docker", "AWS", "CI/CD"] },
    { id: "s-sk-2", category_name: "Programming Languages", skills: ["Python", "TypeScript", "JavaScript", "SQL"] },
    { id: "s-sk-3", category_name: "Soft Skills", skills: ["Technical Leadership", "Cross-Functional Mentoring", "System Architecture", "Agile Delivery"] },
  ],
  projects: [
    {
      id: "s-pr-1",
      name: "SemanticDoc Search",
      role: "Lead Maintainer",
      url: "github.com/jordanvance/semanticdoc",
      start_date: "2024",
      end_date: "2024",
      description: "Open-source PDF semantic retrieval engine using Sentence Transformers and FastAPI.",
      highlights: ["Processed 60,000+ documents with sub-100ms vector search responses."],
      technologies: ["Python", "Sentence Transformers", "FastAPI"],
    },
  ],
  certifications: [
    {
      id: "s-ct-1",
      name: "AWS Certified Solutions Architect – Associate",
      issuer: "Amazon Web Services",
      issue_date: "2023",
      expiry_date: "2026",
      credential_id: "AWS-88210",
      credential_url: "",
    },
  ],
  achievements: [
    {
      id: "s-ac-1",
      title: "Zero-Downtime Migration Award",
      issuer: "CloudScale Systems",
      date: "2024",
      description: "Recognized for migrating 20M+ rows to PostgreSQL 16 without service interruption.",
    },
  ],
  languages: [
    { id: "s-lg-1", language: "English", proficiency: "Native" },
    { id: "s-lg-2", language: "Spanish", proficiency: "Conversational" },
  ],
  additional_info: {
    volunteer: "CodePath Technical Interview Mentor",
    publications: "",
    interests: "Distributed databases, developer tooling",
    awards_note: "",
    availability: "",
    custom_notes: "",
  },
};
