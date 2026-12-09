import base64
import csv
import html as html_lib
import io
import ipaddress
import json
import re
import socket
import zipfile
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx
import pymupdf as fitz
from PIL import Image as PILImage, ImageStat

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
from app.services.resume_parser import (
    EMAIL_RE,
    GITHUB_RE,
    LINKEDIN_RE,
    PHONE_RE,
    URL_RE,
    extract_text_from_pdf,
    parse_text_to_resume_content,
)
from app.utils.text_utils import normalize_whitespace


LINKEDIN_PROFILE_URL_RE = re.compile(
    r"^(?:https?://)?(?:[a-z]{2,3}\.)?(?:www\.)?linkedin\.com/in/([A-Za-z0-9_%\-]+)(?:/.*|\?.*)?$",
    re.I,
)

PAGE_FOOTER_RE = re.compile(r"^Page\s+\d+\s+of\s+\d+$", re.I)

MONTH_NAME_RE = r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
DATE_RANGE_RE = re.compile(
    rf"^(?:{MONTH_NAME_RE}\s+)?(?:19|20)\d{{2}}\s*[-–]\s*(?:(?:{MONTH_NAME_RE}\s+)?(?:19|20)\d{{2}}|Present|Current)(?:\s*\([^)]+\))?$",
    re.I,
)
DURATION_ONLY_RE = re.compile(
    r"^\d+\s+years?(?:\s+\d+\s+months?)?$|^\d+\s+months?$|^\d+\s+yrs?(?:\s+\d+\s+mos?)?$",
    re.I,
)
LINKEDIN_PASTE_DATE_RE = re.compile(
    rf"^(?:{MONTH_NAME_RE}\s+)?(?:19|20)\d{{2}}\s*[-–]\s*(?:(?:{MONTH_NAME_RE}\s+)?(?:19|20)\d{{2}}|Present|Current)(?:\s*·\s*.+)?$",
    re.I,
)

PROGRAMMING_LANGUAGES = {
    "python", "javascript", "typescript", "java", "c", "c++", "c#", "go", "golang",
    "rust", "ruby", "php", "swift", "kotlin", "scala", "r", "sql", "bash", "shell",
    "dart", "perl", "matlab", "haskell", "elixir", "lua", "solidity", "html", "css",
}

SOFT_SKILLS = {
    "leadership", "communication", "teamwork", "team leadership", "problem solving",
    "problem-solving", "critical thinking", "time management", "mentoring",
    "collaboration", "agile", "scrum", "stakeholder management", "project management",
    "public speaking", "negotiation", "adaptability", "conflict resolution",
    "cross-functional collaboration", "strategic planning", "analytical skills",
}


def _categorize_skills(skill_names: List[str]) -> List[SkillCategory]:
    """Partition flat skills into Technical Skills, Programming Languages, and Soft Skills."""
    seen = set()
    tech: List[str] = []
    langs: List[str] = []
    soft: List[str] = []

    for raw in skill_names:
        clean = raw.strip()
        if not clean:
            continue
        low = clean.lower()
        if low in seen:
            continue
        seen.add(low)
        if low in PROGRAMMING_LANGUAGES:
            langs.append(clean)
        elif low in SOFT_SKILLS:
            soft.append(clean)
        else:
            tech.append(clean)

    categories: List[SkillCategory] = [
        SkillCategory(id="sk-tech", category_name="Technical Skills", skills=tech),
        SkillCategory(id="sk-lang", category_name="Programming Languages", skills=langs),
        SkillCategory(id="sk-soft", category_name="Soft Skills", skills=soft),
    ]
    return categories


def _split_date_range(date_str: str) -> Tuple[str, str, bool]:
    cleaned = re.sub(r"\s*\([^)]*\)\s*$", "", date_str).strip()
    cleaned = re.sub(r"\s*·.*$", "", cleaned).strip()
    parts = re.split(r"\s*[-–]\s*", cleaned, maxsplit=1)
    start = parts[0].strip() if parts else cleaned
    end_raw = parts[1].strip() if len(parts) > 1 else ""
    is_current = end_raw.lower() in {"present", "current"}
    end = "Present" if is_current else end_raw
    return start, end, is_current


def _assign_url(personal: PersonalInfo, url: str) -> None:
    clean = url.strip()
    if not clean:
        return
    low = clean.lower()
    if "linkedin.com/in/" in low:
        if not personal.linkedin:
            personal.linkedin = clean if clean.startswith("http") else f"https://{clean}"
    elif "github.com/" in low:
        if not personal.github:
            personal.github = clean if clean.startswith("http") else f"https://{clean}"
    elif not personal.portfolio:
        personal.portfolio = clean if clean.startswith("http") else f"https://{clean}"
    elif not personal.website and clean != personal.portfolio:
        personal.website = clean if clean.startswith("http") else f"https://{clean}"


def _process_image_bytes_to_data_url(raw_bytes: bytes) -> str:
    """Convert raw image bytes to a clean 320x320 square JPEG data URL."""
    if not raw_bytes or len(raw_bytes) > 6 * 1024 * 1024:
        return ""
    try:
        with PILImage.open(io.BytesIO(raw_bytes)) as img:
            if img.width < 32 or img.height < 32:
                return ""
            if img.mode in ("RGBA", "LA", "P"):
                rgba = img.convert("RGBA")
                bg = PILImage.new("RGB", rgba.size, (255, 255, 255))
                bg.paste(rgba, (0, 0), rgba)
                rgb = bg
            else:
                rgb = img.convert("RGB")
            # Skip solid blank/uniform placeholder rectangles
            stat = ImageStat.Stat(rgb)
            if max(stat.stddev) < 2.0:
                return ""
            side = min(rgb.width, rgb.height)
            left = (rgb.width - side) // 2
            top = (rgb.height - side) // 2
            cropped = rgb.crop((left, top, left + side, top + side)).resize(
                (320, 320), PILImage.Resampling.LANCZOS
            )
            out = io.BytesIO()
            cropped.save(out, format="JPEG", quality=86)
            return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode("ascii")
    except Exception:
        return ""


