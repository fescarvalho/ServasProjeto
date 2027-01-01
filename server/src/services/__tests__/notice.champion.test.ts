import { buildMonthlyChampionNoticeText } from "../notice.service";

describe("notice.service — buildMonthlyChampionNoticeText", () => {
    it("detalha presenças no altar e pontos no quiz quando há pontos de quiz", () => {
        const text = buildMonthlyChampionNoticeText({
            championName: "Philippe",
            monthName: "Dezembro",
            totalPresences: 13,
            massScore: 20,
            quizPoints: 14,
            totalScore: 34,
        });

        expect(text).toContain("Destaque do mês de Dezembro");
        expect(text).toContain("Parabéns, Philippe!");
        expect(text).toContain("13 presenças no altar (20 pts)");
        expect(text).toContain("Quiz: 14 pts");
        expect(text).toContain("Total: 34 pontos");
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
        expect(text).toContain("1 presença no altar");
        expect(text).toContain("Total: 1 ponto");
        expect(text).not.toContain("Quiz:");
    });
});
