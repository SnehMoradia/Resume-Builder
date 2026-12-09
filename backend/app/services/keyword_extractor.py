from functools import lru_cache
import re
from typing import Dict, List, Set, Tuple

from sklearn.feature_extraction.text import TfidfVectorizer
import spacy

from app.core.config import get_settings


# Canonical skill name -> lowercase match aliases
SKILL_TAXONOMY: Dict[str, List[str]] = {
    "Python": ["python", "py"],
    "TypeScript": ["typescript", "ts"],
    "JavaScript": ["javascript", "js", "es6", "ecmascript"],
    "Java": ["java"],
    "C++": ["c++", "cpp"],
    "C#": ["c#", "csharp", ".net", "dotnet"],
    "Go": ["golang", "go"],
    "Rust": ["rust"],
    "SQL": ["sql", "t-sql", "pl/sql"],
    "React": ["react", "react.js", "reactjs"],
    "Next.js": ["next.js", "nextjs", "next"],
    "Angular": ["angular", "angularjs"],
    "Vue.js": ["vue", "vue.js", "vuejs"],
    "Node.js": ["node.js", "nodejs", "node"],
    "Express.js": ["express", "express.js", "expressjs"],
    "FastAPI": ["fastapi"],
    "Django": ["django"],
    "Flask": ["flask"],
    "Spring Boot": ["spring boot", "spring"],
    "Tailwind CSS": ["tailwind", "tailwind css", "tailwindcss"],
    "HTML5": ["html", "html5"],
    "CSS3": ["css", "css3", "scss", "sass"],
    "GraphQL": ["graphql"],
    "REST APIs": ["rest", "rest api", "rest apis", "restful", "restful apis"],
    "PostgreSQL": ["postgresql", "postgres", "psql"],
    "MySQL": ["mysql"],
    "MongoDB": ["mongodb", "mongo"],
    "Redis": ["redis"],
    "Elasticsearch": ["elasticsearch", "elastic"],
    "SQLAlchemy": ["sqlalchemy"],
    "Prisma": ["prisma"],
    "Docker": ["docker", "containers", "containerization"],
    "Kubernetes": ["kubernetes", "k8s"],
    "AWS": ["aws", "amazon web services", "ec2", "s3", "lambda", "rds", "ecs"],
    "Google Cloud": ["gcp", "google cloud", "google cloud platform"],
    "Microsoft Azure": ["azure", "microsoft azure"],
    "Terraform": ["terraform", "iac"],
    "CI/CD": ["ci/cd", "ci cd", "github actions", "gitlab ci", "jenkins", "circleci"],
    "Linux": ["linux", "ubuntu", "bash", "shell scripting"],
    "Git": ["git", "github", "gitlab", "bitbucket"],
    "Microservices": ["microservices", "distributed systems", "service-oriented"],
    "Kafka": ["kafka", "apache kafka"],
    "RabbitMQ": ["rabbitmq"],
    "Machine Learning": ["machine learning", "ml", "scikit-learn", "sklearn", "xgboost"],
    "Deep Learning": ["deep learning", "pytorch", "tensorflow", "keras", "neural networks"],
    "NLP": ["nlp", "natural language processing", "spacy", "nltk", "transformers", "huggingface"],
    "LLMs": ["llm", "llms", "large language models", "rag", "ollama", "langchain", "prompt engineering"],
    "Data Analysis": ["data analysis", "pandas", "numpy", "data visualization", "tableau", "power bi"],
    "Spark": ["apache spark", "pyspark", "spark"],
    "Testing & QA": ["pytest", "jest", "playwright", "cypress", "unit testing", "tdd", "integration testing"],
    "Agile / Scrum": ["agile", "scrum", "kanban", "jira"],
    "UI/UX Design": ["figma", "ui/ux", "ux design", "wireframing", "prototyping", "design systems"],
    "Product Management": ["product management", "roadmapping", "a/b testing", "kpis", "stakeholder management"],
    "Security": ["oauth2", "jwt", "owasp", "rbac", "ssl/tls", "cybersecurity", "iam"],
    "System Design": ["system design", "scalability", "high availability", "caching", "load balancing"],
}

