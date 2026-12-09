"use client";

import React, { useState } from "react";
import {
  Check,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { uid } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { ResumeContent, SECTION_LABELS, SectionKey } from "@/types";

interface ResumeEditorFormProps {
  activeSection: SectionKey;
  content: ResumeContent;
  targetRole: string;
  onChange: (updated: ResumeContent) => void;
}

export function ResumeEditorForm({
  activeSection,
  content,
  targetRole,
  onChange,
}: ResumeEditorFormProps) {
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [aiHint, setAiHint] = useState<string>("");
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});

  const updatePersonal = (field: keyof ResumeContent["personal_info"], val: string) => {
    onChange({
      ...content,
      personal_info: { ...content.personal_info, [field]: val },
    });
  };

  const handleGenerateSummary = async () => {
    setAiBusyKey("summary-gen");
    setAiHint("");
    try {
      const res = await api.generateSummary({
        content,
        target_role: targetRole || content.personal_info.target_title,
      });
      onChange({ ...content, professional_summary: res.result_text });
      setAiHint(`Generated via ${res.provider} (${res.model_used}). Review to ensure accuracy.`);
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "Could not generate summary.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleGrammarCheckSummary = async () => {
    if (!content.professional_summary.trim()) return;
    setAiBusyKey("summary-grammar");
    setAiHint("");
    try {
      const res = await api.checkGrammar({
        text: content.professional_summary,
        context: "professional summary",
      });
      onChange({ ...content, professional_summary: res.result_text });
      setAiHint(res.notes[0] || "Grammar polished.");
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "Grammar check failed.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleRewriteBullet = async (
    expId: string,
    bulletIdx: number,
    bulletText: string,
    roleTitle: string,
    company: string,
    technologies: string[],
    mode: "achievement" | "metrics" | "grammar"
  ) => {
    if (!bulletText.trim()) return;
    const busyId = `${expId}-${bulletIdx}-${mode}`;
    setAiBusyKey(busyId);
    setAiHint("");
    try {
      const res = await api.rewriteBullet({
        bullet: bulletText,
        role_title: roleTitle,
        company,
        technologies,
        mode,
      });
      const updatedExp = content.work_experience.map((e) => {
        if (e.id !== expId) return e;
        const bullets = [...e.bullets];
        bullets[bulletIdx] = res.result_text;
        return { ...e, bullets };
      });
      onChange({ ...content, work_experience: updatedExp });
      setAiHint(`Bullet updated (${res.model_used}). ${res.notes[0] || ""}`);
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "AI rewrite failed.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleRecommendSkills = async () => {
    setAiBusyKey("skills-rec");
    setAiHint("");
    try {
      const res = await api.recommendSkills({
        content,
        target_role: targetRole || content.personal_info.target_title,
      });
      if (res.recommended_skills.length > 0) {
        const existingCat = content.technical_skills[0];
        if (existingCat) {
          const merged = Array.from(
            new Set([...existingCat.skills, ...res.recommended_skills.slice(0, 6)])
          );
          onChange({
            ...content,
            technical_skills: content.technical_skills.map((c, idx) =>
              idx === 0 ? { ...c, skills: merged } : c
            ),
          });
        } else {
          onChange({
            ...content,
            technical_skills: [
              {
                id: uid("sk"),
                category_name: "Core Technical Skills",
                skills: res.recommended_skills.slice(0, 8),
              },
            ],
          });
        }
        setAiHint("Added suggested target-role skills—remove any you have not worked with.");
      } else {
        setAiHint("Your skills list already covers the baseline for this role!");
      }
    } catch (err) {
      setAiHint(err instanceof ApiError ? err.message : "Skill recommendation failed.");
    } finally {
      setAiBusyKey(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="text-lg font-bold text-[#101B35]">{SECTION_LABELS[activeSection]}</h2>
        {aiHint && (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-[#2563EB]">
            <Check className="h-3.5 w-3.5" /> {aiHint}
          </span>
        )}
      </div>

      {/* 1. PERSONAL INFO */}
      {activeSection === "personal_info" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(
            [
              ["full_name", "Full Name", "e.g. Maya Lin"],
              ["target_title", "Headline / Target Title", "e.g. Senior Full-Stack Engineer"],
              ["email", "Email Address", "maya@example.com"],
              ["phone", "Phone Number", "+1 (415) 555-0192"],
              ["location", "Location", "San Francisco, CA"],
              ["linkedin", "LinkedIn URL", "linkedin.com/in/mayalin"],
              ["github", "GitHub URL", "github.com/mayalin"],
              ["portfolio", "Portfolio / Website", "https://mayalin.dev"],
            ] as const
          ).map(([field, label, placeholder]) => (
            <div key={field}>
              <label className="block text-xs font-semibold text-slate-600">{label}</label>
              <input
                type="text"
                value={content.personal_info[field] || ""}
                onChange={(e) => updatePersonal(field, e.target.value)}
                placeholder={placeholder}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
          ))}
        </div>
      )}

      {/* 2. PROFESSIONAL SUMMARY */}
      {activeSection === "professional_summary" && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Write 2–4 crisp sentences summarizing your expertise, domain strengths, and measurable impact.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleGrammarCheckSummary}
                disabled={aiBusyKey !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {aiBusyKey === "summary-grammar" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5 text-[#2563EB]" />
                )}
                Fix Grammar
              </button>
              <button
                type="button"
                onClick={handleGenerateSummary}
                disabled={aiBusyKey !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {aiBusyKey === "summary-gen" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Generate Summary with AI
              </button>
            </div>
          </div>
          <textarea
            rows={5}
            value={content.professional_summary}
            onChange={(e) => onChange({ ...content, professional_summary: e.target.value })}
            placeholder="Results-oriented software engineer specializing in..."
            className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-relaxed outline-none focus:border-[#2563EB]"
          />
        </div>
      )}

      {/* 3. WORK EXPERIENCE */}
      {activeSection === "work_experience" && (
        <div className="space-y-5">
          {content.work_experience.map((exp, expIdx) => (
            <div key={exp.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Role #{expIdx + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.filter((x) => x.id !== exp.id),
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Role
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={exp.job_title}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.map((x) =>
                        x.id === exp.id ? { ...x, job_title: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Job Title"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={exp.company}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.map((x) =>
                        x.id === exp.id ? { ...x, company: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Company Name"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={exp.location}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.map((x) =>
                        x.id === exp.id ? { ...x, location: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Location (e.g. Remote / NYC)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={exp.start_date}
                    onChange={(e) =>
                      onChange({
                        ...content,
                        work_experience: content.work_experience.map((x) =>
                          x.id === exp.id ? { ...x, start_date: e.target.value } : x
                        ),
                      })
                    }
                    placeholder="Start (Jan 2022)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  />
                  <input
                    type="text"
                    disabled={exp.is_current}
                    value={exp.is_current ? "Present" : exp.end_date}
                    onChange={(e) =>
                      onChange({
                        ...content,
                        work_experience: content.work_experience.map((x) =>
                          x.id === exp.id ? { ...x, end_date: e.target.value } : x
                        ),
                      })
                    }
                    placeholder="End (Dec 2024)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={exp.is_current}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.map((x) =>
                        x.id === exp.id ? { ...x, is_current: e.target.checked } : x
                      ),
                    })
                  }
                />
                Currently working here
              </label>

              {/* Bullets */}
              <div className="mt-3 space-y-2">
                <span className="block text-xs font-semibold text-slate-600">
                  Achievement Bullets
                </span>
                {exp.bullets.map((b, bIdx) => (
                  <div key={bIdx} className="space-y-1">
                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        value={b}
                        onChange={(e) => {
                          const bullets = [...exp.bullets];
                          bullets[bIdx] = e.target.value;
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, bullets } : x
                            ),
                          });
                        }}
                        placeholder="Describe impact using action verb + tool + measurable outcome..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white p-2 text-xs leading-relaxed"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const bullets = exp.bullets.filter((_, i) => i !== bIdx);
                          onChange({
                            ...content,
                            work_experience: content.work_experience.map((x) =>
                              x.id === exp.id ? { ...x, bullets } : x
                            ),
                          });
                        }}
                        className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ["achievement", "AI Impact Rewrite"],
                          ["metrics", "Suggest Metrics"],
                          ["grammar", "Fix Grammar"],
                        ] as const
                      ).map(([mode, lbl]) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={aiBusyKey !== null || !b.trim()}
                          onClick={() =>
                            handleRewriteBullet(
                              exp.id,
                              bIdx,
                              b,
                              exp.job_title,
                              exp.company,
                              exp.technologies,
                              mode
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-[#2563EB] hover:bg-blue-100 disabled:opacity-40"
                        >
                          <Sparkles className="h-3 w-3" /> {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.map((x) =>
                        x.id === exp.id ? { ...x, bullets: [...x.bullets, ""] } : x
                      ),
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Bullet Point
                </button>
              </div>

              <div className="mt-3">
                <label className="block text-xs font-semibold text-slate-600">
                  Technologies Used (comma-separated)
                </label>
                <input
                  type="text"
                  value={exp.technologies.join(", ")}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      work_experience: content.work_experience.map((x) =>
                        x.id === exp.id
                          ? {
                              ...x,
                              technologies: e.target.value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean),
                            }
                          : x
                      ),
                    })
                  }
                  placeholder="React, TypeScript, FastAPI, PostgreSQL"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                work_experience: [
                  ...content.work_experience,
                  {
                    id: uid("exp"),
                    job_title: "",
                    company: "",
                    location: "",
                    start_date: "",
                    end_date: "",
                    is_current: false,
                    bullets: [""],
                    technologies: [],
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#18274a]"
          >
            <Plus className="h-4 w-4" /> Add Work Experience
          </button>
        </div>
      )}

      {/* 4. EDUCATION */}
      {activeSection === "education" && (
        <div className="space-y-4">
          {content.education.map((edu) => (
            <div key={edu.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      education: content.education.filter((x) => x.id !== edu.id),
                    })
                  }
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ["degree", "Degree (e.g. B.S. in Computer Science)"],
                    ["institution", "Institution / University"],
                    ["location", "Location"],
                    ["gpa", "GPA (optional)"],
                    ["start_date", "Start Year"],
                    ["end_date", "Graduation Year"],
                    ["honors", "Honors / Dean's List"],
                    ["coursework", "Relevant Coursework"],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-[11px] font-semibold text-slate-600">{label}</label>
                    <input
                      type="text"
                      value={edu[field] || ""}
                      onChange={(e) =>
                        onChange({
                          ...content,
                          education: content.education.map((x) =>
                            x.id === edu.id ? { ...x, [field]: e.target.value } : x
                          ),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                education: [
                  ...content.education,
                  {
                    id: uid("edu"),
                    degree: "",
                    institution: "",
                    location: "",
                    start_date: "",
                    end_date: "",
                    gpa: "",
                    honors: "",
                    coursework: "",
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Education
          </button>
        </div>
      )}

      {/* 5. TECHNICAL SKILLS */}
      {activeSection === "technical_skills" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Group skills by category for cleaner ATS parsing and faster recruiter scanning.
            </p>
            <button
              type="button"
              onClick={handleRecommendSkills}
              disabled={aiBusyKey !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" /> Suggest Missing Role Skills
            </button>
          </div>
          {content.technical_skills.map((cat) => (
            <div key={cat.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={cat.category_name}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      technical_skills: content.technical_skills.map((c) =>
                        c.id === cat.id ? { ...c, category_name: e.target.value } : c
                      ),
                    })
                  }
                  placeholder="Category (e.g. Languages, Cloud & DevOps)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      technical_skills: content.technical_skills.filter((c) => c.id !== cat.id),
                    })
                  }
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {cat.skills.map((sk, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-800"
                  >
                    {sk}
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...content,
                          technical_skills: content.technical_skills.map((c) =>
                            c.id === cat.id
                              ? { ...c, skills: c.skills.filter((_, i) => i !== idx) }
                              : c
                          ),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={skillDrafts[cat.id] || ""}
                  onChange={(e) => setSkillDrafts({ ...skillDrafts, [cat.id]: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const vals = (skillDrafts[cat.id] || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean);
                      if (vals.length) {
                        onChange({
                          ...content,
                          technical_skills: content.technical_skills.map((c) =>
                            c.id === cat.id
                              ? { ...c, skills: Array.from(new Set([...c.skills, ...vals])) }
                              : c
                          ),
                        });
                        setSkillDrafts({ ...skillDrafts, [cat.id]: "" });
                      }
                    }
                  }}
                  placeholder="Type skill(s) comma-separated and press Enter..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const vals = (skillDrafts[cat.id] || "")
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (vals.length) {
                      onChange({
                        ...content,
                        technical_skills: content.technical_skills.map((c) =>
                          c.id === cat.id
                            ? { ...c, skills: Array.from(new Set([...c.skills, ...vals])) }
                            : c
                        ),
                      });
                      setSkillDrafts({ ...skillDrafts, [cat.id]: "" });
                    }
                  }}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                technical_skills: [
                  ...content.technical_skills,
                  { id: uid("sk"), category_name: "Technical Skills", skills: [] },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Skill Category
          </button>
        </div>
      )}

      {/* 6. PROJECTS */}
      {activeSection === "projects" && (
        <div className="space-y-4">
          {content.projects.map((proj) => (
            <div key={proj.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      projects: content.projects.filter((x) => x.id !== proj.id),
                    })
                  }
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Remove Project
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={proj.name}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      projects: content.projects.map((x) =>
                        x.id === proj.id ? { ...x, name: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Project Name"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={proj.role}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      projects: content.projects.map((x) =>
                        x.id === proj.id ? { ...x, role: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Role (e.g. Creator)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={proj.url}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      projects: content.projects.map((x) =>
                        x.id === proj.id ? { ...x, url: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Repository or Live URL"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-2"
                />
              </div>
              <textarea
                rows={2}
                value={proj.description}
                onChange={(e) =>
                  onChange({
                    ...content,
                    projects: content.projects.map((x) =>
                      x.id === proj.id ? { ...x, description: e.target.value } : x
                    ),
                  })
                }
                placeholder="Brief summary of problem solved and architecture..."
                className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
              />
              <input
                type="text"
                value={proj.technologies.join(", ")}
                onChange={(e) =>
                  onChange({
                    ...content,
                    projects: content.projects.map((x) =>
                      x.id === proj.id
                        ? {
                            ...x,
                            technologies: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          }
                        : x
                    ),
                  })
                }
                placeholder="Technologies (comma-separated)"
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                projects: [
                  ...content.projects,
                  {
                    id: uid("proj"),
                    name: "",
                    role: "",
                    url: "",
                    start_date: "",
                    end_date: "",
                    description: "",
                    highlights: [],
                    technologies: [],
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Project
          </button>
        </div>
      )}

      {/* 7. CERTIFICATIONS */}
      {activeSection === "certifications" && (
        <div className="space-y-3">
          {content.certifications.map((cert) => (
            <div key={cert.id} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-4">
              <input
                type="text"
                value={cert.name}
                onChange={(e) =>
                  onChange({
                    ...content,
                    certifications: content.certifications.map((x) =>
                      x.id === cert.id ? { ...x, name: e.target.value } : x
                    ),
                  })
                }
                placeholder="Certification Name"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
              />
              <input
                type="text"
                value={cert.issuer}
                onChange={(e) =>
                  onChange({
                    ...content,
                    certifications: content.certifications.map((x) =>
                      x.id === cert.id ? { ...x, issuer: e.target.value } : x
                    ),
                  })
                }
                placeholder="Issuer (e.g. AWS)"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={cert.issue_date}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      certifications: content.certifications.map((x) =>
                        x.id === cert.id ? { ...x, issue_date: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Year"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      certifications: content.certifications.filter((x) => x.id !== cert.id),
                    })
                  }
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                certifications: [
                  ...content.certifications,
                  {
                    id: uid("cert"),
                    name: "",
                    issuer: "",
                    issue_date: "",
                    expiry_date: "",
                    credential_id: "",
                    credential_url: "",
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Certification
          </button>
        </div>
      )}

      {/* 8. ACHIEVEMENTS */}
      {activeSection === "achievements" && (
        <div className="space-y-3">
          {content.achievements.map((ach) => (
            <div key={ach.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={ach.title}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      achievements: content.achievements.map((x) =>
                        x.id === ach.id ? { ...x, title: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Award / Achievement Title"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={ach.issuer}
                  onChange={(e) =>
                    onChange({
                      ...content,
                      achievements: content.achievements.map((x) =>
                        x.id === ach.id ? { ...x, issuer: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Organization"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={ach.date}
                    onChange={(e) =>
                      onChange({
                        ...content,
                        achievements: content.achievements.map((x) =>
                          x.id === ach.id ? { ...x, date: e.target.value } : x
                        ),
                      })
                    }
                    placeholder="Year"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...content,
                        achievements: content.achievements.filter((x) => x.id !== ach.id),
                      })
                    }
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={ach.description}
                onChange={(e) =>
                  onChange({
                    ...content,
                    achievements: content.achievements.map((x) =>
                      x.id === ach.id ? { ...x, description: e.target.value } : x
                    ),
                  })
                }
                placeholder="Brief details of recognition..."
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                achievements: [
                  ...content.achievements,
                  { id: uid("ach"), title: "", issuer: "", date: "", description: "" },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Achievement
          </button>
        </div>
      )}

      {/* 9. LANGUAGES */}
      {activeSection === "languages" && (
        <div className="space-y-3">
          {content.languages.map((lang) => (
            <div key={lang.id} className="flex items-center gap-2">
              <input
                type="text"
                value={lang.language}
                onChange={(e) =>
                  onChange({
                    ...content,
                    languages: content.languages.map((x) =>
                      x.id === lang.id ? { ...x, language: e.target.value } : x
                    ),
                  })
                }
                placeholder="Language (e.g. English)"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={lang.proficiency}
                onChange={(e) =>
                  onChange({
                    ...content,
                    languages: content.languages.map((x) =>
                      x.id === lang.id ? { ...x, proficiency: e.target.value } : x
                    ),
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option>Native</option>
                <option>Fluent</option>
                <option>Professional Working</option>
                <option>Conversational</option>
                <option>Elementary</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...content,
                    languages: content.languages.filter((x) => x.id !== lang.id),
                  })
                }
                className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                languages: [
                  ...content.languages,
                  { id: uid("lang"), language: "", proficiency: "Professional Working" },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Language
          </button>
        </div>
      )}

      {/* 10. ADDITIONAL INFORMATION */}
      {activeSection === "additional_info" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["volunteer", "Volunteer & Community Leadership"],
              ["publications", "Publications / Talks"],
              ["interests", "Professional Interests"],
              ["availability", "Work Authorization / Availability"],
            ] as const
          ).map(([field, label]) => (
            <div key={field}>
              <label className="block text-xs font-semibold text-slate-600">{label}</label>
              <input
                type="text"
                value={content.additional_info[field] || ""}
                onChange={(e) =>
                  onChange({
                    ...content,
                    additional_info: { ...content.additional_info, [field]: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          ))}
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600">Custom Notes</label>
            <textarea
              rows={3}
              value={content.additional_info.custom_notes || ""}
              onChange={(e) =>
                onChange({
                  ...content,
                  additional_info: { ...content.additional_info, custom_notes: e.target.value },
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}
