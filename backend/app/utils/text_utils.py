import re
from typing import Any, Dict, List

from app.schemas.resume import ResumeContent


SECTION_HEADINGS: Dict[str, str] = {
    "personal_info": "CONTACT INFORMATION",
    "professional_summary": "PROFESSIONAL SUMMARY",
    "work_experience": "WORK EXPERIENCE",
    "education": "EDUCATION",
    "technical_skills": "TECHNICAL SKILLS",
    "projects": "PROJECTS",
    "certifications": "CERTIFICATIONS",
    "achievements": "ACHIEVEMENTS",
    "languages": "LANGUAGES",
    "additional_info": "ADDITIONAL INFORMATION",
}


def normalize_whitespace(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def flatten_resume_skills(content: ResumeContent) -> List[str]:
    seen = set()
    skills: List[str] = []
    for cat in content.technical_skills:
        for skill in cat.skills:
            clean = skill.strip()
            if clean and clean.lower() not in seen:
                seen.add(clean.lower())
                skills.append(clean)
    for exp in content.work_experience:
        for tech in exp.technologies:
            clean = tech.strip()
            if clean and clean.lower() not in seen:
                seen.add(clean.lower())
                skills.append(clean)
    for proj in content.projects:
        for tech in proj.technologies:
            clean = tech.strip()
            if clean and clean.lower() not in seen:
                seen.add(clean.lower())
                skills.append(clean)
    return skills


def resume_content_to_text(
    content_data: Dict[str, Any] | ResumeContent,
    section_order: List[str] | None = None,
) -> str:
    """Convert structured ResumeContent into clean standard-heading plain text for NLP/ATS."""
    content = (
        content_data
        if isinstance(content_data, ResumeContent)
        else ResumeContent.model_validate(content_data or {})
    )
    order = section_order or list(SECTION_HEADINGS.keys())
    chunks: List[str] = []

    p = content.personal_info
    header_lines = []
    if p.full_name:
        header_lines.append(p.full_name)
    if p.target_title:
        header_lines.append(p.target_title)
    contact_parts = [
        item for item in [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.website] if item
    ]
    if contact_parts:
        header_lines.append(" | ".join(contact_parts))
    if header_lines:
        chunks.append("\n".join(header_lines))

    hidden = set(content.design.hidden_sections or [])
    for key in order:
        if key == "personal_info" or key in hidden:
            continue
        elif key == "professional_summary" and content.professional_summary.strip():
            chunks.append(f"{SECTION_HEADINGS[key]}\n{content.professional_summary.strip()}")
        elif key == "work_experience" and content.work_experience:
            lines = [SECTION_HEADINGS[key]]
            for exp in content.work_experience:
                dates = f"{exp.start_date} - {'Present' if exp.is_current else exp.end_date}".strip(" -")
                title_line = " | ".join(part for part in [exp.job_title, exp.company, exp.location, dates] if part)
                if title_line:
                    lines.append(title_line)
                for bullet in exp.bullets:
                    if bullet.strip():
                        lines.append(f"- {bullet.strip()}")
                if exp.technologies:
                    lines.append(f"Technologies: {', '.join(exp.technologies)}")
            chunks.append("\n".join(lines))
        elif key == "education" and content.education:
            lines = [SECTION_HEADINGS[key]]
            for edu in content.education:
                dates = f"{edu.start_date} - {edu.end_date}".strip(" -")
                head = " | ".join(part for part in [edu.degree, edu.institution, edu.location, dates] if part)
                if head:
                    lines.append(head)
                extras = []
                if edu.gpa:
                    extras.append(f"GPA: {edu.gpa}")
                if edu.honors:
                    extras.append(f"Honors: {edu.honors}")
                if edu.coursework:
                    extras.append(f"Coursework: {edu.coursework}")
                if extras:
                    lines.append(" | ".join(extras))
            chunks.append("\n".join(lines))
        elif key == "technical_skills" and content.technical_skills:
            lines = [SECTION_HEADINGS[key]]
            for cat in content.technical_skills:
                if cat.skills:
                    lines.append(f"{cat.category_name}: {', '.join(cat.skills)}")
            if len(lines) > 1:
                chunks.append("\n".join(lines))
        elif key == "projects" and content.projects:
            lines = [SECTION_HEADINGS[key]]
            for proj in content.projects:
                head = " | ".join(part for part in [proj.name, proj.role, proj.url] if part)
                if head:
                    lines.append(head)
                if proj.description:
                    lines.append(proj.description)
                for h in proj.highlights:
                    if h.strip():
                        lines.append(f"- {h.strip()}")
                if proj.technologies:
                    lines.append(f"Stack: {', '.join(proj.technologies)}")
            chunks.append("\n".join(lines))
        elif key == "certifications" and content.certifications:
            lines = [SECTION_HEADINGS[key]]
            for cert in content.certifications:
                head = " | ".join(part for part in [cert.name, cert.issuer, cert.issue_date] if part)
                if head:
                    lines.append(head)
            chunks.append("\n".join(lines))
        elif key == "achievements" and content.achievements:
            lines = [SECTION_HEADINGS[key]]
            for ach in content.achievements:
                head = " | ".join(part for part in [ach.title, ach.issuer, ach.date] if part)
                if head:
                    lines.append(head)
                if ach.description:
                    lines.append(ach.description)
            chunks.append("\n".join(lines))
        elif key == "languages" and content.languages:
            lines = [SECTION_HEADINGS[key]]
            items = [f"{lang.language} ({lang.proficiency})" for lang in content.languages if lang.language]
            if items:
                lines.append(", ".join(items))
                chunks.append("\n".join(lines))
        elif key == "additional_info":
            add = content.additional_info
            add_lines = []
            if add.volunteer:
                add_lines.append(f"Volunteer: {add.volunteer}")
            if add.publications:
                add_lines.append(f"Publications: {add.publications}")
            if add.interests:
                add_lines.append(f"Interests: {add.interests}")
            if add.awards_note:
                add_lines.append(f"Awards: {add.awards_note}")
            if add.availability:
                add_lines.append(f"Availability: {add.availability}")
            if add.custom_notes:
                add_lines.append(add.custom_notes)
            if add_lines:
                chunks.append(f"{SECTION_HEADINGS[key]}\n" + "\n".join(add_lines))

    return "\n\n".join(chunks)
