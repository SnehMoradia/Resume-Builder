"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ResumeStudio } from "@/features/builder/ResumeStudio";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";

export default function BuilderEntryPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [error, setError] = useState("");
  const [guestMode, setGuestMode] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setGuestMode(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const list = await api.listResumes();
        if (cancelled) return;
        if (list.length > 0) {
          router.replace(`/builder/${list[0].id}`);
        } else {
          const created = await api.createResume({
            title: "My Professional Resume",
            template_id: user.default_template || "modern-professional",
            paper_size: user.default_paper_size || "A4",
          });
          if (!cancelled) router.replace(`/builder/${created.id}`);
        }
      } catch {
        if (!cancelled) setError("Could not initialize cloud Resume Builder.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, user, router]);

  if (guestMode) {
    return <ResumeStudio />;
  }

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-[#5E6B77]">
      {error ? (
        <p className="text-sm text-rose-600">{error}</p>
      ) : (
        <>
          <Loader2 className="h-7 w-7 animate-spin text-[#0A66C2]" />
          <p className="text-sm font-medium">Opening Resume Builder...</p>
        </>
      )}
    </div>
  );
}
