import { prisma } from "../config/database";

const SCALE_RULES_PREFIX = "__SYS_SCALE_RULES__:";
const RULES_CACHE_TTL_MS = 15 * 1000;

// A liberação semanal automática passa a valer a partir de Segunda-feira, 07/12/2026 às 19h00
export const AUTO_RELEASE_START_WEEK_KEY = "2026-12-07";

export interface ScaleRulesConfig {
    autoReleaseEnabled: boolean;
    releaseDayOfWeek: number; // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado (Veteranos / Padrão)
    releaseTime: string; // "HH:MM" (fuso America/Sao_Paulo — Veteranos / Padrão)
    staggeredReleaseEnabled: boolean; // Horário diferenciado por turma de investidura
    veteranCutoffDate: string; // "YYYY-MM-DD" — investidos antes desta data (ou sem data) = Veteranos; >= data = Novos
    newServoReleaseDayOfWeek: number; // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado (Novos servos)
    newServoReleaseTime: string; // "HH:MM" (fuso America/Sao_Paulo — Novos servos)
    veteranLimitPerMassEnabled: boolean; // Limita quantas veteranas podem pegar cada escala até a liberação semanal (00h de terça p/ quarta)
    maxVeteransPerMass: number; // Padrão: 2 (para escalas de 3+ vagas)
    maxVeteransPerTwoServerMass: number; // Padrão: 1 (para comunidades de 2 vagas: São Francisco / Santa Terezinha)
    veteranLimitUnlockDayOfWeek: number; // Padrão: 3 (Quarta-feira)
    veteranLimitUnlockTime: string; // Padrão: "00:00" (00h da virada de Terça para Quarta)
    reserveEnabled: boolean; // Fila de espera / cadastro de reserva (desativado temporariamente por padrão)
    limitsEnabled: boolean;
    monthlyLimit: number; // padrão: 8
    weeklyLimit: number; // padrão: 2
    lastMinuteUnlockHours: number; // padrão: 24 (libera vagas ociosas 24h antes)
    exemptHolyWeek: boolean; // Semana Santa (Domingo de Ramos até Domingo de Páscoa)
    exemptNovenario: boolean; // Novenário da Padroeira (30/08 até 08/09)
    manuallyClosedMassIds: string[]; // Missas fechadas manualmente pelo Admin após abertura
}

export const DEFAULT_SCALE_RULES: ScaleRulesConfig = {
    autoReleaseEnabled: true,
    releaseDayOfWeek: 1, // Segunda-feira
    releaseTime: "19:00", // 19h00 (Veteranos / investidas antes)
    staggeredReleaseEnabled: true,
    veteranCutoffDate: "2026-11-29", // Turma investida em 29/11/2026 em diante entra no 2º horário
    newServoReleaseDayOfWeek: 1, // Segunda-feira
    newServoReleaseTime: "19:30", // 19h30 (Novos servos)
    veteranLimitPerMassEnabled: true,
    maxVeteransPerMass: 2,
    maxVeteransPerTwoServerMass: 1,
    veteranLimitUnlockDayOfWeek: 3, // Quarta-feira (virada de terça p/ quarta)
    veteranLimitUnlockTime: "00:00", // 00h00
    reserveEnabled: false, // Desativado temporariamente conforme solicitação da coordenação
    limitsEnabled: true,
    monthlyLimit: 8,
    weeklyLimit: 2,
    lastMinuteUnlockHours: 24,
    exemptHolyWeek: true,
    exemptNovenario: true,
    manuallyClosedMassIds: [],
};

let cachedRules: ScaleRulesConfig | null = null;
let cachedRulesExpiresAt = 0;

export function invalidateScaleRulesCache(): void {
    cachedRules = null;
    cachedRulesExpiresAt = 0;
}

