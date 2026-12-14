import { UnavailabilityItem } from "../services/api/user.service";

export function ymdToUtcDayIndex(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return NaN;
  return Math.round(Date.UTC(y, m - 1, d, 12, 0, 0) / 86_400_000);
}

export function addDaysToYmd(ymd: string, daysToAdd: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function getUnavailabilityEndDate(item: UnavailabilityItem): string {
  return item.endDate && item.endDate >= item.date ? item.endDate : item.date;
}

export function getUnavailabilityKey(item: UnavailabilityItem): string {
  const end = getUnavailabilityEndDate(item);
  return end > item.date ? `${item.date}__${end}` : item.date;
}

export function getUnavailabilityDaySpan(date: string, endDate?: string): number {
  const s = ymdToUtcDayIndex(date);
  const e = ymdToUtcDayIndex(endDate && endDate >= date ? endDate : date);
  if (isNaN(s) || isNaN(e) || e < s) return 1;
  return e - s + 1;
}

export function isDateInUnavailability(targetDateYmd: string, item: UnavailabilityItem): boolean {
  if (!item?.date || !targetDateYmd) return false;
  const end = getUnavailabilityEndDate(item);
  return targetDateYmd >= item.date && targetDateYmd <= end;
}

export function findUnavailabilityForDate(
  items: UnavailabilityItem[] | undefined,
  targetDateYmd: string
): UnavailabilityItem | undefined {
  if (!items || items.length === 0) return undefined;
  return items.find((item) => isDateInUnavailability(targetDateYmd, item));
}

export function formatUnavailabilityRangeLabel(
  item: UnavailabilityItem,
  opts?: { short?: boolean; includeWeekdayOnSingle?: boolean }
): string {
  const end = getUnavailabilityEndDate(item);
  const startD = new Date(item.date + "T12:00:00");
  if (end === item.date) {
    if (opts?.short) {
      return startD.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    }
    if (opts?.includeWeekdayOnSingle) {
      return startD.toLocaleDateString("pt-BR", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    }
    return startD.toLocaleDateString("pt-BR");
  }

  const endD = new Date(end + "T12:00:00");
  const span = getUnavailabilityDaySpan(item.date, end);
  if (opts?.short) {
    const sShort = startD.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    const eShort = endD.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    return `${sShort} a ${eShort}`;
  }
  return `${startD.toLocaleDateString("pt-BR")} até ${endD.toLocaleDateString("pt-BR")} (${span} dias)`;
}

/**
 * Calcula os dias sem escala entre `refIso` e `todayYmd` descontando todos os dias
 * cobertos por períodos de ausência programada (sem duplicar períodos sobrepostos).
 */
export function computeEffectiveDaysWithoutScale(
  refIso: string,
  todayYmd: string,
  unavailabilities?: UnavailabilityItem[]
): {
  rawDays: number;
  excusedDays: number;
  effectiveDays: number;
  activeAbsenceToday: UnavailabilityItem | null;
} {
  const refYmd = new Date(refIso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const refIdx = ymdToUtcDayIndex(refYmd);
  const todayIdx = ymdToUtcDayIndex(todayYmd);
  const activeAbsenceToday = findUnavailabilityForDate(unavailabilities, todayYmd) || null;

  if (isNaN(refIdx) || isNaN(todayIdx)) {
    return { rawDays: 0, excusedDays: 0, effectiveDays: 0, activeAbsenceToday };
  }

  const rawDays = todayIdx - refIdx;
  if (rawDays <= 0) {
    return { rawDays, excusedDays: 0, effectiveDays: rawDays, activeAbsenceToday };
  }

  const windowStart = refIdx + 1;
  const windowEnd = todayIdx;
  const intervals: [number, number][] = [];

  for (const item of unavailabilities || []) {
    if (!item?.date) continue;
    const sIdx = ymdToUtcDayIndex(item.date);
    const eIdx = ymdToUtcDayIndex(getUnavailabilityEndDate(item));
    if (isNaN(sIdx) || isNaN(eIdx)) continue;
    const cs = Math.max(sIdx, windowStart);
    const ce = Math.min(eIdx, windowEnd);
    if (cs <= ce) {
      intervals.push([cs, ce]);
    }
  }

  if (intervals.length === 0) {
    return { rawDays, excusedDays: 0, effectiveDays: rawDays, activeAbsenceToday };
  }

  intervals.sort((a, b) => a[0] - b[0]);
  let excusedDays = 0;
  let [curStart, curEnd] = intervals[0];
  for (let i = 1; i < intervals.length; i++) {
    const [ns, ne] = intervals[i];
    if (ns <= curEnd + 1) {
      curEnd = Math.max(curEnd, ne);
    } else {
      excusedDays += curEnd - curStart + 1;
      curStart = ns;
      curEnd = ne;
    }
  }
  excusedDays += curEnd - curStart + 1;

  return {
    rawDays,
    excusedDays,
    effectiveDays: Math.max(0, rawDays - excusedDays),
    activeAbsenceToday,
  };
}
