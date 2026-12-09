import { NextRequest, NextResponse } from "next/server";

const LINKEDIN_PROFILE_RE =
  /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:www\.)?linkedin\.com\/in\/([A-Za-z0-9_%\-]+)(?:\/.*|\?.*)?$/i;

function emptyContentWithLinkedIn(
  linkedinUrl: string,
  fullName = "",
  targetTitle = "",
  summary = "",
  profilePhoto = ""
) {
  return {
    personal_info: {
      full_name: fullName,
      target_title: targetTitle,
      profile_photo: profilePhoto,
      email: "",
      phone: "",
      location: "",
      linkedin: linkedinUrl,
      github: "",
      portfolio: "",
      website: "",
    },
    professional_summary: summary,
    work_experience: [],
    education: [],
    technical_skills: [
      { id: "sk-tech", category_name: "Technical Skills", skills: [] },
      { id: "sk-lang", category_name: "Programming Languages", skills: [] },
      { id: "sk-soft", category_name: "Soft Skills", skills: [] },
    ],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    additional_info: {
      volunteer: "",
      publications: "",
      interests: "",
      awards_note: "",
      availability: "",
      custom_notes: "",
    },
  };
}

export async function POST(req: NextRequest) {
  let profileUrl = "";
  try {
    const body = (await req.json()) as { profile_url?: string };
    profileUrl = (body.profile_url || "").trim();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON payload." }, { status: 400 });
  }

  const match = LINKEDIN_PROFILE_RE.exec(profileUrl);
  if (!match) {
    return NextResponse.json(
      { detail: "Enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/username)." },
      { status: 422 }
    );
  }

  const slug = match[1].replace(/\/+$/, "");
  const normalizedUrl = `https://www.linkedin.com/in/${slug}`;

  // First try FastAPI backend if reachable and updated
  try {
    const backendBase = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    const apiUrl = backendBase.endsWith("/api/v1")
      ? `${backendBase}/linkedin/import-url`
      : `${backendBase}/api/v1/linkedin/import-url`;
    const backendRes = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile_url: normalizedUrl }),
      signal: AbortSignal.timeout(8000),
    });
    if (backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }
  } catch {
    // Fall through to compliant direct metadata check
  }

  try {
    const resp = await fetch(normalizedUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });

    const finalUrl = resp.url.toLowerCase();
    if (
      resp.status === 999 ||
      resp.status === 401 ||
      resp.status === 403 ||
      finalUrl.includes("/authwall") ||
      finalUrl.includes("/login") ||
      finalUrl.includes("/checkpoint")
    ) {
      return NextResponse.json({
        status: "authwall_blocked",
        source: "linkedin_url",
        message: `LinkedIn blocked automated access (HTTP ${resp.status} / login wall). Open your profile on LinkedIn -> 'Resources / More' -> 'Save to PDF' and upload Profile.pdf (or copy-paste your profile text).`,
        imported_fields: ["linkedin"],
        content: emptyContentWithLinkedIn(normalizedUrl),
      });
    }

    const html = await resp.text();
    const ogTitleMatch = html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    );
    const ogDescMatch = html.match(
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i
    );
    const ogImageMatch = html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
    );
    const ogTitle = ogTitleMatch?.[1]?.trim() || "";
    const ogDesc = ogDescMatch?.[1]?.trim() || "";
    const ogImage = ogImageMatch?.[1]?.trim() || "";

    let fullName = "";
    let targetTitle = "";
    let profilePhoto = "";
    const importedFields = ["linkedin"];

    if (
      ogImage &&
      /^https:\/\//i.test(ogImage) &&
      !/static\.licdn\.com\/aero-v1\/sc\/h\/|ghost-person|linkedin-bug/i.test(ogImage)
    ) {
      try {
        const imgResp = await fetch(ogImage, { signal: AbortSignal.timeout(6000) });
        const ctype = (imgResp.headers.get("content-type") || "").split(";")[0];
        if (imgResp.ok && ctype.startsWith("image/")) {
          const buf = Buffer.from(await imgResp.arrayBuffer());
          if (buf.length > 0 && buf.length <= 4 * 1024 * 1024) {
            profilePhoto = `data:${ctype};base64,${buf.toString("base64")}`;
            importedFields.push("profile_photo");
          }
        }
      } catch {
        // Ignore photo download failures
      }
    }

    if (ogTitle && !/sign in|join linkedin/i.test(ogTitle)) {
      const cleaned = ogTitle.replace(/\s*[-|]\s*LinkedIn.*$/i, "").trim();
      if (cleaned.includes(" - ")) {
        const [namePart, ...rest] = cleaned.split(" - ");
        fullName = namePart.trim();
        targetTitle = rest.join(" - ").trim();
      } else {
        fullName = cleaned;
      }
      if (fullName) importedFields.push("full_name");
      if (targetTitle) importedFields.push("target_title");
    }

    const summary = ogDesc && !/join linkedin/i.test(ogDesc) ? ogDesc : "";
    if (summary) importedFields.push("professional_summary");

    if (importedFields.length <= 1) {
      return NextResponse.json({
        status: "authwall_blocked",
        source: "linkedin_url",
        message:
          "LinkedIn did not expose public profile details without authentication. Your LinkedIn URL was captured—use 'PDF / Data Export' or 'Copy & Paste Profile' to import all 8 sections.",
        imported_fields: importedFields,
        content: emptyContentWithLinkedIn(normalizedUrl),
      });
    }

    return NextResponse.json({
      status: "partial",
      source: "linkedin_url",
      message: `Fetched public metadata (${importedFields.join(", ")}) from LinkedIn. Upload LinkedIn 'Save to PDF' or Data Export (.zip) for full experience, education, and skills.`,
      imported_fields: importedFields,
      content: emptyContentWithLinkedIn(normalizedUrl, fullName, targetTitle, summary, profilePhoto),
    });
  } catch {
    return NextResponse.json({
      status: "network_error",
      source: "linkedin_url",
      message:
        "Could not reach LinkedIn directly from the server. Your LinkedIn URL was captured—use 'PDF / Data Export' or 'Copy & Paste Profile' to import all sections.",
      imported_fields: ["linkedin"],
      content: emptyContentWithLinkedIn(normalizedUrl),
    });
  }
}