function sanitizeRules(raw: any): ScaleRulesConfig {
    const day = Number(raw?.releaseDayOfWeek);
    const timeStr = typeof raw?.releaseTime === "string" && /^\d{2}:\d{2}$/.test(raw.releaseTime.trim())
        ? raw.releaseTime.trim()
        : DEFAULT_SCALE_RULES.releaseTime;
    const cutoffStr =
        typeof raw?.veteranCutoffDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.veteranCutoffDate.trim())
            ? raw.veteranCutoffDate.trim()
            : DEFAULT_SCALE_RULES.veteranCutoffDate;
    const newDay = Number(raw?.newServoReleaseDayOfWeek);
    const newTimeStr =
        typeof raw?.newServoReleaseTime === "string" && /^\d{2}:\d{2}$/.test(raw.newServoReleaseTime.trim())
            ? raw.newServoReleaseTime.trim()
            : DEFAULT_SCALE_RULES.newServoReleaseTime;
    const maxVet = Number(raw?.maxVeteransPerMass);
    const maxVetTwo = Number(raw?.maxVeteransPerTwoServerMass);
    const vetUnlockDay = Number(raw?.veteranLimitUnlockDayOfWeek);
    const vetUnlockTime =
        typeof raw?.veteranLimitUnlockTime === "string" && /^\d{2}:\d{2}$/.test(raw.veteranLimitUnlockTime.trim())
            ? raw.veteranLimitUnlockTime.trim()
            : DEFAULT_SCALE_RULES.veteranLimitUnlockTime;
    const monthly = Number(raw?.monthlyLimit);
    const weekly = Number(raw?.weeklyLimit);
    const unlockHours = Number(raw?.lastMinuteUnlockHours);

    return {
        autoReleaseEnabled:
            typeof raw?.autoReleaseEnabled === "boolean"
                ? raw.autoReleaseEnabled
                : DEFAULT_SCALE_RULES.autoReleaseEnabled,
        releaseDayOfWeek: Number.isInteger(day) && day >= 0 && day <= 6 ? day : DEFAULT_SCALE_RULES.releaseDayOfWeek,
        releaseTime: timeStr,
        staggeredReleaseEnabled:
            typeof raw?.staggeredReleaseEnabled === "boolean"
                ? raw.staggeredReleaseEnabled
                : DEFAULT_SCALE_RULES.staggeredReleaseEnabled,
        veteranCutoffDate: cutoffStr,
        newServoReleaseDayOfWeek:
            Number.isInteger(newDay) && newDay >= 0 && newDay <= 6
                ? newDay
                : DEFAULT_SCALE_RULES.newServoReleaseDayOfWeek,
        newServoReleaseTime: newTimeStr,
        veteranLimitPerMassEnabled:
            typeof raw?.veteranLimitPerMassEnabled === "boolean"
                ? raw.veteranLimitPerMassEnabled
                : DEFAULT_SCALE_RULES.veteranLimitPerMassEnabled,
        maxVeteransPerMass:
            Number.isInteger(maxVet) && maxVet >= 1 && maxVet <= 10
                ? maxVet
                : DEFAULT_SCALE_RULES.maxVeteransPerMass,
        maxVeteransPerTwoServerMass:
            Number.isInteger(maxVetTwo) && maxVetTwo >= 1 && maxVetTwo <= 5
                ? maxVetTwo
                : DEFAULT_SCALE_RULES.maxVeteransPerTwoServerMass,
        veteranLimitUnlockDayOfWeek:
            Number.isInteger(vetUnlockDay) && vetUnlockDay >= 0 && vetUnlockDay <= 6
                ? vetUnlockDay
                : DEFAULT_SCALE_RULES.veteranLimitUnlockDayOfWeek,
        veteranLimitUnlockTime: vetUnlockTime,
        reserveEnabled:
            typeof raw?.reserveEnabled === "boolean"
                ? raw.reserveEnabled
                : DEFAULT_SCALE_RULES.reserveEnabled,
        limitsEnabled:
            typeof raw?.limitsEnabled === "boolean"
                ? raw.limitsEnabled
                : DEFAULT_SCALE_RULES.limitsEnabled,
        monthlyLimit: Number.isInteger(monthly) && monthly >= 1 && monthly <= 50 ? monthly : DEFAULT_SCALE_RULES.monthlyLimit,
        weeklyLimit: Number.isInteger(weekly) && weekly >= 1 && weekly <= 20 ? weekly : DEFAULT_SCALE_RULES.weeklyLimit,
        lastMinuteUnlockHours:
            !isNaN(unlockHours) && unlockHours >= 0 && unlockHours <= 168
                ? unlockHours
                : DEFAULT_SCALE_RULES.lastMinuteUnlockHours,
        exemptHolyWeek:
            typeof raw?.exemptHolyWeek === "boolean" ? raw.exemptHolyWeek : DEFAULT_SCALE_RULES.exemptHolyWeek,
        exemptNovenario:
            typeof raw?.exemptNovenario === "boolean" ? raw.exemptNovenario : DEFAULT_SCALE_RULES.exemptNovenario,
        manuallyClosedMassIds: Array.isArray(raw?.manuallyClosedMassIds)
            ? raw.manuallyClosedMassIds.filter((id: any) => typeof id === "string").slice(-300)
            : [],
    };
}

