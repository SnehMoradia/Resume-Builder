"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { SECTION_LABELS, SectionKey } from "@/types";

interface SectionOrderPanelProps {
  sectionOrder: SectionKey[];
  activeSection: SectionKey;
  onSelectSection: (key: SectionKey) => void;
  onReorder: (newOrder: SectionKey[]) => void;
}

export function SectionOrderPanel({
  sectionOrder,
  activeSection,
  onSelectSection,
  onReorder,
}: SectionOrderPanelProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const handleDragStart = (idx: number) => {
    setDragIndex(idx);
  };

  const handleDrop = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      return;
    }
    const next = [...sectionOrder];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    onReorder(next);
    setDragIndex(null);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sectionOrder.length) return;
    const next = [...sectionOrder];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onReorder(next);
  };

  return (
    <div className="space-y-1.5">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Sections (Drag to Reorder)
        </span>
      </div>
      {sectionOrder.map((key, idx) => {
        const isActive = activeSection === key;
        return (
          <div
            key={key}
            draggable
            onDragStart={() => handleDragStart(idx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(idx)}
            onClick={() => onSelectSection(key)}
            className={`group flex cursor-pointer items-center justify-between rounded-xl border px-2.5 py-2 text-xs transition ${
              isActive
                ? "border-[#2563EB] bg-blue-50 font-semibold text-[#101B35]"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-400" />
              <span className="truncate">
                {idx + 1}. {SECTION_LABELS[key]}
              </span>
            </div>
            <div
              className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => move(idx, -1)}
                disabled={idx === 0}
                title="Move Up"
                className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => move(idx, 1)}
                disabled={idx === sectionOrder.length - 1}
                title="Move Down"
                className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
