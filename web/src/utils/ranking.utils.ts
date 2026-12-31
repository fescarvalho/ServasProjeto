import { Mass } from "../types/types";
import { MonthlyQuizBonusItem, MonthlyQuizPointsEntry } from "../services/quizService";

// --- LÓGICA DE PONTUAÇÃO ---
// Até 31/12/2026: Domingo = 1 pt; demais dias = 2 pts.
// A partir de 01/01/2027:
// - Santuário, São Francisco (Balneário) e Santa Terezinha (Popular Nova): 1 pt aos domingos; 2 pts nos demais dias.
// - Água Santa (Coqueiros), Querendo, Ourânia, Tubiacanga (São Benedito) e Cantinho: 2 pts (semana ou fins de semana).
// - Demais comunidades rurais (Bananeiras, Santa Luzia / Belo Morro, Barro Branco, São Lourenço I e II, Cruzeiro etc.): 3 pts.
const NEW_POINTS_RULES_START_YEAR = 2027;

function normalizeLocalForPoints(local?: string | null): string {
    if (!local) return "";
    return local
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ");
}

function isFixedTwoPointsLocal(normLocal: string): boolean {
    return (
        normLocal.includes("AGUA SANTA") ||
        normLocal.includes("COQUEIROS") ||
        normLocal.includes("QUERENDO") ||
        normLocal.includes("OURANIA") ||
        normLocal.includes("TUBIACANGA") ||
        normLocal.includes("SAO BENEDITO") ||
        normLocal.includes("CANTINHO")
    );
}

function isUrbanOneOrTwoPointsLocal(normLocal: string): boolean {
    return (
        normLocal.includes("SANTUARIO") ||
        normLocal === "MATRIZ" ||
        normLocal.includes("IGREJA MATRIZ") ||
        normLocal.includes("SAO FRANCISCO") ||
        normLocal.includes("BALNEARIO") ||
        normLocal.includes("SANTA TEREZINHA") ||
        normLocal.includes("SANTA TERESINHA") ||
        normLocal.includes("POPULAR NOVA")
    );
}

export function getMassPoints(dateString: string, local?: string | null): number {
    if (!dateString) return 1;
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateString) ? `${dateString}T12:00:00` : dateString;
    const d = new Date(normalized);
    if (isNaN(d.getTime())) return 1;

    const brDate = new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const brYear = brDate.getFullYear();
    const brDay = brDate.getDay();

    if (brYear < NEW_POINTS_RULES_START_YEAR) {
        return brDay === 0 ? 1 : 2;
    }

    const normLocal = normalizeLocalForPoints(local);
    if (!normLocal) {
        return brDay === 0 ? 1 : 2;
    }

    if (isFixedTwoPointsLocal(normLocal)) {
        return 2;
    }

    if (isUrbanOneOrTwoPointsLocal(normLocal)) {
        return brDay === 0 ? 1 : 2;
    }

    // Demais comunidades rurais (Bananeiras, Santa Luzia / Belo Morro, Barro Branco, São Lourenço I e II, Cruzeiro, etc.)
    return 3;
}

export interface ServaRanking {
    id: string;
    name: string;
    score: number;
    massScore?: number;
    countSpecial: number; // Semana, comunidades 2pts ou rurais/Semana Santa 3pts
    countNormal: number; // Outras (1pt)
    substitutions?: number;
    yearlyPresences?: number;
    absences?: number;
    quizPoints?: number;
    quizBonuses?: MonthlyQuizBonusItem[];
}

