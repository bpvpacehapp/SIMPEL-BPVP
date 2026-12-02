"use client";

import { useMemo, useRef } from "react";
import { IconCloseFill, IconDownloadFill } from "@/components/icons/FilledIcons";
import type { HariLiburItem } from "@/lib/hari-libur";
import {
  calculateTrainingSchedule,
  getProgramMetode,
  toDateOnlyString,
} from "@/lib/training-schedule";
import type { PaketPelatihanRecord } from "./PaketPelatihanModal";
import type { LinkedPaketProgram } from "./PaketPelatihanDetailClient";

interface PaketMatrixPreviewModalProps {
  open: boolean;
  onClose: () => void;
  paket: PaketPelatihanRecord;
  programs: LinkedPaketProgram[];
  holidays: HariLiburItem[];
}

function formatLongDateId(dateStr?: string | null): string {
  const d = toDateOnlyString(dateStr);
  if (!d) return "-";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function PaketMatrixPreviewModal({
  open,
  onClose,
  paket,
  programs,
  holidays,
}: PaketMatrixPreviewModalProps) {
  const printAreaRef = useRef<HTMLDivElement>(null);

  const holidayMap = useMemo(() => {
    const map = new Map<string, HariLiburItem>();
    for (const h of holidays) {
      const key = toDateOnlyString(h.date);
      if (key && !map.has(key)) map.set(key, h);
    }
    return map;
  }, [holidays]);

  const computedRows = useMemo(() => {
    return programs.map((item) => {
      const start = item.tglMulaiPelatihan ?? paket.tglMulaiPelatihan;
      const effectiveSabtuMasuk = item.sabtuMasuk ?? paket.sabtuMasuk;
      const schedule = calculateTrainingSchedule({
        startDate: start,
        totalJp: item.program.totalDuration,
        jpPerHari: paket.jamPelatihanPerHari,
        sabtuMasuk: effectiveSabtuMasuk,
        holidays,
        customMasukDates: item.customMasukDates,
        customLiburDates: item.customLiburDates,
      });

      const effectiveSet = new Set(schedule?.effectiveDates ?? []);
      const onlineSet = new Set(
        (item.customOnlineDates ?? [])
          .map((d) => toDateOnlyString(d))
          .filter((d): d is string => Boolean(d))
      );
      const offlineSet = new Set(
        (item.customOfflineDates ?? [])
          .map((d) => toDateOnlyString(d))
          .filter((d): d is string => Boolean(d))
      );
      const metode = schedule
        ? getProgramMetode(
            schedule.effectiveDates,
            item.customOnlineDates,
            item.customOfflineDates
          )
        : "Belum Ditentukan";

      return {
        item,
        schedule,
        effectiveSabtuMasuk,
        effectiveSet,
        onlineSet,
        offlineSet,
        metode,
      };
    });
  }, [programs, paket, holidays]);

  const timeline = useMemo(() => {
    let minStart: string | null = toDateOnlyString(paket.tglMulaiPelatihan);
    let maxEnd: string | null = null;

    for (const row of computedRows) {
      if (!row.schedule) continue;
      if (!minStart || row.schedule.firstEffectiveDate < minStart) {
        minStart = row.schedule.firstEffectiveDate;
      }
      if (!maxEnd || row.schedule.endDate > maxEnd) {
        maxEnd = row.schedule.endDate;
      }
    }

    if (!minStart || !maxEnd) {
      return { days: [] as string[], monthGroups: [] as Array<{ label: string; count: number }> };
    }

    const [sy, sm, sd] = minStart.split("-").map(Number);
    const [ey, em, ed] = maxEnd.split("-").map(Number);
    const cursor = new Date(Date.UTC(sy, sm - 1, sd));
    const endUtc = Date.UTC(ey, em - 1, ed);

    const days: string[] = [];
    const monthGroups: Array<{ key: string; label: string; count: number }> = [];

    for (let guard = 0; guard < 366 && cursor.getTime() <= endUtc; guard += 1) {
      const key = cursor.toISOString().slice(0, 10);
      days.push(key);

      const mKey = key.slice(0, 7);
      const lastGroup = monthGroups[monthGroups.length - 1];
      if (lastGroup && lastGroup.key === mKey) {
        lastGroup.count += 1;
      } else {
        const label = cursor.toLocaleDateString("id-ID", {
          month: "long",
          timeZone: "UTC",
        });
        monthGroups.push({ key: mKey, label, count: 1 });
      }

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return { days, monthGroups };
  }, [computedRows]);

  if (!open) return null;

  const jenisUpper = (
    paket.jenisPelatihan?.jenisPelatihan || "PELATIHAN"
  ).toUpperCase();
  const titleLine1 = `JADWAL PELAKSANAAN KEGIATAN PELATIHAN ${jenisUpper} BATCH ${paket.batch}`;
  const titleLine2 = `TAHUN ${paket.tahun}`;

  const handleDownloadPdf = () => {
    const content = printAreaRef.current?.innerHTML;
    if (!content) return;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(titleLine1)} ${escapeHtml(titleLine2)}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 7mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, Helvetica, sans-serif;
      color: #000;
      background: #fff;
    }
    .print-page {
      width: 100%;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .doc-title {
      text-align: center;
      font-weight: 700;
      font-size: 10pt;
      line-height: 1.3;
      margin-bottom: 8px;
      text-transform: uppercase;
    }
    table.matrix-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 6.5pt;
    }
    table.matrix-table th,
    table.matrix-table td {
      border: 0.6pt solid #333;
      padding: 2px 2px;
      text-align: center;
      vertical-align: middle;
      word-break: break-word;
    }
    table.matrix-table th {
      background: #f1f5f9;
      font-weight: 700;
    }
    table.matrix-table td.text-left {
      text-align: left;
      padding: 2px 4px;
    }
    table.matrix-table td.day-cell {
      padding: 0;
      height: 16px;
      font-size: 5.5pt;
    }
    .legend-wrap {
      margin-top: 8px;
      display: inline-block;
      border-collapse: collapse;
      font-size: 7pt;
    }
    .legend-wrap td {
      padding: 1.5px 6px 1.5px 0;
    }
    .legend-box {
      display: inline-block;
      width: 18px;
      height: 10px;
      border: 0.5pt solid #333;
      vertical-align: middle;
    }
    table.summary-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8pt;
    }
    table.summary-table th,
    table.summary-table td {
      border: 0.6pt solid #333;
      padding: 4px 6px;
      vertical-align: middle;
    }
    table.summary-table th {
      background: #f1f5f9;
      font-weight: 700;
      text-align: center;
    }
    .c-holiday { background-color: #c00000 !important; color: #fff !important; }
    .c-sabtu { background-color: #ffff00 !important; color: #000 !important; }
    .c-offline { background-color: #00b050 !important; }
    .c-online { background-color: #ff7c80 !important; }
  </style>
</head>
<body>${content}</body>
</html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1000);
    }, 250);
  };

  const handleDownloadExcel = () => {
    const content = printAreaRef.current?.innerHTML;
    if (!content) return;

    const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <!--[if gte mso 9]><xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>Matrix Batch ${paket.batch}</x:Name>
          <x:WorksheetOptions>
            <x:PageSetup>
              <x:Layout x:Orientation="Landscape" />
              <x:PageMargins x:Bottom="0.3" x:Left="0.3" x:Right="0.3" x:Top="0.3" />
            </x:PageSetup>
            <x:Print>
              <x:ValidPrinterInfo />
              <x:PaperSizeIndex>9</x:PaperSizeIndex>
              <x:FitWidth>1</x:FitWidth>
              <x:FitHeight>1</x:FitHeight>
            </x:Print>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml><![endif]-->
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #000; }
    .doc-title { text-align: center; font-weight: 700; font-size: 11pt; margin-bottom: 8px; text-transform: uppercase; }
    table { border-collapse: collapse; }
    th, td { border: 1px solid #333; text-align: center; vertical-align: middle; font-size: 8pt; }
    th { background-color: #f1f5f9; font-weight: 700; }
    td.text-left { text-align: left; }
    .legend-wrap td { border: none; text-align: left; font-size: 8.5pt; }
  </style>
</head>
<body>${content}</body>
</html>`;

    const blob = new Blob(["\ufeff", excelHtml], {
      type: "application/vnd.ms-excel;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Matrix_Jadwal_Batch_${paket.batch}_${paket.tahun}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-[2px]"
    >
      <div className="flex flex-col w-[98vw] max-w-[1720px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-black dark:text-white">
              Preview Matrix Jadwal Pelatihan (Format A4 Landscape)
            </h3>
            <p className="text-xs text-black/65 dark:text-slate-400 mt-0.5">
              Rentang tanggal dari mulai batch hingga selesai seluruh program. Pilih unduh dalam format PDF atau Excel.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-black/60 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <IconCloseFill className="h-5 w-5" />
          </button>
        </div>

        {/* Preview Area */}
        <div className="flex-1 min-h-0 overflow-y-auto visible-scrollbar bg-slate-100 p-4 sm:p-6 dark:bg-slate-950">
          {computedRows.length === 0 || timeline.days.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-black/60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Belum ada program pelatihan pada batch ini untuk ditampilkan ke dalam matrix.
            </div>
          ) : (
            <div ref={printAreaRef} className="space-y-6">
              {/* HALAMAN 1: MATRIX GANTT */}
              <div className="print-page mx-auto rounded-xl border border-slate-300 bg-white p-4 sm:p-6 text-black shadow-sm overflow-x-auto visible-scrollbar">
                <div className="doc-title text-center text-sm font-bold uppercase leading-snug mb-3">
                  <div>{titleLine1}</div>
                  <div>{titleLine2}</div>
                </div>

                <table className="matrix-table w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-100 font-bold">
                      <th
                        rowSpan={3}
                        style={{ width: "26px" }}
                        className="border border-slate-700 px-1 py-1 text-center"
                      >
                        NO
                      </th>
                      <th
                        rowSpan={3}
                        style={{ width: "170px" }}
                        className="border border-slate-700 px-2 py-1 text-center"
                      >
                        SUB KEJURUAN
                      </th>
                      <th
                        rowSpan={3}
                        style={{ width: "52px" }}
                        className="border border-slate-700 px-1 py-1 text-center"
                      >
                        METODE
                      </th>
                      <th
                        rowSpan={3}
                        style={{ width: "44px" }}
                        className="border border-slate-700 px-1 py-1 text-center"
                      >
                        DURASI (JP)
                      </th>
                      <th
                        colSpan={timeline.days.length}
                        className="border border-slate-700 px-1 py-0.5 text-center"
                      >
                        BULAN
                      </th>
                      <th
                        rowSpan={3}
                        style={{ width: "52px" }}
                        className="border border-slate-700 px-1 py-1 text-center"
                      >
                        JUMLAH HARI
                      </th>
                    </tr>
                    <tr className="bg-slate-100 font-bold">
                      {timeline.monthGroups.map((mg) => (
                        <th
                          key={mg.label + mg.count}
                          colSpan={mg.count}
                          className="border border-slate-700 px-1 py-0.5 text-center capitalize"
                        >
                          {mg.label}
                        </th>
                      ))}
                    </tr>
                    <tr className="bg-slate-50 font-semibold">
                      {timeline.days.map((d) => (
                        <th
                          key={`hd-${d}`}
                          style={{ minWidth: "14px" }}
                          className="border border-slate-700 px-0.5 py-0.5 text-center text-[8.5px]"
                        >
                          {Number(d.slice(8, 10))}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {computedRows.map((row, idx) => (
                      <tr key={row.item.id}>
                        <td className="border border-slate-700 px-1 py-1 text-center">
                          {idx + 1}
                        </td>
                        <td className="text-left border border-slate-700 px-1.5 py-1 font-medium">
                          {row.item.program.title}
                        </td>
                        <td className="border border-slate-700 px-1 py-1 text-center">
                          {row.metode}
                        </td>
                        <td className="border border-slate-700 px-1 py-1 text-center">
                          {row.item.program.totalDuration}
                        </td>
                        {timeline.days.map((dateKey) => {
                          const [y, m, d] = dateKey.split("-").map(Number);
                          const dow = new Date(
                            Date.UTC(y, m - 1, d)
                          ).getUTCDay();
                          const isSunday = dow === 0;
                          const isSaturday = dow === 6;
                          const holiday = holidayMap.get(dateKey);
                          const isEffective = row.effectiveSet.has(dateKey);
                          const isOnline =
                            isEffective && row.onlineSet.has(dateKey);
                          const isOffline =
                            isEffective &&
                            !isOnline &&
                            row.offlineSet.has(dateKey);

                          let bgStyle: React.CSSProperties = {
                            backgroundColor: "#ffffff",
                          };
                          let cls = "day-cell border border-slate-700";
                          let title = dateKey;

                          if (isOnline) {
                            bgStyle = { backgroundColor: "#ff7c80" };
                            cls += " c-online";
                            title = `${dateKey}: Online`;
                          } else if (isOffline) {
                            bgStyle = { backgroundColor: "#00b050" };
                            cls += " c-offline";
                            title = `${dateKey}: Offline`;
                          } else if (isEffective) {
                            bgStyle = { backgroundColor: "#ffffff" };
                            title = `${dateKey}: Masa Program`;
                          } else if (holiday || isSunday) {
                            bgStyle = { backgroundColor: "#c00000" };
                            cls += " c-holiday";
                            title = holiday
                              ? `${dateKey}: ${holiday.name}`
                              : `${dateKey}: Minggu`;
                          } else if (isSaturday) {
                            bgStyle = { backgroundColor: "#ffff00" };
                            cls += " c-sabtu";
                            title = `${dateKey}: Sabtu (Libur)`;
                          }

                          return (
                            <td
                              key={`${row.item.id}-${dateKey}`}
                              title={title}
                              style={bgStyle}
                              className={cls}
                            />
                          );
                        })}
                        <td className="border border-slate-700 px-1 py-1 text-center whitespace-nowrap">
                          {row.schedule ? `${row.schedule.trainingDays} hari` : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Legend */}
                <table className="legend-wrap mt-3 text-[11px]">
                  <tbody>
                    <tr>
                      <td className="pr-2 py-0.5">
                        <span
                          className="legend-box inline-block h-3 w-5 border border-slate-700 align-middle"
                          style={{ backgroundColor: "#c00000" }}
                        />
                      </td>
                      <td className="py-0.5 font-medium">
                        Hari Minggu / Hari Libur Nasional
                      </td>
                    </tr>
                    <tr>
                      <td className="pr-2 py-0.5">
                        <span
                          className="legend-box inline-block h-3 w-5 border border-slate-700 align-middle"
                          style={{ backgroundColor: "#ffff00" }}
                        />
                      </td>
                      <td className="py-0.5 font-medium">Hari Sabtu</td>
                    </tr>
                    <tr>
                      <td className="pr-2 py-0.5">
                        <span
                          className="legend-box inline-block h-3 w-5 border border-slate-700 align-middle"
                          style={{ backgroundColor: "#00b050" }}
                        />
                      </td>
                      <td className="py-0.5 font-medium">
                        Pelaksanaan Pelatihan Offline
                      </td>
                    </tr>
                    <tr>
                      <td className="pr-2 py-0.5">
                        <span
                          className="legend-box inline-block h-3 w-5 border border-slate-700 align-middle"
                          style={{ backgroundColor: "#ff7c80" }}
                        />
                      </td>
                      <td className="py-0.5 font-medium">
                        Pelaksanaan Pelatihan Online
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* HALAMAN 2: RINGKASAN JADWAL */}
              <div className="print-page page-break mx-auto rounded-xl border border-slate-300 bg-white p-4 sm:p-6 text-black shadow-sm overflow-x-auto visible-scrollbar">
                <div className="doc-title text-center text-sm font-bold uppercase leading-snug mb-3">
                  <div>{titleLine1}</div>
                  <div>{titleLine2}</div>
                </div>

                <table className="summary-table w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 font-bold text-center">
                      <th
                        rowSpan={2}
                        style={{ width: "36px" }}
                        className="border border-slate-700 px-2 py-2"
                      >
                        NO
                      </th>
                      <th
                        rowSpan={2}
                        style={{ width: "170px" }}
                        className="border border-slate-700 px-3 py-2"
                      >
                        KEJURUAN
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-slate-700 px-3 py-2"
                      >
                        PROGRAM PELATIHAN
                      </th>
                      <th
                        colSpan={3}
                        className="border border-slate-700 px-3 py-1.5"
                      >
                        PELAKSANAAN
                      </th>
                      <th
                        rowSpan={2}
                        style={{ width: "90px" }}
                        className="border border-slate-700 px-2 py-2"
                      >
                        JUMLAH HARI
                      </th>
                    </tr>
                    <tr className="bg-slate-100 font-bold text-center">
                      <th
                        style={{ width: "120px" }}
                        className="border border-slate-700 px-2 py-1.5"
                      >
                        MULAI
                      </th>
                      <th
                        style={{ width: "120px" }}
                        className="border border-slate-700 px-2 py-1.5"
                      >
                        BERAKHIR
                      </th>
                      <th
                        style={{ width: "140px" }}
                        className="border border-slate-700 px-2 py-1.5"
                      >
                        LOKASI
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {computedRows.map((row, idx) => (
                      <tr key={`sum-${row.item.id}`}>
                        <td className="border border-slate-700 px-2 py-1.5 text-center">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-700 px-3 py-1.5 text-left">
                          {row.item.program.vocationalName || "-"}
                        </td>
                        <td className="border border-slate-700 px-3 py-1.5 text-left font-medium">
                          {row.item.program.title}
                        </td>
                        <td className="border border-slate-700 px-2 py-1.5 text-center whitespace-nowrap">
                          {row.schedule
                            ? formatLongDateId(row.schedule.firstEffectiveDate)
                            : "-"}
                        </td>
                        <td className="border border-slate-700 px-2 py-1.5 text-center whitespace-nowrap">
                          {row.schedule
                            ? formatLongDateId(row.schedule.endDate)
                            : "-"}
                        </td>
                        <td className="border border-slate-700 px-2 py-1.5 text-center">
                          BPVP Banda Aceh
                        </td>
                        <td className="border border-slate-700 px-2 py-1.5 text-center whitespace-nowrap">
                          {row.schedule ? `${row.schedule.trainingDays} hari` : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={computedRows.length === 0 || timeline.days.length === 0}
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
          >
            <IconDownloadFill className="h-4 w-4" />
            Download Excel
          </button>
          <button
            type="button"
            disabled={computedRows.length === 0 || timeline.days.length === 0}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
          >
            <IconDownloadFill className="h-4 w-4" />
            Download PDF (A4)
          </button>
        </div>
      </div>
    </div>
  );
}
