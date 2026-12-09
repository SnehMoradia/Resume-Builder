"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Copy,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Printer,
  ShieldCheck,
  Upload,
} from "lucide-react";

interface ExportMenuButtonProps {
  busy?: boolean;
  onDownloadPdf: (atsSafeOverride?: boolean) => void;
  onDownloadDocx: () => void;
  onCopyPlainText: () => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onPrint: () => void;
}

export function ExportMenuButton({
  busy = false,
  onDownloadPdf,
  onDownloadDocx,
  onCopyPlainText,
  onExportJson,
  onImportJsonFile,
  onPrint,
}: ExportMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div ref={menuRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => onDownloadPdf()}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-l-full bg-[#0A66C2] py-1.5 pl-3.5 pr-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#004182] disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        <span>{busy ? "Exporting..." : "Download PDF"}</span>
      </button>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={busy}
        aria-label="More export formats"
        aria-expanded={open}
        className="inline-flex items-center rounded-r-full border-l border-white/25 bg-[#0A66C2] px-2 py-1.5 text-white shadow-xs transition hover:bg-[#004182] disabled:opacity-60"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onImportJsonFile(file);
            e.target.value = "";
            setOpen(false);
          }
        }}
      />

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-[#E0DFDC] bg-white p-1.5 shadow-xl">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onDownloadPdf(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <Download className="h-3.5 w-3.5 text-[#0A66C2]" />
            Download Visual PDF
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onDownloadPdf(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Download ATS-Safe PDF
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onDownloadDocx();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <FileText className="h-3.5 w-3.5 text-[#0A66C2]" />
            Download Word (.docx)
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onPrint();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            Print / Browser PDF
          </button>

          <div className="my-1 border-t border-slate-100" />

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onCopyPlainText();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <Copy className="h-3.5 w-3.5 text-slate-600" />
            Copy Plain Text
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportJson();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <FileCode2 className="h-3.5 w-3.5 text-slate-600" />
            Export JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#1D2226] hover:bg-[#F4F2EE]"
          >
            <Upload className="h-3.5 w-3.5 text-slate-600" />
            Restore JSON Backup
          </button>
        </div>
      )}
    </div>
  );
}