export async function getScaleRulesConfig(): Promise<ScaleRulesConfig> {
    const now = Date.now();
    if (cachedRules && now < cachedRulesExpiresAt) {
        return cachedRules;
    }

    try {
        const record = await prisma.notice.findFirst({
            where: {
                active: false,
                text: { startsWith: SCALE_RULES_PREFIX },
            },
            orderBy: { createdAt: "desc" },
        });

        if (!record) {
            const defaults = { ...DEFAULT_SCALE_RULES, manuallyClosedMassIds: [] };
            cachedRules = defaults;
            cachedRulesExpiresAt = now + RULES_CACHE_TTL_MS;
            return defaults;
        }

        const parsed = JSON.parse(record.text.slice(SCALE_RULES_PREFIX.length));
        const sanitized = sanitizeRules(parsed);
        cachedRules = sanitized;
        cachedRulesExpiresAt = now + RULES_CACHE_TTL_MS;
        return sanitized;
    } catch (err) {
        console.error("[ScaleRules] Erro ao carregar regras de escala:", err);
        return { ...DEFAULT_SCALE_RULES, manuallyClosedMassIds: [] };
    }
}

export async function saveScaleRulesConfig(partial: Partial<ScaleRulesConfig>): Promise<ScaleRulesConfig> {
    const current = await getScaleRulesConfig();
    const merged = sanitizeRules({
        ...current,
        ...partial,
        manuallyClosedMassIds:
            partial.manuallyClosedMassIds !== undefined
                ? partial.manuallyClosedMassIds
                : current.manuallyClosedMassIds,
    });

    const payload = SCALE_RULES_PREFIX + JSON.stringify(merged);
    const existing = await prisma.notice.findFirst({
        where: {
            active: false,
            text: { startsWith: SCALE_RULES_PREFIX },
        },
        orderBy: { createdAt: "desc" },
    });

    if (existing) {
        await prisma.notice.update({
            where: { id: existing.id },
            data: { text: payload, active: false },
        });
    } else {
        await prisma.notice.create({
            data: { text: payload, active: false },
        });
    }

    cachedRules = merged;
    cachedRulesExpiresAt = Date.now() + RULES_CACHE_TTL_MS;
    return merged;
}

/**
 * Converte uma data em "YYYY-MM-DD" no fuso America/Sao_Paulo
 */
