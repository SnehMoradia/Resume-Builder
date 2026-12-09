import { NextRequest, NextResponse } from "next/server";

function isPrivateHost(hostname: string): boolean {
  const low = hostname.toLowerCase();
  if (low === "localhost" || low === "127.0.0.1" || low === "::1" || low.endsWith(".local")) {
    return true;
  }
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(low)) {
    return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  let imageUrl = "";
  try {
    const body = (await req.json()) as { image_url?: string };
    imageUrl = (body.image_url || "").trim();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON payload." }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(imageUrl);
    if (!["http:", "https:"].includes(parsed.protocol) || isPrivateHost(parsed.hostname)) {
      throw new Error("Invalid host");
    }
  } catch {
    return NextResponse.json({ detail: "Enter a valid public https:// image URL." }, { status: 422 });
  }

  try {
    const backendBase = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    const apiUrl = backendBase.endsWith("/api/v1")
      ? `${backendBase}/linkedin/import-photo-url`
      : `${backendBase}/api/v1/linkedin/import-photo-url`;
    const backendRes = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_url: imageUrl }),
      signal: AbortSignal.timeout(8000),
    });
    if (backendRes.ok) {
      return NextResponse.json(await backendRes.json());
    }
  } catch {
    // Fall through to direct fetch
  }

  try {
    const resp = await fetch(parsed.toString(), {
      headers: { Accept: "image/*" },
      signal: AbortSignal.timeout(8000),
    });
    const ctype = (resp.headers.get("content-type") || "").split(";")[0];
    if (!resp.ok || !ctype.startsWith("image/")) {
      return NextResponse.json(
        { detail: "Could not load a valid image from that URL." },
        { status: 422 }
      );
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
      return NextResponse.json({ detail: "Image file is empty or exceeds 5 MB." }, { status: 422 });
    }
    return NextResponse.json({
      profile_photo: `data:${ctype};base64,${buf.toString("base64")}`,
      message: "Profile photo imported successfully.",
    });
  } catch {
    return NextResponse.json(
      { detail: "Failed to download photo from that URL. Try copying/pasting the image instead." },
      { status: 422 }
    );
  }
}
