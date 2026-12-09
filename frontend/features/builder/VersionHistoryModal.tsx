"use client";

import React, { useEffect, useState } from "react";
import { History, RotateCcw, Save, X } from "lucide-react";
import { formatRelativeDate } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { Resume, ResumeVersion } from "@/types";

interface VersionHistoryModalProps {
  open: boolean;
  resumeId: string;
  onClose: () => void;
  onRestored: (resume: Resume) => void;
}

export function VersionHistoryModal({
  open,
  resumeId,
  onClose,
  onRestored,
}: VersionHistoryModalProps) {
  const [versions, setVersions] = useState<ResumeVersion[]>([]);
  const [label, setLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api
      .listVersions(resumeId)
      .then(setVersions)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load versions."))
      .finally(() => setLoading(false));
  }, [open, resumeId]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const created = await api.createVersion(resumeId, label.trim() || "Saved Snapshot");
      setVersions((prev) => [created, ...prev]);
      setLabel("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save version.");
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (versionId: string) => {
    try {
      const restored = await api.restoreVersion(resumeId, versionId);
      onRestored(restored);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to restore version.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[#0A66C2]" />
            <h2 className="text-base font-bold text-[#1D2226]">Resume Version History</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex gap-2 border-b border-slate-100 bg-slate-50 p-4">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Snapshot label (e.g. Tailored for Backend Role)"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Version"}
          </button>
        </form>

        {error && <p className="px-5 pt-3 text-xs text-rose-600">{error}</p>}

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="text-sm text-slate-500">Loading version history...</p>
          ) : !versions.length ? (
            <p className="text-sm text-slate-500">No snapshots saved yet.</p>
          ) : (
            <div className="space-y-3">
              {versions.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#101B35] px-2 py-0.5 text-[11px] font-bold text-white">
                        v{v.version_number}
                      </span>
                      <span className="text-sm font-semibold text-[#101B35]">{v.label}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {v.template_id} • {v.paper_size} • {formatRelativeDate(v.created_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRestore(v.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
