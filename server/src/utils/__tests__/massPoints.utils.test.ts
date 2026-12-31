import { getDefaultMassPoints, getMassPointsForDate } from "../massPoints.utils";

describe("massPoints.utils", () => {
    // 2027-01-03 é Domingo; 2027-01-04 é Segunda; 2027-01-02 é Sábado
    const sunday2027 = "2027-01-03T12:00:00.000Z";
    const monday2027 = "2027-01-04T22:00:00.000Z";
    const saturday2027 = "2027-01-02T22:00:00.000Z";
    // 2026-12-27 é Domingo; 2026-12-29 é Terça
    const sunday2026 = "2026-12-27T12:00:00.000Z";
    const tuesday2026 = "2026-12-29T22:00:00.000Z";

    it("preserves historical pre-2027 scoring (Sunday=1, Weekday=2 regardless of local)", () => {
        expect(getDefaultMassPoints(sunday2026, "AGUA SANTA")).toBe(1);
        expect(getDefaultMassPoints(sunday2026, "BANANEIRAS")).toBe(1);
        expect(getDefaultMassPoints(sunday2026, "SANTUARIO")).toBe(1);
        expect(getDefaultMassPoints(tuesday2026, "SANTUARIO")).toBe(2);
    });

    it("gives 1 point on Sundays and 2 points on weekdays for Santuario, Sao Francisco, and Santa Terezinha in 2027+", () => {
        expect(getDefaultMassPoints(sunday2027, "SANTUARIO")).toBe(1);
        expect(getDefaultMassPoints(sunday2027, "Matriz")).toBe(1);
        expect(getDefaultMassPoints(sunday2027, null)).toBe(1);
        expect(getDefaultMassPoints(sunday2027, "SAO FRANCISCO")).toBe(1);
        expect(getDefaultMassPoints(sunday2027, "Balneário")).toBe(1);
        expect(getDefaultMassPoints(sunday2027, "SANTA TEREZINHA")).toBe(1);
        expect(getDefaultMassPoints(sunday2027, "Popular Nova")).toBe(1);

        expect(getDefaultMassPoints(monday2027, "SANTUARIO")).toBe(2);
        expect(getDefaultMassPoints(saturday2027, "SANTUARIO")).toBe(2);
        expect(getDefaultMassPoints(monday2027, "SAO FRANCISCO")).toBe(2);
        expect(getDefaultMassPoints(monday2027, "SANTA TEREZINHA")).toBe(2);
    });

    it("gives 2 points (week or weekend) for Agua Santa (Coqueiros), Querendo, Ourania, Tubiacanga (Sao Benedito), and Cantinho", () => {
        const twoPointLocals = [
            "AGUA SANTA",
            "Água Santa (Coqueiros)",
            "Coqueiros",
            "QUERENDO",
            "Ourânia",
            "TUBIACANGA",
            "Tubiacanga (São Benedito)",
            "São Benedito",
            "CANTINHO",
        ];

        for (const local of twoPointLocals) {
            expect(getDefaultMassPoints(sunday2027, local)).toBe(2);
            expect(getDefaultMassPoints(saturday2027, local)).toBe(2);
            expect(getDefaultMassPoints(monday2027, local)).toBe(2);
        }
    });

    it("gives 3 points for rural communities (Bananeiras, Santa Luzia/Belo Morro, Barro Branco, Sao Lourenco I & II, Cruzeiro, and others)", () => {
        const ruralLocals = [
            "BANANEIRAS",
            "Santa Luzia",
            "Santa Luzia (Belo Morro)",
            "Belo Morro",
            "BARRO BRANCO",
            "São Lourenço I",
            "São Lourenço II",
            "CRUZEIRO",
            "Capela São José",
        ];

        for (const local of ruralLocals) {
            expect(getDefaultMassPoints(sunday2027, local)).toBe(3);
            expect(getDefaultMassPoints(saturday2027, local)).toBe(3);
            expect(getDefaultMassPoints(monday2027, local)).toBe(3);
        }
    });

    it("respects manual points override when explicitly set", () => {
        expect(getMassPointsForDate(sunday2027, 4, "SANTUARIO")).toBe(4);
        expect(getMassPointsForDate(sunday2027, null, "BANANEIRAS")).toBe(3);
        expect(getMassPointsForDate(sunday2027, undefined, "AGUA SANTA")).toBe(2);
    });
});
