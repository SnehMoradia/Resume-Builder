from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.activity import ActivityLog
from app.models.ats_report import ATSReport
from app.models.resume import DEFAULT_SECTION_ORDER, Resume
from app.models.resume_version import ResumeVersion
from app.models.user import User
from app.schemas.resume import ResumeContent
from app.services.ats_analyzer import analyze_resume_ats
from app.services.resume_parser import ParsedResumeDiagnostics
from app.utils.text_utils import resume_content_to_text

DEMO_EMAIL = "demo@resumepulse.ai"
DEMO_PASSWORD = "DemoUser@2026"

SAMPLE_SOFTWARE_RESUME = {
    "personal_info": {
        "full_name": "Maya Lin",
        "target_title": "Senior Full-Stack Software Engineer",
        "email": "maya.lin@example.com",
        "phone": "+1 (415) 555-0192",
        "location": "San Francisco, CA",
        "linkedin": "linkedin.com/in/mayalin-dev",
        "github": "github.com/mayalin",
        "portfolio": "https://mayalin.dev",
        "website": "",
    },
    "professional_summary": (
        "Full-Stack Software Engineer with 5+ years of experience architecting high-throughput web applications "
        "using React, Next.js, TypeScript, Python, FastAPI, and PostgreSQL. Proven track record reducing API latency, "
        "automating CI/CD pipelines, and mentoring cross-functional product teams."
    ),
    "work_experience": [
        {
            "id": "exp-1",
            "job_title": "Senior Full-Stack Engineer",
            "company": "Northstar Cloud Systems",
            "location": "San Francisco, CA",
            "start_date": "Jan 2023",
            "end_date": "Present",
            "is_current": True,
            "bullets": [
                "Architected a multi-tenant analytics dashboard using Next.js, TypeScript, and Tailwind CSS serving 45,000+ monthly active users.",
                "Engineered asynchronous FastAPI microservices backed by PostgreSQL and Redis, reducing P95 query latency by 42%.",
                "Automated Docker container builds and CI/CD deployments via GitHub Actions, cutting release cycle time from 2 hours to 14 minutes.",
            ],
            "technologies": ["Next.js", "TypeScript", "Python", "FastAPI", "PostgreSQL", "Docker", "Redis"],
        },
        {
            "id": "exp-2",
            "job_title": "Software Engineer",
            "company": "FinLedger Technologies",
            "location": "Seattle, WA",
            "start_date": "Jun 2020",
            "end_date": "Dec 2022",
            "is_current": False,
            "bullets": [
                "Developed REST APIs in Python and Django for automated invoice reconciliation processing $12M+ in monthly volume.",
                "Built reusable React UI component libraries with comprehensive Jest and Pytest test suites reaching 91% coverage.",
            ],
            "technologies": ["React", "Python", "Django", "PostgreSQL", "REST APIs", "Pytest"],
        },
    ],
    "education": [
        {
            "id": "edu-1",
            "degree": "B.S. in Computer Science",
            "institution": "University of Washington",
            "location": "Seattle, WA",
            "start_date": "2016",
            "end_date": "2020",
            "gpa": "3.84/4.0",
            "honors": "Magna Cum Laude",
            "coursework": "Distributed Systems, Database Internals, Natural Language Processing",
        }
    ],
    "technical_skills": [
        {"id": "sk-1", "category_name": "Languages", "skills": ["Python", "TypeScript", "JavaScript", "SQL"]},
        {"id": "sk-2", "category_name": "Frontend", "skills": ["React", "Next.js", "Tailwind CSS", "HTML5", "CSS3"]},
        {"id": "sk-3", "category_name": "Backend & Data", "skills": ["FastAPI", "Node.js", "PostgreSQL", "Redis", "SQLAlchemy", "REST APIs"]},
        {"id": "sk-4", "category_name": "Cloud & DevOps", "skills": ["Docker", "AWS", "CI/CD", "Git", "Linux", "Pytest"]},
    ],
    "projects": [
        {
            "id": "proj-1",
            "name": "DocuVector Semantic Search Engine",
            "role": "Creator & Maintainer",
            "url": "https://github.com/mayalin/docuvector",
            "start_date": "2024",
            "end_date": "2024",
            "description": "Open-source semantic PDF indexing service powered by Sentence Transformers and PostgreSQL.",
            "highlights": [
                "Indexed 50,000+ technical PDF pages with sub-120ms semantic retrieval.",
            ],
            "technologies": ["Python", "Sentence Transformers", "FastAPI", "PostgreSQL"],
        }
    ],
    "certifications": [
        {
            "id": "cert-1",
            "name": "AWS Certified Solutions Architect – Associate",
            "issuer": "Amazon Web Services",
            "issue_date": "2023",
            "expiry_date": "2026",
            "credential_id": "AWS-SAA-90218",
            "credential_url": "",
        }
    ],
    "achievements": [
        {
            "id": "ach-1",
            "title": "Engineering Excellence Award",
            "issuer": "Northstar Cloud Systems",
            "date": "2024",
            "description": "Recognized for zero-downtime PostgreSQL migration across 18M records.",
        }
    ],
    "languages": [
        {"id": "lang-1", "language": "English", "proficiency": "Native"},
        {"id": "lang-2", "language": "Mandarin", "proficiency": "Professional Working"},
    ],
    "additional_info": {
        "volunteer": "Mentor for Women Who Code technical interview prep workshops",
        "publications": "",
        "interests": "Distributed systems, developer tooling, trail running",
        "awards_note": "",
        "availability": "Open to hybrid or remote roles",
        "custom_notes": "",
    },
}

