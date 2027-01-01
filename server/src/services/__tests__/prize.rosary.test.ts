jest.mock("../../config/database", () => ({
    prisma: {
        notice: {
            findFirst: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
        },
        user: {
            findUnique: jest.fn(),
        },
    },
}));

import { prisma } from "../../config/database";
import { createDirectRosaryClaim, isRosaryPrize, savePrizeRosaryOrder } from "../prize.service";

const mockFindFirst = prisma.notice.findFirst as jest.Mock;
const mockUpdate = prisma.notice.update as jest.Mock;
const mockUserFindUnique = prisma.user.findUnique as jest.Mock;

describe("prize.service — formulário de personalização do Terço", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe("isRosaryPrize", () => {
        it("identifica prêmios de Terço com ou sem acento e emoji", () => {
            expect(isRosaryPrize("📿 Terço")).toBe(true);
            expect(isRosaryPrize("Terco personalizado")).toBe(true);
            expect(isRosaryPrize("TERÇO DE SÃO BENTO")).toBe(true);
            expect(isRosaryPrize("🍫 Chocolates")).toBe(false);
            expect(isRosaryPrize("☕ Caneca")).toBe(false);
            expect(isRosaryPrize("")).toBe(false);
            expect(isRosaryPrize(null)).toBe(false);
        });
    });

    describe("savePrizeRosaryOrder", () => {
        const baseClaim = {
            ymKey: "2026-12",
            year: 2026,
            month: 11,
            winnerId: "user-1",
            winnerName: "Philippe",
            score: 18,
            totalPresences: 9,
            specialPresences: 4,
            balloonIndex: 3,
            prizeWon: "📿 Terço",
            allBalloons: ["📿 Terço"],
            claimedAt: "2027-01-01T12:00:00.000Z",
            delivered: false,
            deliveredAt: null,
        };

        const mockPrizeRecord = (claimOverride: Record<string, unknown> = {}) => {
            const state = {
                prizes: Array(10).fill("📿 Terço"),
                claims: {
                    "2026-12": { ...baseClaim, ...claimOverride },
                },
            };
            mockFindFirst.mockResolvedValue({
                id: "notice-1",
                active: false,
                text: `__SYS_PRIZE_STATE__:${JSON.stringify(state)}`,
            });
            mockUpdate.mockResolvedValue({});
        };

        it("salva todas as preferências válidas do vencedor do Terço", async () => {
            mockPrizeRecord();

            const updated = await savePrizeRosaryOrder("user-1", "2026-12", {
                colors: "Preto, Azul-marinho",
                centerpiece: "São Tarcísio",
                crossModel: "Cruz de São Bento",
                includeName: true,
                nameOnBeads: "Philippe",
                beadsMaterial: "Madeira, No cordão",
                metalFinish: "Ouro velho / Bronze",
                notes: "Contas foscas se possível",
            });

            expect(updated.rosaryOrder).toBeDefined();
            expect(updated.rosaryOrder?.colors).toBe("Preto, Azul-marinho");
            expect(updated.rosaryOrder?.centerpiece).toBe("São Tarcísio");
            expect(updated.rosaryOrder?.crossModel).toBe("Cruz de São Bento");
            expect(updated.rosaryOrder?.includeName).toBe(true);
            expect(updated.rosaryOrder?.nameOnBeads).toBe("Philippe");
            expect(updated.rosaryOrder?.beadsMaterial).toBe("Madeira, No cordão");
            expect(updated.rosaryOrder?.metalFinish).toBe("Ouro velho / Bronze");
            expect(updated.rosaryOrder?.notes).toBe("Contas foscas se possível");
            expect(mockUpdate).toHaveBeenCalledTimes(1);
        });

        it("limpa nameOnBeads quando includeName é false", async () => {
            mockPrizeRecord();

            const updated = await savePrizeRosaryOrder("user-1", "2026-12", {
                colors: "Marrom",
                centerpiece: "Santa Terezinha",
                crossModel: "Tradicional",
                includeName: false,
                nameOnBeads: "Ignorar",
                beadsMaterial: "Madeira no cordão",
                metalFinish: "Dourado",
            });

            expect(updated.rosaryOrder?.includeName).toBe(false);
            expect(updated.rosaryOrder?.nameOnBeads).toBeNull();
        });

        it("bloqueia outro usuário que não é o vencedor", async () => {
            mockPrizeRecord();
            await expect(
                savePrizeRosaryOrder("outro-user", "2026-12", {
                    colors: "Preto",
                    centerpiece: "São Bento",
                    crossModel: "Tradicional",
                    includeName: false,
                    beadsMaterial: "Madeira",
                    metalFinish: "Prateado",
                })
            ).rejects.toThrow("Apenas o(a) vencedor(a)");
        });

        it("bloqueia se o prêmio não for Terço ou já tiver sido entregue", async () => {
            mockPrizeRecord({ prizeWon: "🍫 Chocolates" });
            await expect(
                savePrizeRosaryOrder("user-1", "2026-12", {
                    colors: "Preto",
                    centerpiece: "São Bento",
                    crossModel: "Tradicional",
                    includeName: false,
                    beadsMaterial: "Madeira",
                    metalFinish: "Prateado",
                })
            ).rejects.toThrow("exclusivo para quem ganhou o prêmio Terço");

            mockPrizeRecord({ delivered: true });
            await expect(
                savePrizeRosaryOrder("user-1", "2026-12", {
                    colors: "Preto",
                    centerpiece: "São Bento",
                    crossModel: "Tradicional",
                    includeName: false,
                    beadsMaterial: "Madeira",
                    metalFinish: "Prateado",
                })
            ).rejects.toThrow("já foi entregue");
        });

        it("exige nome quando includeName é true", async () => {
            mockPrizeRecord();
            await expect(
                savePrizeRosaryOrder("user-1", "2026-12", {
                    colors: "Preto",
                    centerpiece: "São Bento",
                    crossModel: "Tradicional",
                    includeName: true,
                    nameOnBeads: "   ",
                    beadsMaterial: "Madeira",
                    metalFinish: "Dourado",
                })
            ).rejects.toThrow("Informe qual nome");
        });
    });

    describe("createDirectRosaryClaim", () => {
        it("cria um envio direto do formulário do Terço para o servo escolhido", async () => {
            mockUserFindUnique.mockResolvedValue({
                id: "user-philippe",
                name: "Philippe",
                role: "USER",
            });
            mockFindFirst.mockResolvedValue({
                id: "notice-1",
                active: false,
                text: `__SYS_PRIZE_STATE__:${JSON.stringify({ prizes: Array(10).fill("📿 Terço"), claims: {} })}`,
            });
            mockUpdate.mockResolvedValue({});

            const claim = await createDirectRosaryClaim({
                userId: "user-philippe",
                year: 2026,
                month: 11,
            });

            expect(claim.winnerId).toBe("user-philippe");
            expect(claim.winnerName).toBe("Philippe");
            expect(claim.prizeWon).toBe("📿 Terço");
            expect(claim.balloonIndex).toBe(-1);
            expect(claim.delivered).toBe(false);
            expect(claim.customLabel).toBe("Dezembro/2026");
            expect(mockUpdate).toHaveBeenCalledTimes(1);
        });

        it("evita duplicar se já houver um Terço não entregue para o mesmo servo e mês", async () => {
            mockUserFindUnique.mockResolvedValue({
                id: "user-philippe",
                name: "Philippe",
                role: "USER",
            });
            const existing = {
                ymKey: "2026-12",
                year: 2026,
                month: 11,
                winnerId: "user-philippe",
                winnerName: "Philippe",
                score: 20,
                totalPresences: 10,
                specialPresences: 4,
                balloonIndex: 2,
                prizeWon: "📿 Terço",
                allBalloons: ["📿 Terço"],
                claimedAt: "2027-01-01T10:00:00.000Z",
                delivered: false,
            };
            mockFindFirst.mockResolvedValue({
                id: "notice-1",
                active: false,
                text: `__SYS_PRIZE_STATE__:${JSON.stringify({
                    prizes: Array(10).fill("📿 Terço"),
                    claims: { "2026-12": existing },
                })}`,
            });

            const returned = await createDirectRosaryClaim({
                userId: "user-philippe",
                year: 2026,
                month: 11,
            });

            expect(returned.ymKey).toBe("2026-12");
            expect(mockUpdate).not.toHaveBeenCalled();
        });
    });
});
