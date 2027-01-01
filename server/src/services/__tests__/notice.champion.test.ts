import {
    buildMonthlyChampionNoticeText,
    explainMonthlyTiebreaker,
} from "../notice.service";
import { MonthlyWinnerResolution, RankedMonthlyCandidate } from "../prize.service";

function makeCandidate(overrides: Partial<RankedMonthlyCandidate>): RankedMonthlyCandidate {
    return {
        userId: "u1",
        name: "Philippe Silva",
        score: 34,
        massScore: 20,
        quizPoints: 14,
        totalPresences: 13,
        substitutions: 0,
        specialPresences: 5,
        absences: 0,
        yearlyPresences: 40,
        lastWonSortKey: "",
        firstSignupMs: 1000,
        ...overrides,
    };
}

function makeResolution(
    winner: RankedMonthlyCandidate,
    ranking: RankedMonthlyCandidate[],
    extra?: Partial<MonthlyWinnerResolution>
): MonthlyWinnerResolution {
    return {
        ymKey: "2026-12",
        year: 2026,
        month: 11,
        winner,
        skippedPrevWinner: null,
        prevWinnerId: null,
        ranking,
        ...extra,
    };
}

describe("notice.service — Destaque do Mês e desempate", () => {
    describe("buildMonthlyChampionNoticeText", () => {
        it("detalha presenças no altar e pontos no quiz em linhas separadas quando há pontos de quiz", () => {
            const text = buildMonthlyChampionNoticeText({
                championName: "Philippe",
                monthName: "Dezembro",
                totalPresences: 13,
                massScore: 20,
                quizPoints: 14,
                totalScore: 34,
            });

            expect(text).toContain("🏆 Parabéns, Philippe!\nDestaque do mês de Dezembro");
            expect(text).toContain("⛪ Presenças no altar: 13 (20 pts)");
            expect(text).toContain("🎓 Pontos no quiz: 14 pts");
            expect(text).toContain("⭐ Total: 34 pontos");
            expect(text).not.toContain("Critério de desempate");
        });

        it("inclui bloco explicativo quando há critério de desempate", () => {
            const text = buildMonthlyChampionNoticeText({
                championName: "Philippe",
                monthName: "Dezembro",
                totalPresences: 13,
                massScore: 20,
                quizPoints: 14,
                totalScore: 34,
                tiebreakerNote: "⚖️ Critério de desempate:\nEmpate em 34 pts com André — mais presenças no altar (13 × 11).",
            });

            expect(text).toContain("⚖️ Critério de desempate:\nEmpate em 34 pts com André — mais presenças no altar (13 × 11).");
        });

        it("omite o bloco de quiz quando quizPoints é 0 e respeita singular", () => {
            const text = buildMonthlyChampionNoticeText({
                championName: "Maria",
                monthName: "Janeiro",
                totalPresences: 1,
                massScore: 1,
                quizPoints: 0,
                totalScore: 1,
            });

            expect(text).toContain("Destaque do mês de Janeiro");
            expect(text).toContain("⛪ Presenças no altar: 1");
            expect(text).toContain("⭐ Total: 1 ponto");
            expect(text).not.toContain("Pontos no quiz:");
        });
    });

    describe("explainMonthlyTiebreaker", () => {
        it("retorna null quando não houve empate na pontuação", () => {
            const winner = makeCandidate({ userId: "u1", name: "Philippe", score: 34 });
            const second = makeCandidate({ userId: "u2", name: "André", score: 30 });
            const note = explainMonthlyTiebreaker(makeResolution(winner, [winner, second]));
            expect(note).toBeNull();
        });

        it("explica desempate por número de presenças no altar", () => {
            const winner = makeCandidate({ userId: "u1", name: "Philippe", score: 34, totalPresences: 13 });
            const second = makeCandidate({ userId: "u2", name: "André", score: 34, totalPresences: 11 });
            const note = explainMonthlyTiebreaker(makeResolution(winner, [winner, second]));
            expect(note).toBe(
                "⚖️ Critério de desempate:\nEmpate em 34 pts com André — mais presenças no altar (13 × 11)."
            );
        });

        it("explica desempate por substituições, missas 2+ pts, menos faltas, histórico sem vencer e presenças no ano", () => {
            const base = makeCandidate({ userId: "u1", name: "Philippe", score: 34, totalPresences: 12 });

            const bySub = explainMonthlyTiebreaker(
                makeResolution(
                    { ...base, substitutions: 2 },
                    [{ ...base, substitutions: 2 }, makeCandidate({ userId: "u2", name: "Gabriel", score: 34, totalPresences: 12, substitutions: 1 })]
                )
            );
            expect(bySub).toContain("mais substituições ajudando colegas (2 × 1)");

            const bySpecial = explainMonthlyTiebreaker(
                makeResolution(
                    { ...base, specialPresences: 6 },
                    [{ ...base, specialPresences: 6 }, makeCandidate({ userId: "u2", name: "Gabriel", score: 34, totalPresences: 12, specialPresences: 4 })]
                )
            );
            expect(bySpecial).toContain("mais missas especiais de 2+ pts (6 × 4)");

            const byAbsences = explainMonthlyTiebreaker(
                makeResolution(
                    { ...base, absences: 0 },
                    [{ ...base, absences: 0 }, makeCandidate({ userId: "u2", name: "Gabriel", score: 34, totalPresences: 12, absences: 1 })]
                )
            );
            expect(byAbsences).toContain("menos faltas no mês (0 × 1)");

            const byNeverWon = explainMonthlyTiebreaker(
                makeResolution(
                    { ...base, lastWonSortKey: "" },
                    [{ ...base, lastWonSortKey: "" }, makeCandidate({ userId: "u2", name: "Gabriel", score: 34, totalPresences: 12, lastWonSortKey: "2026-10" })]
                )
            );
            expect(byNeverWon).toContain("ainda não havia sido Destaque do Mês anteriormente");

            const byYearly = explainMonthlyTiebreaker(
                makeResolution(
                    { ...base, yearlyPresences: 52 },
                    [{ ...base, yearlyPresences: 52 }, makeCandidate({ userId: "u2", name: "Gabriel", score: 34, totalPresences: 12, yearlyPresences: 40 })]
                )
            );
            expect(byYearly).toContain("mais presenças acumuladas no ano (52 × 40)");
        });

        it("explica desempate por rodízio mensal quando o empate foi com o vencedor do mês anterior", () => {
            const skipped = makeCandidate({ userId: "u0", name: "Maria Clara", score: 34 });
            const winner = makeCandidate({ userId: "u1", name: "Philippe", score: 34 });
            const note = explainMonthlyTiebreaker(
                makeResolution(winner, [skipped, winner], {
                    prevWinnerId: "u0",
                    skippedPrevWinner: skipped,
                }),
                { u0: "Maria Clara" }
            );
            expect(note).toContain("Empate em 34 pts com Maria Clara");
            expect(note).toContain("rodízio mensal");
        });
    });
});
