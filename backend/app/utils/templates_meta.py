from typing import Dict, List

from app.schemas.templates import TemplateMeta

TEMPLATES: List[TemplateMeta] = [
    TemplateMeta(
        id="modern-professional",
        name="LinkedIn Modern",
        category="All-Purpose",
        description="LinkedIn-inspired clean single-column hierarchy with crisp charcoal typography, blue accents (#0A66C2), and optional profile photo.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#0A66C2",
        recommended_for=["Software Engineers", "Product Managers", "Consultants", "Business Analysts"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="minimal-ats",
        name="Minimal ATS",
        category="ATS Optimized",
        description="Zero-frills, ultra-parsable single-column layout built specifically for strict legacy ATS parsers.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#101B35",
        recommended_for=["Enterprise Applications", "Workday / Taleo / Greenhouse", "Government & Finance"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="software-developer",
        name="Software Developer",
        category="Technology",
        description="Code-focused single-column layout emphasizing technical skills matrix, GitHub links, and engineering projects.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#0EA5E9",
        recommended_for=["Software Engineers", "Backend / Frontend Devs", "DevOps & ML Engineers"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="executive",
        name="Executive",
        category="Leadership",
        description="Authoritative, spacious executive layout highlighting strategic outcomes, board scope, and P&L impact.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#1E3A8A",
        recommended_for=["VP / Director", "Engineering Managers", "C-Suite & Principal Leads"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="fresh-graduate",
        name="Fresh Graduate",
        category="Early Career",
        description="Education-first structured layout elevating GPA, coursework, academic projects, and internships.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#0284C7",
        recommended_for=["New Graduates", "Interns", "Career Changers", "Research Assistants"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="creative-professional",
        name="Creative Professional",
        category="Design & Product",
        description="Expressive navy-and-cyan header accent with modern spacing; switches cleanly to pure single-column in ATS mode.",
        ats_friendly=False,
        layout_type="two-column-optional",
        accent_color="#00A8CC",
        recommended_for=["UI/UX Designers", "Creative Directors", "Brand Strategists", "Marketing Leads"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="technical-engineer",
        name="Technical Engineer",
        category="Engineering",
        description="Structured precision layout ideal for systems, hardware, QA, cloud, and cybersecurity specialists.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#1D4ED8",
        recommended_for=["Systems Engineers", "Cloud Architects", "Security Analysts", "Data Engineers"],
        supports_ats_strict=True,
    ),
    TemplateMeta(
        id="corporate-classic",
        name="Corporate Classic",
        category="Traditional",
        description="Timeless formal typography with balanced margins suited for legal, consulting, banking, and corporate roles.",
        ats_friendly=True,
        layout_type="single-column",
        accent_color="#0F172A",
        recommended_for=["Finance", "Management Consulting", "Legal & Compliance", "Operations"],
        supports_ats_strict=True,
    ),
]

TEMPLATES_BY_ID: Dict[str, TemplateMeta] = {tpl.id: tpl for tpl in TEMPLATES}


def get_template_or_default(template_id: str) -> TemplateMeta:
    return TEMPLATES_BY_ID.get(template_id, TEMPLATES[0])
