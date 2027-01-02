import { useMemo, useState } from "react";
import { Camera, Check, CheckCircle2, Clock, Copy, RotateCcw, X, XCircle } from "lucide-react";
import { theme } from "../theme/theme";
import { clearUserImageConsent, ServaData } from "../services/api/user.service";

interface ImageConsentReportModalProps {
    servas: ServaData[];
    onClose: () => void;
    onRefresh: () => Promise<void> | void;
}

const EXCLUDED_EMAILS = new Set([
    "teste@servas.com",
    "formacao@serva.com",
    "formacao2026@servos.com",
]);

type ConsentFilter = "ALL" | "AUTHORIZED" | "DENIED" | "PENDING";

export function ImageConsentReportModal({
    servas,
    onClose,
    onRefresh,
}: ImageConsentReportModalProps) {
    const [filter, setFilter] = useState<ConsentFilter>("ALL");
    const [resettingId, setResettingId] = useState<string | null>(null);
    const [copiedKind, setCopiedKind] = useState<"pending" | "denied" | null>(null);

    const eligibleServas = useMemo(() => {
        return servas
            .filter(
                (s) =>
                    s.role !== "ADMIN" &&
                    s.role !== "INATIVO" &&
                    s.role !== "ENCERRADO" &&
                    !EXCLUDED_EMAILS.has((s.email || "").trim().toLowerCase())
            )
            .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
    }, [servas]);

    const authorizedList = useMemo(
        () => eligibleServas.filter((s) => s.imageConsent?.authorized === true),
        [eligibleServas]
    );
    const deniedList = useMemo(
        () => eligibleServas.filter((s) => s.imageConsent?.authorized === false),
        [eligibleServas]
    );
    const pendingList = useMemo(
        () => eligibleServas.filter((s) => !s.imageConsent),
        [eligibleServas]
    );

    const visibleList = useMemo(() => {
        if (filter === "AUTHORIZED") return authorizedList;
        if (filter === "DENIED") return deniedList;
        if (filter === "PENDING") return pendingList;
        return eligibleServas;
    }, [filter, eligibleServas, authorizedList, deniedList, pendingList]);

    const handleCopyList = async (kind: "pending" | "denied") => {
        const list = kind === "pending" ? pendingList : deniedList;
        if (list.length === 0) return;

        const header =
            kind === "pending"
                ? `📸 *Autorização de Uso de Imagem — Pendentes (${list.length})*`
                : `🚫 *Uso de Imagem NÃO Autorizado (${list.length})*`;
        const lines = list.map((s) => {
            if (kind === "denied" && s.imageConsent) {
                return `• ${s.name} (Resp.: ${s.imageConsent.guardianName})`;
            }
            return `• ${s.name}`;
        });
        const text = `${header}\n${lines.join("\n")}`;

        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                const ta = document.createElement("textarea");
                ta.value = text;
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
            }
            setCopiedKind(kind);
            setTimeout(() => setCopiedKind((prev) => (prev === kind ? null : prev)), 2500);
        } catch {
            alert("Não foi possível copiar a lista.");
        }
    };

    const handleReset = async (serva: ServaData) => {
        if (
            !window.confirm(
                `Deseja resetar a resposta de uso de imagem de ${serva.name}? O aviso voltará a aparecer quando abrir o aplicativo.`
            )
        ) {
            return;
        }
        try {
            setResettingId(serva.id);
            await clearUserImageConsent(serva.id);
            await onRefresh();
        } catch {
            alert("Erro ao resetar autorização de uso de imagem.");
        } finally {
            setResettingId(null);
        }
    };

    return (
        <div
            onClick={onClose}
            style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0, 0, 0, 0.65)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                zIndex: 10030,
                padding: "14px",
                backdropFilter: "blur(3px)",
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    background: theme.colors.background,
                    width: "100%",
                    maxWidth: "560px",
                    maxHeight: "88vh",
                    borderRadius: "18px",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    border: `1px solid ${theme.colors.border}`,
                    boxShadow: "0 24px 60px rgba(0, 0, 0, 0.4)",
                }}
            >
                {/* HEADER */}
                <div
                    style={{
                        background: theme.colors.primaryGradient,
                        color: "#FDFBF7",
                        padding: "15px 18px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div
                            style={{
                                background: "rgba(255,255,255,0.16)",
                                padding: "8px",
                                borderRadius: "10px",
                                display: "flex",
                            }}
                        >
                            <Camera size={20} color="#E6C786" />
                        </div>
                        <div>
                            <div style={{ fontWeight: 800, fontSize: "1rem", color: "#FDFBF7" }}>
                                Autorizações de Uso de Imagem
                            </div>
                            <div style={{ fontSize: "0.73rem", color: "rgba(253,251,247,0.85)" }}>
                                Instagram oficial e aplicativo • {eligibleServas.length} membros ativos/formação
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            background: "rgba(255,255,255,0.2)",
                            border: "none",
                            borderRadius: "50%",
                            width: 30,
                            height: 30,
                            color: "#FDFBF7",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* BODY */}
                <div style={{ padding: "14px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px" }}>
                    {/* 3 CONTADORES */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
                        <div
                            style={{
                                background: theme.colors.successLight,
                                border: `1px solid ${theme.colors.successBorder}`,
                                borderRadius: "12px",
                                padding: "10px 6px",
                                textAlign: "center",
                            }}
                        >
                            <div style={{ fontSize: "1.15rem", fontWeight: 900, color: theme.colors.successDark }}>
                                {authorizedList.length}
                            </div>
                            <div style={{ fontSize: "0.68rem", fontWeight: 800, color: theme.colors.successDark }}>
                                ✅ Autorizados
                            </div>
                        </div>
                        <div
                            style={{
                                background: theme.colors.dangerLight,
                                border: `1px solid ${theme.colors.danger}`,
                                borderRadius: "12px",
                                padding: "10px 6px",
                                textAlign: "center",
                            }}
                        >
                            <div style={{ fontSize: "1.15rem", fontWeight: 900, color: theme.colors.dangerDark }}>
                                {deniedList.length}
                            </div>
                            <div style={{ fontSize: "0.68rem", fontWeight: 800, color: theme.colors.dangerDark }}>
                                ❌ Não autorizados
                            </div>
                        </div>
                        <div
                            style={{
                                background: theme.colors.warningLight,
                                border: `1px solid ${theme.colors.warningBorder}`,
                                borderRadius: "12px",
                                padding: "10px 6px",
                                textAlign: "center",
                            }}
                        >
                            <div style={{ fontSize: "1.15rem", fontWeight: 900, color: theme.colors.warningDark }}>
                                {pendingList.length}
                            </div>
                            <div style={{ fontSize: "0.68rem", fontWeight: 800, color: theme.colors.warningDark }}>
                                ⏳ Pendentes
                            </div>
                        </div>
                    </div>

                    {/* AÇÕES DE CÓPIA RÁPIDA */}
                    {(pendingList.length > 0 || deniedList.length > 0) && (
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            {pendingList.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => handleCopyList("pending")}
                                    style={{
                                        flex: "1 1 160px",
                                        padding: "7px 10px",
                                        borderRadius: "9px",
                                        border: `1px solid ${theme.colors.border}`,
                                        background: theme.colors.surface,
                                        color: theme.colors.primary,
                                        fontSize: "0.74rem",
                                        fontWeight: 800,
                                        cursor: "pointer",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "5px",
                                    }}
                                >
                                    {copiedKind === "pending" ? <Check size={13} /> : <Copy size={13} />}
                                    <span>
                                        {copiedKind === "pending"
                                            ? "Pendentes copiados!"
                                            : `Copiar pendentes (${pendingList.length})`}
                                    </span>
                                </button>
                            )}
                            {deniedList.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => handleCopyList("denied")}
                                    style={{
                                        flex: "1 1 160px",
                                        padding: "7px 10px",
                                        borderRadius: "9px",
                                        border: `1px solid ${theme.colors.danger}`,
                                        background: theme.colors.dangerLight,
                                        color: theme.colors.dangerDark,
                                        fontSize: "0.74rem",
                                        fontWeight: 800,
                                        cursor: "pointer",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "5px",
                                    }}
                                >
                                    {copiedKind === "denied" ? <Check size={13} /> : <Copy size={13} />}
                                    <span>
                                        {copiedKind === "denied"
                                            ? "Lista copiada!"
                                            : `Copiar não autorizados (${deniedList.length})`}
                                    </span>
                                </button>
                            )}
                        </div>
                    )}

                    {/* FILTROS */}
                    <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px" }}>
                        {[
                            { id: "ALL" as ConsentFilter, label: `Todos (${eligibleServas.length})` },
                            { id: "AUTHORIZED" as ConsentFilter, label: `Autorizados (${authorizedList.length})` },
                            { id: "DENIED" as ConsentFilter, label: `Não autorizados (${deniedList.length})` },
                            { id: "PENDING" as ConsentFilter, label: `Pendentes (${pendingList.length})` },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setFilter(tab.id)}
                                style={{
                                    padding: "6px 10px",
                                    borderRadius: "8px",
                                    border: `1px solid ${filter === tab.id ? theme.colors.secondary : theme.colors.border}`,
                                    background: filter === tab.id ? theme.colors.primaryFill : theme.colors.surface,
                                    color: filter === tab.id ? "#FDFBF7" : theme.colors.textSecondary,
                                    fontSize: "0.73rem",
                                    fontWeight: 700,
                                    whiteSpace: "nowrap",
                                    cursor: "pointer",
                                }}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* LISTA */}
                    {visibleList.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "24px 12px", color: theme.colors.textMuted, fontSize: "0.82rem" }}>
                            Nenhum membro neste filtro.
                        </div>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                            {visibleList.map((s) => {
                                const c = s.imageConsent;
                                const respondedStr = c?.respondedAt
                                    ? new Date(c.respondedAt).toLocaleDateString("pt-BR", {
                                          timeZone: "America/Sao_Paulo",
                                          day: "2-digit",
                                          month: "2-digit",
                                          year: "numeric",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                      })
                                    : null;

                                return (
                                    <div
                                        key={s.id}
                                        style={{
                                            background: theme.colors.surface,
                                            border: `1px solid ${theme.colors.borderLight}`,
                                            borderRadius: "12px",
                                            padding: "10px 12px",
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            gap: "10px",
                                            flexWrap: "wrap",
                                        }}
                                    >
                                        <div style={{ flex: 1, minWidth: "180px" }}>
                                            <div style={{ fontWeight: 800, fontSize: "0.86rem", color: theme.colors.textMain }}>
                                                {s.name}
                                            </div>
                                            {c ? (
                                                <div style={{ fontSize: "0.74rem", color: theme.colors.textSecondary, marginTop: "2px", lineHeight: 1.35 }}>
                                                    Responsável: <strong style={{ color: theme.colors.textMain }}>{c.guardianName}</strong>
                                                    {respondedStr ? ` • ${respondedStr}` : ""}
                                                </div>
                                            ) : (
                                                <div style={{ fontSize: "0.73rem", color: theme.colors.textLight, marginTop: "2px" }}>
                                                    Ainda não respondeu ao aviso no aplicativo.
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                                            {c?.authorized === true ? (
                                                <span
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: "4px",
                                                        padding: "3px 8px",
                                                        borderRadius: "999px",
                                                        background: theme.colors.successLight,
                                                        color: theme.colors.successDark,
                                                        fontSize: "0.7rem",
                                                        fontWeight: 800,
                                                    }}
                                                >
                                                    <CheckCircle2 size={12} /> Autorizado
                                                </span>
                                            ) : c?.authorized === false ? (
                                                <span
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: "4px",
                                                        padding: "3px 8px",
                                                        borderRadius: "999px",
                                                        background: theme.colors.dangerLight,
                                                        color: theme.colors.dangerDark,
                                                        fontSize: "0.7rem",
                                                        fontWeight: 800,
                                                    }}
                                                >
                                                    <XCircle size={12} /> Não autorizado
                                                </span>
                                            ) : (
                                                <span
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: "4px",
                                                        padding: "3px 8px",
                                                        borderRadius: "999px",
                                                        background: theme.colors.warningLight,
                                                        color: theme.colors.warningDark,
                                                        fontSize: "0.7rem",
                                                        fontWeight: 800,
                                                    }}
                                                >
                                                    <Clock size={12} /> Pendente
                                                </span>
                                            )}

                                            {c && (
                                                <button
                                                    type="button"
                                                    disabled={resettingId === s.id}
                                                    onClick={() => handleReset(s)}
                                                    title="Solicitar nova resposta ao abrir o app"
                                                    style={{
                                                        padding: "4px 7px",
                                                        borderRadius: "8px",
                                                        border: `1px solid ${theme.colors.border}`,
                                                        background: theme.colors.surfaceSubtle,
                                                        color: theme.colors.textSecondary,
                                                        cursor: "pointer",
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                    }}
                                                >
                                                    <RotateCcw size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