STRONG_ACTION_VERBS: Set[str] = {
    "accelerated", "achieved", "architected", "automated", "built", "championed",
    "consolidated", "created", "decreased", "delivered", "designed", "developed",
    "devised", "directed", "drove", "eliminated", "engineered", "enhanced",
    "established", "exceeded", "executed", "expanded", "expedited", "generated",
    "grew", "headed", "implemented", "improved", "increased", "initiated",
    "innovated", "integrated", "launched", "led", "maximized", "mentored",
    "migrated", "modernized", "negotiated", "optimized", "orchestrated", "outperformed",
    "overhauled", "pioneered", "produced", "reduced", "reengineered", "refactored",
    "resolved", "revamped", "scaled", "secured", "simplified", "spearheaded",
    "standardized", "streamlined", "strengthened", "structured", "transformed", "upgraded",
}

WEAK_PHRASES: List[str] = [
    "responsible for", "worked on", "helped with", "assisted with", "duties included",
    "tasked with", "involved in", "participated in", "handled",
]

DOMAIN_ROLE_KEYWORDS: Dict[str, List[str]] = {
    "software": [
        "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js",
        "FastAPI", "PostgreSQL", "Docker", "CI/CD", "REST APIs", "Git", "Testing & QA",
    ],
    "data": [
        "Python", "SQL", "Machine Learning", "NLP", "Deep Learning", "Data Analysis",
        "Spark", "PostgreSQL", "AWS", "Docker", "LLMs",
    ],
    "frontend": [
        "TypeScript", "JavaScript", "React", "Next.js", "Tailwind CSS", "HTML5",
        "CSS3", "UI/UX Design", "Testing & QA", "REST APIs", "Git",
    ],
    "backend": [
        "Python", "Go", "Java", "FastAPI", "PostgreSQL", "Redis", "Docker",
        "Kubernetes", "REST APIs", "Microservices", "System Design", "AWS", "CI/CD",
    ],
    "devops": [
        "Docker", "Kubernetes", "AWS", "Terraform", "CI/CD", "Linux",
        "Python", "Security", "Microservices", "Git",
    ],
    "product": [
        "Product Management", "Agile / Scrum", "Data Analysis", "SQL",
        "UI/UX Design", "A/B Testing",
    ],
}

CUSTOM_STOPWORDS = {
    "experience", "work", "working", "team", "teams", "ability", "skills", "skill",
    "strong", "excellent", "good", "knowledge", "understanding", "including",
    "using", "used", "years", "year", "role", "position", "company", "candidate",
    "responsibilities", "requirements", "required", "preferred", "plus", "must",
    "will", "well", "great", "join", "looking", "help", "support", "ensure",
    "across", "within", "related", "field", "degree", "bachelor", "master",
    "equivalent", "environment", "fast", "paced", "collaborate", "communication",
    "opportunity", "benefits", "equal", "employer", "apply", "job", "description",
}


@lru_cache(maxsize=1)
def get_spacy_nlp():
    """Load spaCy English model once, falling back cleanly if model isn't installed."""
    settings = get_settings()
    try:
        return spacy.load(settings.SPACY_MODEL)
    except Exception:
        return spacy.blank("en")


def _compile_alias_patterns() -> List[Tuple[str, re.Pattern]]:
    patterns: List[Tuple[str, re.Pattern]] = []
    for canonical, aliases in SKILL_TAXONOMY.items():
        escaped = [re.escape(a) for a in sorted(aliases, key=len, reverse=True)]
        # Use word-ish boundaries that work with +, #, .
        regex = re.compile(r"(?<![A-Za-z0-9_])(?:" + "|".join(escaped) + r")(?![A-Za-z0-9_])", re.I)
        patterns.append((canonical, regex))
    return patterns


