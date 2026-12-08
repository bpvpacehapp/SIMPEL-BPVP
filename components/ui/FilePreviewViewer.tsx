"use client";

import { useEffect, useState } from "react";
import {
  ExternalLink,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from "lucide-react";

interface FilePreviewViewerProps {
  url: string;
  fileName: string;
  fileSizeLabel?: string;
  minHeightClass?: string;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|gif|webp|bmp|svg)$/i;

export function FilePreviewViewer({
  url,
  fileName,
  fileSizeLabel,
  minHeightClass = "min-h-[320px]",
}: FilePreviewViewerProps) {
  const isImage = IMAGE_EXT_REGEX.test(fileName.trim());
  const [zoom, setZoom] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);

  // Reset zoom & rotation saat ganti file
  useEffect(() => {
    setZoom(100);
    setRotation(0);
  }, [url]);

  const handleZoomOut = () => setZoom((z) => Math.max(25, z - 25));
  const handleZoomIn = () => setZoom((z) => Math.min(300, z + 25));
  const handleReset = () => {
    setZoom(100);
    setRotation(0);
  };
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Toolbar Info File + Kontrol Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
        <span className="truncate font-medium text-black dark:text-slate-200 max-w-[45%]">
          {fileName}
          {fileSizeLabel ? ` (${fileSizeLabel})` : ""}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {isImage && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 25}
                title="Perkecil (Zoom Out)"
                className="rounded-md p-1 text-slate-700 hover:bg-white hover:text-black disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Reset ukuran (100%)"
                className="min-w-[42px] px-1 text-center font-mono text-[11px] font-semibold text-black hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-400 cursor-pointer"
              >
                {zoom}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 300}
                title="Perbesar (Zoom In)"
                className="rounded-md p-1 text-slate-700 hover:bg-white hover:text-black disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRotate}
                title="Putar 90°"
                className="ml-0.5 border-l border-slate-200 pl-1.5 pr-1 py-1 text-slate-700 hover:bg-white hover:text-black dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Reset tampilan"
                className="rounded-md p-1 text-slate-700 hover:bg-white hover:text-black dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-400 shrink-0 ml-1"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka Tab Baru
          </a>
        </div>
      </div>

      {/* Area Konten */}
      {isImage ? (
        <div
          className={`flex-1 overflow-auto bg-slate-200/70 p-4 dark:bg-slate-950 ${minHeightClass}`}
        >
          <div className="flex min-h-full min-w-full items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={fileName}
              style={{
                width: `${zoom}%`,
                maxWidth: zoom > 100 ? "none" : "100%",
                transform: rotation ? `rotate(${rotation}deg)` : undefined,
              }}
              className="rounded-lg bg-white shadow-md object-contain transition-all duration-150"
            />
          </div>
        </div>
      ) : (
        <iframe
          key={url}
          src={`${url}#toolbar=1`}
          className={`w-full flex-1 border-0 ${minHeightClass}`}
          title={fileName}
        />
      )}
    </div>
  );
}
