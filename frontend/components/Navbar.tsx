"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  FolderKanban,
  Layers,
  LogOut,
  Menu,
  ScanSearch,
  Settings,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, loginDemo } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const navLinks = [
    { href: "/", label: "Resume Builder", icon: FileText, exact: true },
    { href: "/templates", label: "Templates", icon: Layers, exact: false },
    ...(user
      ? [
          { href: "/dashboard", label: "My Resumes", icon: FolderKanban, exact: false },
          { href: "/ats", label: "ATS Checker", icon: ScanSearch, exact: false },
          { href: "/settings", label: "Settings", icon: Settings, exact: false },
        ]
      : [{ href: "/ats", label: "ATS Checker", icon: ScanSearch, exact: false }]),
  ];

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  const handleDemo = async () => {
    setDemoBusy(true);
    try {
      await loginDemo();
      router.push("/dashboard");
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E0DFDC] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0A66C2] text-sm font-extrabold tracking-tight text-white shadow-xs">
            in
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[15px] font-bold tracking-tight text-[#1D2226]">
              Resume<span className="text-[#0A66C2]">Builder</span>
            </span>
            <span className="text-[10px] font-medium text-[#5E6B77]">
              Professional Profile &amp; CV Studio
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((item) => {
            const active = item.exact
              ? pathname === item.href || pathname.startsWith("/builder")
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex h-14 items-center gap-1.5 px-3.5 text-xs font-semibold transition ${
                  active
                    ? "text-[#0A66C2]"
                    : "text-[#5E6B77] hover:text-[#1D2226]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-[#0A66C2]" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              <div className="flex items-center gap-2 rounded-full border border-[#E0DFDC] bg-[#F4F2EE] px-3 py-1">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0A66C2] text-[10px] font-bold text-white">
                  {user.full_name?.charAt(0)?.toUpperCase() || <UserIcon className="h-3 w-3" />}
                </div>
                <span className="max-w-[130px] truncate text-xs font-semibold text-[#1D2226]">
                  {user.full_name}
                </span>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#5E6B77] transition hover:border-slate-400 hover:bg-slate-50 hover:text-[#1D2226]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleDemo}
                disabled={demoBusy}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#5E6B77] transition hover:bg-slate-100 hover:text-[#1D2226] disabled:opacity-60"
              >
                {demoBusy ? "Opening Demo..." : "Cloud Demo"}
              </button>
              <Link
                href="/login"
                className="rounded-full border border-[#0A66C2] px-4 py-1.5 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#EBF4FD]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-full bg-[#0A66C2] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#004182]"
              >
                Save to Cloud
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          onClick={() => setMobileOpen((p) => !p)}
          className="rounded-lg p-2 text-[#5E6B77] hover:bg-slate-100 hover:text-[#1D2226] md:hidden"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-[#E0DFDC] bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? pathname === item.href || pathname.startsWith("/builder")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${
                    active ? "bg-[#EBF4FD] text-[#0A66C2]" : "text-[#1D2226] hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            {user ? (
              <button
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" /> Sign out ({user.full_name})
              </button>
            ) : (
              <div className="mt-2 flex gap-2 border-t border-slate-100 pt-3">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full border border-[#0A66C2] py-2 text-center text-xs font-semibold text-[#0A66C2]"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full bg-[#0A66C2] py-2 text-center text-xs font-semibold text-white"
                >
                  Join Free
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
