from app.database.seed import SAMPLE_JD, SAMPLE_SOFTWARE_RESUME
from app.schemas.resume import ResumeContent
from app.services.ats_analyzer import CATEGORY_WEIGHTS, analyze_resume_ats
from app.services.keyword_extractor import extract_keywords_from_jd, extract_skills_from_text
from app.services.resume_parser import ParsedResumeDiagnostics, parse_text_to_resume_content
from app.utils.text_utils import resume_content_to_text


def test_category_weights_sum_to_100():
    total = sum(weight for _, weight in CATEGORY_WEIGHTS.values())
    assert total == 100
    assert len(CATEGORY_WEIGHTS) == 7


def test_keyword_and_skill_extraction():
    jd = "Looking for Python, FastAPI, PostgreSQL, React, Next.js, TypeScript, Docker, and CI/CD experience."
    skills = extract_skills_from_text(jd)
    assert "Python" in skills
    assert "FastAPI" in skills
    assert "PostgreSQL" in skills
    assert "React" in skills
    assert "Docker" in skills

    kws = extract_keywords_from_jd(jd, "Senior Full-Stack Engineer")
    assert len(kws) >= 6


def test_ats_scoring_differentiates_strong_vs_weak_resume():
    strong_content = ResumeContent.model_validate(SAMPLE_SOFTWARE_RESUME)
    strong_text = resume_content_to_text(strong_content)
    strong_diag = ParsedResumeDiagnostics(raw_text=strong_text, has_selectable_text=True)

    strong_report = analyze_resume_ats(
        resume_text=strong_text,
        diagnostics=strong_diag,
        resume_content=strong_content,
        target_job_title="Senior Full-Stack Software Engineer",
        job_description=SAMPLE_JD,
    )

    weak_text = "John Doe\nWorked on website development and helped team with tasks."
    weak_content = parse_text_to_resume_content(weak_text)
    weak_diag = ParsedResumeDiagnostics(
        raw_text=weak_text,
        has_selectable_text=True,
        is_multi_column=True,
        has_tables=True,
    )
    weak_report = analyze_resume_ats(
        resume_text=weak_text,
        diagnostics=weak_diag,
        resume_content=weak_content,
        target_job_title="Senior Full-Stack Software Engineer",
        job_description=SAMPLE_JD,
    )

    assert strong_report["overall_score"] > weak_report["overall_score"] + 25
    assert strong_report["overall_score"] >= 75
    assert len(weak_report["missing_skills"]) > len(strong_report["missing_skills"])
    assert len(weak_report["missing_sections"]) >= 3
    assert "estimated compatibility" in weak_report["scoring_explanation"]["disclaimer"].lower()
