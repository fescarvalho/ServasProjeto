import { useState } from "react";
import { Camera, CheckCircle2, Loader2, ShieldCheck, X, XCircle } from "lucide-react";
import { theme } from "../theme/theme";
import { ImageConsentRecord, saveMyImageConsent } from "../services/api/user.service";

interface ImageConsentModalProps {
    userName: string;
    initialConsent?: ImageConsentRecord | null;
    onSaved: (record: ImageConsentRecord) => void;
    onLater: () => void;
}

export function ImageConsentModal({
    userName,
    initialConsent = null,
    onSaved,
    onLater,
}: ImageConsentModalProps) {
    const [guardianName, setGuardianName] = useState<string>(initialConsent?.guardianName || "");
    const [savingChoice, setSavingChoice] = useState<"allow" | "deny" | null>(null);
    const [errorMsg, setErrorMsg] = useState<string>("");

    const handleSubmitChoice = async (authorized: boolean) => {
        setErrorMsg("");
        const trimmed = guardianName.trim().replace(/\s+/g, " ");
        if (trimmed.length < 3) {
            setErrorMsg("Por favor, digite o nome completo do responsável (ou do próprio servo, se maior de 18 anos).");
            return;
        }

        try {
            setSavingChoice(authorized ? "allow" : "deny");
            const saved = await saveMyImageConsent({
                authorized,
                guardianName: trimmed,
            });
            onSaved(saved);
        } catch (err: any) {
            setErrorMsg(
                err?.response?.data?.error ||
                    err?.response?.data?.message ||
                    "Não foi possível registrar a resposta agora. Tente novamente."
            );
        } finally {
            setSavingChoice(null);
        }
    };

    const isBusy = savingChoice !== null;

    return (
        <div
            onClick={onLater}
            style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0, 0, 0, 0.72)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                zIndex: 10050,
                padding: "14px",
                backdropFilter: "blur(4px)",
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    background: theme.colors.surface,
                    width: "100%",
                    maxWidth: "460px",
                    maxHeight: "90vh",
                    overflowY: "auto",
                    WebkitOverflowScrolling: "touch",
                    borderRadius: "20px",
                    border: `1.5px solid ${theme.colors.borderDark}`,
                    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.42)",
                    overflowX: "hidden",
                    boxSizing: "border-box",
                }}
            >
                {/* HEADER */}
                <div
                    style={{
                        background: theme.colors.primaryGradient,
                        color: "#FDFBF7",
                        padding: "16px 18px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                        <div
                            style={{
                                width: 38,
                                height: 38,
                                borderRadius: "10px",
                                background: "rgba(255, 255, 255, 0.16)",
                                border: "1px solid rgba(230, 199, 134, 0.45)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                            }}
                        >
                            <Camera size={20} color="#E6C786" />
                        </div>
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "0.98rem", fontWeight: 800, color: "#FDFBF7", lineHeight: 1.2 }}>
                                Autorização de Uso de Imagem
                            </div>
                            <div style={{ fontSize: "0.73rem", color: "rgba(253, 251, 247, 0.85)", marginTop: "2px" }}>
                                Instagram oficial e aplicativo dos Servos
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onLater}
                        disabled={isBusy}
                        title="Responder depois"
                        style={{
                            background: "rgba(255, 255, 255, 0.18)",
                            border: "none",
                            borderRadius: "50%",
                            width: 30,
                            height: 30,
                            color: "#FDFBF7",
                            cursor: isBusy ? "not-allowed" : "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                        }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* BODY */}
                <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "13px" }}>
                    <div
                        style={{
                            background: theme.colors.surfaceSubtle,
                            border: `1px solid ${theme.colors.borderLight}`,
                            borderLeft: `4px solid ${theme.colors.secondary}`,
                            borderRadius: "12px",
                            padding: "12px 13px",
                            fontSize: "0.81rem",
                            color: theme.colors.textSecondary,
                            lineHeight: 1.5,
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: theme.colors.primary, fontWeight: 800, fontSize: "0.83rem" }}>
                            <ShieldCheck size={16} color={theme.colors.secondary} />
                            <span>Para os pais e responsáveis de {userName}</span>
                        </div>
                        <p style={{ margin: 0 }}>
                            Para registrar e compartilhar as celebrações, formações e momentos do{" "}
                            <strong style={{ color: theme.colors.textMain }}>
                                Grupo de Servos e Servas Santa Terezinha
                            </strong>{" "}
                            no <strong style={{ color: theme.colors.textMain }}>Instagram oficial</strong> e no{" "}
                            <strong style={{ color: theme.colors.textMain }}>aplicativo (Mural de Fotos e comunicados)</strong>,
                            solicitamos a autorização do responsável legal para o uso de fotos e vídeos em que o(a) servo(a) apareça.
                        </p>
                        <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.77rem" }}>
                            <li>Uso exclusivamente pastoral, informativo e de evangelização, sem fins comerciais.</li>
                            <li>
                                Por envolver menores de idade, esta resposta deve ser preenchida pelo{" "}
                                <strong style={{ color: theme.colors.textMain }}>pai, mãe ou responsável legal</strong>{" "}
                                (ou pelo próprio servo, se maior de 18 anos).
                            </li>
                            <li>A autorização pode ser alterada ou revogada a qualquer momento junto à coordenação.</li>
                        </ul>
                    </div>

                    <div
                        style={{
                            background: theme.colors.warningSoft,
                            border: `1.5px solid ${theme.colors.warningBorder}`,
                            borderRadius: "12px",
                            padding: "10px 12px",
                            fontSize: "0.76rem",
                            color: theme.colors.textSecondary,
                            lineHeight: 1.45,
                        }}
                    >
                        <div style={{ fontWeight: 800, color: theme.colors.warningDark, marginBottom: "3px", fontSize: "0.78rem" }}>
                            ⚖️ Por que pedimos esta assinatura? (LGPD — Lei nº 13.709/2018)
                        </div>
                        <div>
                            De acordo com a{" "}
                            <strong style={{ color: theme.colors.textMain }}>
                                Lei Geral de Proteção de Dados (LGPD, art. 14)
                            </strong>{" "}
                            e o <strong style={{ color: theme.colors.textMain }}>ECA</strong>, o uso e a divulgação da imagem de crianças e adolescentes em redes sociais ou aplicativos exigem o{" "}
                            <strong style={{ color: theme.colors.textMain }}>
                                consentimento específico de pelo menos um dos pais ou responsável legal
                            </strong>
                            .
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="image-consent-guardian"
                            style={{
                                display: "block",
                                fontSize: "0.8rem",
                                fontWeight: 800,
                                color: theme.colors.primary,
                                marginBottom: "4px",
                            }}
                        >
                            Nome completo do responsável *
                        </label>
                        <div style={{ fontSize: "0.72rem", color: theme.colors.textLight, marginBottom: "6px" }}>
                            Pai, mãe ou responsável legal (ou do próprio servo, caso seja maior de 18 anos)
                        </div>
                        <input
                            id="image-consent-guardian"
                            type="text"
                            value={guardianName}
                            onChange={(e) => {
                                setGuardianName(e.target.value);
                                if (errorMsg) setErrorMsg("");
                            }}
                            placeholder="Ex: Maria Aparecida da Silva"
                            maxLength={120}
                            disabled={isBusy}
                            style={{
                                width: "100%",
                                boxSizing: "border-box",
                                padding: "10px 12px",
                                borderRadius: "10px",
                                border: `1.5px solid ${errorMsg ? theme.colors.danger : theme.colors.border}`,
                                background: theme.colors.surfaceSubtle,
                                color: theme.colors.textMain,
                                fontSize: "0.86rem",
                                fontFamily: "inherit",
                                outline: "none",
                            }}
                        />
                    </div>

                    {errorMsg && (
                        <div
                            style={{
                                padding: "9px 11px",
                                borderRadius: "10px",
                                background: theme.colors.dangerLight,
                                color: theme.colors.dangerDark,
                                fontSize: "0.77rem",
                                fontWeight: 700,
                                lineHeight: 1.35,
                            }}
                        >
                            {errorMsg}
                        </div>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "2px" }}>
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSubmitChoice(true)}
                            style={{
                                width: "100%",
                                padding: "12px 14px",
                                borderRadius: "12px",
                                border: "none",
                                background: "#166534",
                                color: "#FFFFFF",
                                fontWeight: 800,
                                fontSize: "0.88rem",
                                cursor: isBusy ? "not-allowed" : "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "7px",
                                opacity: isBusy && savingChoice !== "allow" ? 0.6 : 1,
                            }}
                        >
                            {savingChoice === "allow" ? (
                                <Loader2 size={16} className="animate-spin" />
                            ) : (
                                <CheckCircle2 size={17} />
                            )}
                            <span>Autorizo o uso de imagem</span>
                        </button>

                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSubmitChoice(false)}
                            style={{
                                width: "100%",
                                padding: "11px 14px",
                                borderRadius: "12px",
                                border: `1.5px solid ${theme.colors.danger}`,
                                background: theme.colors.dangerLight,
                                color: theme.colors.dangerDark,
                                fontWeight: 800,
                                fontSize: "0.84rem",
                                cursor: isBusy ? "not-allowed" : "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "7px",
                                opacity: isBusy && savingChoice !== "deny" ? 0.6 : 1,
                            }}
                        >
                            {savingChoice === "deny" ? (
                                <Loader2 size={16} className="animate-spin" />
                            ) : (
                                <XCircle size={16} />
                            )}
                            <span>Não autorizo o uso de imagem</span>
                        </button>

                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={onLater}
                            style={{
                                width: "100%",
                                padding: "9px 12px",
                                borderRadius: "10px",
                                border: `1px solid ${theme.colors.border}`,
                                background: "transparent",
                                color: theme.colors.textSecondary,
                                fontWeight: 700,
                                fontSize: "0.78rem",
                                cursor: isBusy ? "not-allowed" : "pointer",
                                marginTop: "2px",
                            }}
                        >
                            Responder com responsável depois
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
