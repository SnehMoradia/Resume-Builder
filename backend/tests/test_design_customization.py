from __future__ import annotations

from io import BytesIO

from docx import Document

from app.schemas.resume import PersonalInfo, ProjectItem, ResumeContent, ResumeDesignConfig
from app.services.document_generator import generate_docx_bytes, generate_pdf_bytes
from app.utils.text_utils import resume_content_to_text


def _sample_content_with_design() -> ResumeContent:
    return ResumeContent(
        personal_info=PersonalInfo(
            full_name="Avery Lin",
            target_title="Staff Platform Engineer",
            email="avery.lin@example.com",
            phone="+1 555-010-9999",
            location="Seattle, WA",
        ),
        professional_summary="Platform engineer building resilient distributed APIs.",
        projects=[
            ProjectItem(
                id="p1",
                name="Secret Stealth Engine",
                description="Internal benchmark runner.",
                technologies=["Rust", "PostgreSQL"],
            )
        ],
        design=ResumeDesignConfig(
            accent_color="#047857",
            font_family="serif",
            density="compact",
            show_photo=False,
            photo_shape="rounded",
            hidden_sections=["projects"],
        ),
    )


def test_design_customization_applies_to_pdf_docx_and_text():
    content = _sample_content_with_design()

    plain_text = resume_content_to_text(content)
    assert "Avery Lin" in plain_text
    assert "Secret Stealth Engine" not in plain_text

    pdf_bytes = generate_pdf_bytes(
        content,
        template_id="modern-professional",
        paper_size="A4",
        ats_safe_mode=False,
        section_order=["personal_info", "professional_summary", "projects"],
    )
    assert pdf_bytes.startswith(b"%PDF-")

    docx_bytes = generate_docx_bytes(
        content,
        template_id="modern-professional",
        paper_size="Letter",
        ats_safe_mode=False,
        section_order=["personal_info", "professional_summary", "projects"],
    )
    assert docx_bytes[:2] == b"PK"

    parsed = Document(BytesIO(docx_bytes))
    doc_text = "\n".join(p.text for p in parsed.paragraphs)
    assert "Avery Lin" in doc_text
    assert "Secret Stealth Engine" not in doc_text
