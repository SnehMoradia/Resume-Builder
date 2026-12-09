from functools import lru_cache
import re
from typing import Any, Dict, List, Optional, Tuple
import uuid

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import get_settings
from app.schemas.ats import (
    CategoryScore,
    ChecklistItem,
    FormattingIssue,
    RecommendationItem,
)
from app.schemas.resume import ResumeContent
from app.services.keyword_extractor import (
    STRONG_ACTION_VERBS,
    WEAK_PHRASES,
    extract_keywords_from_jd,
    extract_skills_from_text,
    infer_role_default_skills,
)
from app.services.resume_parser import (
    EMAIL_RE,
    METRIC_RE,
    PHONE_RE,
    ParsedResumeDiagnostics,
    analyze_raw_resume_structure,
)
from app.utils.text_utils import flatten_resume_skills, resume_content_to_text


CATEGORY_WEIGHTS: Dict[str, Tuple[str, int]] = {
    "keyword_matching": ("Keyword Matching", 30),
    "skills_matching": ("Skills Matching", 20),
    "work_experience": ("Work Experience Relevance", 15),
    "education": ("Education & Qualifications", 10),
    "resume_structure": ("Resume Structure", 10),
    "formatting_readability": ("Formatting & Readability", 10),
    "action_verbs_achievements": ("Action Verbs & Achievements", 5),
}

DISCLAIMER_TEXT = (
    "This ATS score is an estimated compatibility metric calculated from keyword overlap, "
    "skills alignment, semantic similarity, structural completeness, and formatting heuristics. "
    "It is NOT an actual proprietary score from a specific employer's ATS platform."
)


@lru_cache(maxsize=1)
def _load_sentence_transformer():
    settings = get_settings()
    if not settings.ENABLE_SENTENCE_TRANSFORMERS:
        return None
    try:
        from sentence_transformers import SentenceTransformer

        # Load from local HuggingFace cache only so ATS requests never stall on external Hub checks
        return SentenceTransformer(settings.EMBEDDING_MODEL, local_files_only=True)
    except Exception:
        return None


def compute_semantic_similarity(text_a: str, text_b: str) -> Tuple[float, str]:
    """Compute semantic similarity [0..1] using Sentence Transformers with TF-IDF fallback."""
    if not text_a.strip() or not text_b.strip():
        return 0.0, "none"

    model = _load_sentence_transformer()
    if model is not None:
        try:
            embeddings = model.encode([text_a[:4000], text_b[:4000]], normalize_embeddings=True)
            sim = float((embeddings[0] * embeddings[1]).sum())
            return max(0.0, min(1.0, sim)), "sentence-transformers"
        except Exception:
            pass

    try:
        vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        mat = vec.fit_transform([text_a, text_b])
        sim = float(cosine_similarity(mat[0:1], mat[1:2])[0][0])
        return max(0.0, min(1.0, sim)), "tfidf-cosine"
    except Exception:
        return 0.0, "fallback"


def _status_for_score(score: float) -> str:
    if score >= 75:
        return "strong"
    if score >= 50:
        return "moderate"
    return "needs_work"


def _check_keyword_in_text(keyword: str, text_lower: str) -> bool:
    escaped = re.escape(keyword.lower())
    pattern = rf"(?<![a-z0-9_]){escaped}(?![a-z0-9_])"
    if re.search(pattern, text_lower):
        return True
    # Handle hyphen/space variants (e.g. full-stack vs full stack)
    alt = keyword.lower().replace("-", " ")
    if alt != keyword.lower() and alt in text_lower:
        return True
    return False