export function calculateRanking(
    masses: Mass[],
    month: number,
    year: number,
    quizPointsList?: MonthlyQuizPointsEntry[]
): ServaRanking[] {
    const stats: Record<string, ServaRanking> = {};
    const yearlyMap: Record<string, number> = {};
    const now = new Date();

    masses.forEach((mass) => {
        if (mass.name?.includes("Ajuste de Pontos")) return;
        const d = new Date(mass.date);
        const brDate = new Date(
            d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }),
        );
        const mYear = brDate.getFullYear();
        const mMonth = brDate.getMonth();
        if (mYear !== year || mMonth > month) return;

        const isTargetMonth = mMonth === month;
        const isPast = d < now;
        const points =
            mass.points !== undefined && mass.points !== null
                ? mass.points
                : getMassPoints(mass.date, mass.local);

        mass.signups.forEach((signup) => {
            if ((signup as any).status === "RESERVA") return;

            if (signup.present) {
                yearlyMap[signup.userId] = (yearlyMap[signup.userId] || 0) + 1;
            }

            if (!isTargetMonth) return;

            if (signup.present) {
                if (!stats[signup.userId]) {
                    stats[signup.userId] = {
                        id: signup.userId,
                        name: signup.user.name,
                        score: 0,
                        massScore: 0,
                        countSpecial: 0,
                        countNormal: 0,
                        substitutions: 0,
                        yearlyPresences: 0,
                        absences: 0,
                        quizPoints: 0,
                    };
                }

                stats[signup.userId].score += points;
                stats[signup.userId].massScore = (stats[signup.userId].massScore || 0) + points;

                if (signup.isSubstitution) {
                    stats[signup.userId].substitutions = (stats[signup.userId].substitutions || 0) + 1;
                }

                if (points >= 2) {
                    stats[signup.userId].countSpecial += 1;
                } else {
                    stats[signup.userId].countNormal += 1;
                }
            } else if (isPast) {
                if (!stats[signup.userId]) {
                    stats[signup.userId] = {
                        id: signup.userId,
                        name: signup.user.name,
                        score: 0,
                        countSpecial: 0,
                        countNormal: 0,
                        substitutions: 0,
                        yearlyPresences: 0,
                        absences: 0,
                    };
                }
                stats[signup.userId].absences = (stats[signup.userId].absences || 0) + 1;
            }
        });
    });

    // Soma pontos de quizzes de reciclagem acertados no mês
    if (Array.isArray(quizPointsList)) {
        quizPointsList.forEach((entry) => {
            if (!entry || entry.totalPoints <= 0) return;
            if (!stats[entry.userId]) {
                stats[entry.userId] = {
                    id: entry.userId,
                    name: entry.userName,
                    score: 0,
                    massScore: 0,
                    countSpecial: 0,
                    countNormal: 0,
                    substitutions: 0,
                    yearlyPresences: 0,
                    absences: 0,
                    quizPoints: 0,
                    quizBonuses: [],
                };
            }
            stats[entry.userId].score += entry.totalPoints;
            stats[entry.userId].quizPoints = (stats[entry.userId].quizPoints || 0) + entry.totalPoints;
            stats[entry.userId].quizBonuses = entry.items || [];
        });
    }

    Object.values(stats).forEach((s) => {
        s.yearlyPresences = yearlyMap[s.id] || s.countSpecial + s.countNormal;
    });

    return Object.values(stats)
        .filter((s) => s.score > 0)
        .sort((a, b) => {
            // 1º Critério: Pontuação Total no mês
            if (b.score !== a.score) return b.score - a.score;

            // 2º Critério: Mais Escalas Totais (Presenças) no mês
            const totalA = a.countSpecial + a.countNormal;
            const totalB = b.countSpecial + b.countNormal;
            if (totalB !== totalA) return totalB - totalA;

            // 3º Critério: Mais Substituições feitas no mês (ajuda aos colegas)
            const subA = a.substitutions || 0;
            const subB = b.substitutions || 0;
            if (subB !== subA) return subB - subA;

            // 4º Critério: Mais Escalas de 2+ pontos
            if (b.countSpecial !== a.countSpecial) return b.countSpecial - a.countSpecial;

            // 5º Critério: Menos Faltas no mês
            const absA = a.absences || 0;
            const absB = b.absences || 0;
            if (absA !== absB) return absA - absB;

            // 6º Critério: Maior constância (presenças acumuladas no ano)
            const yrA = a.yearlyPresences || 0;
            const yrB = b.yearlyPresences || 0;
            if (yrB !== yrA) return yrB - yrA;

            // 7º Critério: Ordem Alfabética
            return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
        });
}
