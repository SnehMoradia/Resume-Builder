import base64
import copy
import io

from PIL import Image

from app.database.seed import SAMPLE_SOFTWARE_RESUME
from app.services.document_generator import generate_docx_bytes, generate_pdf_bytes
from app.services.resume_parser import (
    extract_text_from_docx,
    extract_text_from_pdf,
    parse_text_to_resume_content,
)
from app.utils.templates_meta import TEMPLATES


def test_all_8_templates_generate_selectable_ats_pdfs():
    assert len(TEMPLATES) >= 8
    for tpl in TEMPLATES:
        pdf_bytes = generate_pdf_bytes(
            SAMPLE_SOFTWARE_RESUME,
            template_id=tpl.id,
            paper_size="A4",
            ats_safe_mode=True,
        )
        assert pdf_bytes[:4] == b"%PDF"
        diag = extract_text_from_pdf(pdf_bytes)
        assert diag.has_selectable_text is True
        assert diag.is_multi_column is False
        assert "Maya Lin" in diag.raw_text
        assert "WORK EXPERIENCE" in diag.raw_text
        assert "TECHNICAL SKILLS" in diag.raw_text


def test_letter_pdf_and_docx_roundtrip():
    pdf_letter = generate_pdf_bytes(
        SAMPLE_SOFTWARE_RESUME,
        template_id="executive",
        paper_size="Letter",
        ats_safe_mode=False,
    )
    assert pdf_letter[:4] == b"%PDF"

    docx_bytes = generate_docx_bytes(
        SAMPLE_SOFTWARE_RESUME,
        template_id="software-developer",
        paper_size="A4",
        ats_safe_mode=True,
    )
    assert docx_bytes[:2] == b"PK"
    diag = extract_text_from_docx(docx_bytes)
    assert "Maya Lin" in diag.raw_text
    assert "Northstar Cloud Systems" in diag.raw_text
    parsed = parse_text_to_resume_content(diag.raw_text)
    assert parsed.personal_info.email == "maya.lin@example.com"


def test_pdf_with_profile_photo_and_stateless_endpoint(client):
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(10, 102, 194)).save(buf, format="PNG")
    data_url = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    content_with_photo = copy.deepcopy(SAMPLE_SOFTWARE_RESUME)
    content_with_photo["personal_info"]["profile_photo"] = data_url
    content_with_photo["personal_info"]["website"] = "https://mayalin.blog"

    pdf_visual = generate_pdf_bytes(
        content_with_photo,
        template_id="modern-professional",
        paper_size="A4",
        ats_safe_mode=False,
    )
    assert pdf_visual[:4] == b"%PDF"
    diag_visual = extract_text_from_pdf(pdf_visual)
    assert diag_visual.has_images is True
    assert "Maya Lin" in diag_visual.raw_text

    # ATS-safe mode must omit images for strict parser safety
    pdf_ats = generate_pdf_bytes(
        content_with_photo,
        template_id="modern-professional",
        paper_size="A4",
        ats_safe_mode=True,
    )
    diag_ats = extract_text_from_pdf(pdf_ats)
    assert diag_ats.has_images is False

    # Stateless PDF export endpoint (guest / local autosave)
    resp = client.post(
        "/api/v1/resumes/export/pdf",
        json={
            "title": "LinkedIn Guest CV",
            "template_id": "modern-professional",
            "paper_size": "A4",
            "ats_safe_mode": False,
            "content": content_with_photo,
        },
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/pdf"
    assert resp.content[:4] == b"%PDF"
