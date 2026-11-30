export const APP_CONFIG = {
    DEFAULT_MAX_SERVERS: 4,
    WEEKDAY_MAX_SERVERS: 4,
    SUNDAY_MAX_SERVERS: 5,
    COMMUNITY_MAX_SERVERS: 2,
    STORAGE_KEY: "servas_user",
    AUTO_SCROLL_DELAY: 300,
    TIMEZONE: "America/Sao_Paulo",
} as const;

export function isTwoServerCommunityLocal(local?: string | null): boolean {
    if (!local) return false;
    const norm = local
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    return (
        norm.includes("SAO FRANCISCO") ||
        norm.includes("SANTA TEREZINHA") ||
        norm.includes("SANTA TERESINHA")
    );
}

/**
 * Retorna o limite padrão de vagas por missa conforme o local e o dia da semana:
 * - Comunidades São Francisco e Santa Terezinha: 2 vagas
 * - Domingo (0) nos demais locais: 5 vagas
 * - Dias de semana / Sábado (1..6) nos demais locais: 4 vagas
 */
export function getDefaultMaxServersForDate(dateStr?: string | null, local?: string | null): number {
    if (isTwoServerCommunityLocal(local)) {
        return APP_CONFIG.COMMUNITY_MAX_SERVERS;
    }
    if (!dateStr) return APP_CONFIG.WEEKDAY_MAX_SERVERS;
    const normalized = dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`;
    const d = new Date(normalized);
    if (isNaN(d.getTime())) return APP_CONFIG.WEEKDAY_MAX_SERVERS;
    const brDay = new Date(d.toLocaleString("en-US", { timeZone: APP_CONFIG.TIMEZONE })).getDay();
    return brDay === 0 ? APP_CONFIG.SUNDAY_MAX_SERVERS : APP_CONFIG.WEEKDAY_MAX_SERVERS;
}

export const API_CONFIG = {
    BASE_URL: (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
        ? "http://localhost:3001"
        : (import.meta.env.VITE_API_URL || "http://localhost:3001"),
} as const;
