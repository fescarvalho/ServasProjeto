import { useState, useEffect, useCallback } from "react";
import { History, RefreshCw } from "lucide-react";
import { getLoginLogs, LoginLog } from "../services/api/admin.service";
import { formatServoName } from "../utils/format.utils";
import { theme } from "../theme/theme";

export function LoginLogs() {
    const [logs, setLogs] = useState<LoginLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchLogs = useCallback(async (isManual = false) => {
        try {
            if (isManual) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }
            setError(null);
            const data = await getLoginLogs();
            setLogs(data);
        } catch {
            setError("Erro ao carregar histórico de acessos.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchLogs(false);
    }, [fetchLogs]);

    const formatDate = (iso: string) =>
        new Date(iso).toLocaleDateString("pt-BR", {
            timeZone: "America/Sao_Paulo",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        });

    const formatTime = (iso: string) =>
        new Date(iso).toLocaleTimeString("pt-BR", {
            timeZone: "America/Sao_Paulo",
            hour: "2-digit",
            minute: "2-digit",
        });

    return (
        <div style={{ padding: "8px 0" }}>
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    marginBottom: "12px",
                    flexWrap: "wrap",
                }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        color: theme.colors.primary,
                        fontWeight: 800,
                        fontSize: "0.95rem",
                    }}
                >
                    <History size={18} />
                    <span>Últimos 100 acessos</span>
                </div>

                <button
                    type="button"
                    onClick={() => fetchLogs(true)}
                    disabled={loading || refreshing}
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        border: `1px solid ${theme.colors.border}`,
                        background: "#FAF8F5",
                        color: theme.colors.primary,
                        fontWeight: 700,
                        fontSize: "0.78rem",
                        cursor: loading || refreshing ? "not-allowed" : "pointer",
                    }}
                >
                    <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                    <span>{refreshing ? "Atualizando..." : "Atualizar"}</span>
                </button>
            </div>

            {loading && (
                <p style={{ color: theme.colors.textSecondary, fontSize: "0.9rem" }}>Carregando...</p>
            )}

            {error && (
                <p style={{ color: "#c62828", fontSize: "0.9rem" }}>{error}</p>
            )}

            {!loading && !error && logs.length === 0 && (
                <p style={{ color: theme.colors.textSecondary, fontSize: "0.9rem" }}>
                    Nenhum acesso registrado ainda.
                </p>
            )}

            {!loading && !error && logs.length > 0 && (
                <div
                    style={{
                        overflowX: "auto",
                        borderRadius: "10px",
                        border: `1px solid ${theme.colors.borderLight}`,
                        maxHeight: "420px",
                        overflowY: "auto",
                    }}
                >
                    <table
                        style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "0.86rem",
                        }}
                    >
                        <thead>
                            <tr
                                style={{
                                    background: "#F5EFE6",
                                    position: "sticky",
                                    top: 0,
                                    zIndex: 1,
                                }}
                            >
                                <th
                                    style={{
                                        padding: "10px 14px",
                                        textAlign: "left",
                                        color: theme.colors.primary,
                                        fontWeight: 800,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    Servo(a)
                                </th>
                                <th
                                    style={{
                                        padding: "10px 14px",
                                        textAlign: "center",
                                        color: theme.colors.primary,
                                        fontWeight: 800,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    Data
                                </th>
                                <th
                                    style={{
                                        padding: "10px 14px",
                                        textAlign: "center",
                                        color: theme.colors.primary,
                                        fontWeight: 800,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    Hora
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.map((log, i) => (
                                <tr
                                    key={log.id}
                                    style={{
                                        background: i % 2 === 0 ? "#FFFFFF" : "#FAF8F5",
                                        borderBottom: `1px solid ${theme.colors.borderLight}`,
                                    }}
                                >
                                    <td
                                        style={{
                                            padding: "9px 14px",
                                            fontWeight: 700,
                                            color: theme.colors.textMain,
                                        }}
                                    >
                                        {formatServoName(log.user.name, log.userId)}
                                    </td>
                                    <td
                                        style={{
                                            padding: "9px 14px",
                                            textAlign: "center",
                                            color: theme.colors.textSecondary,
                                        }}
                                    >
                                        {formatDate(log.timestamp)}
                                    </td>
                                    <td
                                        style={{
                                            padding: "9px 14px",
                                            textAlign: "center",
                                            color: theme.colors.textSecondary,
                                        }}
                                    >
                                        {formatTime(log.timestamp)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
