import { buildPlainTextResume } from "@/lib/resumeExport";
import { DesignDensity, ResumeContent } from "@/types";

export const STRONG_ACTION_VERBS = [
  "architected",
  "accelerated",
  "automated",
  "built",
  "consolidated",
  "created",
  "cut",
  "delivered",
  "designed",
  "developed",
  "directed",
  "doubled",
  "drove",
  "eliminated",
  "engineered",
  "established",
  "executed",
  "expanded",
  "generated",
  "implemented",
  "improved",
  "increased",
  "initiated",
  "integrated",
  "launched",
  "led",
  "mentored",
  "migrated",
  "modernized",
  "optimized",
  "orchestrated",
  "owned",
  "pioneered",
  "reduced",
  "rebuilt",
  "refactored",
  "scaled",
  "shipped",
  "simplified",
  "spearheaded",
  "standardized",
  "streamlined",
  "transformed",
] as const;

export const SUGGESTED_POWER_VERBS = [
  "Architected",
  "Engineered",
  "Led",
  "Optimized",
  "Delivered",
  "Scaled",
  "Reduced",
  "Automated",
] as const;

export const WEAK_BULLET_PHRASES = [
  "responsible for",
  "helped with",
  "worked on",
  "assisted with",
  "duties included",
  "tasked with",
  "participated in",
] as const;

export const TECH_SKILL_LEXICON = [
  "React",
  "Next.js",
  "TypeScript",
  "JavaScript",
  "Python",
  "FastAPI",
  "Django",
  "Flask",
  "Node.js",
  "Express",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "GraphQL",
  "REST API",
  "Tailwind CSS",
  "HTML",
  "CSS",
  "SCSS",
  "Git",
  "CI/CD",
  "GitHub Actions",
  "Terraform",
  "Linux",
  "PyTorch",
  "TensorFlow",
  "LangChain",
  "LLM",
  "RAG",
  "OpenAI",
  "SQL",
  "NoSQL",
  "Java",
  "Spring Boot",
  "Go",
  "Rust",
  "C++",
  "PHP",
  "Laravel",
  "WordPress",
  "Vue",
  "Angular",
  "Figma",
  "Playwright",
  "Pytest",
  "Jest",
  "Microservices",
  "System Design",
  "Agile",
  "Scrum",
  "Product Management",
  "Leadership",
  "Mentoring",
] as const;

const METRIC_REGEX =
  /(?:\$?\d+(?:[.,]\d+)?\s?(?:%|\+|x|k|m|b|ms|s|sec|hrs?|hours?|days?|users?|customers?|engineers?|requests?|req\/s)\b|\b\d+(?:\.\d+)?%|\$\d+(?:[.,]\d+)?[kmb]?|\b\d+\s*(?:->|to)\s*\d+\b)/i;

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "you",
  "your",
  "our",
  "are",
  "will",
  "have",
  "has",
  "from",
  "into",
  "about",
  "across",
  "using",
  "build",
  "building",
  "work",
  "working",
  "team",
  "teams",
  "role",
  "experience",
  "years",
  "strong",
  "ability",
  "skills",
  "knowledge",
  "preferred",
  "required",
  "requirements",
  "responsibilities",
  "including",
  "ensure",
  "such",
  "other",
  "more",
  "than",
  "who",
  "we",
  "as",
  "an",
  "in",
  "on",
  "of",
  "to",
  "or",
  "by",
  "be",
  "is",
  "at",
  "it",
  "etc",
]);

export interface BulletAnalysis {
  hasMetric: boolean;
  startsWithStrongVerb: boolean;
  hasWeakPhrase: string | null;
  wordCount: number;
}

export interface ResumeStats {
  wordCount: number;
  bulletCount: number;
  quantifiedBullets: number;
  strongVerbBullets: number;
  skillsCount: number;
  estimatedPages: number;
}