def _extract_portrait_from_pdf(file_bytes: bytes) -> str:
    """Extract the most likely portrait/headshot image from page 1 of a PDF resume."""
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception:
        return ""
    candidates: List[Tuple[int, str]] = []
    try:
        if len(doc) == 0:
            return ""
        page = doc[0]
        for img_info in page.get_images(full=True):
            xref = img_info[0]
            extracted = doc.extract_image(xref)
            if not extracted:
                continue
            w = int(extracted.get("width", 0))
            h = int(extracted.get("height", 0))
            if w < 60 or h < 60 or w > 2400 or h > 2400:
                continue
            ratio = w / float(h)
            if not (0.55 <= ratio <= 1.75):
                continue
            data_url = _process_image_bytes_to_data_url(extracted.get("image", b""))
            if data_url:
                candidates.append((w * h, data_url))
    except Exception:
        return ""
    finally:
        doc.close()

    if not candidates:
        return ""
    # Prefer reasonable headshot-sized image over huge background graphics
    candidates.sort(key=lambda item: item[0])
    return candidates[0][1]


def _is_safe_public_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            return False
        host = parsed.hostname.lower()
        if host in {"localhost", "127.0.0.1", "::1"}:
            return False
        infos = socket.getaddrinfo(host, None)
        for info in infos:
            ip_str = info[4][0]
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_reserved
                or ip_obj.is_multicast
                or ip_obj.is_unspecified
            ):
                return False
        return True
    except Exception:
        return False


def _is_placeholder_avatar(url: str) -> bool:
    low = url.lower()
    return any(
        marker in low
        for marker in [
            "static.licdn.com/aero-v1/sc/h/",
            "ghost-person",
            "linkedin-bug",
            "default-avatar",
            "li-logo",
        ]
    )


async def _fetch_safe_image_as_data_url(image_url: str) -> str:
    clean_url = image_url.strip()
    if not clean_url or _is_placeholder_avatar(clean_url):
        return ""
    if not _is_safe_public_url(clean_url):
        return ""
    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            resp = await client.get(
                clean_url,
                headers={"Accept": "image/avif,image/webp,image/png,image/jpeg,*/*"},
            )
            if resp.status_code != 200 or len(resp.content) > 5 * 1024 * 1024:
                return ""
            return _process_image_bytes_to_data_url(resp.content)
    except Exception:
        return ""


async def fetch_photo_from_url(image_url: str) -> str:
    """Download a user-provided public photo URL and return a compressed square JPEG data URL."""
    clean = image_url.strip()
    if not clean.startswith(("http://", "https://")):
        raise ValueError("Enter a valid https:// image URL.")
    if not _is_safe_public_url(clean):
        raise ValueError("URL host is not a valid public address.")
    data_url = await _fetch_safe_image_as_data_url(clean)
    if not data_url:
        raise ValueError("Could not download a valid JPG, PNG, or WebP photo from that URL.")
    return data_url


def _extract_pdf_columns(file_bytes: bytes) -> Tuple[bool, List[str], List[str]]:
    """Inspect PyMuPDF block coordinates to detect LinkedIn 'Save to PDF' 2-column exports."""
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    sidebar_lines: List[str] = []
    main_lines: List[str] = []
    all_raw_lines: List[str] = []

    try:
        for page in doc:
            page_w = page.rect.width or 595.0
            blocks = page.get_text("blocks")
            text_blocks = [b for b in blocks if len(b) >= 7 and b[6] == 0 and str(b[4]).strip()]
            # LinkedIn PDF sidebar occupies x0 roughly < 36% of page width
            sb = sorted(
                [b for b in text_blocks if b[0] < page_w * 0.34 and b[2] < page_w * 0.44],
                key=lambda b: (round(b[1], 1), b[0]),
            )
            mb = sorted(
                [b for b in text_blocks if not (b[0] < page_w * 0.34 and b[2] < page_w * 0.44)],
                key=lambda b: (round(b[1], 1), b[0]),
            )

            for b in sb:
                for ln in str(b[4]).splitlines():
                    s = ln.strip()
                    if s and not PAGE_FOOTER_RE.match(s):
                        sidebar_lines.append(s)
            for b in mb:
                for ln in str(b[4]).splitlines():
                    s = ln.strip()
                    if s and not PAGE_FOOTER_RE.match(s):
                        main_lines.append(s)
            for b in sorted(text_blocks, key=lambda blk: (round(blk[1], 1), blk[0])):
                for ln in str(b[4]).splitlines():
                    s = ln.strip()
                    if s:
                        all_raw_lines.append(s)
    finally:
        doc.close()

    joined_lower = "\n".join(all_raw_lines).lower()
    sidebar_lower = "\n".join(sidebar_lines).lower()
    is_linkedin = (
        ("linkedin.com/in/" in joined_lower or "top skills" in sidebar_lower)
        and len(sidebar_lines) >= 2
        and len(main_lines) >= 3
        and ("contact" in sidebar_lower or "top skills" in sidebar_lower or "page 1 of" in joined_lower)
    )
    return is_linkedin, sidebar_lines, main_lines


