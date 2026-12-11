import { useEffect, useState } from "react";
import { X, Clock, ShieldCheck, Save, Loader2, Sparkles } from "lucide-react";
import { theme } from "../theme/theme";
import { getScaleRules, ScaleRulesConfig, updateScaleRules } from "../services/api/mass.service";

interface ScaleRulesModalProps {
    onClose: () => void;
    onSaved?: () => void;
}

const WEEKDAYS = [
    { value: 0, label: "Domingo" },
    { value: 1, label: "Segunda-feira" },
    { value: 2, label: "Terça-feira" },
    { value: 3, label: "Quarta-feira" },
    { value: 4, label: "Quinta-feira" },
    { value: 5, label: "Sexta-feira" },
    { value: 6, label: "Sábado" },
];

export function ScaleRulesModal({ onClose, onSaved }: ScaleRulesModalProps) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
    const [form, setForm] = useState<ScaleRulesConfig>({
        autoReleaseEnabled: true,
        releaseDayOfWeek: 1,
        releaseTime: "19:00",
        staggeredReleaseEnabled: true,
        veteranCutoffDate: "2026-11-29",
        newServoReleaseDayOfWeek: 1,
        newServoReleaseTime: "19:30",
        veteranLimitPerMassEnabled: true,
        maxVeteransPerMass: 2,
        maxVeteransPerTwoServerMass: 1,
        veteranLimitUnlockDayOfWeek: 3,
        veteranLimitUnlockTime: "00:00",
        reserveEnabled: false,
        limitsEnabled: true,
        monthlyLimit: 8,
        weeklyLimit: 2,
        lastMinuteUnlockHours: 24,
        exemptHolyWeek: true,
        exemptNovenario: true,
    });

    useEffect(() => {
        getScaleRules()
            .then((data) => setForm(data))
            .catch(() => setFeedback({ type: "err", text: "Erro ao carregar regras atuais." }))
            .finally(() => setLoading(false));
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        try {
            setSaving(true);
            const saved = await updateScaleRules(form);
            setForm(saved);
            setFeedback({ type: "ok", text: "Regras de abertura e limites salvas com sucesso!" });
            onSaved?.();
        } catch {
            setFeedback({ type: "err", text: "Erro ao salvar alterações." });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            onClick={onClose}
            style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0,0,0,0.65)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                zIndex: 10020,
                padding: "16px",
                backdropFilter: "blur(3px)",
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    background: "#FAF8F5",
                    width: "100%",
                    maxWidth: "520px",
                    maxHeight: "88vh",
                    borderRadius: "18px",
                    overflowY: "auto",
                    WebkitOverflowScrolling: "touch",
                    boxSizing: "border-box",
                    boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
                    border: `1px solid ${theme.colors.border}`,
                }}
            >
                {/* HEADER */}
                <div
                    style={{
                        position: "sticky",
                        top: 0,
                        zIndex: 10,
                        background: theme.colors.primaryGradient,
                        color: "#FFFFFF",
                        padding: "16px 18px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div
                            style={{
                                background: "rgba(255,255,255,0.18)",
                                padding: "8px",
                                borderRadius: "10px",
                                display: "flex",
                            }}
                        >
                            <Clock size={20} color="#FFFFFF" />
                        </div>
                        <div>
                            <div style={{ fontSize: "1.02rem", fontWeight: 800, color: "#FFFFFF" }}>
                                Regras Automáticas de Escala
                            </div>
                            <span style={{ fontSize: "0.74rem", color: "rgba(255,255,255,0.88)" }}>
                                Liberação semanal e limites por servo(a)
                            </span>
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
                            color: "#fff",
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
                <div style={{ padding: "16px" }}>
                    {loading ? (
                        <div style={{ textAlign: "center", padding: "32px 12px", color: theme.colors.textSecondary }}>
                            <Loader2 size={24} className="animate-spin" style={{ margin: "0 auto 8px" }} />
                            <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>Carregando configurações...</div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                            {feedback && (
                                <div
                                    style={{
                                        padding: "10px 12px",
                                        borderRadius: "10px",
                                        fontSize: "0.82rem",
                                        fontWeight: 700,
                                        background: feedback.type === "ok" ? "#DCFCE7" : "#FEE2E2",
                                        color: feedback.type === "ok" ? "#166534" : "#991B1B",
                                        border: `1px solid ${feedback.type === "ok" ? "#86EFAC" : "#FCA5A5"}`,
                                    }}
                                >
                                    {feedback.text}
                                </div>
                            )}

                            {/* BLOCO 1: ABERTURA SEMANAL */}
                            <div
                                style={{
                                    background: "#FFFFFF",
                                    border: "1.5px solid #E5DEC9",
                                    borderRadius: "14px",
                                    padding: "14px",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "10px",
                                }}
                            >
                                <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontWeight: 800, color: "#4A3222", fontSize: "0.9rem" }}>
                                    <input
                                        type="checkbox"
                                        checked={form.autoReleaseEnabled}
                                        onChange={(e) => setForm({ ...form, autoReleaseEnabled: e.target.checked })}
                                        style={{ width: 18, height: 18, cursor: "pointer" }}
                                    />
                                    <span>⏰ Abertura Semanal Automática</span>
                                </label>
                                <div style={{ fontSize: "0.75rem", color: "#785A3C", lineHeight: 1.4 }}>
                                    Libera automaticamente as missas dos próximos 7 dias no dia e horário escolhidos (você continua podendo abrir ou fechar missas manualmente no cadeado).
                                </div>

                                <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#4A3222", marginTop: "2px" }}>
                                    {form.staggeredReleaseEnabled
                                        ? "1º Horário — Veteranos (investidos antes da data de corte)"
                                        : "Horário de Abertura (Todos os Servos)"}
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: "10px" }}>
                                    <div>
                                        <label style={{ fontSize: "0.73rem", fontWeight: 700, color: "#5C4028", display: "block", marginBottom: "3px" }}>
                                            Dia da Semana
                                        </label>
                                        <select
                                            className="form-input"
                                            value={form.releaseDayOfWeek}
                                            onChange={(e) => setForm({ ...form, releaseDayOfWeek: Number(e.target.value) })}
                                        >
                                            {WEEKDAYS.map((w) => (
                                                <option key={w.value} value={w.value}>
                                                    {w.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: "0.73rem", fontWeight: 700, color: "#5C4028", display: "block", marginBottom: "3px" }}>
                                            Horário
                                        </label>
                                        <input
                                            type="time"
                                            className="form-input"
                                            value={form.releaseTime}
                                            onChange={(e) => setForm({ ...form, releaseTime: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>

                                {/* ABERTURA ESCALONADA POR DATA DE INVESTIDURA */}
                                <div
                                    style={{
                                        marginTop: "4px",
                                        padding: "11px 12px",
                                        borderRadius: "11px",
                                        background: "#FAF8F5",
                                        border: "1px solid #E5DEC9",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "9px",
                                    }}
                                >
                                    <label
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "9px",
                                            cursor: "pointer",
                                            fontWeight: 800,
                                            color: "#4A3222",
                                            fontSize: "0.82rem",
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={Boolean(form.staggeredReleaseEnabled)}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    staggeredReleaseEnabled: e.target.checked,
                                                    veteranCutoffDate: form.veteranCutoffDate || "2026-11-29",
                                                    newServoReleaseDayOfWeek:
                                                        form.newServoReleaseDayOfWeek ?? form.releaseDayOfWeek,
                                                    newServoReleaseTime: form.newServoReleaseTime || "19:30",
                                                })
                                            }
                                            style={{ width: 16, height: 16, cursor: "pointer" }}
                                        />
                                        <span>⛪ Horário Diferenciado por Investidura (Veteranos × Novos)</span>
                                    </label>

                                    {form.staggeredReleaseEnabled && (
                                        <>
                                            <div>
                                                <label
                                                    style={{
                                                        fontSize: "0.72rem",
                                                        fontWeight: 700,
                                                        color: "#5C4028",
                                                        display: "block",
                                                        marginBottom: "3px",
                                                    }}
                                                >
                                                    Data de Corte da Última Investidura
                                                </label>
                                                <input
                                                    type="date"
                                                    className="form-input"
                                                    value={form.veteranCutoffDate || "2026-11-29"}
                                                    onChange={(e) =>
                                                        setForm({ ...form, veteranCutoffDate: e.target.value })
                                                    }
                                                    required
                                                />
                                                <div
                                                    style={{
                                                        fontSize: "0.7rem",
                                                        color: "#785A3C",
                                                        marginTop: "4px",
                                                        lineHeight: 1.35,
                                                    }}
                                                >
                                                    Quem foi investido <strong>antes</strong> desta data (ou está com a data em branco) abre no <strong>1º horário</strong>. Quem tem data de investidura <strong>igual ou posterior</strong> abre no <strong>2º horário</strong> abaixo:
                                                </div>
                                            </div>

                                            <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#4A3222" }}>
                                                2º Horário — Novos Servos
                                            </div>

                                            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: "10px" }}>
                                                <div>
                                                    <label
                                                        style={{
                                                            fontSize: "0.73rem",
                                                            fontWeight: 700,
                                                            color: "#5C4028",
                                                            display: "block",
                                                            marginBottom: "3px",
                                                        }}
                                                    >
                                                        Dia da Semana
                                                    </label>
                                                    <select
                                                        className="form-input"
                                                        value={form.newServoReleaseDayOfWeek ?? form.releaseDayOfWeek}
                                                        onChange={(e) =>
                                                            setForm({
                                                                ...form,
                                                                newServoReleaseDayOfWeek: Number(e.target.value),
                                                            })
                                                        }
                                                    >
                                                        {WEEKDAYS.map((w) => (
                                                            <option key={w.value} value={w.value}>
                                                                {w.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label
                                                        style={{
                                                            fontSize: "0.73rem",
                                                            fontWeight: 700,
                                                            color: "#5C4028",
                                                            display: "block",
                                                            marginBottom: "3px",
                                                        }}
                                                    >
                                                        Horário
                                                    </label>
                                                    <input
                                                        type="time"
                                                        className="form-input"
                                                        value={form.newServoReleaseTime || "19:30"}
                                                        onChange={(e) =>
                                                            setForm({ ...form, newServoReleaseTime: e.target.value })
                                                        }
                                                        required
                                                    />
                                                </div>
                                            </div>

                                            {/* COTA MÁXIMA DE VETERANAS POR ESCALA */}
                                            <div
                                                style={{
                                                    marginTop: "4px",
                                                    padding: "10px",
                                                    borderRadius: "9px",
                                                    background: "#FFFFFF",
                                                    border: "1px solid #E5DEC9",
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: "8px",
                                                }}
                                            >
                                                <label
                                                    style={{
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: "8px",
                                                        cursor: "pointer",
                                                        fontWeight: 800,
                                                        color: "#4A3222",
                                                        fontSize: "0.78rem",
                                                    }}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={form.veteranLimitPerMassEnabled !== false}
                                                        onChange={(e) =>
                                                            setForm({
                                                                ...form,
                                                                veteranLimitPerMassEnabled: e.target.checked,
                                                            })
                                                        }
                                                        style={{ width: 15, height: 15, cursor: "pointer" }}
                                                    />
                                                    <span>🛡️ Limitar Veteranas por Escala (reservar vagas p/ Novos)</span>
                                                </label>

                                                {form.veteranLimitPerMassEnabled !== false && (
                                                    <>
                                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                                                            <div>
                                                                <label
                                                                    style={{
                                                                        fontSize: "0.7rem",
                                                                        fontWeight: 700,
                                                                        color: "#5C4028",
                                                                        display: "block",
                                                                        marginBottom: "3px",
                                                                    }}
                                                                >
                                                                    Máx. Veteranas (3+ vagas)
                                                                </label>
                                                                <input
                                                                    type="number"
                                                                    min={1}
                                                                    max={10}
                                                                    className="form-input"
                                                                    value={form.maxVeteransPerMass ?? 2}
                                                                    onChange={(e) =>
                                                                        setForm({
                                                                            ...form,
                                                                            maxVeteransPerMass: Number(e.target.value),
                                                                        })
                                                                    }
                                                                />
                                                            </div>
                                                            <div>
                                                                <label
                                                                    style={{
                                                                        fontSize: "0.7rem",
                                                                        fontWeight: 700,
                                                                        color: "#5C4028",
                                                                        display: "block",
                                                                        marginBottom: "3px",
                                                                    }}
                                                                >
                                                                    Máx. nas Comunidades (2 vagas)
                                                                </label>
                                                                <input
                                                                    type="number"
                                                                    min={1}
                                                                    max={5}
                                                                    className="form-input"
                                                                    value={form.maxVeteransPerTwoServerMass ?? 1}
                                                                    onChange={(e) =>
                                                                        setForm({
                                                                            ...form,
                                                                            maxVeteransPerTwoServerMass: Number(e.target.value),
                                                                        })
                                                                    }
                                                                />
                                                            </div>
                                                        </div>
                                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 115px", gap: "8px" }}>
                                                            <div>
                                                                <label
                                                                    style={{
                                                                        fontSize: "0.7rem",
                                                                        fontWeight: 700,
                                                                        color: "#5C4028",
                                                                        display: "block",
                                                                        marginBottom: "3px",
                                                                    }}
                                                                >
                                                                    Liberar cota p/ todos em
                                                                </label>
                                                                <select
                                                                    className="form-input"
                                                                    value={form.veteranLimitUnlockDayOfWeek ?? 3}
                                                                    onChange={(e) =>
                                                                        setForm({
                                                                            ...form,
                                                                            veteranLimitUnlockDayOfWeek: Number(e.target.value),
                                                                        })
                                                                    }
                                                                >
                                                                    {WEEKDAYS.map((w) => (
                                                                        <option key={w.value} value={w.value}>
                                                                            {w.label}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                            <div>
                                                                <label
                                                                    style={{
                                                                        fontSize: "0.7rem",
                                                                        fontWeight: 700,
                                                                        color: "#5C4028",
                                                                        display: "block",
                                                                        marginBottom: "3px",
                                                                    }}
                                                                >
                                                                    Horário
                                                                </label>
                                                                <input
                                                                    type="time"
                                                                    className="form-input"
                                                                    value={form.veteranLimitUnlockTime || "00:00"}
                                                                    onChange={(e) =>
                                                                        setForm({
                                                                            ...form,
                                                                            veteranLimitUnlockTime: e.target.value,
                                                                        })
                                                                    }
                                                                    required
                                                                />
                                                            </div>
                                                        </div>
                                                        <div style={{ fontSize: "0.69rem", color: "#785A3C", lineHeight: 1.35 }}>
                                                            A partir deste dia/horário (ex.: <strong>Quarta-feira às 00:00</strong>, virada de terça para quarta), as escalas com vagas abrem para todos (novos e veteranas), mantendo o limite semanal/mensal individual.
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* BLOCO 2: LIMITES POR SERVO */}
                            <div
                                style={{
                                    background: "#FFFFFF",
                                    border: "1.5px solid #E5DEC9",
                                    borderRadius: "14px",
                                    padding: "14px",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "10px",
                                }}
                            >
                                <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontWeight: 800, color: "#4A3222", fontSize: "0.9rem" }}>
                                    <input
                                        type="checkbox"
                                        checked={form.limitsEnabled}
                                        onChange={(e) => setForm({ ...form, limitsEnabled: e.target.checked })}
                                        style={{ width: 18, height: 18, cursor: "pointer" }}
                                    />
                                    <ShieldCheck size={18} color="#8C6530" />
                                    <span>Limites de Escalas por Servo(a)</span>
                                </label>

                                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
                                    <div>
                                        <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#5C4028", display: "block", marginBottom: "3px" }}>
                                            Máx. / Semana
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={20}
                                            className="form-input"
                                            value={form.weeklyLimit}
                                            onChange={(e) => setForm({ ...form, weeklyLimit: Number(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#5C4028", display: "block", marginBottom: "3px" }}>
                                            Máx. / Mês
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={50}
                                            className="form-input"
                                            value={form.monthlyLimit}
                                            onChange={(e) => setForm({ ...form, monthlyLimit: Number(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#5C4028", display: "block", marginBottom: "3px" }}>
                                            Repescagem (h)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={168}
                                            className="form-input"
                                            value={form.lastMinuteUnlockHours}
                                            onChange={(e) => setForm({ ...form, lastMinuteUnlockHours: Number(e.target.value) })}
                                        />
                                    </div>
                                </div>

                                <div style={{ fontSize: "0.73rem", color: "#785A3C", background: "#FAF8F5", padding: "8px 10px", borderRadius: "8px", lineHeight: 1.4 }}>
                                    💡 Faltando <strong>{form.lastMinuteUnlockHours}h</strong> para a missa, se ainda houver vaga em aberto, qualquer servo(a) pode assumir a vaga extra mesmo que já tenha atingido o limite. Substituições de colegas também nunca são bloqueadas.
                                </div>

                                <label
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "10px",
                                        cursor: "pointer",
                                        fontWeight: 700,
                                        color: "#4A3222",
                                        fontSize: "0.82rem",
                                        paddingTop: "6px",
                                        borderTop: "1px dashed #E5DEC9",
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={form.reserveEnabled}
                                        onChange={(e) => setForm({ ...form, reserveEnabled: e.target.checked })}
                                        style={{ width: 17, height: 17, cursor: "pointer" }}
                                    />
                                    <span>
                                        ⏳ Permitir cadastro na Fila de Espera (Reservas) quando a missa lotar
                                    </span>
                                </label>
                            </div>

                            {/* BLOCO 3: EXCEÇÕES LITÚRGICAS */}
                            <div
                                style={{
                                    background: "#FFFBEB",
                                    border: "1px solid #FDE68A",
                                    borderRadius: "14px",
                                    padding: "12px 14px",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "8px",
                                }}
                            >
                                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "0.84rem", color: "#92400E" }}>
                                    <Sparkles size={16} />
                                    <span>Períodos Especiais Sem Limite</span>
                                </div>

                                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.8rem", fontWeight: 700, color: "#4A3222" }}>
                                    <input
                                        type="checkbox"
                                        checked={form.exemptHolyWeek}
                                        onChange={(e) => setForm({ ...form, exemptHolyWeek: e.target.checked })}
                                    />
                                    <span>Semana Santa (Domingo de Ramos até Páscoa — automático todo ano)</span>
                                </label>

                                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.8rem", fontWeight: 700, color: "#4A3222" }}>
                                    <input
                                        type="checkbox"
                                        checked={form.exemptNovenario}
                                        onChange={(e) => setForm({ ...form, exemptNovenario: e.target.checked })}
                                    />
                                    <span>Novenário e Festa da Padroeira (30/08 até 08/09 — automático todo ano)</span>
                                </label>
                            </div>

                            <button
                                type="submit"
                                disabled={saving}
                                style={{
                                    padding: "11px 14px",
                                    borderRadius: "10px",
                                    border: "none",
                                    background: theme.colors.primaryGradient,
                                    color: "#FFFFFF",
                                    fontWeight: 800,
                                    fontSize: "0.86rem",
                                    cursor: saving ? "not-allowed" : "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: "6px",
                                }}
                            >
                                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                <span>{saving ? "Salvando..." : "Salvar Regras de Escala"}</span>
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
