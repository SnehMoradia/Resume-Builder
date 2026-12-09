import json
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.core.config import get_settings
from app.schemas.ai import (
    AIGrammarRequest,
    AIOptimizeJDRequest,
    AIRecommendSkillsRequest,
    AIRewriteBulletRequest,
    AISuggestionResult,
    AISummaryRequest,
    OllamaStatusResponse,
)
from app.services.keyword_extractor import (
    STRONG_ACTION_VERBS,
    extract_keywords_from_jd,
    extract_skills_from_text,
    infer_role_default_skills,
)
from app.utils.text_utils import flatten_resume_skills, resume_content_to_text


STRICT_GROUNDING_SYSTEM_PROMPT = """You are a senior career coach, technical recruiter, and ATS resume editor.
CRITICAL INTEGRITY RULES:
1. NEVER fabricate, invent, or exaggerate qualifications, job titles, employers, employment dates, degrees, certifications, or fake statistics.
2. Only use facts, skills, tools, and accomplishments present in the user's input.
3. If measurable impact is missing and helpful, suggest phrasing with honest placeholders like "[X%]" or focus on verified qualitative scope without inventing numbers.
4. Keep language crisp, concise, ATS-parsable, and free of buzzword fluff."""


async def check_ollama_status(preferred_model: Optional[str] = None) -> OllamaStatusResponse:
    """Check whether local Ollama daemon is reachable and list installed models."""
    settings = get_settings()
    model = preferred_model or settings.OLLAMA_MODEL
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{settings.OLLAMA_BASE_URL}/api/tags")
            resp.raise_for_status()
            data = resp.json()
            models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
            return OllamaStatusResponse(
                available=True,
                base_url=settings.OLLAMA_BASE_URL,
                configured_model=model,
                installed_models=models,
                message=f"Connected to local Ollama ({len(models)} model(s) installed).",
            )
    except Exception as exc:
        return OllamaStatusResponse(
            available=False,
            base_url=settings.OLLAMA_BASE_URL,
            configured_model=model,
            installed_models=[],
            message=f"Local Ollama not reachable ({exc.__class__.__name__}). Intelligent NLP fallback remains active.",
        )