def parse_linkedin_pdf(file_bytes: bytes) -> Tuple[ResumeContent, str]:
    """Parse a LinkedIn 'Save to PDF' export, falling back to generic resume parser if needed."""
    is_li, sidebar_lines, main_lines = _extract_pdf_columns(file_bytes)
    extracted_photo = _extract_portrait_from_pdf(file_bytes)
    if not is_li:
        diag = extract_text_from_pdf(file_bytes)
        if not diag.raw_text.strip():
            raise ValueError("Could not extract readable text from this PDF file.")
        parsed = parse_text_to_resume_content(diag.raw_text)
        if extracted_photo and not parsed.personal_info.profile_photo:
            parsed.personal_info.profile_photo = extracted_photo
        parsed.technical_skills = _categorize_skills(
            [sk for cat in parsed.technical_skills for sk in cat.skills]
        ) if parsed.technical_skills else _categorize_skills([])
        return parsed, "generic_pdf"

    personal = PersonalInfo(profile_photo=extracted_photo)
    flat_skills: List[str] = []
    languages: List[LanguageItem] = []
    certifications: List[CertificationItem] = []
    achievements: List[AchievementItem] = []

    # 1. Parse Left Sidebar (Contact, Top Skills, Languages, Certifications, Honors-Awards)
    sb_section: Optional[str] = None
    sb_headings = {
        "contact": "contact",
        "top skills": "skills",
        "languages": "languages",
        "certifications": "certifications",
        "honors-awards": "achievements",
        "publications": "publications",
    }
    contact_buf: List[str] = []
    i = 0
    while i < len(sidebar_lines):
        line = sidebar_lines[i]
        low = line.lower().strip(":")
        if low in sb_headings:
            sb_section = sb_headings[low]
            i += 1
            continue

        if sb_section == "contact":
            # LinkedIn wraps long URLs across consecutive lines ending with "(LinkedIn)" etc.
            if line.startswith("(") and contact_buf:
                contact_buf[-1] = f"{contact_buf[-1]} {line}"
            elif contact_buf and (
                contact_buf[-1].endswith("/")
                or contact_buf[-1].endswith("-")
                or ("linkedin.com" in contact_buf[-1].lower() and "(linkedin)" not in contact_buf[-1].lower() and "@" not in line)
            ):
                if "(linkedin)" in line.lower() or not line.startswith(("+", "www.", "http")):
                    contact_buf[-1] = f"{contact_buf[-1]}{line}"
                else:
                    contact_buf.append(line)
            else:
                contact_buf.append(line)
        elif sb_section == "skills":
            flat_skills.append(line.lstrip("•-* ").strip())
        elif sb_section == "languages":
            m = re.match(r"^([^(]+)\(([^)]+)\)$", line)
            if m:
                languages.append(LanguageItem(language=m.group(1).strip(), proficiency=m.group(2).strip()))
            else:
                languages.append(LanguageItem(language=line))
        elif sb_section == "certifications":
            certifications.append(CertificationItem(name=line))
        elif sb_section == "achievements":
            achievements.append(AchievementItem(title=line))
        i += 1

    for entry in contact_buf:
        cleaned = re.sub(r"\s*\((?:LinkedIn|Personal|Portfolio|Company|Blog|Other|Work|Home|Mobile)\)\s*", "", entry, flags=re.I).strip()
        email_m = EMAIL_RE.search(cleaned)
        if email_m:
            personal.email = email_m.group(0)
            continue
        li_m = LINKEDIN_RE.search(cleaned)
        if li_m:
            _assign_url(personal, li_m.group(0))
            continue
        gh_m = GITHUB_RE.search(cleaned)
        if gh_m:
            _assign_url(personal, gh_m.group(0))
            continue
        url_m = URL_RE.search(cleaned) or re.match(
            r"^(?:www\.[^\s]+|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+(?:/[^\s]*)?)$",
            cleaned,
            re.I,
        )
        if url_m and "," not in cleaned and " " not in cleaned:
            _assign_url(personal, cleaned)
            continue
        phone_m = PHONE_RE.search(cleaned)
        if phone_m and sum(c.isdigit() for c in cleaned) >= 7:
            personal.phone = cleaned
            continue
        if not personal.location and len(cleaned) <= 80:
            personal.location = cleaned

    # 2. Parse Main Column (Header -> Summary -> Experience -> Education -> Projects)
    main_headings = {
        "summary": "summary",
        "experience": "experience",
        "education": "education",
        "projects": "projects",
        "certifications": "certifications",
        "skills": "skills",
    }
    header_lines: List[str] = []
    buckets: Dict[str, List[str]] = {v: [] for v in main_headings.values()}
    cur_sec: Optional[str] = None
    for line in main_lines:
        low = line.lower().strip(":")
        if low in main_headings:
            cur_sec = main_headings[low]
            continue
        if cur_sec is None:
            header_lines.append(line)
        else:
            buckets[cur_sec].append(line)

    if header_lines:
        personal.full_name = header_lines[0]
        if len(header_lines) >= 2:
            # Last header line is often location (e.g. "San Francisco, California, United States")
            if len(header_lines) >= 3 and ("," in header_lines[-1] or len(header_lines[-1].split()) <= 5):
                if not personal.location:
                    personal.location = header_lines[-1]
                personal.target_title = " ".join(header_lines[1:-1]).strip()
            else:
                personal.target_title = " ".join(header_lines[1:]).strip()

    summary = " ".join(buckets["summary"]).strip()

    # Parse Experience blocks from LinkedIn PDF main column
    def _looks_like_company_name(line: str, prev_line: str = "") -> bool:
        s = line.strip()
        if not s or len(s) > 75 or len(s.split()) > 9:
            return False
        if s.startswith(("•", "-", "*", "▪")) or s[0].islower():
            return False
        if s.endswith((".", ",")) and not re.search(r"\b(?:Inc|Ltd|LLC|Corp|Co|Pvt|LLP)\.$", s, re.I):
            return False
        # Avoid splitting mid-sentence wrapped lines as a new company
        if prev_line and not prev_line.rstrip().endswith((".", "!", "?", ":")):
            return False
        return True

    def _append_bullet_line(bullets_list: List[str], raw: str) -> None:
        stripped = raw.strip()
        if not stripped:
            return
        has_bullet_marker = stripped.startswith(("•", "-", "*", "▪", "◦"))
        clean = stripped.lstrip("•-*▪◦ ").strip()
        if not clean:
            return
        if has_bullet_marker or not bullets_list:
            bullets_list.append(clean)
        elif bullets_list[-1].rstrip().endswith((".", "!", "?")):
            bullets_list.append(clean)
        else:
            bullets_list[-1] = f"{bullets_list[-1]} {clean}"

    def _collect_bullets(start_idx: int) -> Tuple[List[str], int]:
        bullets_list: List[str] = []
        cur_i = start_idx
        prev_raw = ""
        while cur_i < len(exp_lines):
            if cur_i + 1 < len(exp_lines) and DATE_RANGE_RE.match(exp_lines[cur_i + 1]):
                break
            if (
                cur_i + 3 < len(exp_lines)
                and DURATION_ONLY_RE.match(exp_lines[cur_i + 1])
                and DATE_RANGE_RE.match(exp_lines[cur_i + 3])
            ):
                break
            if (
                cur_i + 2 < len(exp_lines)
                and DATE_RANGE_RE.match(exp_lines[cur_i + 2])
                and _looks_like_company_name(exp_lines[cur_i], prev_raw)
            ):
                break
            _append_bullet_line(bullets_list, exp_lines[cur_i])
            prev_raw = exp_lines[cur_i]
            cur_i += 1
        return bullets_list, cur_i

    experiences: List[WorkExperienceItem] = []
    exp_lines = buckets["experience"]
    current_company = ""
    idx = 0
    while idx < len(exp_lines):
        if idx + 1 < len(exp_lines) and DATE_RANGE_RE.match(exp_lines[idx + 1]):
            job_title = exp_lines[idx]
            start_d, end_d, is_curr = _split_date_range(exp_lines[idx + 1])
            company = current_company or ""
            idx += 2
            loc = ""
            if idx < len(exp_lines) and not DATE_RANGE_RE.match(exp_lines[idx]) and not exp_lines[idx].startswith(("•", "-", "*")):
                if len(exp_lines[idx]) <= 55 and "," in exp_lines[idx] and not exp_lines[idx].endswith("."):
                    loc = exp_lines[idx]
                    idx += 1
            bullets, idx = _collect_bullets(idx)
            experiences.append(
                WorkExperienceItem(
                    job_title=job_title,
                    company=company,
                    location=loc,
                    start_date=start_d,
                    end_date=end_d,
                    is_current=is_curr,
                    bullets=bullets,
                )
            )
            continue
        elif (
            idx + 2 < len(exp_lines)
            and DATE_RANGE_RE.match(exp_lines[idx + 2])
            and _looks_like_company_name(exp_lines[idx])
        ):
            current_company = exp_lines[idx]
            job_title = exp_lines[idx + 1]
            start_d, end_d, is_curr = _split_date_range(exp_lines[idx + 2])
            idx += 3
            loc = ""
            if idx < len(exp_lines) and len(exp_lines[idx]) <= 55 and "," in exp_lines[idx] and not exp_lines[idx].endswith("."):
                loc = exp_lines[idx]
                idx += 1
            bullets, idx = _collect_bullets(idx)
            experiences.append(
                WorkExperienceItem(
                    job_title=job_title,
                    company=current_company,
                    location=loc,
                    start_date=start_d,
                    end_date=end_d,
                    is_current=is_curr,
                    bullets=bullets,
                )
            )
            continue
        elif idx + 1 < len(exp_lines) and DURATION_ONLY_RE.match(exp_lines[idx + 1]):
            current_company = exp_lines[idx]
            idx += 2
            continue
        else:
            if experiences:
                _append_bullet_line(experiences[-1].bullets, exp_lines[idx])
            idx += 1

    # Parse Education blocks from LinkedIn PDF main column
    education_items: List[EducationItem] = []
    edu_lines = buckets["education"]
    e_idx = 0
    while e_idx < len(edu_lines):
        institution = edu_lines[e_idx]
        degree = ""
        start_y = ""
        end_y = ""
        gpa = ""
        if e_idx + 1 < len(edu_lines):
            next_ln = edu_lines[e_idx + 1]
            ym = re.search(r"\(([^)]*\d{4}[^)]*)\)\s*$", next_ln)
            if ym:
                degree = next_ln[: ym.start()].rstrip(" ·,-")
                start_y, end_y, _ = _split_date_range(ym.group(1))
                e_idx += 2
            elif not re.search(r"(?:university|college|institute|school|academy)", next_ln, re.I):
                degree = next_ln
                e_idx += 2
                if e_idx < len(edu_lines) and re.search(r"\b(?:19|20)\d{2}\b", edu_lines[e_idx]):
                    start_y, end_y, _ = _split_date_range(edu_lines[e_idx].strip("() "))
                    e_idx += 1
            else:
                e_idx += 1
        else:
            e_idx += 1

        if e_idx < len(edu_lines) and re.search(r"(?:gpa|cgpa|grade)\s*:", edu_lines[e_idx], re.I):
            gpa = re.sub(r"^(?:gpa|cgpa|grade)\s*:\s*", "", edu_lines[e_idx], flags=re.I).strip()
            e_idx += 1

        education_items.append(
            EducationItem(
                degree=degree or institution,
                institution=institution if degree else "",
                start_date=start_y,
                end_date=end_y,
                gpa=gpa,
            )
        )

    projects: List[ProjectItem] = []
    for p_ln in buckets["projects"]:
        if p_ln.strip():
            projects.append(ProjectItem(name=p_ln.strip()))

    for c_ln in buckets["certifications"]:
        if c_ln.strip():
            certifications.append(CertificationItem(name=c_ln.strip()))

    if buckets["skills"]:
        flat_skills.extend(s.strip() for s in re.split(r"[,;|•]", " ".join(buckets["skills"])) if s.strip())

    return (
        ResumeContent(
            personal_info=personal,
            professional_summary=summary,
            work_experience=experiences,
            education=education_items,
            technical_skills=_categorize_skills(flat_skills),
            projects=projects,
            certifications=certifications,
            achievements=achievements,
            languages=languages,
        ),
        "linkedin_pdf",
    )


