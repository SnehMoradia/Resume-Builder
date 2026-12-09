import io
import zipfile

import httpx
from PIL import Image, ImageDraw
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


def _build_linkedin_style_pdf() -> bytes:
    """Create a synthetic 2-column LinkedIn 'Save to PDF' style document for parser testing."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    # Left sidebar (x < 200)
    c.drawString(36, 740, "Contact")
    c.drawString(36, 722, "priya.nair@example.com")
    c.drawString(36, 706, "+1 415 555 0144")
    c.drawString(36, 690, "www.linkedin.com/in/priyanair")
    c.drawString(36, 674, "(LinkedIn)")
    c.drawString(36, 658, "https://github.com/priyanair")
    c.drawString(36, 628, "Top Skills")
    c.drawString(36, 612, "Python")
    c.drawString(36, 596, "React")
    c.drawString(36, 580, "Leadership")
    c.drawString(36, 550, "Certifications")
    c.drawString(36, 534, "AWS Certified Developer")
    c.drawString(36, 504, "Languages")
    c.drawString(36, 488, "English (Native)")

    # Right main column (x >= 220)
    c.drawString(230, 740, "Priya Nair")
    c.drawString(230, 720, "Staff Full-Stack Engineer")
    c.drawString(230, 702, "Seattle, Washington, United States")
    c.drawString(230, 672, "Summary")
    c.drawString(230, 654, "Architecting reliable web applications and distributed APIs.")
    c.drawString(230, 624, "Experience")
    c.drawString(230, 606, "CloudGrid Corp")
    c.drawString(230, 590, "Staff Software Engineer")
    c.drawString(230, 574, "March 2022 - Present (2 years 9 months)")
    c.drawString(230, 558, "Seattle, WA")
    c.drawString(230, 542, "Led migration to FastAPI and Next.js across 8 services.")
    c.drawString(230, 512, "Education")
    c.drawString(230, 494, "University of Washington")
    c.drawString(230, 478, "M.S. in Computer Science · (2018 - 2020)")
    c.drawString(230, 462, "CGPA: 3.92/4.0")
    c.drawString(260, 24, "Page 1 of 1")
    c.showPage()
    c.save()
    return buf.getvalue()


def _build_linkedin_export_zip() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(
            "Profile.csv",
            "First Name,Last Name,Headline,Summary,Geo Location,Websites\n"
            'Priya,Nair,"Staff Engineer","Building resilient cloud products.","Seattle, WA","https://priyanair.dev, https://github.com/priyanair"\n',
        )
        zf.writestr(
            "Email Addresses.csv",
            "Email Address,Confirmed,Primary\npriya.nair@example.com,Yes,Yes\n",
        )
        zf.writestr(
            "PhoneNumbers.csv",
            "Number,Type\n+1 415 555 0144,Mobile\n",
        )
        zf.writestr(
            "Positions.csv",
            "Company Name,Title,Description,Location,Started On,Finished On\n"
            'CloudGrid Corp,Staff Software Engineer,"Led API modernization\nMentored 6 engineers",Seattle,Mar 2022,\n',
        )
        zf.writestr(
            "Education.csv",
            "School Name,Start Date,End Date,Notes,Degree Name,Activities\n"
            'University of Washington,2018,2020,"CGPA: 3.92/4.0",M.S. Computer Science,Dean List\n',
        )
        zf.writestr(
            "Skills.csv",
            "Name\nPython\nTypeScript\nReact\nCommunication\n",
        )
        zf.writestr(
            "Projects.csv",
            "Title,Description,Url,Started On,Finished On\n"
            "OpenResume,Resume parser library,https://github.com/priyanair/openresume,2024,2024\n",
        )
        zf.writestr(
            "Certifications.csv",
            "Name,Url,Authority,Started On,Finished On,License Number\n"
            "AWS Certified Developer,,Amazon Web Services,2023,,AWS-123\n",
        )
    return buf.getvalue()


def test_import_linkedin_pdf_file(client):
    pdf_bytes = _build_linkedin_style_pdf()
    resp = client.post(
        "/api/v1/linkedin/import-file",
        files={"file": ("Profile.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "success"
    assert data["source"] == "linkedin_pdf"
    c = data["content"]
    assert c["personal_info"]["full_name"] == "Priya Nair"
    assert c["personal_info"]["email"] == "priya.nair@example.com"
    assert c["personal_info"]["linkedin"] == "https://www.linkedin.com/in/priyanair"
    assert c["personal_info"]["github"] == "https://github.com/priyanair"
    assert "Architecting reliable web applications" in c["professional_summary"]
    assert len(c["work_experience"]) == 1
    assert c["work_experience"][0]["company"] == "CloudGrid Corp"
    assert c["work_experience"][0]["is_current"] is True
    assert len(c["education"]) == 1
    assert c["education"][0]["gpa"] == "3.92/4.0"
    assert len(c["certifications"]) == 1


def test_import_linkedin_export_zip(client):
    zip_bytes = _build_linkedin_export_zip()
    resp = client.post(
        "/api/v1/linkedin/import-file",
        files={"file": ("Basic_LinkedInDataExport.zip", zip_bytes, "application/zip")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "linkedin_zip"
    c = data["content"]
    assert c["personal_info"]["full_name"] == "Priya Nair"
    assert c["personal_info"]["email"] == "priya.nair@example.com"
    assert c["personal_info"]["phone"] == "+1 415 555 0144"
    assert c["personal_info"]["github"] == "https://github.com/priyanair"
    assert c["personal_info"]["portfolio"] == "https://priyanair.dev"
    assert c["work_experience"][0]["job_title"] == "Staff Software Engineer"
    assert c["education"][0]["gpa"] == "3.92/4.0"
    assert c["projects"][0]["name"] == "OpenResume"
    assert c["certifications"][0]["issuer"] == "Amazon Web Services"
    cats = {cat["category_name"]: cat["skills"] for cat in c["technical_skills"]}
    assert "Python" in cats["Programming Languages"]
    assert "React" in cats["Technical Skills"]
    assert "Communication" in cats["Soft Skills"]


def test_import_linkedin_pasted_text(client):
    sample = (
        "Priya Nair\nPriya Nair\n"
        "Staff Software Engineer\n"
        "Seattle, WA\n"
        "About\n"
        "Engineer passionate about developer tools.\n"
        "Experience\n"
        "Staff Software Engineer\n"
        "CloudGrid Corp · Full-time\n"
        "Mar 2022 - Present · 2 yrs 9 mos\n"
        "Built high-throughput Python services.\n"
        "Education\n"
        "University of Washington\n"
        "M.S. Computer Science\n"
        "2018 - 2020\n"
        "Grade: 3.92/4.0\n"
        "Licenses & certifications\n"
        "AWS Certified Developer\n"
        "Amazon Web Services\n"
        "Issued Mar 2023\n"
        "Skills\n"
        "Python\n"
        "TypeScript\n"
    )
    resp = client.post("/api/v1/linkedin/import-text", json={"raw_text": sample})
    assert resp.status_code == 200
    c = resp.json()["content"]
    assert c["personal_info"]["full_name"] == "Priya Nair"
    assert c["work_experience"][0]["company"] == "CloudGrid Corp"
    assert c["education"][0]["gpa"] == "3.92/4.0"
    assert c["certifications"][0]["name"] == "AWS Certified Developer"


def test_import_linkedin_url_handles_authwall_and_validation(client, monkeypatch):
    bad = client.post("/api/v1/linkedin/import-url", json={"profile_url": "https://example.com/user"})
    assert bad.status_code == 422

    class _FakeResp:
        status_code = 999
        url = "https://www.linkedin.com/authwall"
        text = ""

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, *args, **kwargs):
            return _FakeResp()

    monkeypatch.setattr(httpx, "AsyncClient", _FakeClient)
    resp = client.post(
        "/api/v1/linkedin/import-url",
        json={"profile_url": "https://www.linkedin.com/in/priyanair/"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "authwall_blocked"
    assert body["content"]["personal_info"]["linkedin"] == "https://www.linkedin.com/in/priyanair"

    oauth = client.get("/api/v1/linkedin/oauth/status")
    assert oauth.status_code == 200
    assert oauth.json()["configured"] is False


def _sample_portrait_bytes() -> bytes:
    img = Image.new("RGB", (120, 120), (240, 244, 248))
    draw = ImageDraw.Draw(img)
    draw.ellipse((20, 20, 100, 100), fill=(10, 102, 194))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_import_photo_from_pdf_zip_and_url(client, monkeypatch):
    portrait = _sample_portrait_bytes()

    # 1. PDF containing embedded portrait image
    pdf_buf = io.BytesIO()
    c = canvas.Canvas(pdf_buf, pagesize=letter)
    c.drawImage(ImageReader(io.BytesIO(portrait)), 36, 650, width=70, height=70)
    c.drawString(230, 740, "Priya Nair")
    c.drawString(230, 720, "Staff Full-Stack Engineer")
    c.drawString(36, 620, "Contact")
    c.drawString(36, 600, "www.linkedin.com/in/priyanair")
    c.drawString(36, 580, "Top Skills")
    c.drawString(36, 560, "Python")
    c.showPage()
    c.save()

    pdf_resp = client.post(
        "/api/v1/linkedin/import-file",
        files={"file": ("Profile_with_photo.pdf", pdf_buf.getvalue(), "application/pdf")},
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.json()["content"]["personal_info"]["profile_photo"].startswith("data:image/jpeg;base64,")

    # 2. ZIP containing Profile Photo.png
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("Profile.csv", "First Name,Last Name,Headline\nPriya,Nair,Engineer\n")
        zf.writestr("Profile Photo.png", portrait)
    zip_resp = client.post(
        "/api/v1/linkedin/import-file",
        files={"file": ("Export.zip", zip_buf.getvalue(), "application/zip")},
    )
    assert zip_resp.status_code == 200
    assert zip_resp.json()["content"]["personal_info"]["profile_photo"].startswith("data:image/jpeg;base64,")

    # 3. SSRF guard rejects loopback/private photo URL
    ssrf_resp = client.post(
        "/api/v1/linkedin/import-photo-url",
        json={"image_url": "http://127.0.0.1:8000/secret.png"},
    )
    assert ssrf_resp.status_code == 422

    # 4. Valid public photo URL import (mocked network + DNS check)
    from app.services import linkedin_importer

    monkeypatch.setattr(linkedin_importer, "_is_safe_public_url", lambda url: True)

    class _FakeImgResp:
        status_code = 200
        content = portrait

    class _FakeImgClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, *args, **kwargs):
            return _FakeImgResp()

    monkeypatch.setattr(httpx, "AsyncClient", _FakeImgClient)
    photo_resp = client.post(
        "/api/v1/linkedin/import-photo-url",
        json={"image_url": "https://media.licdn.com/dms/image/test-avatar.png"},
    )
    assert photo_resp.status_code == 200
    assert photo_resp.json()["profile_photo"].startswith("data:image/jpeg;base64,")


def test_long_headline_save_and_bare_domain_multirole_linkedin_pdf(client):
    # 1. Bare portfolio domain (no https:// or www.) + multi-role wrapped lines under one company
    pdf_buf = io.BytesIO()
    c = canvas.Canvas(pdf_buf, pagesize=letter)
    c.drawString(36, 740, "Contact")
    c.drawString(36, 722, "sagar@example.com")
    c.drawString(36, 706, "sagarpansuriya.in/")
    c.drawString(36, 690, "www.linkedin.com/in/sagarpansuriya")
    c.drawString(36, 660, "Top Skills")
    c.drawString(36, 644, "React")

    c.drawString(230, 740, "Sagar Pansuriya")
    c.drawString(230, 722, "Forward Deployed Engineer x Generative AI | Speaker | Building Smarter Web Experiences & AI Products")
    c.drawString(230, 704, "Ahmedabad, Gujarat, India")
    c.drawString(230, 674, "Experience")
    c.drawString(230, 656, "Acquaint Softtech Private Limited")
    c.drawString(230, 640, "8 years 9 months")
    c.drawString(230, 624, "Frontend Technical Lead")
    c.drawString(230, 608, "January 2024 - Present (2 years)")
    c.drawString(230, 592, "Ahmedabad, Gujarat, India")
    c.drawString(230, 576, "At Frontend Technical Lead, my job is to make sure our team has everything")
    c.drawString(230, 560, "they need to get the work done smoothly and deliver")
    c.drawString(230, 544, "projects that are top-notch.")
    c.drawString(230, 526, "Associate Frontend Team Lead")
    c.drawString(230, 510, "January 2022 - December 2023")
    c.drawString(230, 494, "Managed client delivery and team reviews.")
    c.drawString(260, 24, "Page 1 of 1")
    c.showPage()
    c.save()

    parsed_resp = client.post(
        "/api/v1/linkedin/import-file",
        files={"file": ("Profile.pdf", pdf_buf.getvalue(), "application/pdf")},
    )
    assert parsed_resp.status_code == 200
    content = parsed_resp.json()["content"]
    assert content["personal_info"]["portfolio"] == "https://sagarpansuriya.in/"
    assert content["personal_info"]["location"] == "Ahmedabad, Gujarat, India"
    assert len(content["work_experience"]) == 2
    assert content["work_experience"][0]["company"] == "Acquaint Softtech Private Limited"
    assert content["work_experience"][1]["company"] == "Acquaint Softtech Private Limited"
    assert "they need to get the work done smoothly" in content["work_experience"][0]["bullets"][0]

    # 2. Saving a resume with a >160-character LinkedIn headline must succeed (capped safely, never 422)
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "longheadline@example.com",
            "full_name": "Sagar Tester",
            "password": "Password123!",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    long_headline = "Forward Deployed Engineer × Generative AI | Speaker | Building Smarter Web Experiences & AI-Powered Products | Sharing What I Learn About Frontend, AI & Modern Development"
    assert len(long_headline) > 160

    save_resp = client.post(
        "/api/v1/resumes",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Sagar Pansuriya — Resume",
            "target_role": long_headline,
            "content": content,
        },
    )
    assert save_resp.status_code == 201
    assert 150 <= len(save_resp.json()["target_role"]) <= 160
