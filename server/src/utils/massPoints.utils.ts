/**
 * Regras oficiais de pontuação de missas (fuso America/Sao_Paulo):
 *
 * Até 31/12/2026 (regra histórica preservada):
 * - Domingo: 1 ponto
 * - Demais dias (segunda a sábado): 2 pontos
 *
 * A partir de 01/01/2027:
 * - Santuário, São Francisco (Balneário) e Santa Terezinha (Popular Nova):
 *   1 ponto aos domingos; 2 pontos nos demais dias da semana.
 * - Água Santa (Coqueiros), Querendo, Ourânia, Tubiacanga (São Benedito) e Cantinho:
 *   2 pontos (semana ou fins de semana).
 * - Demais comunidades rurais (Bananeiras, Santa Luzia / Belo Morro, Barro Branco,
 *   São Lourenço I e II, Cruzeiro e demais capelas rurais):
 *   3 pontos (semana ou fins de semana).
 */

const NEW_RULES_START_YEAR = 2027;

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

export function getDefaultMassPoints(dateInput: Date | string, local?: string | null): number {
    if (!dateInput) return 1;
    const normalizedDate =
        typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
            ? `${dateInput}T12:00:00`
            : dateInput;
    const d = new Date(normalizedDate);
    if (isNaN(d.getTime())) return 1;

    const brDate = new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const brYear = brDate.getFullYear();
    const brDay = brDate.getDay();

    // Preserva pontuação histórica anterior a janeiro de 2027
    if (brYear < NEW_RULES_START_YEAR) {
        return brDay === 0 ? 1 : 2;
    }

    const normLocal = normalizeLocalForPoints(local);

    // Local não informado assume Santuário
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

export function getMassPointsForDate(
    dateInput: Date | string,
    manualPoints?: number | null,
    local?: string | null
): number {
    if (manualPoints !== undefined && manualPoints !== null) {
        return manualPoints;
    }
    return getDefaultMassPoints(dateInput, local);
}