async def _call_ollama(
    prompt: str,
    model_override: Optional[str] = None,
    system_prompt: str = STRICT_GROUNDING_SYSTEM_PROMPT,
    timeout_override: Optional[float] = None,
) -> Tuple[Optional[str], str]:
    """Query local Ollama /api/chat endpoint. Returns (response_text_or_None, model_name)."""
    settings = get_settings()
    model = model_override or settings.OLLAMA_MODEL
    timeout_val = float(timeout_override or settings.OLLAMA_TIMEOUT_SECONDS)
    try:
        async with httpx.AsyncClient(timeout=timeout_val) as client:
            payload = {
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt},
                ],
                "stream": False,
                "options": {"temperature": 0.35},
            }
            resp = await client.post(f"{settings.OLLAMA_BASE_URL}/api/chat", json=payload)
            if resp.status_code == 404:
                # Try fallback to first installed tag if configured model isn't pulled
                tags_resp = await client.get(f"{settings.OLLAMA_BASE_URL}/api/tags")
                if tags_resp.status_code == 200:
                    models = [m.get("name") for m in tags_resp.json().get("models", []) if m.get("name")]
                    if models:
                        model = models[0]
                        payload["model"] = model
                        resp = await client.post(f"{settings.OLLAMA_BASE_URL}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()
            text = (data.get("message") or {}).get("content", "").strip()
            return (text or None), model
    except Exception:
        return None, model


def _extract_json_block(text: str) -> Optional[Dict[str, Any]]:
    """Safely extract JSON object from LLM response text."""
    try:
        return json.loads(text)
    except Exception:
        match = re.search(r"\{[\s\S]*\}", text)
        if match:
            try:
                return json.loads(match.group(0))
            except Exception:
                return None
    return None


async def generate_professional_summary(req: AISummaryRequest) -> AISuggestionResult:
    """Generate a tailored 2–4 sentence summary grounded strictly in resume content."""
    skills = flatten_resume_skills(req.content)
    roles = [f"{e.job_title} at {e.company}".strip(" at") for e in req.content.work_experience[:3] if e.job_title]
    edu = [e.degree for e in req.content.education[:2] if e.degree]
    role_label = req.target_role or req.content.personal_info.target_title or (roles[0] if roles else "Professional")

    prompt = (
        f"Write a concise, high-impact 3-sentence professional summary in a {req.tone} tone for target role: '{role_label}'.\n"
        f"Verified Skills: {', '.join(skills[:15]) or 'Not specified'}\n"
        f"Verified Experience Titles: {', '.join(roles) or 'Entry-level / Projects'}\n"
        f"Verified Education: {', '.join(edu) or 'Not specified'}\n"
        f"Projects: {', '.join(p.name for p in req.content.projects[:3] if p.name) or 'None listed'}\n"
    )
    if req.job_description:
        jd_kws = extract_keywords_from_jd(req.job_description, req.target_role, top_n=10)
        prompt += f"Target JD Focus Keywords (only mention if supported above): {', '.join(jd_kws)}\n"
    prompt += (
        "Return ONLY valid JSON: {\"summary\": \"...\", \"alternatives\": [\"...\"]}. "
        "Do not invent years of experience, companies, or metrics not provided."
    )

    llm_out, model_used = await _call_ollama(prompt, req.model)
    if llm_out:
        parsed = _extract_json_block(llm_out)
        if parsed and parsed.get("summary"):
            return AISuggestionResult(
                result_text=str(parsed["summary"]).strip(),
                alternatives=[str(a).strip() for a in parsed.get("alternatives", []) if str(a).strip()][:2],
                provider="ollama",
                model_used=model_used,
            )
        return AISuggestionResult(
            result_text=llm_out.strip().strip('"'),
            provider="ollama",
            model_used=model_used,
        )

    # Deterministic NLP Fallback (strictly grounded)
    top_skills = ", ".join(skills[:5]) if skills else "cross-functional problem solving"
    exp_clause = f"with background across {roles[0]}" if roles else "with hands-on project execution"
    edu_clause = f" Holding {edu[0]}." if edu else ""
    summary = (
        f"Results-oriented {role_label} {exp_clause} and core capabilities in {top_skills}. "
        f"Committed to delivering reliable, maintainable solutions and measurable user value through clean execution and continuous improvement.{edu_clause}"
    ).strip()
    alt = (
        f"{role_label} specializing in {top_skills}, combining structured engineering practices with clear stakeholder collaboration."
    )
    return AISuggestionResult(
        result_text=summary,
        alternatives=[alt],
        provider="nlp_fallback",
        model_used="deterministic-nlp",
    )


async def rewrite_bullet_point(req: AIRewriteBulletRequest) -> AISuggestionResult:
    """Rewrite a weak bullet point into achievement-focused wording without fabricating facts."""
    mode_instructions = {
        "achievement": "Convert passive responsibility wording into an achievement-focused statement starting with a strong past/present action verb.",
        "grammar": "Fix grammar, spelling, clarity, and conciseness while keeping the exact meaning.",
        "metrics": "Strengthen structure and highlight where measurable impact fits using honest placeholders like [X%] or [N users] ONLY if no metric exists—never invent numbers.",
        "ats": "Integrate relevant verified tools/keywords cleanly while remaining natural and ATS-parsable.",
    }
    instruction = mode_instructions.get(req.mode, mode_instructions["achievement"])

    prompt = (
        f"Task: {instruction}\n"
        f"Original Bullet: \"{req.bullet}\"\n"
        f"Role Context: {req.role_title or 'N/A'} at {req.company or 'N/A'}\n"
        f"Verified Technologies Used: {', '.join(req.technologies) or 'Only what appears in bullet'}\n"
        "Return ONLY valid JSON: {\"rewritten\": \"...\", \"alternatives\": [\"...\"], \"notes\": [\"...\"]}.\n"
        "Do NOT invent numbers, tools, or outcomes not implied by the original text."
    )
    llm_out, model_used = await _call_ollama(prompt, req.model)
    if llm_out:
        parsed = _extract_json_block(llm_out)
        if parsed and parsed.get("rewritten"):
            return AISuggestionResult(
                result_text=str(parsed["rewritten"]).strip().lstrip("-• "),
                alternatives=[str(a).strip().lstrip("-• ") for a in parsed.get("alternatives", []) if str(a).strip()][:2],
                notes=[str(n) for n in parsed.get("notes", [])],
                provider="ollama",
                model_used=model_used,
            )

    # Smart deterministic rewrite fallback
    clean = req.bullet.strip().lstrip("-• ")
    lower = clean.lower()
    replacements = [
        (r"^worked on\s+", "Developed and delivered "),
        (r"^responsible for\s+", "Managed and executed "),
        (r"^helped with\s+", "Collaborated to implement "),
        (r"^assisted with\s+", "Supported and streamlined "),
        (r"^handled\s+", "Operated and maintained "),
        (r"^made\s+", "Built "),
        (r"^did\s+", "Executed "),
    ]
    rewritten = clean
    for pat, rep in replacements:
        if re.match(pat, lower):
            rewritten = re.sub(pat, rep, clean, flags=re.I)
            break
    if rewritten and rewritten[0].islower():
        rewritten = rewritten[0].upper() + rewritten[1:]
    if not rewritten.endswith("."):
        rewritten += "."

    if req.technologies and not any(t.lower() in rewritten.lower() for t in req.technologies[:2]):
        tech_str = ", ".join(req.technologies[:2])
        rewritten = rewritten.rstrip(".") + f" utilizing {tech_str}."

    if req.mode == "metrics" and not re.search(r"\d", rewritten):
        alt = rewritten.rstrip(".") + ", contributing to [X% improvement / faster turnaround]."
    else:
        first_word = re.sub(r"[^a-z]", "", rewritten.split()[0].lower()) if rewritten.split() else ""
        if first_word not in STRONG_ACTION_VERBS:
            alt = f"Engineered and {rewritten[0].lower() + rewritten[1:]}" if len(rewritten) > 1 else rewritten
        else:
            alt = rewritten

    notes = []
    if not re.search(r"\d", clean):
        notes.append("Consider adding verified scope or outcomes (e.g., team size, latency, or error reduction) if applicable.")

    return AISuggestionResult(
        result_text=rewritten,
        alternatives=[alt] if alt != rewritten else [],
        notes=notes,
        provider="nlp_fallback",
        model_used="deterministic-nlp",
    )


async def improve_grammar(req: AIGrammarRequest) -> AISuggestionResult:
    """Polish grammar, spelling, punctuation, and resume tone."""
    prompt = (
        f"Proofread and polish the following {req.context} text for grammar, spelling, punctuation, and active clarity "
        "without altering facts or inventing experience.\n"
        f"Text:\n{req.text}\n\n"
        "Return ONLY valid JSON: {\"corrected\": \"...\", \"notes\": [\"short description of fixes\"]}."
    )
    llm_out, model_used = await _call_ollama(prompt, req.model)
    if llm_out:
        parsed = _extract_json_block(llm_out)
        if parsed and parsed.get("corrected"):
            return AISuggestionResult(
                result_text=str(parsed["corrected"]).strip(),
                notes=[str(n) for n in parsed.get("notes", [])],
                provider="ollama",
                model_used=model_used,
            )

    # Deterministic cleanup fallback
    fixed = re.sub(r"\s+", " ", req.text.strip())
    common_typos = {
        r"\bteh\b": "the",
        r"\brecieve\b": "receive",
        r"\bmanagment\b": "management",
        r"\bexperiance\b": "experience",
        r"\bdevelopement\b": "development",
        r"\bresponsable\b": "responsible",
        r"\bseperate\b": "separate",
        r"\boccured\b": "occurred",
    }
    notes: List[str] = []
    for pat, corr in common_typos.items():
        if re.search(pat, fixed, re.I):
            fixed = re.sub(pat, corr, fixed, flags=re.I)
            notes.append(f"Corrected spelling to '{corr}'.")
    if fixed and fixed[0].islower():
        fixed = fixed[0].upper() + fixed[1:]
    if fixed and fixed[-1] not in ".!?":
        fixed += "."
    if not notes:
        notes.append("Normalized spacing, capitalization, and terminal punctuation.")

    return AISuggestionResult(
        result_text=fixed,
        notes=notes,
        provider="nlp_fallback",
        model_used="deterministic-nlp",
    )


async def recommend_skills(req: AIRecommendSkillsRequest) -> AISuggestionResult:
    """Recommend relevant skills derived from target role / JD gaps (advising user only to add genuine ones)."""
    existing = {s.lower() for s in flatten_resume_skills(req.content)}
    jd_skills = extract_skills_from_text(f"{req.target_role}\n{req.job_description}")
    if not jd_skills:
        jd_skills = infer_role_default_skills(req.target_role or req.content.personal_info.target_title)

    # Also detect skills already implied in experience/projects text but omitted from Skills section!
    full_text = resume_content_to_text(req.content)
    implied_in_text = [s for s in extract_skills_from_text(full_text) if s.lower() not in existing]
    missing_from_resume = [s for s in jd_skills if s.lower() not in existing and s not in implied_in_text]

    recommended = implied_in_text + missing_from_resume
    notes = []
    if implied_in_text:
        notes.append(
            f"Already mentioned in your experience/projects but missing from Skills section: {', '.join(implied_in_text)}."
        )
    if missing_from_resume:
        notes.append(
            "Target-role skills not yet present—add only those you genuinely have experience using."
        )

    return AISuggestionResult(
        result_text=", ".join(recommended[:15]),
        recommended_skills=recommended[:15],
        notes=notes,
        provider="nlp_fallback",
        model_used="taxonomy-matcher",
    )


async def optimize_for_job_description(req: AIOptimizeJDRequest) -> AISuggestionResult:
    """Analyze resume vs JD and suggest truthful bullet rewrites & missing keywords."""
    resume_text = resume_content_to_text(req.content)
    jd_keywords = extract_keywords_from_jd(req.job_description, req.target_role, top_n=20)
    resume_low = resume_text.lower()
    missing_kw = [kw for kw in jd_keywords if kw.lower() not in resume_low]

    bullets_sample: List[str] = []
    for exp in req.content.work_experience[:2]:
        for b in exp.bullets[:3]:
            if b.strip():
                bullets_sample.append(b.strip())

    prompt = (
        f"Target Role: {req.target_role or req.content.personal_info.target_title}\n"
        f"Missing JD Keywords: {', '.join(missing_kw[:12])}\n"
        f"Candidate Current Summary: {req.content.professional_summary}\n"
        f"Candidate Sample Bullets:\n" + "\n".join(f"- {b}" for b in bullets_sample) + "\n\n"
        "Provide tailored optimization advice and up to 3 improved versions of the candidate's existing bullets "
        "(using ONLY truthful existing context). Return ONLY valid JSON:\n"
        "{\"summary_suggestion\": \"...\", \"bullet_rewrites\": [{\"original\": \"...\", \"improved\": \"...\"}], \"notes\": [\"...\"]}"
    )

    llm_out, model_used = await _call_ollama(prompt, req.model)
    if llm_out:
        parsed = _extract_json_block(llm_out)
        if parsed:
            return AISuggestionResult(
                result_text=str(parsed.get("summary_suggestion", "")).strip(),
                missing_keywords=missing_kw[:15],
                bullet_rewrites=parsed.get("bullet_rewrites", [])[:4],
                notes=[str(n) for n in parsed.get("notes", [])],
                provider="ollama",
                model_used=model_used,
            )

    # Deterministic optimization plan fallback
    rewrites = []
    for b in bullets_sample[:3]:
        rewritten = await rewrite_bullet_point(
            AIRewriteBulletRequest(
                bullet=b,
                role_title=req.target_role,
                mode="achievement",
            )
        )
        if rewritten.result_text and rewritten.result_text != b:
            rewrites.append({"original": b, "improved": rewritten.result_text})

    summary_res = await generate_professional_summary(
        AISummaryRequest(
            content=req.content,
            target_role=req.target_role,
            job_description=req.job_description,
        )
    )
    return AISuggestionResult(
        result_text=summary_res.result_text,
        missing_keywords=missing_kw[:15],
        bullet_rewrites=rewrites,
        notes=[
            "Highlight relevant keywords from the missing list wherever they accurately reflect your work.",
            "Mirror the job posting's exact phrasing (e.g., 'REST APIs' vs 'RESTful Services') in your summary and skills.",
        ],
        provider="nlp_fallback",
        model_used="deterministic-nlp",
    )


async def generate_ats_report_summary(
    *,
    overall_score: float,
    target_job_title: str,
    matched_skills: List[str],
    missing_skills: List[str],
    missing_sections: List[str],
    model_override: Optional[str] = None,
) -> str:
    """Generate a concise executive narrative summarizing the ATS analysis report."""
    prompt = (
        f"Summarize this ATS compatibility report in 3 concise, encouraging, actionable sentences.\n"
        f"Target Role: {target_job_title or 'General Role'}\n"
        f"Estimated ATS Score: {overall_score}/100\n"
        f"Matched Skills: {', '.join(matched_skills[:8]) or 'None detected'}\n"
        f"Missing Target Skills: {', '.join(missing_skills[:8]) or 'None'}\n"
        f"Missing Sections: {', '.join(missing_sections) or 'None'}\n"
        "Remind the user never to add skills they don't genuinely possess."
    )
    llm_out, _ = await _call_ollama(prompt, model_override, timeout_override=6.0)
    if llm_out:
        return llm_out.strip()

    band = "strong" if overall_score >= 75 else ("moderate" if overall_score >= 55 else "foundational")
    missing_part = (
        f" Closing gaps around {', '.join(missing_skills[:4])} (where authentic) will meaningfully boost match strength."
        if missing_skills
        else " Your core skills align closely with the target profile."
    )
    sec_part = (
        f" Also add missing standard sections: {', '.join(s.replace('_', ' ') for s in missing_sections)}."
        if missing_sections
        else ""
    )
    return (
        f"Your resume achieved a {band} estimated compatibility score of {overall_score}/100"
        f"{' for ' + target_job_title if target_job_title else ''}, matching {len(matched_skills)} key skills."
        f"{missing_part}{sec_part}"
    )
