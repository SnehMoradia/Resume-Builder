"use client";

import React from "react";
import { motion } from "framer-motion";
import { scoreColor } from "@/lib/utils";

interface CircularScoreGaugeProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function CircularScoreGauge({
  score,
  size = 188,
  strokeWidth = 14,
  label = "Estimated ATS Score",
}: CircularScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const color = scoreColor(clamped);

  const tier =
    clamped >= 80
      ? "Strong Match"
      : clamped >= 65
        ? "Good Compatibility"
        : clamped >= 45
          ? "Needs Tailoring"
          : "Low Match";

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90 transform">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#E2E8F0"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="transparent"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.9, ease: "easeOut" }}
          />
        </svg>
        <div className="absolute flex flex-col items-center text-center">
          <span className="text-4xl font-extrabold tracking-tight text-[#101B35]">
            {Math.round(clamped)}
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            out of 100
          </span>
          <span
            className="mt-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{ backgroundColor: `${color}1A`, color }}
          >
            {tier}
          </span>
        </div>
      </div>
      {label && <p className="mt-2 text-xs font-medium text-slate-500">{label}</p>}
    </div>
  );
}
