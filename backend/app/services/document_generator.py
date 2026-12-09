import base64
import io
from typing import Any, Dict, List, Optional
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Mm, Pt, RGBColor
from PIL import Image as PILImage, ImageDraw
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4, letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import HRFlowable, Image as RLImage, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.resume import DEFAULT_SECTION_ORDER
from app.schemas.resume import ResumeContent
from app.utils.templates_meta import get_template_or_default
from app.utils.text_utils import SECTION_HEADINGS


TEMPLATE_PALETTES: Dict[str, Dict[str, Any]] = {
    "modern-professional": {"primary": "#1D2226", "accent": "#0A66C2", "font": "Helvetica", "center_header": False},
    "minimal-ats": {"primary": "#0F172A", "accent": "#0F172A", "font": "Helvetica", "center_header": False},
    "software-developer": {"primary": "#0F172A", "accent": "#0A66C2", "font": "Helvetica", "center_header": False},
    "executive": {"primary": "#101B35", "accent": "#1E3A8A", "font": "Times-Roman", "center_header": True},
    "fresh-graduate": {"primary": "#0F172A", "accent": "#0284C7", "font": "Helvetica", "center_header": False},
    "creative-professional": {"primary": "#0A66C2", "accent": "#0077B5", "font": "Helvetica", "center_header": False},
    "technical-engineer": {"primary": "#111827", "accent": "#1D4ED8", "font": "Helvetica", "center_header": False},
    "corporate-classic": {"primary": "#111827", "accent": "#334155", "font": "Times-Roman", "center_header": True},
}


