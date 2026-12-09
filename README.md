# ResumePulse AI — AI Resume Builder & ATS Score Checker

A production-ready full-stack web platform enabling job seekers to craft structured, ATS-friendly resumes, import/export PDF and DOCX files, analyze ATS compatibility against specific job descriptions using real NLP/semantic scoring, and refine wording ethically via local **Ollama** LLMs.

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React
- **Backend:** Python 3.10+, FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL (`psycopg2-binary` + optional embedded `pgserver` for zero-config local dev)
- **AI & NLP:** spaCy (`en_core_web_sm`), Scikit-learn (TF-IDF + cosine similarity), Sentence Transformers (`all-MiniLM-L6-v2`), Ollama local LLM (`/api/chat`)
- **Documents:** PyMuPDF (`pymupdf`) for PDF text & layout parsing, `python-docx` for DOCX import/export, ReportLab for selectable-text A4/Letter PDF export

## Weighted ATS Scoring Methodology (0–100)

| Category | Weight | What It Evaluates |
|---|---:|---|
| Keyword Matching | 30% | Exact & normalized JD terms extracted via spaCy + TF-IDF |
| Skills Matching | 20% | Canonical tech & domain skill taxonomy comparison |
| Work Experience Relevance | 15% | Semantic similarity (Sentence Transformers / TF-IDF) + role depth |
| Education & Qualifications | 10% | Education section, degree markers, certifications |
| Resume Structure | 10% | Standard ATS headings (Contact, Summary, Experience, Education, Skills) |
| Formatting & Readability | 10% | Selectable text, single-column check, table/image warnings, word count |
| Action Verbs & Achievements | 5% | Strong action verbs and measurable numeric metrics |

> **Transparency Notice:** ATS scores represent estimated compatibility based on transparent NLP & structural heuristics—not an official score from a specific employer's proprietary ATS platform.

## Quick Local Setup (Windows / macOS / Linux)

### 1. Environment Variables
Copy `.env.example` to `.env` at the repository root (optional—defaults work out of the box with embedded PostgreSQL and local Ollama):

```bash
cp .env.example .env
```

### 2. Backend Setup (FastAPI + PostgreSQL + AI/NLP)

```powershell
cd backend
py -3.10 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m spacy download en_core_web_sm

# Run Alembic database migrations
.\.venv\Scripts\python.exe -m alembic upgrade head

# Start FastAPI server (auto-seeds Demo account on startup)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

> **Note on PostgreSQL:** By default `USE_EMBEDDED_POSTGRES=true`, so if no external PostgreSQL server is listening at `DATABASE_URL`, the backend automatically boots an isolated local PostgreSQL cluster via `pgserver` in `backend/.pgdata`. Set `USE_EMBEDDED_POSTGRES=false` and configure `DATABASE_URL` to connect to an external PostgreSQL server or Docker Postgres container.

### 3. Frontend Setup (Next.js)

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** in your browser.
Click **"Try Instant Live Demo"** on the landing page (or sign in with `demo@resumepulse.ai` / `DemoUser@2026`).

### 4. Local Ollama Setup (Optional Enhanced AI Writing)
Ensure [Ollama](https://ollama.com) is running on `http://localhost:11434` with a local model such as `gemma3:4b` or `qwen2.5:3b`:

```bash
ollama pull gemma3:4b
```

If Ollama is offline, the AI Assistant automatically uses deterministic NLP fallbacks so all core features remain functional without paid APIs.

## Running Tests

### Backend Tests (`pytest`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Typecheck & Production Build
```powershell
cd frontend
npx tsc --noEmit
npm run build
```

## Docker Compose Deployment

```bash
docker compose up --build
```
