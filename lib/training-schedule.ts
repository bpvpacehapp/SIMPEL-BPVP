import type { HariLiburItem } from "./hari-libur";

export interface SkippedHolidayInfo {
  date: string; // YYYY-MM-DD
  name: string;
  type: string;
  isJointHoliday: boolean;
}

export interface TrainingScheduleResult {
  requestedStartDate: string; // YYYY-MM-DD
  firstEffectiveDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  trainingDays: number;
  calendarDays: number;
  skippedWeekendDays: number;
  skippedHolidays: SkippedHolidayInfo[];
  effectiveDates: string[];
  usedCustomMasukDates: string[];
  skippedCustomLiburDates: string[];
}

/**
 * Mengambil bagian tanggal YYYY-MM-DD dari string ISO atau objek Date tanpa pergeseran zona waktu.
 */
export function toDateOnlyString(
  input?: string | Date | null
): string | null {
  if (!input) return null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return input.toISOString().slice(0, 10);
  }
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Memformat tanggal YYYY-MM-DD atau ISO ke format Indonesia (mis. "11 Mei 2026") secara konsisten di UTC.
 */
export function formatDateOnlyId(input?: string | Date | null): string {
  const dateOnly = toDateOnlyString(input);
  if (!dateOnly) return "-";
  const [y, m, d] = dateOnly.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Menghitung tanggal selesai pelatihan berdasarkan:
 * - Tanggal mulai efektif program
 * - Total JP program / JP per hari paket (dibulatkan ke atas)
 * - Ketentuan Sabtu masuk / libur
 * - Daftar hari libur nasional / cuti bersama dari SIMPEG
 */
export function calculateTrainingSchedule(params: {
  startDate: string | Date | null | undefined;
  totalJp: number;
  jpPerHari: number;
  sabtuMasuk: boolean;
  holidays: HariLiburItem[];
  customMasukDates?: string[];
  customLiburDates?: string[];
}): TrainingScheduleResult | null {
  const startStr = toDateOnlyString(params.startDate);
  if (!startStr) return null;
  if (!Number.isFinite(params.totalJp) || params.totalJp <= 0) return null;
  if (!Number.isFinite(params.jpPerHari) || params.jpPerHari <= 0) return null;

  const trainingDays = Math.ceil(params.totalJp / params.jpPerHari);
  const holidayMap = new Map<string, HariLiburItem>();
  for (const h of params.holidays) {
    const key = toDateOnlyString(h.date);
    if (key && !holidayMap.has(key)) {
      holidayMap.set(key, h);
    }
  }

  const customLiburSet = new Set(
    (params.customLiburDates || [])
      .map((d) => toDateOnlyString(d))
      .filter((d): d is string => Boolean(d))
  );
  const customMasukSet = new Set(
    (params.customMasukDates || [])
      .map((d) => toDateOnlyString(d))
      .filter((d): d is string => Boolean(d))
      .filter((d) => !customLiburSet.has(d))
  );

  const [startYear, startMonth, startDay] = startStr.split("-").map(Number);
  const cursor = new Date(Date.UTC(startYear, startMonth - 1, startDay));

  let countedDays = 0;
  let calendarDays = 0;
  let skippedWeekendDays = 0;
  const skippedHolidays: SkippedHolidayInfo[] = [];
  const effectiveDates: string[] = [];
  const usedCustomMasukDates: string[] = [];
  const skippedCustomLiburDates: string[] = [];
  let firstEffectiveDate = startStr;
  let endDate = startStr;

  const maxGuard = trainingDays * 10 + 730;

  while (countedDays < trainingDays && calendarDays < maxGuard) {
    calendarDays += 1;
    const dayOfWeek = cursor.getUTCDay(); // 0 = Minggu, 6 = Sabtu
    const dateKey = cursor.toISOString().slice(0, 10);

    const isCustomLibur = customLiburSet.has(dateKey);
    const isCustomMasuk = customMasukSet.has(dateKey);
    const isWeekendOff =
      dayOfWeek === 0 || (!params.sabtuMasuk && dayOfWeek === 6);
    const holiday = holidayMap.get(dateKey);

    // Prioritas: 1. Custom Libur -> 2. Custom Masuk -> 3. Aturan Default (Akhir Pekan / Libur SIMPEG)
    if (isCustomLibur) {
      skippedCustomLiburDates.push(dateKey);
    } else if (isCustomMasuk) {
      countedDays += 1;
      effectiveDates.push(dateKey);
      usedCustomMasukDates.push(dateKey);
      if (countedDays === 1) {
        firstEffectiveDate = dateKey;
      }
      if (countedDays === trainingDays) {
        endDate = dateKey;
        break;
      }
    } else if (isWeekendOff) {
      skippedWeekendDays += 1;
    } else if (holiday) {
      skippedHolidays.push({
        date: dateKey,
        name: holiday.name,
        type: holiday.type,
        isJointHoliday: Boolean(holiday.isJointHoliday),
      });
    } else {
      countedDays += 1;
      effectiveDates.push(dateKey);
      if (countedDays === 1) {
        firstEffectiveDate = dateKey;
      }
      if (countedDays === trainingDays) {
        endDate = dateKey;
        break;
      }
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return {
    requestedStartDate: startStr,
    firstEffectiveDate,
    endDate,
    trainingDays,
    calendarDays,
    skippedWeekendDays,
    skippedHolidays,
    effectiveDates,
    usedCustomMasukDates,
    skippedCustomLiburDates,
  };
}

/**
 * Menentukan metode pelaksanaan program berdasarkan daftar tanggal efektif, online, dan offline.
 */
export function getProgramMetode(
  effectiveDates: string[],
  customOnlineDates?: string[],
  customOfflineDates?: string[]
): "Offline" | "Online" | "Blended" | "Belum Ditentukan" {
  if (!effectiveDates.length) {
    return "Belum Ditentukan";
  }
  const onlineSet = new Set(
    (customOnlineDates || [])
      .map((d) => toDateOnlyString(d))
      .filter((d): d is string => Boolean(d))
  );
  const offlineSet = new Set(
    (customOfflineDates || [])
      .map((d) => toDateOnlyString(d))
      .filter((d): d is string => Boolean(d))
  );
  let onlineCount = 0;
  let offlineCount = 0;
  for (const d of effectiveDates) {
    if (onlineSet.has(d)) onlineCount += 1;
    else if (offlineSet.has(d)) offlineCount += 1;
  }
  if (onlineCount > 0 && offlineCount > 0) return "Blended";
  if (onlineCount > 0) return "Online";
  if (offlineCount > 0) return "Offline";
  return "Belum Ditentukan";
}

/**
 * Mengonversi angka bulat positif menjadi angka Romawi (mis. 1 -> I, 2 -> II, 3 -> III).
 */
export function toRoman(num?: number | null): string {
  if (!num || !Number.isFinite(num) || num <= 0) return "-";
  let n = Math.floor(num);
  const table: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out || "-";
}
