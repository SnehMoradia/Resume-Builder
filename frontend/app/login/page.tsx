"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, Sparkles, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/services/api";

export default function LoginPage() {
  const router = useRouter();
  const { login, loginDemo } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to sign in.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError("");
    setLoading(true);
    try {
      await loginDemo();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to launch demo user.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center bg-[#F4F2EE] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[#E0DFDC] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2 text-[#0A66C2]">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-wider">Welcome Back</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-[#1D2226]">Sign in to Resume Builder</h1>
        <p className="mt-1 text-sm text-[#5E6B77]">
          Access your cloud-saved resumes, version history, and ATS compatibility reports.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Password
            </label>
            <div className="relative mt-1.5">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0A66C2] py-3 text-sm font-semibold text-white transition hover:bg-[#004182] disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"} <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-400">OR TRY INSTANT DEMO</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <button
          onClick={handleDemo}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-[#0A66C2] bg-[#EBF4FD] py-3 text-sm font-semibold text-[#0A66C2] transition hover:bg-blue-100 disabled:opacity-60"
        >
          <Zap className="h-4 w-4" /> One-Click Demo Account (Pre-Seeded Resumes &amp; ATS Report)
        </button>

        <p className="mt-6 text-center text-sm text-[#5E6B77]">
          New here?{" "}
          <Link href="/register" className="font-semibold text-[#0A66C2] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
