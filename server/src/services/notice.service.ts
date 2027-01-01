import { prisma } from "../config/database";
import { buildShortNamesData, getActiveShortNamesData } from "./user.service";
import { getBrazilCurrentYearMonth, getPreviousMonth, resolveMonthlyWinner } from "./prize.service";

function formatNameList(names: string[]): string {
    if (names.length === 0) return "";
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} e ${names[1]}`;
    return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

function computeAge(birthDate: Date, today: Date): number | null {
    const birthYear = birthDate.getUTCFullYear();
    const age = today.getFullYear() - birthYear;
    return age > 0 && age < 120 ? age : null;
}

const CHAMPION_NOTICE_MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48 horas
const MONTH_NAMES = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

function isMonthlyChampionNoticeText(text: string): boolean {
    return (
        text.includes("Destaque do mês") ||
        text.includes("Serva Campeã") ||
        text.includes("Campeão do mês")
    );
}

export function buildMonthlyChampionNoticeText(params: {
    championName: string;
    monthName: string;
    totalPresences: number;
    massScore: number;
    quizPoints: number;
    totalScore: number;
}): string {
    const { championName, monthName, totalPresences, massScore, quizPoints, totalScore } = params;
    const presencesLabel = `${totalPresences} ${totalPresences === 1 ? "presença" : "presenças"} no altar`;
    const totalLabel = `${totalScore} ${totalScore === 1 ? "ponto" : "pontos"}`;

    const breakdownLine =
        quizPoints > 0
            ? `⛪ ${presencesLabel} (${massScore} ${massScore === 1 ? "pt" : "pts"}) • 🎓 Quiz: ${quizPoints} ${quizPoints === 1 ? "pt" : "pts"} • Total: ${totalLabel}.`
            : `⛪ ${presencesLabel} • Total: ${totalLabel}.`;

    return [
        `🏆 Parabéns, ${championName}! Destaque do mês de ${monthName}!`,
        breakdownLine,
        `Obrigado pelo zelo e dedicação no serviço ao Altar. Que Deus abençoe! ✨`,
    ].join("\n");
}

/**
 * Get all active notices (auto-expiring monthly champion notices after 48h)
 */
export async function getActiveNotices() {
    const rawNotices = await prisma.notice.findMany({
        where: { active: true },
        orderBy: { createdAt: "desc" },
    });

    const nowMs = Date.now();
    const expiredChampionIds: string[] = [];
    const notices = rawNotices.filter((n) => {
        if (isMonthlyChampionNoticeText(n.text) && nowMs - n.createdAt.getTime() > CHAMPION_NOTICE_MAX_AGE_MS) {
            expiredChampionIds.push(n.id);
            return false;
        }
        return true;
    });

    if (expiredChampionIds.length > 0) {
        // Desativa no banco (mantendo o registro inativo para que o cron não recrie no mesmo mês)
        await prisma.notice
            .updateMany({
                where: { id: { in: expiredChampionIds } },
                data: { active: false },
            })
            .catch((err) => console.error("[NoticeService] Erro ao expirar aviso do campeão:", err));
    }

    const activeUsers = await prisma.user.findMany({
        where: { role: { notIn: ["INATIVO", "ENCERRADO", "ADMIN"] } },
        select: { id: true, name: true, email: true, birthDate: true },
    });

    const shortNames = buildShortNamesData(
        activeUsers.filter(
            (u) => !["teste@servas.com", "formacao@serva.com", "formacao2026@servos.com"].includes(u.email)
        )
    );

    // Atualiza automaticamente aviso ativo do Destaque do Mês no formato antigo para incluir o detalhamento de presenças e quiz
    const legacyChampionNotices = notices.filter(
        (n) => isMonthlyChampionNoticeText(n.text) && !n.text.includes("no altar")
    );
    if (legacyChampionNotices.length > 0) {
        try {
            const { year: curYear, month: curMonth } = getBrazilCurrentYearMonth();
            const prev = getPreviousMonth(curYear, curMonth);
            const previousMonthName = MONTH_NAMES[prev.month];
            const matching = legacyChampionNotices.filter((n) =>
                n.text.includes(`mês de ${previousMonthName}`)
            );
            if (matching.length > 0) {
                const resolution = await resolveMonthlyWinner(prev.year, prev.month);
                if (resolution.winner) {
                    const championName =
                        shortNames.byId[resolution.winner.userId] ||
                        resolution.winner.name.trim().split(/\s+/)[0];
                    const upgradedText = buildMonthlyChampionNoticeText({
                        championName,
                        monthName: previousMonthName,
                        totalPresences: resolution.winner.totalPresences,
                        massScore: resolution.winner.massScore,
                        quizPoints: resolution.winner.quizPoints,
                        totalScore: resolution.winner.score,
                    });
                    for (const notice of matching) {
                        notice.text = upgradedText;
                        await prisma.notice
                            .update({
                                where: { id: notice.id },
                                data: { text: upgradedText },
                            })
                            .catch((err) =>
                                console.error("[NoticeService] Erro ao atualizar texto do Destaque do Mês:", err)
                            );
                    }
                }
            }
        } catch (err) {
            console.error("[NoticeService] Erro ao detalhar aviso ativo do Destaque do Mês:", err);
        }
    }

    const todayBrazilStr = new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" });
    const today = new Date(todayBrazilStr);
    const currentMonth = today.getMonth() + 1;
    const currentDay = today.getDate();

    const birthdayUsers = activeUsers
        .filter((u) => {
            if (!u.birthDate) return false;
            return (
                u.birthDate.getUTCMonth() + 1 === currentMonth &&
                u.birthDate.getUTCDate() === currentDay
            );
        })
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));

    if (birthdayUsers.length > 0) {
        const birthdayPeople = birthdayUsers.map((u) => {
            const full = u.name.trim();
            const short = shortNames.byId[u.id] || full.split(/\s+/)[0];
            return {
                id: u.id,
                name: short,
                fullName: full,
                age: u.birthDate ? computeAge(u.birthDate, today) : null,
            };
        });
        const formattedNames = formatNameList(birthdayPeople.map((p) => p.name));
        const blessing =
            birthdayPeople.length > 1
                ? "Parabéns e que Deus abençoe muito as suas vidas e o serviço no Altar!"
                : "Parabéns e que Deus abençoe muito a sua vida e o seu serviço no Altar!";
        const birthdayNotice = {
            id: "birthday-notice-auto",
            text: `🎂 Hoje celebramos o aniversário de ${formattedNames}! ${blessing} 🎉`,
            active: true,
            isBirthday: true,
            birthdayPeople,
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        notices.unshift(birthdayNotice as any);
    }

    return notices;
}

/**
 * Create a new notice
 */
export async function createNotice(text: string) {
    return await prisma.notice.create({
        data: { text, active: true },
    });
}

/**
 * Delete a notice (soft-deactivates monthly champion notices so the cron won't re-post them)
 */
export async function deleteNotice(id: string) {
    const existing = await prisma.notice.findUnique({ where: { id } });
    if (existing && isMonthlyChampionNoticeText(existing.text)) {
        return await prisma.notice.update({
            where: { id },
            data: { active: false },
        });
    }
    return await prisma.notice.delete({ where: { id } });
}

/**
 * Automatically post a notice for the monthly champion
 */
export async function postMonthlyChampionNotice() {
    const { year: curYear, month: curMonth } = getBrazilCurrentYearMonth();
    const prev = getPreviousMonth(curYear, curMonth);

    const previousMonthName = MONTH_NAMES[prev.month];

    const recentCutoff = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const existingNotice = await prisma.notice.findFirst({
        where: {
            createdAt: { gte: recentCutoff },
            text: { contains: `mês de ${previousMonthName}` },
        },
    });

    if (existingNotice && isMonthlyChampionNoticeText(existingNotice.text)) {
        return { success: false, message: "Notice already exists for the previous month." };
    }

    const resolution = await resolveMonthlyWinner(prev.year, prev.month);
    if (!resolution.winner) {
        return { success: false, message: "No presences found for the previous month." };
    }

    const shortNames = await getActiveShortNamesData();
    const championName =
        shortNames.byId[resolution.winner.userId] ||
        resolution.winner.name.trim().split(/\s+/)[0];

    const text = buildMonthlyChampionNoticeText({
        championName,
        monthName: previousMonthName,
        totalPresences: resolution.winner.totalPresences,
        massScore: resolution.winner.massScore,
        quizPoints: resolution.winner.quizPoints,
        totalScore: resolution.winner.score,
    });

    await prisma.notice.create({
        data: { text, active: true }
    });

    return { success: true, message: `Champion notice created for ${previousMonthName}: ${championName}` };
}