def _read_csv_rows(raw_bytes: bytes) -> List[Dict[str, str]]:
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    lines = text.splitlines()
    # Skip LinkedIn optional notes header lines if first line has no commas or starts with "Notes:"
    start_idx = 0
    for idx, ln in enumerate(lines[:5]):
        if "," in ln and not ln.lower().startswith("notes:"):
            start_idx = idx
            break
    reader = csv.DictReader(lines[start_idx:])
    return [{(k or "").strip(): (v or "").strip() for k, v in row.items()} for row in reader]


def parse_linkedin_zip_or_csv(file_bytes: bytes, filename: str) -> ResumeContent:
    """Parse an official LinkedIn Data Export archive (.zip) or individual LinkedIn CSV file."""
    tables: Dict[str, List[Dict[str, str]]] = {}
    extracted_photo = ""

    if filename.lower().endswith(".zip"):
        image_candidates: List[Tuple[int, str]] = []
        with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
            for member in zf.namelist():
                if member.endswith("/"):
                    continue
                low_member = member.lower()
                if low_member.endswith(".csv"):
                    base = member.rsplit("/", 1)[-1].lower()
                    tables[base] = _read_csv_rows(zf.read(member))
                elif low_member.endswith((".jpg", ".jpeg", ".png", ".webp")):
                    data_url = _process_image_bytes_to_data_url(zf.read(member))
                    if data_url:
                        priority = 0 if any(k in low_member for k in ("profile", "photo", "avatar", "headshot")) else 1
                        image_candidates.append((priority, data_url))
        if image_candidates:
            image_candidates.sort(key=lambda x: x[0])
            extracted_photo = image_candidates[0][1]
    elif filename.lower().endswith(".csv"):
        base = filename.rsplit("/", 1)[-1].rsplit("\\", 1)[-1].lower()
        tables[base] = _read_csv_rows(file_bytes)
    else:
        raise ValueError("Unsupported archive format. Upload a LinkedIn .zip export or .csv file.")

    personal = PersonalInfo(profile_photo=extracted_photo)
    summary = ""
    experiences: List[WorkExperienceItem] = []
    education_items: List[EducationItem] = []
    flat_skills: List[str] = []
    projects: List[ProjectItem] = []
    certifications: List[CertificationItem] = []
    languages: List[LanguageItem] = []

    if "profile.csv" in tables and tables["profile.csv"]:
        row = tables["profile.csv"][0]
        first = row.get("First Name", "")
        last = row.get("Last Name", "")
        personal.full_name = f"{first} {last}".strip()
        personal.target_title = row.get("Headline", "")
        personal.location = row.get("Geo Location", "") or row.get("Address", "")
        summary = row.get("Summary", "")
        websites_raw = row.get("Websites", "")
        for part in re.findall(r"https?://[^\s,\]]+|(?:www\.)?[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:/[^\s,\]]*)?", websites_raw):
            _assign_url(personal, part)

    if "email addresses.csv" in tables:
        emails = tables["email addresses.csv"]
        primary = next((r.get("Email Address", "") for r in emails if r.get("Primary", "").lower() == "yes"), "")
        personal.email = primary or (emails[0].get("Email Address", "") if emails else "")

    if "phonenumbers.csv" in tables and tables["phonenumbers.csv"]:
        personal.phone = tables["phonenumbers.csv"][0].get("Number", "")

    for row in tables.get("positions.csv", []):
        desc = row.get("Description", "")
        bullets = [ln.lstrip("•-* ").strip() for ln in desc.splitlines() if ln.strip()] if desc else []
        finished = row.get("Finished On", "")
        is_curr = not finished or finished.lower() in {"present", "current"}
        experiences.append(
            WorkExperienceItem(
                job_title=row.get("Title", ""),
                company=row.get("Company Name", ""),
                location=row.get("Location", ""),
                start_date=row.get("Started On", ""),
                end_date="Present" if is_curr else finished,
                is_current=is_curr,
                bullets=bullets,
            )
        )

    for row in tables.get("education.csv", []):
        notes = row.get("Notes", "")
        gpa_match = re.search(r"(?:cgpa|gpa|grade)\s*[:=]?\s*([0-9.]+(?:\s*/\s*[0-9.]+)?)", notes, re.I)
        education_items.append(
            EducationItem(
                degree=row.get("Degree Name", "") or row.get("School Name", ""),
                institution=row.get("School Name", ""),
                start_date=row.get("Start Date", ""),
                end_date=row.get("End Date", ""),
                gpa=gpa_match.group(1) if gpa_match else "",
                honors=row.get("Activities", ""),
                coursework=notes if not gpa_match else "",
            )
        )

    for row in tables.get("skills.csv", []):
        name = row.get("Name", "")
        if name:
            flat_skills.append(name)

    for row in tables.get("projects.csv", []):
        projects.append(
            ProjectItem(
                name=row.get("Title", ""),
                description=row.get("Description", ""),
                url=row.get("Url", ""),
                start_date=row.get("Started On", ""),
                end_date=row.get("Finished On", ""),
            )
        )

    for row in tables.get("certifications.csv", []):
        certifications.append(
            CertificationItem(
                name=row.get("Name", ""),
                issuer=row.get("Authority", ""),
                issue_date=row.get("Started On", ""),
                expiry_date=row.get("Finished On", ""),
                credential_id=row.get("License Number", ""),
                credential_url=row.get("Url", ""),
            )
        )

    for row in tables.get("languages.csv", []):
        if row.get("Name"):
            languages.append(
                LanguageItem(language=row["Name"], proficiency=row.get("Proficiency", "Professional Working"))
            )

    return ResumeContent(
        personal_info=personal,
        professional_summary=summary,
        work_experience=experiences,
        education=education_items,
        technical_skills=_categorize_skills(flat_skills),
        projects=projects,
        certifications=certifications,
        languages=languages,
    )


