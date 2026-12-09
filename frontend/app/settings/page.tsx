"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Cpu, KeyRound, Loader2, RefreshCw, Save, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { api, ApiError } from "@/services/api";
import { OllamaStatus, PaperSize, TemplateMeta } from "@/types";

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, setUserState } = useAuth();

  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [defaultTemplate, setDefaultTemplate] = useState("modern-professional");
  const [defaultPaperSize, setDefaultPaperSize] = useState<PaperSize>("A4");
  const [preferredModel, setPreferredModel] = useState("gemma3:4b");

  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    setFullName(user.full_name);
    setHeadline(user.headline || "");
    setTargetRole(user.target_role || "");
    setDefaultTemplate(user.default_template || "modern-professional");
    setDefaultPaperSize(user.default_paper_size || "A4");
    setPreferredModel(user.preferred_ollama_model || "gemma3:4b");

    api.getTemplates().then(setTemplates).catch(() => {});
    api.getOllamaStatus().then(setOllama).catch(() => {});
  }, [authLoading, user, router]);

  const refreshOllama = async () => {
    const st = await api.getOllamaStatus();
    setOllama(st);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        headline,
        target_role: targetRole,
        default_template: defaultTemplate,
        default_paper_size: defaultPaperSize,
        preferred_ollama_model: preferredModel,
      });
      setUserState(updated);
      setSavedMsg("Profile and workspace preferences saved.");
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg("");
    try {
      const res = await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPwMsg(res.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setPwMsg(err instanceof ApiError ? err.message : "Could not change password.");
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
      </div>
    );
  }

  const availableModels = Array.from(
    new Set([...(ollama?.installed_models || []), preferredModel, "gemma3:4b", "qwen2.5:3b"])
  ).filter(Boolean);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-[#101B35]">Profile &amp; Settings</h1>
      <p className="mt-1 text-sm text-slate-600">
        Configure your default resume preferences, security credentials, and local Ollama AI model.
      </p>

      <div className="mt-8 space-y-8">
        {/* Profile & Workspace Preferences */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <User className="h-5 w-5 text-[#2563EB]" />
            <h2 className="text-lg font-bold text-[#101B35]">Profile &amp; Defaults</h2>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Account Email</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Professional Headline
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Senior Full-Stack Engineer"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Default Target Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Backend Python Developer"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Default Template</label>
              <select
                value={defaultTemplate}
                onChange={(e) => setDefaultTemplate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Default Paper Size
              </label>
              <select
                value={defaultPaperSize}
                onChange={(e) => setDefaultPaperSize(e.target.value as PaperSize)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="Letter">US Letter (8.5 × 11 in)</option>
              </select>
            </div>
          </div>

          {/* Local Ollama LLM Configuration */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className={`h-4 w-4 ${ollama?.available ? "text-emerald-600" : "text-amber-500"}`} />
                <span className="text-xs font-bold uppercase tracking-wider text-[#101B35]">
                  Local Ollama AI Configuration
                </span>
              </div>
              <button
                type="button"
                onClick={refreshOllama}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3 w-3" /> Test Connection
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              {ollama?.message || "Checking local Ollama daemon..."}
            </p>
            <div className="mt-3">
              <label className="block text-xs font-semibold text-slate-600">
                Preferred Local Ollama Model
              </label>
              <select
                value={preferredModel}
                onChange={(e) => setPreferredModel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm sm:max-w-xs"
              >
                {availableModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {savedMsg && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> {savedMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>

        {/* Password Security */}
        <form
          onSubmit={handlePasswordChange}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <KeyRound className="h-5 w-5 text-[#2563EB]" />
            <h2 className="text-lg font-bold text-[#101B35]">Security &amp; Password</h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {pwMsg && <p className="mt-3 text-xs font-medium text-[#2563EB]">{pwMsg}</p>}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#101B35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#18274a]"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