export interface QuickATSBreakdownItem {
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface QuickATSResult {
  score: number;
  stats: ResumeStats;
  breakdown: QuickATSBreakdownItem[];
  matchedKeywords: string[];
  missingSkills: string[];
  missingKeywords: string[];
  strengths: string[];
  improvements: string[];
  hasJobDescription: boolean;
}

export function analyzeBulletImpact(bullet: string): BulletAnalysis {
  const trimmed = bullet.trim();
  if (!trimmed) {
    return { hasMetric: false, startsWithStrongVerb: false, hasWeakPhrase: null, wordCount: 0 };
  }
  const normalized = trimmed.replace(/^[-•*]\s*/, "").toLowerCase();
  const firstWord = normalized.split(/[\s,.;:]+/)[0] || "";
  const hasMetric = METRIC_REGEX.test(trimmed);
  const startsWithStrongVerb = (STRONG_ACTION_VERBS as readonly string[]).includes(firstWord);
  const hasWeakPhrase =
    WEAK_BULLET_PHRASES.find((phrase) => normalized.includes(phrase)) || null;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return { hasMetric, startsWithStrongVerb, hasWeakPhrase, wordCount };
}

export function computeResumeStats(
  content: ResumeContent,
  densityOverride?: DesignDensity
): ResumeStats {
  const flatText = buildPlainTextResume(content);
  const wordCount = flatText ? flatText.split(/\s+/).filter(Boolean).length : 0;

  const bullets: string[] = [];
  for (const exp of content.work_experience || []) {
    for (const b of exp.bullets || []) {
      if (b.trim()) bullets.push(b.trim());
    }
  }
  for (const proj of content.projects || []) {
    for (const h of proj.highlights || []) {
      if (h.trim()) bullets.push(h.trim());
    }
  }

  let quantifiedBullets = 0;
  let strongVerbBullets = 0;
  for (const b of bullets) {
    const info = analyzeBulletImpact(b);
    if (info.hasMetric) quantifiedBullets += 1;
    if (info.startsWithStrongVerb) strongVerbBullets += 1;
  }

  const skillsSet = new Set<string>();
  for (const cat of content.technical_skills || []) {
    for (const sk of cat.skills || []) {
      if (sk.trim()) skillsSet.add(sk.trim().toLowerCase());
    }
  }

  const density = densityOverride || content.design?.density || "standard";
  const wordsPerPage = density === "compact" ? 560 : density === "relaxed" ? 410 : 480;
  const structuralUnits =
    (content.work_experience?.length || 0) * 30 +
    (content.education?.length || 0) * 18 +
    (content.projects?.length || 0) * 22 +
    (content.certifications?.length || 0) * 10;
  const effectiveWords = wordCount + structuralUnits;
  const estimatedPages = Math.max(1, Math.ceil(effectiveWords / wordsPerPage));

  return {
    wordCount,
    bulletCount: bullets.length,
    quantifiedBullets,
    strongVerbBullets,
    skillsCount: skillsSet.size,
    estimatedPages,
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(haystackLower: string, termLower: string): boolean {
  if (termLower.length <= 2 || /[^a-z0-9\s]/.test(termLower)) {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(termLower)}($|[^a-z0-9])`, "i");
    return pattern.test(haystackLower);
  }
  const pattern = new RegExp(`\\b${escapeRegExp(termLower)}\\b`, "i");
  return pattern.test(haystackLower);
}

export function extractJobKeywords(jobDescription: string, targetRole: string) {
  const source = `${targetRole || ""}\n${jobDescription || ""}`;
  const lower = source.toLowerCase();

  const knownSkills: string[] = [];
  for (const skill of TECH_SKILL_LEXICON) {
    if (containsTerm(lower, skill.toLowerCase())) {
      knownSkills.push(skill);
    }
  }

  const freq = new Map<string, number>();
  const words = lower.match(/[a-z][a-z0-9+#.-]{2,}/g) || [];
  for (const w of words) {
    const clean = w.replace(/[.,;:]+$/, "");
    if (clean.length < 3 || STOPWORDS.has(clean)) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }

  const knownLower = new Set(knownSkills.map((s) => s.toLowerCase()));
  const extraTerms = Array.from(freq.entries())
    .filter(([term, count]) => !knownLower.has(term) && (count >= 2 || term.length >= 6))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([term]) => term);

  return { knownSkills, extraTerms };
}

export function analyzeQuickATS(
  content: ResumeContent,
  targetRole: string,
  jobDescription: string
): QuickATSResult {
  const stats = computeResumeStats(content);
  const p = content.personal_info;
  const resumeText = [
    buildPlainTextResume(content),
    p.full_name,
    p.target_title,
    p.location,
    p.linkedin,
    p.github,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const hasJobDescription = jobDescription.trim().length >= 25;

  // 1. Contact & Structure (max 20)
  let structureScore = 0;
  if (p.full_name.trim()) structureScore += 4;
  if (p.email.trim()) structureScore += 4;
  if (p.phone.trim()) structureScore += 3;
  if (p.linkedin.trim() || p.github.trim() || p.portfolio.trim()) structureScore += 3;
  if ((content.professional_summary || "").trim().length >= 60) structureScore += 3;
  if ((content.education || []).some((e) => e.degree.trim() || e.institution.trim())) {
    structureScore += 3;
  }

  // 2. Impact & Action Verbs (max 30)
  let impactScore = 0;
  if (stats.bulletCount >= 4) impactScore += 10;
  else if (stats.bulletCount > 0) impactScore += Math.round((stats.bulletCount / 4) * 10);

  if (stats.bulletCount > 0) {
    const metricRatio = stats.quantifiedBullets / Math.max(stats.bulletCount, 1);
    const verbRatio = stats.strongVerbBullets / Math.max(stats.bulletCount, 1);
    impactScore += Math.min(12, Math.round(metricRatio * 20));
    impactScore += Math.min(8, Math.round(verbRatio * 10));
  }

  // 3. Skills Coverage (max 20)
  const skillsScore = Math.min(20, Math.round((Math.min(stats.skillsCount, 12) / 12) * 20));

  // 4. Keyword & JD Match (max 30)
  const { knownSkills, extraTerms } = extractJobKeywords(jobDescription, targetRole);
  const allTargets = Array.from(new Set([...knownSkills, ...extraTerms]));
  const matchedKeywords: string[] = [];
  const missingSkills: string[] = [];
  const missingKeywords: string[] = [];

  for (const sk of knownSkills) {
    if (containsTerm(resumeText, sk.toLowerCase())) {
      matchedKeywords.push(sk);
    } else {
      missingSkills.push(sk);
    }
  }
  for (const kw of extraTerms) {
    if (containsTerm(resumeText, kw.toLowerCase())) {
      if (!matchedKeywords.some((m) => m.toLowerCase() === kw.toLowerCase())) {
        matchedKeywords.push(kw);
      }
    } else {
      missingKeywords.push(kw);
    }
  }

  let matchScore = 0;
  if (allTargets.length > 0 && hasJobDescription) {
    matchScore = Math.round((matchedKeywords.length / allTargets.length) * 30);
  } else {
    // General readiness fallback when JD hasn't been pasted yet
    const depthBonus = stats.wordCount >= 180 && stats.wordCount <= 850 ? 15 : stats.wordCount >= 90 ? 10 : 4;
    const roleTerms = extractJobKeywords("", targetRole || p.target_title || "").knownSkills;
    const roleHits = roleTerms.filter((t) => containsTerm(resumeText, t.toLowerCase())).length;
    const roleBonus = roleTerms.length > 0 ? Math.round((roleHits / roleTerms.length) * 15) : 12;
    matchScore = Math.min(30, depthBonus + roleBonus);
  }

  const totalScore = Math.min(100, Math.max(0, structureScore + impactScore + skillsScore + matchScore));

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (structureScore >= 17) strengths.push("Core contact, links, summary, and education sections look complete.");
  else improvements.push("Complete email, phone, LinkedIn/GitHub links, summary (60+ chars), and education.");

  if (stats.quantifiedBullets >= 2) {
    strengths.push(`${stats.quantifiedBullets} of ${stats.bulletCount} bullets include measurable metrics.`);
  } else {
    improvements.push("Add numbers, %, $, or scale metrics to at least 2–3 experience bullets.");
  }

  if (stats.bulletCount > 0 && stats.strongVerbBullets >= Math.ceil(stats.bulletCount * 0.5)) {
    strengths.push("Most experience bullets lead with strong action verbs.");
  } else if (stats.bulletCount > 0) {
    improvements.push("Start more bullets with action verbs like Architected, Built, Led, or Reduced.");
  }

  if (stats.skillsCount >= 8) {
    strengths.push(`${stats.skillsCount} curated skills ready for recruiter keyword filters.`);
  } else {
    improvements.push("Add at least 8–12 technical, language, and core soft skills.");
  }

  if (stats.wordCount > 900) {
    improvements.push(`Word count is high (${stats.wordCount} words). Try tightening bullets or setting Compact spacing.`);
  }

  if (hasJobDescription && missingSkills.length > 0) {
    improvements.push(
      `Add missing role skills if you have them: ${missingSkills.slice(0, 5).join(", ")}.`
    );
  }

  return {
    score: totalScore,
    stats,
    breakdown: [
      {
        label: "Contact & Structure",
        score: structureScore,
        maxScore: 20,
        detail: `${structureScore}/20 • Email, links, summary & education`,
      },
      {
        label: "Bullet Impact & Metrics",
        score: impactScore,
        maxScore: 30,
        detail: `${stats.quantifiedBullets}/${stats.bulletCount} quantified • ${stats.strongVerbBullets} strong verbs`,
      },
      {
        label: "Skills Depth",
        score: skillsScore,
        maxScore: 20,
        detail: `${stats.skillsCount} skills listed`,
      },
      {
        label: hasJobDescription ? "Job Description Match" : "Readiness & Role Fit",
        score: matchScore,
        maxScore: 30,
        detail: hasJobDescription
          ? `${matchedKeywords.length}/${allTargets.length} keywords matched`
          : `${stats.wordCount} words (~${stats.estimatedPages} page${stats.estimatedPages > 1 ? "s" : ""})`,
      },
    ],
    matchedKeywords,
    missingSkills,
    missingKeywords,
    strengths,
    improvements,
    hasJobDescription,
  };
}