def parse_linkedin_pasted_text(raw_text: str) -> ResumeContent:
    """Parse text copied directly from a LinkedIn profile page in a browser."""
    noise_exact = {
        "skip to main content", "home", "my network", "jobs", "messaging", "notifications",
        "me", "for business", "open to", "add profile section", "enhance profile",
        "resources", "more", "connect", "message", "follow", "endorsed", "endorse",
        "see credential", "show credential", "show project", "contact info", "about",
        "activity", "highlights", "analytics", "services",
    }
    noise_patterns = [
        re.compile(r"^\d+\+?\s+(?:connections?|followers?|endorsements?)$", re.I),
        re.compile(r"^·\s*(?:1st|2nd|3rd)$", re.I),
        re.compile(r"^show all\s+\d+", re.I),
        re.compile(r"^endorsed by\s+", re.I),
        re.compile(r"^associated with\s+", re.I),
    ]

    raw_lines = [ln.strip() for ln in normalize_whitespace(raw_text).splitlines() if ln.strip()]
    # Deduplicate consecutive identical lines (LinkedIn hidden accessibility spans duplicate text)
    lines: List[str] = []
    for ln in raw_lines:
        low = ln.lower()
        if low in noise_exact or any(p.match(ln) for p in noise_patterns):
            if low == "about":
                lines.append(ln)
            continue
        if lines and lines[-1] == ln:
            continue
        lines.append(ln)

    personal = PersonalInfo()
    email_m = EMAIL_RE.search(raw_text)
    phone_m = PHONE_RE.search(raw_text)
    li_m = LINKEDIN_RE.search(raw_text)
    gh_m = GITHUB_RE.search(raw_text)
    if email_m:
        personal.email = email_m.group(0)
    if phone_m and sum(c.isdigit() for c in phone_m.group(0)) >= 7:
        personal.phone = phone_m.group(0).strip()
    if li_m:
        _assign_url(personal, li_m.group(0))
    if gh_m:
        _assign_url(personal, gh_m.group(0))

    section_map = {
        "about": "summary",
        "summary": "summary",
        "experience": "experience",
        "education": "education",
        "skills": "skills",
        "projects": "projects",
        "licenses & certifications": "certifications",
        "certifications": "certifications",
        "languages": "languages",
        "honors & awards": "achievements",
    }

    header: List[str] = []
    buckets: Dict[str, List[str]] = {v: [] for v in section_map.values()}
    cur: Optional[str] = None
    for ln in lines:
        low = ln.lower().strip(":")
        if low in section_map:
            cur = section_map[low]
            continue
        if cur is None:
            header.append(ln)
        else:
            buckets[cur].append(ln)

    clean_header = [
        h for h in header
        if not EMAIL_RE.search(h) and not URL_RE.search(h) and len(h) <= 140
    ]
    if clean_header:
        personal.full_name = re.sub(r"\s*\([^)]+\)\s*$", "", clean_header[0]).strip()
        if len(clean_header) >= 2:
            personal.target_title = clean_header[1]
        if len(clean_header) >= 3:
            personal.location = clean_header[2]

    summary = " ".join(buckets["summary"]).strip()

    experiences: List[WorkExperienceItem] = []
    exp_lines = buckets["experience"]
    i = 0
    while i < len(exp_lines):
        if i + 2 < len(exp_lines) and LINKEDIN_PASTE_DATE_RE.match(exp_lines[i + 2]):
            job_title = exp_lines[i]
            company = re.sub(r"\s*·\s*(?:Full-time|Part-time|Internship|Contract|Freelance).*$", "", exp_lines[i + 1], flags=re.I).strip()
            start_d, end_d, is_curr = _split_date_range(exp_lines[i + 2])
            i += 3
            loc = ""
            if i < len(exp_lines) and not LINKEDIN_PASTE_DATE_RE.match(exp_lines[i]) and "," in exp_lines[i] and len(exp_lines[i]) <= 60:
                loc = exp_lines[i]
                i += 1
            bullets: List[str] = []
            while i < len(exp_lines):
                if i + 2 < len(exp_lines) and LINKEDIN_PASTE_DATE_RE.match(exp_lines[i + 2]):
                    break
                if i + 1 < len(exp_lines) and LINKEDIN_PASTE_DATE_RE.match(exp_lines[i + 1]):
                    break
                b = exp_lines[i].lstrip("•-* ").strip()
                if b and not b.lower().startswith("skills:"):
                    bullets.append(b)
                i += 1
            experiences.append(
                WorkExperienceItem(
                    job_title=job_title,
                    company=company,
                    location=loc,
                    start_date=start_d,
                    end_date=end_d,
                    is_current=is_curr,
                    bullets=bullets,
                )
            )
            continue
        i += 1

    education_items: List[EducationItem] = []
    edu_lines = buckets["education"]
    j = 0
    while j < len(edu_lines):
        inst = edu_lines[j]
        deg = edu_lines[j + 1] if j + 1 < len(edu_lines) else ""
        dates = ""
        gpa = ""
        step = 2 if deg else 1
        if j + 2 < len(edu_lines) and re.search(r"\b(?:19|20)\d{2}\b", edu_lines[j + 2]):
            dates = edu_lines[j + 2]
            step = 3
        if j + step < len(edu_lines) and re.search(r"(?:grade|cgpa|gpa)\s*:", edu_lines[j + step], re.I):
            gpa = re.sub(r"^(?:grade|cgpa|gpa)\s*:\s*", "", edu_lines[j + step], flags=re.I).strip()
            step += 1
        start_y, end_y, _ = _split_date_range(dates) if dates else ("", "", False)
        education_items.append(
            EducationItem(degree=deg or inst, institution=inst if deg else "", start_date=start_y, end_date=end_y, gpa=gpa)
        )
        j += step

    projects: List[ProjectItem] = []
    p_lines = buckets["projects"]
    k = 0
    while k < len(p_lines):
        name = p_lines[k]
        desc = ""
        url = ""
        k += 1
        while k < len(p_lines) and not re.match(r"^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4})", p_lines[k]):
            if URL_RE.search(p_lines[k]):
                url = URL_RE.search(p_lines[k]).group(0)  # type: ignore[union-attr]
            else:
                desc = (desc + " " + p_lines[k]).strip()
            k += 1
            if len(desc) > 200:
                break
        projects.append(ProjectItem(name=name, description=desc, url=url))

    certifications: List[CertificationItem] = []
    c_lines = buckets["certifications"]
    c_i = 0
    while c_i < len(c_lines):
        c_name = c_lines[c_i]
        c_issuer = c_lines[c_i + 1] if c_i + 1 < len(c_lines) and not c_lines[c_i + 1].lower().startswith("issued") else ""
        step = 2 if c_issuer else 1
        c_date = ""
        if c_i + step < len(c_lines) and c_lines[c_i + step].lower().startswith("issued"):
            c_date = re.sub(r"^issued\s+", "", c_lines[c_i + step], flags=re.I).strip()
            step += 1
        certifications.append(CertificationItem(name=c_name, issuer=c_issuer, issue_date=c_date))
        c_i += step

    flat_skills = [
        ln.lstrip("•-* ").strip()
        for ln in buckets["skills"]
        if len(ln) <= 60 and not ln.lower().startswith("passed linkedin")
    ]

    languages = [
        LanguageItem(language=ln)
        for ln in buckets["languages"]
        if len(ln) <= 45
    ]

    return ResumeContent(
        personal_info=personal,
        professional_summary=summary,
        work_experience=experiences,
        education=education_items,
        technical_skills=_categorize_skills(flat_skills),
        projects=projects,
        certifications=certifications,
        languages=languages,
    )


