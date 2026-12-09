from app.database.seed import SAMPLE_JD, SAMPLE_SOFTWARE_RESUME
from app.services.document_generator import generate_pdf_bytes


def test_auth_resume_crud_versions_ats_and_ai_flow(client):
    # 1. Register user
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "tester@example.com",
            "full_name": "Alex Tester",
            "password": "Password123!",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. List 8 templates
    tpls = client.get("/api/v1/templates")
    assert tpls.status_code == 200
    assert len(tpls.json()) == 8

    # 3. Create resume & save version
    created = client.post(
        "/api/v1/resumes",
        headers=headers,
        json={
            "title": "Tester Full-Stack CV",
            "target_role": "Senior Full-Stack Software Engineer",
            "template_id": "modern-professional",
            "paper_size": "A4",
            "content": SAMPLE_SOFTWARE_RESUME,
        },
    )
    assert created.status_code == 201
    resume_id = created.json()["id"]

    # Autosave update
    updated = client.put(
        f"/api/v1/resumes/{resume_id}",
        headers=headers,
        json={"paper_size": "Letter", "ats_safe_mode": True},
    )
    assert updated.status_code == 200
    assert updated.json()["paper_size"] == "Letter"
    assert updated.json()["ats_safe_mode"] is True

    # Snapshot version
    v2 = client.post(
        f"/api/v1/resumes/{resume_id}/versions",
        headers=headers,
        json={"label": "Tailored Snapshot"},
    )
    assert v2.status_code == 201
    assert v2.json()["version_number"] == 2

    # Export PDF and DOCX
    pdf_resp = client.get(f"/api/v1/resumes/{resume_id}/export/pdf?ats_safe=true", headers=headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content[:4] == b"%PDF"

    docx_resp = client.get(f"/api/v1/resumes/{resume_id}/export/docx", headers=headers)
    assert docx_resp.status_code == 200
    assert docx_resp.content[:2] == b"PK"

    # 4. Run ATS analysis on builder resume
    ats_resp = client.post(
        "/api/v1/ats/analyze",
        headers=headers,
        json={
            "resume_id": resume_id,
            "target_job_title": "Senior Full-Stack Software Engineer",
            "job_description": SAMPLE_JD,
        },
    )
    assert ats_resp.status_code == 201
    report = ats_resp.json()
    assert 0 <= report["overall_score"] <= 100
    assert len(report["category_scores"]) == 7

    # 5. Upload PDF for ATS analysis & import to builder
    pdf_bytes = generate_pdf_bytes(SAMPLE_SOFTWARE_RESUME)
    upload_ats = client.post(
        "/api/v1/ats/analyze-upload",
        headers=headers,
        files={"file": ("sample_cv.pdf", pdf_bytes, "application/pdf")},
        data={"target_job_title": "Software Engineer", "job_description": SAMPLE_JD},
    )
    assert upload_ats.status_code == 201
    assert upload_ats.json()["original_filename"] == "sample_cv.pdf"

    # 6. AI Bullet Rewrite (truthful enhancement)
    ai_resp = client.post(
        "/api/v1/ai/rewrite-bullet",
        headers=headers,
        json={
            "bullet": "Worked on website development.",
            "role_title": "Frontend Developer",
            "technologies": ["React", "Tailwind CSS"],
            "mode": "achievement",
        },
    )
    assert ai_resp.status_code == 200
    assert len(ai_resp.json()["result_text"]) > 15

    # 7. Dashboard reflects counts
    dash = client.get("/api/v1/dashboard", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["stats"]["total_resumes"] == 1
    assert dash.json()["stats"]["total_ats_analyses"] == 2
