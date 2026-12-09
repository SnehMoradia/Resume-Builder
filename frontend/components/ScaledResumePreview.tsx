"use client";

import React, { useEffect, useRef, useState } from "react";
import { ResumeSheet } from "@/components/ResumeSheet";
import { PaperSize, ResumeContent, SectionKey } from "@/types";

interface ScaledResumePreviewProps {
  content: ResumeContent;
  templateId: string;
  paperSize: PaperSize;
  atsSafeMode: boolean;
  sectionOrder: SectionKey[];
  zoomMode?: "fit" | "75" | "100";
}

export function ScaledResumePreview({
  content,
  templateId,
  paperSize,
  atsSafeMode,
  sectionOrder,
  zoomMode = "fit",
}: ScaledResumePreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const baseWidth = paperSize === "A4" ? 794 : 816;
  const [scale, setScale] = useState(0.72);
  const [sheetHeight, setSheetHeight] = useState(1080);

  useEffect(() => {
    const updateMetrics = () => {
      const containerW = containerRef.current?.clientWidth || baseWidth;
      const fitScale = Math.min(1, Math.max(0.35, (containerW - 8) / baseWidth));
      if (zoomMode === "fit") {
        setScale(fitScale);
      } else if (zoomMode === "75") {
        setScale(Math.min(fitScale, 0.75));
      } else {
        setScale(1);
      }
      if (sheetRef.current) {
        setSheetHeight(sheetRef.current.scrollHeight);
      }
    };

    updateMetrics();
    const ro = new ResizeObserver(updateMetrics);
    if (containerRef.current) ro.observe(containerRef.current);
    if (sheetRef.current) ro.observe(sheetRef.current);
    return () => ro.disconnect();
  }, [baseWidth, zoomMode, content, templateId, atsSafeMode, sectionOrder]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${zoomMode === "100" ? "overflow-x-auto" : "overflow-x-hidden"} print:overflow-visible`}
    >
      <div
        className="mx-auto transition-[height] duration-150 print:h-auto! print:w-full!"
        style={{
          width: `${Math.round(baseWidth * scale)}px`,
          height: `${Math.round(sheetHeight * scale)}px`,
        }}
      >
        <div
          ref={sheetRef}
          className="origin-top-left print:transform-none!"
          style={{
            width: `${baseWidth}px`,
            transform: `scale(${scale})`,
          }}
        >
          <ResumeSheet
            content={content}
            templateId={templateId}
            paperSize={paperSize}
            atsSafeMode={atsSafeMode}
            sectionOrder={sectionOrder}
          />
        </div>
      </div>
    </div>
  );
}
