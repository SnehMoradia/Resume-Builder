"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Award,
  Copy,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  FileUp,
  Layers,
  Plus,
  ScanSearch,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { formatRelativeDate, scoreBadgeClass } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { DashboardData } from "@/types";

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newRole, setNewRole] = useState("");
  const [showNewModal, setShowNewModal] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push("/login");
      } else {
        loadDashboard();
      }
    }
  }, [authLoading, user, router, loadDashboard]);

  const handleCreateResume = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await api.createResume({
        title: newTitle.trim() || "Untitled Resume",
        target_role: newRole.trim(),
        template_id: user?.default_template || "modern-professional",
        paper_size: user?.default_paper_size || "A4",
      });
      setShowNewModal(false);
      router.push(`/builder/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create resume.");
    } finally {
      setCreating(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const imported = await api.importResume(file, undefined, user?.default_template || "modern-professional");
      router.push(`/builder/${imported.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to import resume file.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await api.duplicateResume(id);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to duplicate resume.");
    }
  };

  const handleDeleteResume = async (id: string, title: string) => {
    if (!confirm(`Delete "${title}"? This removes all its saved versions.`)) return;
    try {
      await api.deleteResume(id);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete resume.");
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="mt-8 h-64 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D2226] sm:text-3xl">
            Welcome back, {user?.full_name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-[#5E6B77]">
            Manage resume versions, inspect ATS compatibility reports, or start a tailored CV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#1D2226] shadow-xs transition hover:bg-slate-50">
            <FileUp className="h-4 w-4 text-[#0A66C2]" />
            {uploading ? "Importing..." : "Import PDF / DOCX"}
            <input
              type="file"
              accept=".pdf,.docx"
              onChange={handleImportFile}
              disabled={uploading}
              className="hidden"
            />
          </label>
          <Link
            href="/ats"
            className="inline-flex items-center gap-2 rounded-full border border-[#0A66C2] bg-[#EBF4FD] px-4 py-2 text-sm font-semibold text-[#0A66C2] transition hover:bg-blue-100"
          >
            <ScanSearch className="h-4 w-4" /> Check ATS Score
          </Link>
          <button
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#0A66C2] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#004182]"
          >
            <Plus className="h-4 w-4" /> Create Resume
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Resumes
            </span>
            <FileText className="h-5 w-5 text-[#2563EB]" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-[#101B35]">{stats?.total_resumes ?? 0}</p>
          <p className="mt-1 text-xs text-slate-500">Active workspace documents</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Versions
            </span>
            <Layers className="h-5 w-5 text-[#0EA5E9]" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-[#101B35]">{stats?.total_versions ?? 0}</p>
          <p className="mt-1 text-xs text-slate-500">Restorable historical snapshots</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Average ATS Score
            </span>
            <TrendingUp className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-[#101B35]">
            {stats?.average_ats_score !== null && stats?.average_ats_score !== undefined
              ? `${stats.average_ats_score}`
              : "—"}
            {stats?.average_ats_score !== null && stats?.average_ats_score !== undefined && (
              <span className="text-base font-semibold text-slate-400">/100</span>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {stats?.total_ats_analyses ?? 0} analysis report(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Best ATS Score
            </span>
            <Award className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-[#101B35]">
            {stats?.best_ats_score !== null && stats?.best_ats_score !== undefined
              ? `${stats.best_ats_score}`
              : "—"}
            {stats?.best_ats_score !== null && stats?.best_ats_score !== undefined && (
              <span className="text-base font-semibold text-slate-400">/100</span>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">Highest estimated compatibility</p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Resumes Management */}
        <div className="lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#101B35]">Your Resumes</h2>
            <Link href="/templates" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Browse 8 Templates →
            </Link>
          </div>

          {!data?.recent_resumes.length ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <FilePlus2 className="mx-auto h-10 w-10 text-slate-400" />
              <h3 className="mt-3 text-base font-semibold text-[#101B35]">No resumes yet</h3>
              <p className="mt-1 text-sm text-slate-500">
                Create a fresh resume or import an existing PDF/DOCX to get started.
              </p>
              <button
                onClick={() => setShowNewModal(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" /> Build First Resume
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.recent_resumes.map((res) => (
                <div
                  key={res.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-[#101B35] line-clamp-1">{res.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {res.target_role || "General Role"} • v{res.current_version} • {res.paper_size}
                        </p>
                      </div>
                      {res.last_ats_score !== null && (
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${scoreBadgeClass(
                            res.last_ats_score
                          )}`}
                        >
                          ATS {Math.round(res.last_ats_score)}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {res.template_id}
                      </span>
                      {res.ats_safe_mode && (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                          ATS-Safe Mode
                        </span>
                      )}
                      <span className="rounded-md bg-slate-50 px-2 py-0.5 text-slate-500">
                        Updated {formatRelativeDate(res.updated_at)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/builder/${res.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#0A66C2] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Link>
                    <Link
                      href={`/preview/${res.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Link>
                    <Link
                      href={`/ats?resumeId=${res.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100"
                    >
                      <ScanSearch className="h-3.5 w-3.5" /> ATS
                    </Link>
                    <button
                      onClick={() => handleDuplicate(res.id)}
                      title="Duplicate Resume"
                      className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteResume(res.id, res.title)}
                      title="Delete Resume"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recent ATS Reports */}
          <div className="mt-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#101B35]">Recent ATS Analysis Reports</h2>
              <Link href="/ats" className="text-xs font-semibold text-[#2563EB] hover:underline">
                New Analysis →
              </Link>
            </div>
            {!data?.recent_reports.length ? (
              <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No ATS reports generated yet. Run a compatibility check against a job description to see your breakdown.
              </div>
            ) : (
              <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="divide-y divide-slate-100">
                  {data.recent_reports.map((rep) => (
                    <Link
                      key={rep.id}
                      href={`/ats/report/${rep.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#101B35]">
                          {rep.resume_title}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          Target: {rep.target_job_title || "General Check"} • {rep.source_type.toUpperCase()} •{" "}
                          {formatRelativeDate(rep.created_at)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${scoreBadgeClass(
                          rep.overall_score
                        )}`}
                      >
                        {rep.overall_score}/100
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="lg:col-span-4">
          <h2 className="text-lg font-bold text-[#101B35]">Recent Activity</h2>
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            {!data?.recent_activity.length ? (
              <p className="text-sm text-slate-500">No recent activity recorded yet.</p>
            ) : (
              <ul className="space-y-4">
                {data.recent_activity.map((act) => (
                  <li key={act.id} className="flex gap-3">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
                      <Activity className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-800">{act.description}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatRelativeDate(act.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Create New Resume Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-[#101B35]">Create New Resume</h2>
            <p className="mt-1 text-xs text-slate-500">
              Give your resume a descriptive title and target role so you can manage versions easily.
            </p>
            <form onSubmit={handleCreateResume} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Resume Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Full-Stack Engineer — Stripe"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Target Job Title (optional)
                </label>
                <input
                  type="text"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder="e.g. Senior Backend Engineer"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {creating ? "Creating..." : "Open Builder"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