SAMPLE_GRAD_RESUME = {
    "personal_info": {
        "full_name": "Maya Lin",
        "target_title": "AI & NLP Engineer",
        "email": "maya.lin@example.com",
        "phone": "+1 (415) 555-0192",
        "location": "San Francisco, CA",
        "linkedin": "linkedin.com/in/mayalin-dev",
        "github": "github.com/mayalin",
        "portfolio": "",
        "website": "",
    },
    "professional_summary": (
        "Engineer focused on Applied NLP, Python backend systems, and LLM evaluation pipelines using spaCy, "
        "Scikit-learn, Sentence Transformers, and FastAPI."
    ),
    "work_experience": SAMPLE_SOFTWARE_RESUME["work_experience"][:1],
    "education": SAMPLE_SOFTWARE_RESUME["education"],
    "technical_skills": [
        {"id": "sk-ai-1", "category_name": "AI & NLP", "skills": ["Python", "NLP", "Machine Learning", "LLMs", "spaCy", "Scikit-learn"]},
        {"id": "sk-ai-2", "category_name": "Engineering", "skills": ["FastAPI", "PostgreSQL", "Docker", "REST APIs", "Git"]},
    ],
    "projects": SAMPLE_SOFTWARE_RESUME["projects"],
    "certifications": SAMPLE_SOFTWARE_RESUME["certifications"],
    "achievements": [],
    "languages": [{"id": "lang-1", "language": "English", "proficiency": "Native"}],
    "additional_info": {
        "volunteer": "",
        "publications": "",
        "interests": "",
        "awards_note": "",
        "availability": "",
        "custom_notes": "",
    },
}

SAMPLE_JD = (
    "Senior Full-Stack Software Engineer\n"
    "We are seeking a Senior Full-Stack Software Engineer to design and scale our SaaS platform.\n"
    "Requirements:\n"
    "- 4+ years building production applications with React, Next.js, TypeScript, and Tailwind CSS.\n"
    "- Strong backend experience in Python (FastAPI or Django), PostgreSQL, SQLAlchemy, and Redis.\n"
    "- Experience containerizing services with Docker, Kubernetes, and automating CI/CD pipelines on AWS.\n"
    "- Familiarity with REST APIs, Microservices, System Design, and automated testing (Pytest / Jest).\n"
    "- Bachelor's degree in Computer Science or related field."
)