def _extract_meta(page_html: str, prop: str) -> str:
    m = re.search(
        rf'<meta[^>]+(?:property|name)=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']+)["\']',
        page_html,
        re.I,
    )
    if not m:
        m = re.search(
            rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{re.escape(prop)}["\']',
            page_html,
            re.I,
        )
    return html_lib.unescape(m.group(1)).strip() if m else ""


async def fetch_public_linkedin_url(profile_url: str) -> Dict[str, Any]:
    """
    Attempt a compliant, unauthenticated fetch of public LinkedIn metadata (JSON-LD / OpenGraph).
    Does NOT spoof identities, solve CAPTCHAs, or bypass LinkedIn authwalls.
    """
    raw = profile_url.strip()
    m = LINKEDIN_PROFILE_URL_RE.match(raw)
    if not m:
        raise ValueError("Enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/username).")

    slug = m.group(1).strip("/")
    normalized_url = f"https://www.linkedin.com/in/{slug}"
    personal = PersonalInfo(linkedin=normalized_url)

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            resp = await client.get(
                normalized_url,
                headers={"Accept": "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9"},
            )
    except httpx.HTTPError as exc:
        return {
            "status": "network_error",
            "message": (
                f"Could not reach LinkedIn ({exc.__class__.__name__}). Your LinkedIn URL was added; "
                "use 'LinkedIn Save to PDF', 'Data Export (.zip)', or 'Paste Profile' to import all sections."
            ),
            "imported_fields": ["linkedin"],
            "content": ResumeContent(personal_info=personal, technical_skills=_categorize_skills([])),
        }

    final_url = str(resp.url).lower()
    if resp.status_code in {401, 403, 999} or "/authwall" in final_url or "/login" in final_url or "/checkpoint" in final_url:
        return {
            "status": "authwall_blocked",
            "message": (
                f"LinkedIn blocked automated access (HTTP {resp.status_code} / login wall). "
                "To import every section cleanly without manual typing, open your profile on LinkedIn -> "
                "'Resources / More' -> 'Save to PDF' and upload Profile.pdf here (or upload your LinkedIn Data Export .zip)."
            ),
            "imported_fields": ["linkedin"],
            "content": ResumeContent(personal_info=personal, technical_skills=_categorize_skills([])),
        }

    body = resp.text or ""
    imported_fields: List[str] = ["linkedin"]
    summary = ""
    experiences: List[WorkExperienceItem] = []
    education_items: List[EducationItem] = []
    candidate_image_url = ""

    # Try JSON-LD Person schema if publicly served
    for ld_match in re.finditer(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', body, re.I | re.S):
        try:
            data = json.loads(ld_match.group(1).strip())
            nodes = data.get("@graph", [data]) if isinstance(data, dict) else (data if isinstance(data, list) else [])
            for node in nodes:
                if not isinstance(node, dict):
                    continue
                if node.get("@type") == "Person" or "Person" in str(node.get("@type", "")):
                    if node.get("name"):
                        personal.full_name = str(node["name"]).strip()
                        imported_fields.append("full_name")
                    if node.get("jobTitle"):
                        jt = node["jobTitle"]
                        personal.target_title = ", ".join(jt) if isinstance(jt, list) else str(jt)
                        imported_fields.append("target_title")
                    if node.get("description"):
                        summary = str(node["description"]).strip()
                        imported_fields.append("professional_summary")
                    if not candidate_image_url and node.get("image"):
                        img_val = node["image"]
                        if isinstance(img_val, dict):
                            candidate_image_url = str(img_val.get("contentUrl") or img_val.get("url") or "").strip()
                        elif isinstance(img_val, str):
                            candidate_image_url = img_val.strip()
                    addr = node.get("address")
                    if isinstance(addr, dict):
                        loc = ", ".join(x for x in [addr.get("addressLocality"), addr.get("addressRegion"), addr.get("addressCountry")] if x)
                        if loc:
                            personal.location = loc
                            imported_fields.append("location")
                    for work in node.get("worksFor", []) if isinstance(node.get("worksFor"), list) else ([node["worksFor"]] if isinstance(node.get("worksFor"), dict) else []):
                        if isinstance(work, dict) and work.get("name"):
                            experiences.append(WorkExperienceItem(company=str(work["name"])))
                    for edu in node.get("alumniOf", []) if isinstance(node.get("alumniOf"), list) else ([node["alumniOf"]] if isinstance(node.get("alumniOf"), dict) else []):
                        if isinstance(edu, dict) and edu.get("name"):
                            education_items.append(EducationItem(institution=str(edu["name"])))
        except Exception:
            continue

    # Try OpenGraph fallback if JSON-LD wasn't present
    og_title = _extract_meta(body, "og:title")
    og_desc = _extract_meta(body, "og:description")
    og_image = _extract_meta(body, "og:image")
    if not candidate_image_url and og_image:
        candidate_image_url = og_image
    if candidate_image_url:
        photo_data_url = await _fetch_safe_image_as_data_url(candidate_image_url)
        if photo_data_url:
            personal.profile_photo = photo_data_url
            imported_fields.append("profile_photo")

    if not personal.full_name and og_title and "sign in" not in og_title.lower() and "linkedin" != og_title.lower().strip():
        cleaned_title = re.sub(r"\s*[-|]\s*LinkedIn.*$", "", og_title, flags=re.I).strip()
        if " - " in cleaned_title:
            name_part, role_part = cleaned_title.split(" - ", 1)
            personal.full_name = name_part.strip()
            if not personal.target_title:
                personal.target_title = role_part.strip()
        else:
            personal.full_name = cleaned_title
        if personal.full_name:
            imported_fields.append("full_name")
    if not summary and og_desc and "join linkedin" not in og_desc.lower():
        summary = og_desc
        imported_fields.append("professional_summary")

    if len(imported_fields) <= 1:
        return {
            "status": "authwall_blocked",
            "message": (
                "LinkedIn did not expose public profile details without authentication. "
                "Your LinkedIn URL was added—please upload your LinkedIn 'Save to PDF' file, Data Export (.zip), or paste your profile text to auto-fill all sections."
            ),
            "imported_fields": imported_fields,
            "content": ResumeContent(personal_info=personal, technical_skills=_categorize_skills([])),
        }

    return {
        "status": "partial",
        "message": (
            f"Fetched public metadata ({', '.join(imported_fields)}) from LinkedIn. "
            "For full work experience, skills, certifications, and email (which LinkedIn keeps behind sign-in), upload your LinkedIn 'Save to PDF' or Data Export (.zip)."
        ),
        "imported_fields": list(dict.fromkeys(imported_fields)),
        "content": ResumeContent(
            personal_info=personal,
            professional_summary=summary,
            work_experience=experiences,
            education=education_items,
            technical_skills=_categorize_skills([]),
        ),
    }


async def exchange_linkedin_oauth_code(code: str, client_id: str, client_secret: str, redirect_uri: str) -> ResumeContent:
    """Exchange official LinkedIn OpenID Connect authorization code for basic member profile."""
    async with httpx.AsyncClient(timeout=12.0) as client:
        token_resp = await client.post(
            "https://www.linkedin.com/oauth/v2/accessToken",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
                "client_id": client_id,
                "client_secret": client_secret,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        token_resp.raise_for_status()
        access_token = token_resp.json()["access_token"]

        userinfo_resp = await client.get(
            "https://api.linkedin.com/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        userinfo_resp.raise_for_status()
        info = userinfo_resp.json()

        photo_data_url = ""
        if info.get("picture"):
            try:
                pic_resp = await client.get(info["picture"])
                if pic_resp.status_code == 200 and len(pic_resp.content) <= 2_000_000:
                    ctype = pic_resp.headers.get("Content-Type", "image/jpeg").split(";")[0]
                    photo_data_url = f"data:{ctype};base64,{base64.b64encode(pic_resp.content).decode('ascii')}"
            except Exception:
                pass

    return ResumeContent(
        personal_info=PersonalInfo(
            full_name=info.get("name", ""),
            email=info.get("email", ""),
            profile_photo=photo_data_url,
        ),
        technical_skills=_categorize_skills([]),
    )
