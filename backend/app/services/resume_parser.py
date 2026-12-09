import io
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

import pymupdf as fitz
from docx import Document

from app.schemas.resume import (
    AchievementItem,
    CertificationItem,
    EducationItem,
    LanguageItem,
    PersonalInfo,
    ProjectItem,
    ResumeContent,
    SkillCategory,
    WorkExperienceItem,
)
from app.utils.text_utils import normalize_whitespace


EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}")
LINKEDIN_RE = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[A-Za-z0-9_-]+/?", re.I)
GITHUB_RE = re.compile(r"(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_.-]+/?", re.I)
URL_RE = re.compile(r"https?://[^\s|,;]+", re.I)
METRIC_RE = re.compile(r"(?:\d+(?:\.\d+)?%|\$\d[\d,.]*[kmbKMB]?|\b\d{1,3}(?:,\d{3})+\b|\b\d+[xX]\b|\b\d+\s*(?:ms|s|sec|users|clients|engineers|teams|projects|days|hours|weeks|months)\b)")

SECTION_ALIASES: Dict[str, List[str]] = {
    "professional_summary": [
        "professional summary", "summary", "profile", "executive summary",
        "career summary", "about me", "objective", "career objective",
    ],
    "work_experience": [
        "work experience", "experience", "professional experience",
        "employment history", "career history", "work history",
    ],
    "education": [
        "education", "academic background", "qualifications", "academic qualifications",
    ],
    "technical_skills": [
        "technical skills", "skills", "core competencies", "technologies",
        "tech stack", "competencies", "key skills", "skills & expertise",
    ],
    "projects": [
        "projects", "key projects", "selected projects", "personal projects", "academic projects",
    ],
    "certifications": [
        "certifications", "licenses & certifications", "certificates", "credentials",
    ],
    "achievements": [
        "achievements", "awards", "honors & awards", "accomplishments", "honors",
    ],
    "languages": [
        "languages", "language proficiency",
    ],
    "additional_info": [
        "additional information", "volunteer", "publications", "interests", "activities",
    ],
}


@dataclass
class ParsedResumeDiagnostics:
    raw_text: str
    page_count: int = 1
    word_count: int = 0
    has_selectable_text: bool = True
    is_multi_column: bool = False
    has_tables: bool = False
    has_images: bool = False
    detected_sections: List[str] = field(default_factory=list)
    bullet_lines: List[str] = field(default_factory=list)
    quantified_bullets: int = 0
    file_format: str = "builder"


def extract_text_from_pdf(file_bytes: bytes) -> ParsedResumeDiagnostics:
    """Extract selectable text and layout diagnostics from PDF using PyMuPDF."""
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    pages_text: List[str] = []
    has_images = False
    has_tables = False
    is_multi_column = False

    try:
        page_count = len(doc)
        for page in doc:
            if page.get_images(full=False):
                has_images = True
            blocks = page.get_text("blocks")
            # blocks: (x0, y0, x1, y1, text, block_no, block_type)
            text_blocks = [b for b in blocks if len(b) >= 7 and b[6] == 0 and str(b[4]).strip()]
            # Detect multi-column layout by checking overlapping y-ranges at clearly distinct x0 bands
            page_width = page.rect.width or 595.0
            left_blocks = [b for b in text_blocks if b[2] < page_width * 0.52]
            right_blocks = [b for b in text_blocks if b[0] > page_width * 0.45]
            if len(left_blocks) >= 3 and len(right_blocks) >= 3:
                is_multi_column = True

            # Check tables via drawings/grid lines if available
            try:
                tabs = page.find_tables()
                if tabs and len(tabs.tables) > 0:
                    has_tables = True
            except Exception:
                pass

            # Sort text blocks top-to-bottom, left-to-right for reading order
            text_blocks_sorted = sorted(text_blocks, key=lambda b: (round(b[1] / 12), b[0]))
            page_txt = "\n".join(str(b[4]).strip() for b in text_blocks_sorted)
            if page_txt:
                pages_text.append(page_txt)
    finally:
        doc.close()

    raw_text = normalize_whitespace("\n\n".join(pages_text))
    has_selectable_text = len(raw_text) >= 40
    return ParsedResumeDiagnostics(
        raw_text=raw_text,
        page_count=max(page_count, 1),
        word_count=len(raw_text.split()),
        has_selectable_text=has_selectable_text,
        is_multi_column=is_multi_column,
        has_tables=has_tables,
        has_images=has_images,
        file_format="pdf",
    )