def _decode_avatar(data_url: str, shape: str = "circle", size_px: int = 240) -> Optional[io.BytesIO]:
    """Decode a base64 image data URL into a crisp circular or rounded PNG avatar for PDF headers."""
    if not data_url or not data_url.startswith("data:image/"):
        return None
    try:
        header, b64_data = data_url.split(",", 1)
        if ";base64" not in header:
            return None
        raw = base64.b64decode(b64_data)
        with PILImage.open(io.BytesIO(raw)) as img:
            img = img.convert("RGBA")
            side = min(img.width, img.height)
            left = (img.width - side) // 2
            top = (img.height - side) // 2
            cropped = img.crop((left, top, left + side, top + side)).resize(
                (size_px, size_px), PILImage.Resampling.LANCZOS
            )
            mask = PILImage.new("L", (size_px, size_px), 0)
            draw = ImageDraw.Draw(mask)
            if shape == "rounded":
                draw.rounded_rectangle((0, 0, size_px - 1, size_px - 1), radius=size_px // 5, fill=255)
            else:
                draw.ellipse((0, 0, size_px - 1, size_px - 1), fill=255)
            out_img = PILImage.new("RGBA", (size_px, size_px), (255, 255, 255, 0))
            out_img.paste(cropped, (0, 0), mask)
            # Composite onto white background so PDF viewers never render transparent masks black
            white_bg = PILImage.new("RGB", (size_px, size_px), (255, 255, 255))
            white_bg.paste(out_img, (0, 0), out_img)
            buf = io.BytesIO()
            white_bg.save(buf, format="PNG")
            buf.seek(0)
            return buf
    except Exception:
        return None


def _hex_to_rl(hex_str: str) -> colors.Color:
    return colors.HexColor(hex_str)


def _hex_to_rgb(hex_str: str) -> RGBColor:
    h = hex_str.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _safe(text: str) -> str:
    return escape(text or "")


def _bold_font(base_font: str) -> str:
    if base_font == "Times-Roman":
        return "Times-Bold"
    return "Helvetica-Bold"


def _italic_font(base_font: str) -> str:
    if base_font == "Times-Roman":
        return "Times-Italic"
    return "Helvetica-Oblique"


def generate_pdf_bytes(
    content_data: Dict[str, Any] | ResumeContent,
    *,
    template_id: str = "modern-professional",
    paper_size: str = "A4",
    ats_safe_mode: bool = False,
    section_order: List[str] | None = None,
) -> bytes:
    """Generate a selectable-text PDF resume supporting A4/Letter, 8 templates, and ATS-strict mode."""
    content = (
        content_data
        if isinstance(content_data, ResumeContent)
        else ResumeContent.model_validate(content_data or {})
    )
    meta = get_template_or_default(template_id)
    palette = TEMPLATE_PALETTES.get(meta.id, TEMPLATE_PALETTES["modern-professional"])
    design = content.design

    # In ATS-safe mode, force neutral black/navy single-column clean sans-serif without decorative flourishes
    if ats_safe_mode:
        primary_hex = "#0F172A"
        accent_hex = "#0F172A"
        base_font = "Helvetica"
        center_header = False
    else:
        primary_hex = palette["primary"]
        accent_hex = design.accent_color or palette["accent"]
        if design.font_family == "serif":
            base_font = "Times-Roman"
        elif design.font_family == "sans":
            base_font = "Helvetica"
        else:
            base_font = palette["font"]
        center_header = palette["center_header"]

    bold_font = _bold_font(base_font)
    italic_font = _italic_font(base_font)
    pagesize = A4 if paper_size == "A4" else letter

    if design.density == "compact":
        margin = 32
        body_sz, leading_sz, heading_before, item_before = 8.8, 11.5, 6, 3
    elif design.density == "relaxed":
        margin = 48
        body_sz, leading_sz, heading_before, item_before = 10.0, 14.0, 10, 5
    else:
        margin = 42
        body_sz, leading_sz, heading_before, item_before = 9.5, 13.0, 8, 4

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=pagesize,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title=f"{content.personal_info.full_name or 'Resume'}",
        author=content.personal_info.full_name or "ResumePulse AI",
    )

    styles = getSampleStyleSheet()
    align = TA_CENTER if center_header else TA_LEFT

    name_style = ParagraphStyle(
        "ResumeName",
        parent=styles["Normal"],
        fontName=bold_font,
        fontSize=19 if design.density != "compact" else 17.5,
        leading=23 if design.density != "compact" else 21,
        textColor=_hex_to_rl(primary_hex),
        alignment=align,
        spaceAfter=2,
    )
    subtitle_style = ParagraphStyle(
        "ResumeSubtitle",
        parent=styles["Normal"],
        fontName=bold_font,
        fontSize=10.5 if design.density != "compact" else 9.8,
        leading=14,
        textColor=_hex_to_rl(accent_hex),
        alignment=align,
        spaceAfter=3,
    )
    contact_style = ParagraphStyle(
        "ResumeContact",
        parent=styles["Normal"],
        fontName=base_font,
        fontSize=9 if design.density != "compact" else 8.5,
        leading=12,
        textColor=colors.HexColor("#475569"),
        alignment=align,
        spaceAfter=6 if design.density == "compact" else 8,
    )
    heading_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Normal"],
        fontName=bold_font,
        fontSize=10.5 if design.density != "compact" else 9.8,
        leading=13,
        textColor=_hex_to_rl(accent_hex if not ats_safe_mode else "#0F172A"),
        spaceBefore=heading_before,
        spaceAfter=2,
    )
    item_title_style = ParagraphStyle(
        "ItemTitle",
        parent=styles["Normal"],
        fontName=bold_font,
        fontSize=body_sz + 0.5,
        leading=leading_sz,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=item_before,
        spaceAfter=1,
    )
    item_meta_style = ParagraphStyle(
        "ItemMeta",
        parent=styles["Normal"],
        fontName=italic_font,
        fontSize=max(8.0, body_sz - 0.5),
        leading=leading_sz - 1,
        textColor=colors.HexColor("#475569"),
        spaceAfter=2,
    )
    body_style = ParagraphStyle(
        "BodyCopy",
        parent=styles["Normal"],
        fontName=base_font,
        fontSize=body_sz,
        leading=leading_sz,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=2 if design.density == "compact" else 3,
    )
    bullet_style = ParagraphStyle(
        "BulletItem",
        parent=body_style,
        leftIndent=12,
        firstLineIndent=-8,
        spaceAfter=1.5 if design.density == "compact" else 2,
    )

    story: List[Any] = []
    p = content.personal_info
    contact_parts = [
        item for item in [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.website] if item
    ]

    avatar_buf = None if (ats_safe_mode or not design.show_photo) else _decode_avatar(p.profile_photo, shape=design.photo_shape)
    if avatar_buf is not None and not center_header:
        header_flowables: List[Any] = [Paragraph(_safe(p.full_name or "Your Name"), name_style)]
        if p.target_title:
            header_flowables.append(Paragraph(_safe(p.target_title), subtitle_style))
        if contact_parts:
            header_flowables.append(Paragraph(_safe("  |  ".join(contact_parts)), contact_style))
        avatar_img = RLImage(avatar_buf, width=58, height=58)
        avail_w = pagesize[0] - 2 * margin
        header_tbl = Table(
            [[avatar_img, header_flowables]],
            colWidths=[70, avail_w - 70],
        )
        header_tbl.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ]
            )
        )
        story.append(header_tbl)
    else:
        if avatar_buf is not None and center_header:
            avatar_img = RLImage(avatar_buf, width=56, height=56)
            avatar_img.hAlign = "CENTER"
            story.append(avatar_img)
            story.append(Spacer(1, 4))
        story.append(Paragraph(_safe(p.full_name or "Your Name"), name_style))
        if p.target_title:
            story.append(Paragraph(_safe(p.target_title), subtitle_style))
        if contact_parts:
            story.append(Paragraph(_safe("  |  ".join(contact_parts)), contact_style))

    story.append(HRFlowable(width="100%", thickness=1.2, color=_hex_to_rl(accent_hex), spaceAfter=6))

    order = section_order or list(DEFAULT_SECTION_ORDER)
    hidden_set = set(design.hidden_sections or [])

    def add_section_header(key: str) -> None:
        title = SECTION_HEADINGS.get(key, key.replace("_", " ").upper())
        story.append(Paragraph(_safe(title), heading_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#CBD5E1"), spaceAfter=4))

    for key in order:
        if key == "personal_info" or key in hidden_set:
            continue

        elif key == "professional_summary" and content.professional_summary.strip():
            add_section_header(key)
            story.append(Paragraph(_safe(content.professional_summary.strip()), body_style))

        elif key == "work_experience" and content.work_experience:
            add_section_header(key)
            for exp in content.work_experience:
                dates = f"{exp.start_date} - {'Present' if exp.is_current else exp.end_date}".strip(" -")
                title_parts = [x for x in [exp.job_title, exp.company] if x]
                story.append(Paragraph(_safe(" — ".join(title_parts) or "Role"), item_title_style))
                meta_parts = [x for x in [exp.location, dates] if x]
                if meta_parts:
                    story.append(Paragraph(_safe(" | ".join(meta_parts)), item_meta_style))
                for b in exp.bullets:
                    if b.strip():
                        story.append(Paragraph(f"•  {_safe(b.strip())}", bullet_style))
                if exp.technologies:
                    story.append(Paragraph(f"<i>Technologies:</i> {_safe(', '.join(exp.technologies))}", body_style))
                story.append(Spacer(1, 3))

        elif key == "education" and content.education:
            add_section_header(key)
            for edu in content.education:
                dates = f"{edu.start_date} - {edu.end_date}".strip(" -")
                title_parts = [x for x in [edu.degree, edu.institution] if x]
                story.append(Paragraph(_safe(" — ".join(title_parts) or "Education"), item_title_style))
                meta_parts = [x for x in [edu.location, dates, f"CGPA: {edu.gpa}" if edu.gpa else "", edu.honors] if x]
                if meta_parts:
                    story.append(Paragraph(_safe(" | ".join(meta_parts)), item_meta_style))
                if edu.coursework:
                    story.append(Paragraph(f"<i>Relevant Coursework:</i> {_safe(edu.coursework)}", body_style))

        elif key == "technical_skills" and content.technical_skills:
            non_empty = [c for c in content.technical_skills if c.skills]
            if non_empty:
                add_section_header(key)
                for cat in non_empty:
                    story.append(
                        Paragraph(f"<b>{_safe(cat.category_name)}:</b> {_safe(', '.join(cat.skills))}", body_style)
                    )

        elif key == "projects" and content.projects:
            add_section_header(key)
            for proj in content.projects:
                dates = f"{proj.start_date} - {proj.end_date}".strip(" -")
                head = " | ".join(x for x in [proj.name, proj.role, dates] if x)
                story.append(Paragraph(_safe(head or "Project"), item_title_style))
                if proj.url:
                    story.append(Paragraph(_safe(proj.url), item_meta_style))
                if proj.description:
                    story.append(Paragraph(_safe(proj.description), body_style))
                for h in proj.highlights:
                    if h.strip():
                        story.append(Paragraph(f"•  {_safe(h.strip())}", bullet_style))
                if proj.technologies:
                    story.append(Paragraph(f"<i>Stack:</i> {_safe(', '.join(proj.technologies))}", body_style))

        elif key == "certifications" and content.certifications:
            add_section_header(key)
            for cert in content.certifications:
                line = " — ".join(x for x in [cert.name, cert.issuer, cert.issue_date] if x)
                if cert.credential_id:
                    line += f" (ID: {cert.credential_id})"
                story.append(Paragraph(f"•  {_safe(line)}", bullet_style))

        elif key == "achievements" and content.achievements:
            add_section_header(key)
            for ach in content.achievements:
                head = " — ".join(x for x in [ach.title, ach.issuer, ach.date] if x)
                story.append(Paragraph(f"•  <b>{_safe(head)}</b>", bullet_style))
                if ach.description:
                    story.append(Paragraph(_safe(ach.description), body_style))

        elif key == "languages" and content.languages:
            langs = [f"{l.language} ({l.proficiency})" for l in content.languages if l.language]
            if langs:
                add_section_header(key)
                story.append(Paragraph(_safe("  •  ".join(langs)), body_style))

        elif key == "additional_info":
            add = content.additional_info
            lines = []
            if add.volunteer:
                lines.append(f"<b>Volunteer:</b> {_safe(add.volunteer)}")
            if add.publications:
                lines.append(f"<b>Publications:</b> {_safe(add.publications)}")
            if add.interests:
                lines.append(f"<b>Interests:</b> {_safe(add.interests)}")
            if add.awards_note:
                lines.append(f"<b>Awards:</b> {_safe(add.awards_note)}")
            if add.availability:
                lines.append(f"<b>Availability:</b> {_safe(add.availability)}")
            if add.custom_notes:
                lines.append(_safe(add.custom_notes))
            if lines:
                add_section_header(key)
                for ln in lines:
                    story.append(Paragraph(ln, body_style))

    doc.build(story)
    return buffer.getvalue()


def generate_docx_bytes(
    content_data: Dict[str, Any] | ResumeContent,
    *,
    template_id: str = "modern-professional",
    paper_size: str = "A4",
    ats_safe_mode: bool = False,
    section_order: List[str] | None = None,
) -> bytes:
    """Generate a professionally formatted ATS-parsable DOCX file."""
    content = (
        content_data
        if isinstance(content_data, ResumeContent)
        else ResumeContent.model_validate(content_data or {})
    )
    meta = get_template_or_default(template_id)
    palette = TEMPLATE_PALETTES.get(meta.id, TEMPLATE_PALETTES["modern-professional"])
    design = content.design
    accent_hex = "#0F172A" if ats_safe_mode else (design.accent_color or palette["accent"])
    accent_rgb = _hex_to_rgb(accent_hex)
    primary_rgb = _hex_to_rgb("#0F172A" if ats_safe_mode else palette["primary"])

    doc = Document()
    section = doc.sections[0]
    if paper_size == "A4":
        section.page_width = Mm(210)
        section.page_height = Mm(297)
    else:
        section.page_width = Inches(8.5)
        section.page_height = Inches(11.0)
    margin_in = 0.45 if design.density == "compact" else (0.72 if design.density == "relaxed" else 0.6)
    section.top_margin = Inches(margin_in)
    section.bottom_margin = Inches(margin_in)
    section.left_margin = Inches(margin_in + 0.05)
    section.right_margin = Inches(margin_in + 0.05)

    normal_style = doc.styles["Normal"]
    use_serif = not ats_safe_mode and (design.font_family == "serif" or (design.font_family == "default" and palette["font"] == "Times-Roman"))
    normal_style.font.name = "Georgia" if use_serif else "Calibri"
    normal_style.font.size = Pt(9.8 if design.density == "compact" else 10.5)

    p = content.personal_info
    align = WD_ALIGN_PARAGRAPH.CENTER if (not ats_safe_mode and palette["center_header"]) else WD_ALIGN_PARAGRAPH.LEFT

    name_p = doc.add_paragraph()
    name_p.alignment = align
    name_p.paragraph_format.space_after = Pt(2)
    name_run = name_p.add_run(p.full_name or "Your Name")
    name_run.bold = True
    name_run.font.size = Pt(20)
    name_run.font.color.rgb = primary_rgb

    if p.target_title:
        sub_p = doc.add_paragraph()
        sub_p.alignment = align
        sub_p.paragraph_format.space_after = Pt(2)
        sub_run = sub_p.add_run(p.target_title)
        sub_run.bold = True
        sub_run.font.size = Pt(11)
        sub_run.font.color.rgb = accent_rgb

    contact_parts = [
        item for item in [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.website] if item
    ]
    if contact_parts:
        c_p = doc.add_paragraph()
        c_p.alignment = align
        c_p.paragraph_format.space_after = Pt(8)
        c_run = c_p.add_run(" | ".join(contact_parts))
        c_run.font.size = Pt(9.5)
        c_run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    def add_heading(key: str) -> None:
        h_p = doc.add_paragraph()
        h_p.paragraph_format.space_before = Pt(8)
        h_p.paragraph_format.space_after = Pt(3)
        h_run = h_p.add_run(SECTION_HEADINGS.get(key, key.replace("_", " ").upper()))
        h_run.bold = True
        h_run.font.size = Pt(11)
        h_run.font.color.rgb = accent_rgb

    order = section_order or list(DEFAULT_SECTION_ORDER)
    hidden_set = set(design.hidden_sections or [])
    for key in order:
        if key == "personal_info" or key in hidden_set:
            continue
        elif key == "professional_summary" and content.professional_summary.strip():
            add_heading(key)
            sp = doc.add_paragraph(content.professional_summary.strip())
            sp.paragraph_format.space_after = Pt(4)
        elif key == "work_experience" and content.work_experience:
            add_heading(key)
            for exp in content.work_experience:
                dates = f"{exp.start_date} - {'Present' if exp.is_current else exp.end_date}".strip(" -")
                tp = doc.add_paragraph()
                tp.paragraph_format.space_before = Pt(3)
                tp.paragraph_format.space_after = Pt(1)
                tr = tp.add_run(" — ".join(x for x in [exp.job_title, exp.company] if x) or "Role")
                tr.bold = True
                meta = " | ".join(x for x in [exp.location, dates] if x)
                if meta:
                    mp = doc.add_paragraph()
                    mp.paragraph_format.space_after = Pt(2)
                    mr = mp.add_run(meta)
                    mr.italic = True
                    mr.font.size = Pt(9.5)
                    mr.font.color.rgb = RGBColor(0x47, 0x55, 0x69)
                for b in exp.bullets:
                    if b.strip():
                        bp = doc.add_paragraph(b.strip(), style="List Bullet")
                        bp.paragraph_format.space_after = Pt(1)
                if exp.technologies:
                    tech_p = doc.add_paragraph(f"Technologies: {', '.join(exp.technologies)}")
                    tech_p.paragraph_format.space_after = Pt(3)
        elif key == "education" and content.education:
            add_heading(key)
            for edu in content.education:
                dates = f"{edu.start_date} - {edu.end_date}".strip(" -")
                ep = doc.add_paragraph()
                ep.paragraph_format.space_after = Pt(1)
                er = ep.add_run(" — ".join(x for x in [edu.degree, edu.institution] if x) or "Education")
                er.bold = True
                meta = " | ".join(x for x in [edu.location, dates, f"CGPA: {edu.gpa}" if edu.gpa else "", edu.honors] if x)
                if meta:
                    mp = doc.add_paragraph(meta)
                    mp.paragraph_format.space_after = Pt(2)
                if edu.coursework:
                    doc.add_paragraph(f"Relevant Coursework: {edu.coursework}")
        elif key == "technical_skills" and content.technical_skills:
            non_empty = [c for c in content.technical_skills if c.skills]
            if non_empty:
                add_heading(key)
                for cat in non_empty:
                    kp = doc.add_paragraph()
                    kp.paragraph_format.space_after = Pt(2)
                    kr = kp.add_run(f"{cat.category_name}: ")
                    kr.bold = True
                    kp.add_run(", ".join(cat.skills))
        elif key == "projects" and content.projects:
            add_heading(key)
            for proj in content.projects:
                pp = doc.add_paragraph()
                pp.paragraph_format.space_after = Pt(1)
                pr = pp.add_run(" | ".join(x for x in [proj.name, proj.role, proj.url] if x) or "Project")
                pr.bold = True
                if proj.description:
                    doc.add_paragraph(proj.description)
                for h in proj.highlights:
                    if h.strip():
                        doc.add_paragraph(h.strip(), style="List Bullet")
                if proj.technologies:
                    doc.add_paragraph(f"Stack: {', '.join(proj.technologies)}")
        elif key == "certifications" and content.certifications:
            add_heading(key)
            for cert in content.certifications:
                line = " — ".join(x for x in [cert.name, cert.issuer, cert.issue_date] if x)
                doc.add_paragraph(line, style="List Bullet")
        elif key == "achievements" and content.achievements:
            add_heading(key)
            for ach in content.achievements:
                line = " — ".join(x for x in [ach.title, ach.issuer, ach.date] if x)
                if ach.description:
                    line += f": {ach.description}"
                doc.add_paragraph(line, style="List Bullet")
        elif key == "languages" and content.languages:
            langs = [f"{l.language} ({l.proficiency})" for l in content.languages if l.language]
            if langs:
                add_heading(key)
                doc.add_paragraph(" • ".join(langs))
        elif key == "additional_info":
            add = content.additional_info
            items = [
                f"Volunteer: {add.volunteer}" if add.volunteer else "",
                f"Publications: {add.publications}" if add.publications else "",
                f"Interests: {add.interests}" if add.interests else "",
                f"Awards: {add.awards_note}" if add.awards_note else "",
                f"Availability: {add.availability}" if add.availability else "",
                add.custom_notes,
            ]
            items = [i for i in items if i]
            if items:
                add_heading(key)
                for i in items:
                    doc.add_paragraph(i)

    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()