def analyze_resume_ats(
    *,
    resume_text: str,
    diagnostics: ParsedResumeDiagnostics,
    resume_content: Optional[ResumeContent] = None,
    target_job_title: str = "",
    job_description: str = "",
) -> Dict[str, Any]:
    """Run full weighted ATS analysis and return structured report dictionary."""
    diag = analyze_raw_resume_structure(diagnostics)
    text_lower = resume_text.lower()

    # 1. Keyword Matching (30%)
    target_keywords = extract_keywords_from_jd(job_description, target_job_title, top_n=28)
    matched_keywords: List[str] = []
    missing_keywords: List[str] = []
    for kw in target_keywords:
        if _check_keyword_in_text(kw, text_lower):
            matched_keywords.append(kw)
        else:
            missing_keywords.append(kw)

    if target_keywords:
        kw_ratio = len(matched_keywords) / len(target_keywords)
        # Curve moderately so 70% exact keyword coverage yields ~85+ score
        kw_score = min(100.0, round(kw_ratio * 115.0, 1))
    else:
        kw_score = 70.0

    # 2. Skills Matching (20%)
    resume_skills = extract_skills_from_text(resume_text)
    if resume_content:
        for sk in flatten_resume_skills(resume_content):
            if sk.lower() not in {r.lower() for r in resume_skills}:
                resume_skills.append(sk)

    jd_skills = extract_skills_from_text(f"{target_job_title}\n{job_description}")
    if not jd_skills:
        jd_skills = infer_role_default_skills(target_job_title)

    resume_skill_lowers = {s.lower() for s in resume_skills}
    matched_skills = [s for s in jd_skills if s.lower() in resume_skill_lowers]
    missing_skills = [s for s in jd_skills if s.lower() not in resume_skill_lowers]
    relevant_skills = resume_skills[:24]

    if jd_skills:
        skills_ratio = len(matched_skills) / len(jd_skills)
        skills_score = min(100.0, round(skills_ratio * 112.0, 1))
    else:
        skills_score = min(100.0, round(len(resume_skills) * 8.0, 1))

    # 3. Work Experience Relevance (15%)
    exp_text = resume_text
    exp_count = 0
    if resume_content and resume_content.work_experience:
        exp_count = len(resume_content.work_experience)
        exp_lines = []
        for e in resume_content.work_experience:
            exp_lines.append(f"{e.job_title} at {e.company} {' '.join(e.bullets)} {' '.join(e.technologies)}")
        exp_text = "\n".join(exp_lines)
    else:
        exp_count = 1 if "work_experience" in diag.detected_sections else 0

    jd_comparison_text = f"{target_job_title}\n{job_description}".strip() or f"{target_job_title} professional work experience"
    sem_sim, sim_engine = compute_semantic_similarity(exp_text, jd_comparison_text)
    # Map cosine similarity [0.15..0.75] smoothly into [30..100]
    sim_normalized = max(0.0, min(100.0, ((sem_sim - 0.12) / 0.58) * 100.0)) if jd_comparison_text else 70.0
    title_bonus = 0.0
    if target_job_title:
        title_tokens = [t for t in re.findall(r"[a-z]{3,}", target_job_title.lower()) if t not in {"the", "and", "for", "senior", "junior"}]
        if title_tokens:
            hits = sum(1 for t in title_tokens if t in exp_text.lower())
            title_bonus = (hits / len(title_tokens)) * 18.0
    depth_bonus = min(15.0, exp_count * 6.0)
    if exp_count == 0 and "work_experience" not in diag.detected_sections:
        exp_score = max(15.0, round(sim_normalized * 0.4, 1))
    else:
        exp_score = min(100.0, round(sim_normalized * 0.72 + title_bonus + depth_bonus, 1))

    # 4. Education & Qualifications (10%)
    has_edu_section = "education" in diag.detected_sections or (
        resume_content is not None and len(resume_content.education) > 0
    )
    has_cert_section = "certifications" in diag.detected_sections or (
        resume_content is not None and len(resume_content.certifications) > 0
    )
    degree_markers = re.findall(
        r"\b(?:b\.?s\.?|b\.?sc\.?|b\.?tech|b\.?e\.?|bachelor|m\.?s\.?|m\.?sc\.?|m\.?tech|mba|master|ph\.?d|doctorate|associate)\b",
        text_lower,
    )
    edu_score = 25.0
    if has_edu_section:
        edu_score += 45.0
    if degree_markers:
        edu_score += 20.0
    if has_cert_section:
        edu_score += 10.0
    # Check if JD specifically asks for Master/PhD/Bachelor and match
    if "master" in job_description.lower() and not any(d in text_lower for d in ("master", "m.s", "msc", "mba", "ph.d", "phd")):
        edu_score = max(40.0, edu_score - 15.0)
    edu_score = min(100.0, round(edu_score, 1))

    # 5. Resume Structure (10%)
    essential_sections = ["personal_info", "professional_summary", "work_experience", "education", "technical_skills"]
    nice_to_have = ["projects", "certifications", "achievements"]
    present_sections = set(diag.detected_sections)
    if resume_content:
        if resume_content.personal_info.email or resume_content.personal_info.phone:
            present_sections.add("personal_info")
        if resume_content.professional_summary.strip():
            present_sections.add("professional_summary")
        if resume_content.work_experience:
            present_sections.add("work_experience")
        if resume_content.education:
            present_sections.add("education")
        if flatten_resume_skills(resume_content):
            present_sections.add("technical_skills")
        if resume_content.projects:
            present_sections.add("projects")
        if resume_content.certifications:
            present_sections.add("certifications")
        if resume_content.achievements:
            present_sections.add("achievements")

    missing_sections = [s for s in essential_sections if s not in present_sections]
    essential_hits = sum(1 for s in essential_sections if s in present_sections)
    bonus_hits = sum(1 for s in nice_to_have if s in present_sections)
    structure_score = min(100.0, round((essential_hits / len(essential_sections)) * 85.0 + min(15.0, bonus_hits * 7.5), 1))

    # 6. Formatting & Readability (10%)
    formatting_issues: List[FormattingIssue] = []
    fmt_score = 100.0

    if not diag.has_selectable_text:
        fmt_score -= 45.0
        formatting_issues.append(
            FormattingIssue(
                severity="high",
                title="Non-Selectable or Scanned Text Detected",
                description="Very little selectable text was extracted. Scanned PDFs or image-based resumes often fail ATS parsing.",
                fix_hint="Export your resume as a text-selectable PDF or DOCX using our ATS-Safe PDF exporter.",
            )
        )
    if diag.is_multi_column:
        fmt_score -= 18.0
        formatting_issues.append(
            FormattingIssue(
                severity="medium",
                title="Multi-Column Layout Detected",
                description="Sidebars or multi-column grids can cause legacy ATS parsers to read lines out of order.",
                fix_hint="Switch to a single-column ATS template or enable ATS-Safe Export Mode.",
            )
        )
    if diag.has_tables:
        fmt_score -= 14.0
        formatting_issues.append(
            FormattingIssue(
                severity="medium",
                title="Tables Detected in Document",
                description="HTML/Word tables can scramble field extraction in older Applicant Tracking Systems.",
                fix_hint="Replace layout tables with clean single-column headings and bullet lists.",
            )
        )
    if diag.has_images:
        fmt_score -= 10.0
        formatting_issues.append(
            FormattingIssue(
                severity="low",
                title="Embedded Images or Graphics Detected",
                description="Headshots, icons, or skill-rating charts cannot be read by ATS parsers and inflate file size.",
                fix_hint="Remove decorative icons and charts for formal ATS submissions.",
            )
        )
    if diag.word_count < 180:
        fmt_score -= 22.0
        formatting_issues.append(
            FormattingIssue(
                severity="high",
                title="Resume Content Too Short",
                description=f"Only {diag.word_count} words detected. Most competitive resumes contain 350–800 words of concrete detail.",
                fix_hint="Expand work experience and project bullets with specific tools, scope, and results.",
            )
        )
    elif diag.word_count > 1200:
        fmt_score -= 10.0
        formatting_issues.append(
            FormattingIssue(
                severity="low",
                title="Resume Length May Be Too Dense",
                description=f"{diag.word_count} words detected across {diag.page_count} page(s). Concise 1–2 page resumes perform best.",
                fix_hint="Trim older or redundant bullets so key qualifications appear on page 1.",
            )
        )
    if not EMAIL_RE.search(resume_text) or not PHONE_RE.search(resume_text):
        fmt_score -= 12.0
        formatting_issues.append(
            FormattingIssue(
                severity="high",
                title="Incomplete Contact Information",
                description="Missing a clearly parsable email address or phone number in the document text.",
                fix_hint="Ensure your email and phone appear in plain text at the top (never inside an image or header box).",
            )
        )
    if len(diag.bullet_lines) < 3:
        fmt_score -= 10.0
        formatting_issues.append(
            FormattingIssue(
                severity="medium",
                title="Few Bullet Points Detected",
                description="Long narrative paragraphs are harder for recruiters and ATS keyword extractors to scan quickly.",
                fix_hint="Break experience descriptions into crisp 1–2 line achievement bullet points.",
            )
        )
    fmt_score = max(10.0, min(100.0, round(fmt_score, 1)))

    # 7. Action Verbs & Achievements (5%)
    bullets = diag.bullet_lines
    if bullets:
        strong_starts = sum(
            1
            for b in bullets
            if b.split() and re.sub(r"[^a-z]", "", b.split()[0].lower()) in STRONG_ACTION_VERBS
        )
        weak_hits = sum(1 for b in bullets if any(wp in b.lower() for wp in WEAK_PHRASES))
        metric_ratio = diag.quantified_bullets / len(bullets)
        verb_ratio = strong_starts / len(bullets)
        action_score = (verb_ratio * 55.0) + (min(1.0, metric_ratio * 2.0) * 45.0) - (weak_hits * 8.0)
        action_score = max(15.0, min(100.0, round(action_score, 1)))
    else:
        action_score = 25.0

    # Assemble Weighted Score
    raw_scores = {
        "keyword_matching": (kw_score, f"Matched {len(matched_keywords)} of {len(target_keywords)} priority JD keywords."),
        "skills_matching": (skills_score, f"Matched {len(matched_skills)} of {len(jd_skills)} target skills ({len(resume_skills)} total skills detected)."),
        "work_experience": (exp_score, f"Semantic role relevance scored {round(sem_sim * 100)}% via {sim_engine} across {exp_count} experience block(s)."),
        "education": (edu_score, f"Education section {'detected' if has_edu_section else 'missing'}; {len(degree_markers)} degree marker(s), {'with' if has_cert_section else 'no'} certifications."),
        "resume_structure": (structure_score, f"{len(essential_sections) - len(missing_sections)}/{len(essential_sections)} core ATS sections present."),
        "formatting_readability": (fmt_score, f"{diag.word_count} words, {len(diag.bullet_lines)} bullets, {len(formatting_issues)} formatting warning(s)."),
        "action_verbs_achievements": (action_score, f"{diag.quantified_bullets} quantified bullet(s) out of {len(bullets)} analyzed."),
    }

    category_scores: List[CategoryScore] = []
    overall_score = 0.0
    for key, (label, weight) in CATEGORY_WEIGHTS.items():
        cat_score, detail = raw_scores[key]
        weighted_pts = round(cat_score * weight / 100.0, 2)
        overall_score += weighted_pts
        category_scores.append(
            CategoryScore(
                key=key,
                label=label,
                weight=weight,
                score=cat_score,
                weighted_points=weighted_pts,
                status=_status_for_score(cat_score),
                details=detail,
            )
        )
    overall_score = round(min(100.0, max(0.0, overall_score)), 1)

    # Interactive Checklist
    checklist: List[ChecklistItem] = [
        ChecklistItem(
            id="chk-contact",
            label="Email & phone number are clearly parsable",
            passed=bool(EMAIL_RE.search(resume_text) and PHONE_RE.search(resume_text)),
            category="Formatting",
            impact="High",
        ),
        ChecklistItem(
            id="chk-single-col",
            label="Single-column layout without complex tables",
            passed=not diag.is_multi_column and not diag.has_tables,
            category="ATS Parsing",
            impact="High",
        ),
        ChecklistItem(
            id="chk-selectable",
            label="Text is fully selectable (not a scanned image)",
            passed=diag.has_selectable_text,
            category="ATS Parsing",
            impact="Critical",
        ),
        ChecklistItem(
            id="chk-sections",
            label="All 5 essential sections present (Contact, Summary, Experience, Education, Skills)",
            passed=len(missing_sections) == 0,
            category="Structure",
            impact="High",
        ),
        ChecklistItem(
            id="chk-keywords",
            label="At least 60% of priority JD keywords appear naturally",
            passed=(len(matched_keywords) / max(1, len(target_keywords))) >= 0.6,
            category="Keywords",
            impact="High",
        ),
        ChecklistItem(
            id="chk-metrics",
            label="At least 2 bullets contain measurable outcomes (%, $, time, scale)",
            passed=diag.quantified_bullets >= 2,
            category="Impact",
            impact="Medium",
        ),
        ChecklistItem(
            id="chk-length",
            label="Word count is in the optimal 300–950 word range",
            passed=300 <= diag.word_count <= 950,
            category="Readability",
            impact="Medium",
        ),
    ]

    # Prioritized Recommendations
    recommendations: List[RecommendationItem] = []
    if missing_skills:
        top_missing = ", ".join(missing_skills[:6])
        recommendations.append(
            RecommendationItem(
                id=str(uuid.uuid4())[:8],
                priority="high",
                category="Skills Matching",
                title="Surface Missing Target Skills (Only Where Truthful)",
                description=f"The target role emphasizes: {top_missing}. Add any of these that you genuinely possess to your Technical Skills and project bullets.",
                action_type="skills",
            )
        )
    if missing_keywords:
        top_kw = ", ".join(missing_keywords[:8])
        recommendations.append(
            RecommendationItem(
                id=str(uuid.uuid4())[:8],
                priority="high",
                category="Keyword Matching",
                title="Incorporate High-Priority Job Description Terms",
                description=f"Priority terms absent from your resume: {top_kw}. Mirror exact terminology in your summary and work history where authentic.",
                action_type="add_keywords",
            )
        )
    if missing_sections:
        readable_missing = ", ".join(s.replace("_", " ").title() for s in missing_sections)
        recommendations.append(
            RecommendationItem(
                id=str(uuid.uuid4())[:8],
                priority="high",
                category="Resume Structure",
                title=f"Add Missing Standard Section(s): {readable_missing}",
                description="ATS parsers look for standard section headings. Adding missing sections improves completeness and parser reliability.",
                action_type="fix_section",
            )
        )
    if diag.quantified_bullets < 2:
        recommendations.append(
            RecommendationItem(
                id=str(uuid.uuid4())[:8],
                priority="medium",
                category="Action Verbs & Achievements",
                title="Quantify Impact in Experience Bullet Points",
                description="Include concrete scope or measurable outcomes (e.g., latency reduction %, users served, build time saved) alongside strong action verbs.",
                action_type="rewrite_bullets",
            )
        )
    if formatting_issues:
        recommendations.append(
            RecommendationItem(
                id=str(uuid.uuid4())[:8],
                priority="medium",
                category="Formatting & Readability",
                title="Resolve Document Parsing Warnings",
                description=formatting_issues[0].fix_hint,
                action_type="format",
            )
        )
    if not recommendations:
        recommendations.append(
            RecommendationItem(
                id=str(uuid.uuid4())[:8],
                priority="low",
                category="Optimization",
                title="Fine-Tune Summary for Role Specificity",
                description="Your baseline ATS compatibility is strong. Consider tailoring your opening 2-sentence summary directly to the target title.",
                action_type="rewrite_bullets",
            )
        )

    scoring_explanation = {
        "formula": "Overall Score = sum(Category Score * Category Weight / 100)",
        "weights": {label: weight for label, weight in CATEGORY_WEIGHTS.values()},
        "semantic_engine": sim_engine,
        "word_count": diag.word_count,
        "page_count": diag.page_count,
        "bullet_count": len(bullets),
        "quantified_bullets": diag.quantified_bullets,
        "disclaimer": DISCLAIMER_TEXT,
    }

    return {
        "overall_score": overall_score,
        "category_scores": [c.model_dump() for c in category_scores],
        "matched_keywords": matched_keywords,
        "missing_keywords": missing_keywords,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "relevant_skills": relevant_skills,
        "missing_sections": missing_sections,
        "formatting_issues": [f.model_dump() for f in formatting_issues],
        "recommendations": [r.model_dump() for r in recommendations],
        "checklist": [c.model_dump() for c in checklist],
        "scoring_explanation": scoring_explanation,
    }