def extract_text_from_docx(file_bytes: bytes) -> ParsedResumeDiagnostics:
    """Extract text and structural diagnostics from DOCX using python-docx."""
    doc = Document(io.BytesIO(file_bytes))
    lines: List[str] = []

    for para in doc.paragraphs:
        txt = para.text.strip()
        if txt:
            style_name = (para.style.name or "").lower() if para.style else ""
            if "list" in style_name or txt.startswith(("-", "*", "•")):
                clean = txt.lstrip("-*• ").strip()
                lines.append(f"- {clean}")
            else:
                lines.append(txt)

    has_tables = len(doc.tables) > 0
    for table in doc.tables:
        for row in table.rows:
            row_cells = [cell.text.strip().replace("\n", " ") for cell in row.cells if cell.text.strip()]
            if row_cells:
                lines.append(" | ".join(dict.fromkeys(row_cells)))

    # Check embedded images in DOCX relationships
    has_images = any("image" in rel.reltype for rel in doc.part.rels.values())

    raw_text = normalize_whitespace("\n".join(lines))
    estimated_pages = max(1, round(max(len(raw_text.split()), 1) / 450))
    return ParsedResumeDiagnostics(
        raw_text=raw_text,
        page_count=estimated_pages,
        word_count=len(raw_text.split()),
        has_selectable_text=len(raw_text) >= 20,
        is_multi_column=False,
        has_tables=has_tables,
        has_images=has_images,
        file_format="docx",
    )


def _match_heading(line: str) -> Optional[str]:
    clean = re.sub(r"[:|\-_=•]+$", "", line.strip().lower()).strip()
    if len(clean) > 45 or len(clean.split()) > 5:
        return None
    for section_key, aliases in SECTION_ALIASES.items():
        if clean in aliases:
            return section_key
    return None


def analyze_raw_resume_structure(diag: ParsedResumeDiagnostics) -> ParsedResumeDiagnostics:
    """Populate detected sections, bullets, and quantified impact metrics from raw text."""
    lines = [ln.strip() for ln in diag.raw_text.splitlines() if ln.strip()]
    detected: List[str] = []
    bullets: List[str] = []

    if EMAIL_RE.search(diag.raw_text) or PHONE_RE.search(diag.raw_text):
        detected.append("personal_info")

    for line in lines:
        heading = _match_heading(line)
        if heading and heading not in detected:
            detected.append(heading)
        if re.match(r"^(?:[-*•▪◦‣]|\d+\.)\s+", line):
            bullet_txt = re.sub(r"^(?:[-*•▪◦‣]|\d+\.)\s+", "", line).strip()
            bullets.append(bullet_txt)
        elif len(line.split()) >= 6 and not heading and not EMAIL_RE.search(line):
            # Capture sentence-like action lines in unbulleted resumes
            first_word = line.split()[0].lower().strip(",.")
            if first_word.endswith("ed") or first_word in {
                "lead", "manage", "build", "design", "develop", "create", "architect",
                "implement", "optimize", "deliver", "drive", "launch", "improve",
            }:
                bullets.append(line)

    diag.detected_sections = detected
    diag.bullet_lines = bullets
    diag.quantified_bullets = sum(1 for b in bullets if METRIC_RE.search(b))
    diag.word_count = len(diag.raw_text.split())
    return diag