export function toBrazilDateKey(dateInput: Date | string): string {
    const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
    return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/**
 * Calcula o Domingo de Páscoa de qualquer ano (algoritmo gregoriano de Meeus/Jones/Butcher)
 */
export function getEasterSundayYmd(year: number): string {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = Março, 4 = Abril
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getHolyWeekRange(year: number): { startYmd: string; endYmd: string } {
    const easterYmd = getEasterSundayYmd(year);
    const [y, m, d] = easterYmd.split("-").map(Number);
    const palmUtc = new Date(Date.UTC(y, m - 1, d - 7, 12, 0, 0));
    const startYmd = `${palmUtc.getUTCFullYear()}-${String(palmUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(palmUtc.getUTCDate()).padStart(2, "0")}`;
    return { startYmd, endYmd: easterYmd };
}

/**
 * Verifica se a data de uma missa pertence a um período especial isento de limite mensal/semanal:
 * - Semana Santa (Domingo de Ramos até Domingo de Páscoa)
 * - Novenário de Nossa Senhora da Natividade (30/08 até 08/09)
 */
export function checkMassLimitExemption(
    dateInput: Date | string,
    rules: Pick<ScaleRulesConfig, "exemptHolyWeek" | "exemptNovenario">
): { exempt: boolean; reason: string | null } {
    const ymd = toBrazilDateKey(dateInput); // "YYYY-MM-DD"
    const year = Number(ymd.slice(0, 4));
    const mmdd = ymd.slice(5); // "MM-DD"

    if (rules.exemptNovenario && mmdd >= "08-30" && mmdd <= "09-08") {
        return { exempt: true, reason: "Novenário da Padroeira (30/08 a 08/09)" };
    }

    if (rules.exemptHolyWeek && year >= 2020 && year <= 2100) {
        const { startYmd, endYmd } = getHolyWeekRange(year);
        if (ymd >= startYmd && ymd <= endYmd) {
            return { exempt: true, reason: "Semana Santa" };
        }
    }

    return { exempt: false, reason: null };
}

/**
 * Calcula a data/hora exata de liberação automática (ex: Segunda-feira anterior às 19:00 -03:00)
 * e a chave do ciclo semanal correspondente ("YYYY-MM-DD" do dia de abertura).
 * Ex: Com abertura na Segunda (1) às 19:00, todas as missas de Terça a Segunda seguinte abrem juntas na Segunda às 19:00.
 */
export function computeReleaseInfoForMass(
    massDateInput: Date | string,
    rules: Pick<ScaleRulesConfig, "releaseDayOfWeek" | "releaseTime">
): { releaseDate: Date; weekCycleKey: string } {
    const ymd = toBrazilDateKey(massDateInput);
    const [y, m, d] = ymd.split("-").map(Number);
    const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const dow = utcNoon.getUTCDay(); // 0..6

    const daysBack = ((dow - rules.releaseDayOfWeek + 7) % 7) || 7;
    const releaseUtcNoon = new Date(Date.UTC(y, m - 1, d - daysBack, 12, 0, 0));
    const rY = releaseUtcNoon.getUTCFullYear();
    const rM = String(releaseUtcNoon.getUTCMonth() + 1).padStart(2, "0");
    const rD = String(releaseUtcNoon.getUTCDate()).padStart(2, "0");
    const weekCycleKey = `${rY}-${rM}-${rD}`;

    const timePart = /^\d{2}:\d{2}$/.test(rules.releaseTime) ? rules.releaseTime : "19:00";
    const releaseDate = new Date(`${weekCycleKey}T${timePart}:00-03:00`);

    return { releaseDate, weekCycleKey };
}

/**
 * Define se um servo(a) entra no grupo de "Novos" (2º horário de abertura) ou "Veteranos" (1º horário):
 * - Sem data preenchida ou investido ANTES de veteranCutoffDate => Veterano (false)
 * - Com investitureDate >= veteranCutoffDate => Novo (true)
 */
export function isNewServoByInvestiture(
    investitureDate: string | null | undefined,
    rules: Pick<ScaleRulesConfig, "staggeredReleaseEnabled" | "veteranCutoffDate">
): boolean {
    if (!rules.staggeredReleaseEnabled) return false;
    if (!investitureDate || !/^\d{4}-\d{2}-\d{2}$/.test(investitureDate)) return false;
    const cutoff = /^\d{4}-\d{2}-\d{2}$/.test(rules.veteranCutoffDate || "")
        ? rules.veteranCutoffDate
        : DEFAULT_SCALE_RULES.veteranCutoffDate;
    return investitureDate >= cutoff;
}

/**
 * Retorna o limite máximo de veteranas permitido em uma escala antes da janela de repescagem (24h):
 * - Escalas/comunidades de até 2 vagas (São Francisco e Santa Terezinha): padrão 1 veterana
 * - Escalas de 3 ou mais vagas (Santuário): padrão 2 veteranas
 */
export function getEffectiveVeteranLimitForMass(
    maxServers: number,
    rules: Pick<ScaleRulesConfig, "maxVeteransPerMass" | "maxVeteransPerTwoServerMass">
): number {
    if (maxServers <= 2) {
        return rules.maxVeteransPerTwoServerMass >= 1 ? rules.maxVeteransPerTwoServerMass : 1;
    }
    return rules.maxVeteransPerMass >= 1 ? rules.maxVeteransPerMass : 2;
}

/**
 * Calcula o instante a partir do qual a cota de veteranas por escala deixa de valer no ciclo semanal
 * (padrão: Quarta-feira às 00:00 -03:00, isto é, 00h da virada de Terça para Quarta),
 * liberando as vagas restantes da semana para todos (novos e veteranas), mantendo os limites individuais.
 */
export function computeVeteranLimitUnlockDateForMass(
    massDateInput: Date | string,
    rules: Pick<
        ScaleRulesConfig,
        "releaseDayOfWeek" | "releaseTime" | "veteranLimitUnlockDayOfWeek" | "veteranLimitUnlockTime"
    >
): Date {
    const { weekCycleKey } = computeReleaseInfoForMass(massDateInput, rules);
    const [cY, cM, cD] = weekCycleKey.split("-").map(Number);
    const unlockDow =
        Number.isInteger(rules.veteranLimitUnlockDayOfWeek) &&
        rules.veteranLimitUnlockDayOfWeek >= 0 &&
        rules.veteranLimitUnlockDayOfWeek <= 6
            ? rules.veteranLimitUnlockDayOfWeek
            : DEFAULT_SCALE_RULES.veteranLimitUnlockDayOfWeek;
    const dayOffset = ((unlockDow - rules.releaseDayOfWeek) % 7 + 7) % 7;
    const unlockUtcNoon = new Date(Date.UTC(cY, cM - 1, cD + dayOffset, 12, 0, 0));
    const uY = unlockUtcNoon.getUTCFullYear();
    const uM = String(unlockUtcNoon.getUTCMonth() + 1).padStart(2, "0");
    const uD = String(unlockUtcNoon.getUTCDate()).padStart(2, "0");
    const unlockYmd = `${uY}-${uM}-${uD}`;
    const unlockTimePart = /^\d{2}:\d{2}$/.test(rules.veteranLimitUnlockTime || "")
        ? rules.veteranLimitUnlockTime
        : DEFAULT_SCALE_RULES.veteranLimitUnlockTime;
    return new Date(`${unlockYmd}T${unlockTimePart}:00-03:00`);
}

/**
 * Calcula as janelas de abertura semanal escalonada (Veteranos vs Novos) para uma missa.
 */
export function computeStaggeredReleaseInfoForMass(
    massDateInput: Date | string,
    rules: Pick<
        ScaleRulesConfig,
        | "releaseDayOfWeek"
        | "releaseTime"
        | "staggeredReleaseEnabled"
        | "veteranCutoffDate"
        | "newServoReleaseDayOfWeek"
        | "newServoReleaseTime"
    >,
    userInvestitureDate?: string | null,
    isAdmin?: boolean
): {
    weekCycleKey: string;
    veteranReleaseDate: Date;
    newServoReleaseDate: Date;
    userReleaseDate: Date;
    earliestReleaseDate: Date;
    latestReleaseDate: Date;
    isNewServo: boolean;
} {
    const { releaseDate: veteranReleaseDate, weekCycleKey } = computeReleaseInfoForMass(massDateInput, rules);

    if (!rules.staggeredReleaseEnabled) {
        return {
            weekCycleKey,
            veteranReleaseDate,
            newServoReleaseDate: veteranReleaseDate,
            userReleaseDate: veteranReleaseDate,
            earliestReleaseDate: veteranReleaseDate,
            latestReleaseDate: veteranReleaseDate,
            isNewServo: false,
        };
    }

    const [cY, cM, cD] = weekCycleKey.split("-").map(Number);
    const newDow =
        Number.isInteger(rules.newServoReleaseDayOfWeek) &&
        rules.newServoReleaseDayOfWeek >= 0 &&
        rules.newServoReleaseDayOfWeek <= 6
            ? rules.newServoReleaseDayOfWeek
            : rules.releaseDayOfWeek;
    const dayOffset = ((newDow - rules.releaseDayOfWeek) % 7 + 7) % 7;
    const newReleaseUtcNoon = new Date(Date.UTC(cY, cM - 1, cD + dayOffset, 12, 0, 0));
    const nY = newReleaseUtcNoon.getUTCFullYear();
    const nM = String(newReleaseUtcNoon.getUTCMonth() + 1).padStart(2, "0");
    const nD = String(newReleaseUtcNoon.getUTCDate()).padStart(2, "0");
    const newServoYmd = `${nY}-${nM}-${nD}`;
    const newTimePart = /^\d{2}:\d{2}$/.test(rules.newServoReleaseTime || "")
        ? rules.newServoReleaseTime
        : DEFAULT_SCALE_RULES.newServoReleaseTime;
    const newServoReleaseDate = new Date(`${newServoYmd}T${newTimePart}:00-03:00`);

    const earliestReleaseDate =
        veteranReleaseDate.getTime() <= newServoReleaseDate.getTime()
            ? veteranReleaseDate
            : newServoReleaseDate;
    const latestReleaseDate =
        veteranReleaseDate.getTime() >= newServoReleaseDate.getTime()
            ? veteranReleaseDate
            : newServoReleaseDate;

    const isNewServo = !isAdmin && isNewServoByInvestiture(userInvestitureDate, rules);
    const userReleaseDate = isAdmin
        ? earliestReleaseDate
        : isNewServo
          ? newServoReleaseDate
          : veteranReleaseDate;

    return {
        weekCycleKey,
        veteranReleaseDate,
        newServoReleaseDate,
        userReleaseDate,
        earliestReleaseDate,
        latestReleaseDate,
        isNewServo,
    };
}