_SKILL_PATTERNS = _compile_alias_patterns()


def extract_skills_from_text(text: str) -> List[str]:
    """Identify canonical technical and professional skills present in text."""
    if not text.strip():
        return []
    found: List[str] = []
    for canonical, pat in _SKILL_PATTERNS:
        if pat.search(text):
            found.append(canonical)
    return found


def infer_role_default_skills(target_job_title: str) -> List[str]:
    """Return sensible core baseline skills if no job description is provided."""
    title_l = (target_job_title or "").lower()
    if any(k in title_l for k in ("data", "ml", "machine learning", "ai", "nlp", "scientist")):
        return DOMAIN_ROLE_KEYWORDS["data"]
    if any(k in title_l for k in ("frontend", "front-end", "ui", "react", "next")):
        return DOMAIN_ROLE_KEYWORDS["frontend"]
    if any(k in title_l for k in ("backend", "back-end", "api", "platform")):
        return DOMAIN_ROLE_KEYWORDS["backend"]
    if any(k in title_l for k in ("devops", "sre", "cloud", "infrastructure", "site reliability")):
        return DOMAIN_ROLE_KEYWORDS["devops"]
    if any(k in title_l for k in ("product", "manager", "pm")):
        return DOMAIN_ROLE_KEYWORDS["product"]
    return DOMAIN_ROLE_KEYWORDS["software"]


def extract_keywords_from_jd(job_description: str, target_job_title: str = "", top_n: int = 30) -> List[str]:
    """Extract high-signal keywords and noun phrases from a job description using spaCy + TF-IDF."""
    combined = f"{target_job_title}\n{job_description}".strip()
    if not combined:
        return infer_role_default_skills(target_job_title)

    # 1. Start with canonical skills found in JD (highest precision)
    skills = extract_skills_from_text(combined)
    ordered: List[str] = list(skills)
    seen_lower: Set[str] = {s.lower() for s in ordered}

    # 2. Extract domain noun chunks via spaCy
    nlp = get_spacy_nlp()
    doc = nlp(combined[:25000])
    candidates: List[str] = []
    if doc.has_annotation("DEP"):
        for chunk in doc.noun_chunks:
            phrase = re.sub(r"\s+", " ", chunk.text.strip(" .,:;()-•/"))
            words = phrase.split()
            if 1 <= len(words) <= 3 and 3 <= len(phrase) <= 38:
                low = phrase.lower()
                if not any(w in CUSTOM_STOPWORDS for w in low.split()) and not low[0].isdigit():
                    candidates.append(phrase)

    # 3. Rank terms with Scikit-learn TF-IDF across sentences
    sentences = [s.strip() for s in re.split(r"[\n.!?]+", combined) if len(s.strip()) > 15]
    if len(sentences) >= 2:
        try:
            vec = TfidfVectorizer(
                ngram_range=(1, 2),
                stop_words="english",
                max_features=80,
                token_pattern=r"(?u)\b[A-Za-z][A-Za-z0-9+#.-]{1,28}\b",
            )
            matrix = vec.fit_transform(sentences)
            scores = matrix.sum(axis=0).A1
            terms = vec.get_feature_names_out()
            ranked = sorted(zip(terms, scores), key=lambda x: x[1], reverse=True)
            for term, _ in ranked:
                clean = term.strip()
                low = clean.lower()
                if (
                    low not in seen_lower
                    and low not in CUSTOM_STOPWORDS
                    and not any(w in CUSTOM_STOPWORDS for w in low.split())
                    and len(clean) >= 3
                ):
                    seen_lower.add(low)
                    ordered.append(clean)
                    if len(ordered) >= top_n:
                        break
        except Exception:
            pass

    for phrase in candidates:
        low = phrase.lower()
        if low not in seen_lower:
            seen_lower.add(low)
            ordered.append(phrase)
            if len(ordered) >= top_n:
                break

    return ordered[:top_n]