def parse_text_to_resume_content(raw_text: str) -> ResumeContent:
    """Convert raw extracted resume text into structured ResumeContent sections."""
    lines = [ln.strip() for ln in normalize_whitespace(raw_text).splitlines() if ln.strip()]
    if not lines:
        return ResumeContent()

    email_match = EMAIL_RE.search(raw_text)
    phone_match = PHONE_RE.search(raw_text)
    linkedin_match = LINKEDIN_RE.search(raw_text)
    github_match = GITHUB_RE.search(raw_text)

    # Identify candidate name from top non-contact lines
    full_name = ""
    target_title = ""
    for line in lines[:6]:
        if _match_heading(line):
            break
        if EMAIL_RE.search(line) or PHONE_RE.search(line) or "http" in line.lower():
            continue
        if not full_name and 2 <= len(line.split()) <= 5 and len(line) <= 60:
            full_name = line
        elif full_name and not target_title and len(line.split()) <= 8 and "|" not in line:
            target_title = line
            break

    personal = PersonalInfo(
        full_name=full_name,
        target_title=target_title,
        email=email_match.group(0) if email_match else "",
        phone=phone_match.group(0).strip() if phone_match else "",
        linkedin=linkedin_match.group(0) if linkedin_match else "",
        github=github_match.group(0) if github_match else "",
    )

    # Split lines into section buckets
    buckets: Dict[str, List[str]] = {k: [] for k in SECTION_ALIASES.keys()}
    current_section: Optional[str] = None
    for line in lines:
        sec = _match_heading(line)
        if sec:
            current_section = sec
            continue
        if current_section:
            buckets[current_section].append(line)

    summary = " ".join(buckets["professional_summary"])

    # Parse Work Experience items
    experiences: List[WorkExperienceItem] = []
    current_exp: Optional[WorkExperienceItem] = None
    date_pattern = re.compile(r"\b(?:19|20)\d{2}\b|present|current", re.I)
    for line in buckets["work_experience"]:
        is_bullet = bool(re.match(r"^(?:[-*•▪◦‣]|\d+\.)\s+", line))
        clean_line = re.sub(r"^(?:[-*•▪◦‣]|\d+\.)\s+", "", line).strip()
        if is_bullet and current_exp:
            current_exp.bullets.append(clean_line)
        elif "|" in line or (date_pattern.search(line) and len(line) <= 120):
            parts = [p.strip() for p in line.split("|") if p.strip()]
            job_title = parts[0] if parts else clean_line
            company = parts[1] if len(parts) > 1 else ""
            dates = parts[-1] if len(parts) > 2 and date_pattern.search(parts[-1]) else ""
            current_exp = WorkExperienceItem(
                job_title=job_title,
                company=company,
                start_date=dates.split("-")[0].strip() if "-" in dates else dates,
                end_date=dates.split("-")[-1].strip() if "-" in dates else "",
                is_current="present" in line.lower() or "current" in line.lower(),
            )
            experiences.append(current_exp)
        else:
            if not current_exp:
                current_exp = WorkExperienceItem(job_title=clean_line)
                experiences.append(current_exp)
            else:
                current_exp.bullets.append(clean_line)

    # Parse Education items
    education_items: List[EducationItem] = []
    for line in buckets["education"]:
        clean_line = re.sub(r"^(?:[-*•▪◦‣]|\d+\.)\s+", "", line).strip()
        if "|" in clean_line:
            parts = [p.strip() for p in clean_line.split("|") if p.strip()]
            education_items.append(
                EducationItem(
                    degree=parts[0] if parts else clean_line,
                    institution=parts[1] if len(parts) > 1 else "",
                    end_date=parts[-1] if len(parts) > 2 else "",
                )
            )
        elif clean_line:
            if education_items and ("gpa" in clean_line.lower() or "coursework" in clean_line.lower()):
                education_items[-1].coursework = clean_line
            else:
                education_items.append(EducationItem(degree=clean_line))

    # Parse Technical Skills
    skill_cats: List[SkillCategory] = []
    for line in buckets["technical_skills"]:
        clean_line = re.sub(r"^(?:[-*•▪◦‣])\s+", "", line).strip()
        if ":" in clean_line:
            cat_name, rest = clean_line.split(":", 1)
            skills = [s.strip() for s in re.split(r"[,;|•]", rest) if s.strip()]
            if skills:
                skill_cats.append(SkillCategory(category_name=cat_name.strip(), skills=skills))
        else:
            skills = [s.strip() for s in re.split(r"[,;|•]", clean_line) if s.strip()]
            if skills:
                if skill_cats and skill_cats[0].category_name == "Core Skills":
                    skill_cats[0].skills.extend(skills)
                else:
                    skill_cats.append(SkillCategory(category_name="Core Skills", skills=skills))

    # Parse Projects
    projects: List[ProjectItem] = []
    curr_proj: Optional[ProjectItem] = None
    for line in buckets["projects"]:
        is_bullet = bool(re.match(r"^(?:[-*•▪◦‣]|\d+\.)\s+", line))
        clean_line = re.sub(r"^(?:[-*•▪◦‣]|\d+\.)\s+", "", line).strip()
        if is_bullet and curr_proj:
            curr_proj.highlights.append(clean_line)
        elif "|" in clean_line or not curr_proj:
            parts = [p.strip() for p in clean_line.split("|") if p.strip()]
            curr_proj = ProjectItem(
                name=parts[0] if parts else clean_line,
                role=parts[1] if len(parts) > 1 else "",
            )
            projects.append(curr_proj)
        else:
            curr_proj.description = (curr_proj.description + " " + clean_line).strip()

    # Certifications & Achievements & Languages
    certifications = [
        CertificationItem(name=re.sub(r"^(?:[-*•])\s+", "", ln).strip())
        for ln in buckets["certifications"]
        if ln.strip()
    ]
    achievements = [
        AchievementItem(title=re.sub(r"^(?:[-*•])\s+", "", ln).strip())
        for ln in buckets["achievements"]
        if ln.strip()
    ]
    languages: List[LanguageItem] = []
    for ln in buckets["languages"]:
        for part in re.split(r"[,;|]", re.sub(r"^(?:[-*•])\s+", "", ln)):
            part = part.strip()
            if part:
                m = re.match(r"^([^(]+)\(([^)]+)\)", part)
                if m:
                    languages.append(LanguageItem(language=m.group(1).strip(), proficiency=m.group(2).strip()))
                else:
                    languages.append(LanguageItem(language=part))

    return ResumeContent(
        personal_info=personal,
        professional_summary=summary,
        work_experience=experiences,
        education=education_items,
        technical_skills=skill_cats,
        projects=projects,
        certifications=certifications,
        achievements=achievements,
        languages=languages,
    )