def seed_demo_data(db: Session) -> User:
    """Ensure the demo user, sample resumes, versions, and real ATS report exist idempotently."""
    user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if user:
        return user

    user = User(
        email=DEMO_EMAIL,
        full_name="Maya Lin (Demo)",
        hashed_password=hash_password(DEMO_PASSWORD),
        headline="Senior Full-Stack Software Engineer",
        target_role="Senior Full-Stack Engineer",
        default_template="modern-professional",
        default_paper_size="A4",
        preferred_ollama_model="gemma3:4b",
    )
    db.add(user)
    db.flush()

    resume1 = Resume(
        user_id=user.id,
        title="Senior Full-Stack Engineer — Core CV",
        target_role="Senior Full-Stack Software Engineer",
        template_id="software-developer",
        paper_size="A4",
        ats_safe_mode=False,
        section_order=list(DEFAULT_SECTION_ORDER),
        content=SAMPLE_SOFTWARE_RESUME,
        current_version=2,
    )
    resume2 = Resume(
        user_id=user.id,
        title="Applied AI & NLP Platform Engineer",
        target_role="AI & NLP Engineer",
        template_id="minimal-ats",
        paper_size="Letter",
        ats_safe_mode=True,
        section_order=list(DEFAULT_SECTION_ORDER),
        content=SAMPLE_GRAD_RESUME,
        current_version=1,
    )
    db.add_all([resume1, resume2])
    db.flush()

    v1 = ResumeVersion(
        resume_id=resume1.id,
        version_number=1,
        label="Initial Draft",
        template_id="modern-professional",
        paper_size="A4",
        section_order=list(DEFAULT_SECTION_ORDER),
        content=SAMPLE_SOFTWARE_RESUME,
    )
    v2 = ResumeVersion(
        resume_id=resume1.id,
        version_number=2,
        label="Quantified Metrics & AWS Cert Update",
        template_id="software-developer",
        paper_size="A4",
        section_order=list(DEFAULT_SECTION_ORDER),
        content=SAMPLE_SOFTWARE_RESUME,
    )
    v3 = ResumeVersion(
        resume_id=resume2.id,
        version_number=1,
        label="ATS Baseline Version",
        template_id="minimal-ats",
        paper_size="Letter",
        section_order=list(DEFAULT_SECTION_ORDER),
        content=SAMPLE_GRAD_RESUME,
    )
    db.add_all([v1, v2, v3])

    # Run real ATS analysis engine for the seeded demo report (no hardcoded score!)
    content_obj = ResumeContent.model_validate(SAMPLE_SOFTWARE_RESUME)
    plain_text = resume_content_to_text(content_obj, resume1.section_order)
    diag = ParsedResumeDiagnostics(
        raw_text=plain_text,
        page_count=1,
        word_count=len(plain_text.split()),
        has_selectable_text=True,
        is_multi_column=False,
        has_tables=False,
        has_images=False,
        file_format="builder",
    )
    analysis = analyze_resume_ats(
        resume_text=plain_text,
        diagnostics=diag,
        resume_content=content_obj,
        target_job_title="Senior Full-Stack Software Engineer",
        job_description=SAMPLE_JD,
    )
    resume1.last_ats_score = analysis["overall_score"]

    report = ATSReport(
        user_id=user.id,
        resume_id=resume1.id,
        resume_title=resume1.title,
        source_type="builder",
        target_job_title="Senior Full-Stack Software Engineer",
        job_description=SAMPLE_JD,
        overall_score=analysis["overall_score"],
        category_scores=analysis["category_scores"],
        matched_keywords=analysis["matched_keywords"],
        missing_keywords=analysis["missing_keywords"],
        matched_skills=analysis["matched_skills"],
        missing_skills=analysis["missing_skills"],
        relevant_skills=analysis["relevant_skills"],
        missing_sections=analysis["missing_sections"],
        formatting_issues=analysis["formatting_issues"],
        recommendations=analysis["recommendations"],
        checklist=analysis["checklist"],
        ai_summary=(
            f"Your resume achieved an estimated ATS compatibility score of {analysis['overall_score']}/100 "
            "for Senior Full-Stack Software Engineer, showing strong alignment in React, Next.js, TypeScript, FastAPI, and PostgreSQL."
        ),
        scoring_explanation=analysis["scoring_explanation"],
        parsed_resume_snapshot=SAMPLE_SOFTWARE_RESUME,
    )
    db.add(report)
    db.flush()

    activities = [
        ActivityLog(
            user_id=user.id,
            action_type="resume_created",
            entity_type="resume",
            entity_id=resume1.id,
            description=f"Created resume '{resume1.title}'",
            metadata_json={"template_id": resume1.template_id},
        ),
        ActivityLog(
            user_id=user.id,
            action_type="version_saved",
            entity_type="resume",
            entity_id=resume1.id,
            description="Saved Version 2: Quantified Metrics & AWS Cert Update",
            metadata_json={"version_number": 2},
        ),
        ActivityLog(
            user_id=user.id,
            action_type="ats_analyzed",
            entity_type="ats_report",
            entity_id=report.id,
            description=f"Ran ATS analysis for Senior Full-Stack Software Engineer ({analysis['overall_score']}/100)",
            metadata_json={"score": analysis["overall_score"]},
        ),
    ]
    db.add_all(activities)
    db.commit()
    db.refresh(user)
    return user
