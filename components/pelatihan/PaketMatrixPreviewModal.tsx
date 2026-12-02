"use client";

import { useMemo, useRef, useState } from "react";
import { IconCloseFill, IconDownloadFill } from "@/components/icons/FilledIcons";
import type { HariLiburItem } from "@/lib/hari-libur";
import {
  calculateTrainingSchedule,
  getProgramMetode,
  toDateOnlyString,
  toRoman,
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
  const [downloadingPdf, setDownloadingPdf] = useState(false);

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

  const jenisFileLabel = (
    paket.jenisPelatihan?.jenisPelatihan || "Vokasi Nasional"
  )
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-");
  const batchRoman = toRoman(paket.batch);
  const downloadFileNameBase = `Jadwal Pelatihan ${jenisFileLabel} Batch ${batchRoman} Tahun ${paket.tahun}`;
  const jenisUpper = jenisFileLabel.toUpperCase();
  const titleLine1 = `JADWAL PELAKSANAAN KEGIATAN PELATIHAN ${jenisUpper} BATCH ${batchRoman}`;
  const titleLine2 = `TAHUN ${paket.tahun}`;

  const handleDownloadPdf = async () => {
    if (computedRows.length === 0 || timeline.days.length === 0) return;
    setDownloadingPdf(true);

    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
      const marginX = 7;
      const usableWidth = pageWidth - marginX * 2; // 283mm

      // --- HALAMAN 1: MATRIX ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text(titleLine1, pageWidth / 2, 11, { align: "center" });
      doc.text(titleLine2, pageWidth / 2, 15.5, { align: "center" });

      const fixedCols = { no: 6, title: 40, metode: 13, durasi: 11, hari: 13 };
      const fixedSum =
        fixedCols.no +
        fixedCols.title +
        fixedCols.metode +
        fixedCols.durasi +
        fixedCols.hari;
      const dayColWidth = Math.max(
        1.5,
        (usableWidth - fixedSum) / timeline.days.length
      );

      const matrixHead = [
        [
          { content: "NO", rowSpan: 3 },
          { content: "SUB KEJURUAN", rowSpan: 3 },
          { content: "METODE", rowSpan: 3 },
          { content: "DURASI (JP)", rowSpan: 3 },
          { content: "BULAN", colSpan: timeline.days.length },
          { content: "JUMLAH HARI", rowSpan: 3 },
        ],
        timeline.monthGroups.map((mg) => ({
          content:
            mg.label.charAt(0).toUpperCase() + mg.label.slice(1).toLowerCase(),
          colSpan: mg.count,
        })),
        timeline.days.map((d) => String(Number(d.slice(8, 10)))),
      ];

      const dayColors: Array<Array<[number, number, number]>> = [];
      const matrixBody = computedRows.map((row, idx) => {
        const rowColors: Array<[number, number, number]> = [];
        const dayCells = timeline.days.map((dateKey) => {
          const [y, m, d] = dateKey.split("-").map(Number);
          const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
          const isSunday = dow === 0;
          const isSaturday = dow === 6;
          const holiday = holidayMap.get(dateKey);
          const isEffective = row.effectiveSet.has(dateKey);
          const isOnline = isEffective && row.onlineSet.has(dateKey);
          const isOffline =
            isEffective && !isOnline && row.offlineSet.has(dateKey);

          if (isOnline) {
            rowColors.push([255, 124, 128]);
          } else if (isOffline) {
            rowColors.push([0, 176, 80]);
          } else if (isEffective) {
            rowColors.push([255, 255, 255]);
          } else if (holiday || isSunday) {
            rowColors.push([192, 0, 0]);
          } else if (isSaturday) {
            rowColors.push([255, 255, 0]);
          } else {
            rowColors.push([255, 255, 255]);
          }
          return "";
        });
        dayColors.push(rowColors);

        return [
          String(idx + 1),
          `${row.item.program.title} ${toRoman(row.item.kelas ?? 1)}`,
          row.metode,
          String(row.item.program.totalDuration),
          ...dayCells,
          row.schedule ? `${row.schedule.trainingDays} hari` : "-",
        ];
      });

      const colStyles: Record<number, { cellWidth?: number; halign?: "left" | "center" }> = {
        0: { cellWidth: fixedCols.no, halign: "center" },
        1: { cellWidth: fixedCols.title, halign: "left" },
        2: { cellWidth: fixedCols.metode, halign: "center" },
        3: { cellWidth: fixedCols.durasi, halign: "center" },
      };
      for (let i = 0; i < timeline.days.length; i += 1) {
        colStyles[4 + i] = { cellWidth: dayColWidth, halign: "center" };
      }
      colStyles[4 + timeline.days.length] = {
        cellWidth: fixedCols.hari,
        halign: "center",
      };

      autoTable(doc, {
        startY: 19,
        margin: { left: marginX, right: marginX },
        head: matrixHead as never,
        body: matrixBody,
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 6,
          cellPadding: 0.8,
          lineColor: [60, 60, 60],
          lineWidth: 0.15,
          textColor: [0, 0, 0],
          valign: "middle",
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          halign: "center",
          fontSize: 5.5,
          cellPadding: 0.7,
        },
        columnStyles: colStyles,
        didParseCell: (data) => {
          if (
            data.section === "head" &&
            data.row.index === 2 &&
            data.column.index >= 4 &&
            data.column.index < 4 + timeline.days.length
          ) {
            data.cell.styles.fontSize =
              dayColWidth < 2.3 ? 3.4 : dayColWidth < 3 ? 4.0 : 4.8;
            data.cell.styles.cellPadding = {
              top: 0.7,
              bottom: 0.7,
              left: 0.05,
              right: 0.05,
            };
            data.cell.styles.overflow = "hidden";
          }
          if (
            data.section === "body" &&
            data.column.index >= 4 &&
            data.column.index < 4 + timeline.days.length
          ) {
            const color =
              dayColors[data.row.index]?.[data.column.index - 4];
            if (color) {
              data.cell.styles.fillColor = color;
            }
          }
        },
      });

      const finalY =
        (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
          ?.finalY ?? 150;

      const legendItems: Array<{
        label: string;
        color: [number, number, number];
      }> = [
          { label: "Hari Minggu / Hari Libur Nasional", color: [192, 0, 0] },
          { label: "Hari Sabtu", color: [255, 255, 0] },
          { label: "Pelaksanaan Pelatihan Offline", color: [0, 176, 80] },
          { label: "Pelaksanaan Pelatihan Online", color: [255, 124, 128] },
        ];

      let legY = finalY + 4;
      if (legY + 18 <= 205) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        for (const item of legendItems) {
          doc.setFillColor(...item.color);
          doc.setDrawColor(60, 60, 60);
          doc.rect(marginX, legY, 5, 3, "FD");
          doc.setTextColor(0, 0, 0);
          doc.text(item.label, marginX + 7, legY + 2.5);
          legY += 4.2;
        }
      }

      // --- HALAMAN 2: RINGKASAN JADWAL ---
      doc.addPage("a4", "landscape");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text(titleLine1, pageWidth / 2, 11, { align: "center" });
      doc.text(titleLine2, pageWidth / 2, 15.5, { align: "center" });

      const summaryHead = [
        [
          { content: "NO", rowSpan: 2 },
          { content: "KEJURUAN", rowSpan: 2 },
          { content: "PROGRAM PELATIHAN", rowSpan: 2 },
          { content: "PELAKSANAAN", colSpan: 3 },
          { content: "JUMLAH HARI", rowSpan: 2 },
        ],
        [
          { content: "MULAI" },
          { content: "BERAKHIR" },
          { content: "LOKASI" },
        ],
      ];

      const summaryBody = computedRows.map((row, idx) => [
        String(idx + 1),
        row.item.program.vocationalName || "-",
        `${row.item.program.title} ${toRoman(row.item.kelas ?? 1)}`,
        row.schedule ? formatLongDateId(row.schedule.firstEffectiveDate) : "-",
        row.schedule ? formatLongDateId(row.schedule.endDate) : "-",
        row.item.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh",
        row.schedule ? `${row.schedule.trainingDays} hari` : "-",
      ]);

      autoTable(doc, {
        startY: 19,
        margin: { left: marginX, right: marginX },
        head: summaryHead as never,
        body: summaryBody,
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 1.8,
          lineColor: [60, 60, 60],
          lineWidth: 0.15,
          textColor: [0, 0, 0],
          valign: "middle",
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          halign: "center",
          fontSize: 8,
        },
        columnStyles: {
          0: { cellWidth: 11, halign: "center" },
          1: { cellWidth: 50, halign: "left" },
          2: { halign: "left" },
          3: { cellWidth: 33, halign: "center" },
          4: { cellWidth: 33, halign: "center" },
          5: { cellWidth: 38, halign: "center" },
          6: { cellWidth: 24, halign: "center" },
        },
      });

      doc.save(`${downloadFileNameBase}.pdf`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = () => {
    if (computedRows.length === 0 || timeline.days.length === 0) return;

    const totalMatrixCols = 4 + timeline.days.length + 1;
    const borderCss = "border: 1px solid #333333;";
    const headBg = "#F1F5F9";

    const dayColTags = timeline.days
      .map(() => `<col width="18" style="width:18px;" />`)
      .join("");

    const monthHeaderCells = timeline.monthGroups
      .map((mg) => {
        const label =
          mg.label.charAt(0).toUpperCase() + mg.label.slice(1).toLowerCase();
        return `<th colspan="${mg.count}" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">${escapeHtml(label)}</th>`;
      })
      .join("");

    const dayHeaderCells = timeline.days
      .map(
        (d) =>
          `<th bgcolor="#F8FAFC" style="${borderCss} background-color:#F8FAFC; font-family:Calibri,Arial,sans-serif; font-size:7pt; font-weight:600; text-align:center; vertical-align:middle; padding:1px 0; white-space:nowrap;">${Number(d.slice(8, 10))}</th>`
      )
      .join("");

    const matrixRowsHtml = computedRows
      .map((row, idx) => {
        const dayCells = timeline.days
          .map((dateKey) => {
            const [y, m, d] = dateKey.split("-").map(Number);
            const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
            const isSunday = dow === 0;
            const isSaturday = dow === 6;
            const holiday = holidayMap.get(dateKey);
            const isEffective = row.effectiveSet.has(dateKey);
            const isOnline = isEffective && row.onlineSet.has(dateKey);
            const isOffline =
              isEffective && !isOnline && row.offlineSet.has(dateKey);

            let bg = "#FFFFFF";
            if (isOnline) bg = "#FF7C80";
            else if (isOffline) bg = "#00B050";
            else if (isEffective) bg = "#FFFFFF";
            else if (holiday || isSunday) bg = "#C00000";
            else if (isSaturday) bg = "#FFFF00";

            return `<td bgcolor="${bg}" style="${borderCss} background-color:${bg}; height:22pt;"></td>`;
          })
          .join("");

        return `<tr style="height:22pt;">
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:center; vertical-align:middle;">${idx + 1}</td>
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:left; vertical-align:middle; padding:3px 6px; white-space:normal;">${escapeHtml(`${row.item.program.title} ${toRoman(row.item.kelas ?? 1)}`)}</td>
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:center; vertical-align:middle;">${escapeHtml(row.metode)}</td>
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:center; vertical-align:middle;">${row.item.program.totalDuration}</td>
          ${dayCells}
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:center; vertical-align:middle;">${row.schedule ? `${row.schedule.trainingDays} hari` : "-"}</td>
        </tr>`;
      })
      .join("");

    const summaryRowsHtml = computedRows
      .map(
        (row, idx) => `<tr style="height:22pt;">
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:center; vertical-align:middle;">${idx + 1}</td>
          <td style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:left; vertical-align:middle; padding:3px 6px;">${escapeHtml(row.item.program.vocationalName || "-")}</td>
          <td colspan="2" style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:left; vertical-align:middle; padding:3px 6px; white-space:normal;">${escapeHtml(`${row.item.program.title} ${toRoman(row.item.kelas ?? 1)}`)}</td>
          <td colspan="5" style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:center; vertical-align:middle;">${row.schedule ? escapeHtml(formatLongDateId(row.schedule.firstEffectiveDate)) : "-"}</td>
          <td colspan="5" style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:center; vertical-align:middle;">${row.schedule ? escapeHtml(formatLongDateId(row.schedule.endDate)) : "-"}</td>
          <td colspan="6" style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:center; vertical-align:middle;">${escapeHtml(row.item.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh")}</td>
          <td colspan="4" style="${borderCss} font-family:Calibri,Arial,sans-serif; font-size:9.5pt; text-align:center; vertical-align:middle;">${row.schedule ? `${row.schedule.trainingDays} hari` : "-"}</td>
        </tr>`
      )
      .join("");

    const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <!--[if gte mso 9]><xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>Batch ${batchRoman} (${paket.tahun})</x:Name>
          <x:WorksheetOptions>
            <x:PageSetup>
              <x:Layout x:Orientation="Landscape" />
              <x:PageMargins x:Bottom="0.3" x:Left="0.3" x:Right="0.3" x:Top="0.3" />
            </x:PageSetup>
            <x:Print>
              <x:ValidPrinterInfo />
              <x:PaperSizeIndex>9</x:PaperSizeIndex>
              <x:FitWidth>1</x:FitWidth>
              <x:FitHeight>0</x:FitHeight>
            </x:Print>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml><![endif]-->
  <style>
    body { font-family: Calibri, Arial, sans-serif; color: #000000; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  <table>
    <colgroup>
      <col width="34" style="width:34px;" />
      <col width="250" style="width:250px;" />
      <col width="68" style="width:68px;" />
      <col width="68" style="width:68px;" />
      ${dayColTags}
      <col width="78" style="width:78px;" />
    </colgroup>
    <tr style="height:20pt;">
      <td colspan="${totalMatrixCols}" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:11pt; font-weight:700; text-align:center; vertical-align:middle;">${escapeHtml(titleLine1)}</td>
    </tr>
    <tr style="height:18pt;">
      <td colspan="${totalMatrixCols}" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:11pt; font-weight:700; text-align:center; vertical-align:middle;">${escapeHtml(titleLine2)}</td>
    </tr>
    <tr style="height:8pt;"><td colspan="${totalMatrixCols}" style="border:none;"></td></tr>
    <tr style="height:20pt;">
      <th rowspan="3" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">NO</th>
      <th rowspan="3" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">SUB KEJURUAN</th>
      <th rowspan="3" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">METODE</th>
      <th rowspan="3" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">DURASI (JP)</th>
      <th colspan="${timeline.days.length}" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">BULAN</th>
      <th rowspan="3" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">JUMLAH HARI</th>
    </tr>
    <tr style="height:18pt;">
      ${monthHeaderCells}
    </tr>
    <tr style="height:16pt;">
      ${dayHeaderCells}
    </tr>
    ${matrixRowsHtml}
    <tr style="height:10pt;"><td colspan="${totalMatrixCols}" style="border:none;"></td></tr>
    <tr style="height:16pt;">
      <td bgcolor="#C00000" style="${borderCss} background-color:#C00000;"></td>
      <td colspan="6" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:left; vertical-align:middle; padding-left:6px;">Hari Minggu / Hari Libur Nasional</td>
    </tr>
    <tr style="height:16pt;">
      <td bgcolor="#FFFF00" style="${borderCss} background-color:#FFFF00;"></td>
      <td colspan="6" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:left; vertical-align:middle; padding-left:6px;">Hari Sabtu</td>
    </tr>
    <tr style="height:16pt;">
      <td bgcolor="#00B050" style="${borderCss} background-color:#00B050;"></td>
      <td colspan="6" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:left; vertical-align:middle; padding-left:6px;">Pelaksanaan Pelatihan Offline</td>
    </tr>
    <tr style="height:16pt;">
      <td bgcolor="#FF7C80" style="${borderCss} background-color:#FF7C80;"></td>
      <td colspan="6" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:9pt; text-align:left; vertical-align:middle; padding-left:6px;">Pelaksanaan Pelatihan Online</td>
    </tr>
    <tr style="height:18pt;"><td colspan="${totalMatrixCols}" style="border:none;"></td></tr>
    <tr style="height:20pt;">
      <td colspan="24" style="border:none; font-family:Calibri,Arial,sans-serif; font-size:11pt; font-weight:700; text-align:center; vertical-align:middle;">RINGKASAN JADWAL PELAKSANAAN</td>
    </tr>
    <tr style="height:20pt;">
      <th rowspan="2" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9.5pt; font-weight:700; text-align:center; vertical-align:middle;">NO</th>
      <th rowspan="2" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9.5pt; font-weight:700; text-align:center; vertical-align:middle;">KEJURUAN</th>
      <th rowspan="2" colspan="2" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9.5pt; font-weight:700; text-align:center; vertical-align:middle;">PROGRAM PELATIHAN</th>
      <th colspan="16" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9.5pt; font-weight:700; text-align:center; vertical-align:middle;">PELAKSANAAN</th>
      <th rowspan="2" colspan="4" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9.5pt; font-weight:700; text-align:center; vertical-align:middle;">JUMLAH HARI</th>
    </tr>
    <tr style="height:18pt;">
      <th colspan="5" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">MULAI</th>
      <th colspan="5" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">BERAKHIR</th>
      <th colspan="6" bgcolor="${headBg}" style="${borderCss} background-color:${headBg}; font-family:Calibri,Arial,sans-serif; font-size:9pt; font-weight:700; text-align:center; vertical-align:middle;">LOKASI</th>
    </tr>
    ${summaryRowsHtml}
  </table>
</body>
</html>`;

    const blob = new Blob(["\ufeff", excelHtml], {
      type: "application/vnd.ms-excel;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${downloadFileNameBase}.xls`;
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
              Preview Jadwal Pelaksanaan Pelatihan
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
                          style={{ minWidth: "15px" }}
                          className="border border-slate-700 px-0 py-0.5 text-center text-[7.5px] leading-none whitespace-nowrap"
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
                          {row.item.program.title} {toRoman(row.item.kelas ?? 1)}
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
                          {row.item.program.title} {toRoman(row.item.kelas ?? 1)}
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
                          {row.item.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh"}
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
            disabled={
              downloadingPdf ||
              computedRows.length === 0 ||
              timeline.days.length === 0
            }
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
          >
            <IconDownloadFill className="h-4 w-4" />
            {downloadingPdf ? "Menyiapkan PDF..." : "Download PDF"}
          </button>
        </div>
      </div>
    </div>
  );
}
