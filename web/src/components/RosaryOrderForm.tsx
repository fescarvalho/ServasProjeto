import { useState } from "react";
import { CheckCircle2, Edit3, Loader2, Send } from "lucide-react";
import { theme } from "../theme/theme";
import { formatServoName } from "../utils/format.utils";
import { PrizeClaimRecord, saveRosaryOrder } from "../services/api/prize.service";

interface RosaryOrderFormProps {
    claim: PrizeClaimRecord;
    userName: string;
    onSaved: (updatedClaim: PrizeClaimRecord) => void;
}

const COLOR_SUGGESTIONS = [
    "Preto",
    "Marrom",
    "Azul-marinho",
    "Grafite",
    "Verde-musgo",
    "Branco / Pérola",
    "Rosa",
];

const CENTERPIECE_SUGGESTIONS = [
    "São Tarcísio",
    "Santa Terezinha",
    "São Bento",
    "São Miguel Arcanjo",
    "São José",
    "Nossa Senhora",
];

const CROSS_SUGGESTIONS = [
    "Cruz de São Bento",
    "Tradicional",
    "São Damião",
    "Cruz do Perdão",
];

const MATERIAL_SUGGESTIONS = [
    "Madeira",
    "Pérola",
    "Pedra / Cristal",
    "Emborrachada",
    "No cordão",
    "Na corrente",
];

const METAL_SUGGESTIONS = [
    "Dourado",
    "Prateado",
    "Ouro velho / Bronze",
    "Grafite / Escuro",
];

function toggleMultiChipValue(current: string, chip: string): string {
    const parts = current
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
    const existsIdx = parts.findIndex((p) => p.toLowerCase() === chip.toLowerCase());
    if (existsIdx >= 0) {
        parts.splice(existsIdx, 1);
    } else {
        parts.push(chip);
    }
    return parts.join(", ");
}

function isChipSelected(current: string, chip: string, multi: boolean): boolean {
    if (!current.trim()) return false;
    if (!multi) {
        return current.trim().toLowerCase() === chip.toLowerCase();
    }
    return current
        .split(",")
        .map((p) => p.trim().toLowerCase())
        .includes(chip.toLowerCase());
}

export function RosaryOrderForm({ claim, userName, onSaved }: RosaryOrderFormProps) {
    const existing = claim.rosaryOrder || null;
    const defaultFirstName = formatServoName(userName || claim.winnerName).split(" ")[0] || "";

    const [isEditing, setIsEditing] = useState<boolean>(!existing);
    const [colors, setColors] = useState<string>(existing?.colors || "");
    const [centerpiece, setCenterpiece] = useState<string>(existing?.centerpiece || "");
    const [crossModel, setCrossModel] = useState<string>(existing?.crossModel || "");
    const [includeName, setIncludeName] = useState<boolean>(existing ? existing.includeName : true);
    const [nameOnBeads, setNameOnBeads] = useState<string>(
        existing?.nameOnBeads ?? defaultFirstName
    );
    const [beadsMaterial, setBeadsMaterial] = useState<string>(existing?.beadsMaterial || "");
    const [metalFinish, setMetalFinish] = useState<string>(existing?.metalFinish || "");
    const [notes, setNotes] = useState<string>(existing?.notes || "");
    const [saving, setSaving] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>("");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg("");

        if (!colors.trim()) {
            setErrorMsg("Informe as cores de sua preferência para o terço.");
            return;
        }
        if (!centerpiece.trim()) {
            setErrorMsg("Informe o santo ou devoção desejada para o entremeio.");
            return;
        }
        if (!crossModel.trim()) {
            setErrorMsg("Informe o modelo de cruz desejado.");
            return;
        }
        if (includeName && !nameOnBeads.trim()) {
            setErrorMsg("Digite o nome que deseja colocar nas contas (ou marque 'Prefiro sem nome').");
            return;
        }
        if (!beadsMaterial.trim()) {
            setErrorMsg("Informe o material das contas e o tipo de fio/montagem desejado.");
            return;
        }
        if (!metalFinish.trim()) {
            setErrorMsg("Informe a cor/acabamento das peças de metal.");
            return;
        }

        try {
            setSaving(true);
            const updated = await saveRosaryOrder(claim.ymKey, {
                colors: colors.trim(),
                centerpiece: centerpiece.trim(),
                crossModel: crossModel.trim(),
                includeName,
                nameOnBeads: includeName ? nameOnBeads.trim() : null,
                beadsMaterial: beadsMaterial.trim(),
                metalFinish: metalFinish.trim(),
                notes: notes.trim() || null,
            });
            setIsEditing(false);
            onSaved(updated);
        } catch (err: any) {
            setErrorMsg(
                err?.response?.data?.error ||
                    err?.response?.data?.message ||
                    "Não foi possível enviar suas preferências. Tente novamente."
            );
        } finally {
            setSaving(false);
        }
    };

    const inputStyle: React.CSSProperties = {
        width: "100%",
        boxSizing: "border-box",
        padding: "9px 11px",
        borderRadius: "10px",
        border: `1px solid ${theme.colors.border}`,
        background: theme.colors.surface,
        color: theme.colors.textMain,
        fontSize: "0.82rem",
        fontFamily: "inherit",
        outline: "none",
    };

    const labelStyle: React.CSSProperties = {
        display: "block",
        fontSize: "0.78rem",
        fontWeight: 800,
        color: theme.colors.primary,
        marginBottom: "4px",
        textAlign: "left",
    };

    const hintStyle: React.CSSProperties = {
        fontSize: "0.7rem",
        color: theme.colors.textLight,
        marginBottom: "6px",
        textAlign: "left",
        lineHeight: 1.35,
    };

    const renderChips = (
        items: string[],
        currentVal: string,
        onSelect: (next: string) => void,
        multi: boolean
    ) => (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px", marginBottom: "7px" }}>
            {items.map((item) => {
                const selected = isChipSelected(currentVal, item, multi);
                return (
                    <button
                        key={item}
                        type="button"
                        onClick={() =>
                            onSelect(multi ? toggleMultiChipValue(currentVal, item) : item)
                        }
                        style={{
                            padding: "4px 9px",
                            borderRadius: "999px",
                            border: `1px solid ${selected ? theme.colors.secondary : theme.colors.border}`,
                            background: selected ? theme.colors.primaryFill : theme.colors.surfaceSubtle,
                            color: selected ? "#FDFBF7" : theme.colors.textSecondary,
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                        }}
                    >
                        {item}
                    </button>
                );
            })}
        </div>
    );

    if (existing && !isEditing) {
        return (
            <div
                style={{
                    background: theme.colors.surface,
                    border: `1.5px solid ${theme.colors.successBorder}`,
                    borderRadius: "14px",
                    padding: "13px 12px",
                    textAlign: "left",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                }}
            >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <div
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            color: theme.colors.successDark,
                            fontWeight: 800,
                            fontSize: "0.82rem",
                        }}
                    >
                        <CheckCircle2 size={16} />
                        <span>Preferências do Terço enviadas!</span>
                    </div>
                    {!claim.delivered && (
                        <button
                            type="button"
                            onClick={() => setIsEditing(true)}
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "4px 9px",
                                borderRadius: "8px",
                                border: `1px solid ${theme.colors.border}`,
                                background: theme.colors.surfaceSubtle,
                                color: theme.colors.primary,
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                cursor: "pointer",
                            }}
                        >
                            <Edit3 size={12} />
                            <span>Editar</span>
                        </button>
                    )}
                </div>

                <div
                    style={{
                        background: theme.colors.surfaceSubtle,
                        borderRadius: "10px",
                        padding: "9px 10px",
                        fontSize: "0.76rem",
                        color: theme.colors.textSecondary,
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        lineHeight: 1.4,
                    }}
                >
                    <div><strong style={{ color: theme.colors.textMain }}>Cores:</strong> {existing.colors}</div>
                    <div><strong style={{ color: theme.colors.textMain }}>Entremeio:</strong> {existing.centerpiece}</div>
                    <div><strong style={{ color: theme.colors.textMain }}>Cruz:</strong> {existing.crossModel}</div>
                    <div>
                        <strong style={{ color: theme.colors.textMain }}>Nome nas contas:</strong>{" "}
                        {existing.includeName && existing.nameOnBeads ? `Sim — ${existing.nameOnBeads}` : "Sem nome"}
                    </div>
                    <div><strong style={{ color: theme.colors.textMain }}>Material e fio:</strong> {existing.beadsMaterial}</div>
                    <div><strong style={{ color: theme.colors.textMain }}>Acabamento dos metais:</strong> {existing.metalFinish}</div>
                    {existing.notes && (
                        <div><strong style={{ color: theme.colors.textMain }}>Observação:</strong> {existing.notes}</div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <form
            onSubmit={handleSubmit}
            style={{
                background: theme.colors.surface,
                border: `1.5px solid ${theme.colors.borderDark}`,
                borderRadius: "14px",
                padding: "14px 12px",
                textAlign: "left",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
            }}
        >
            <div>
                <div style={{ fontSize: "0.88rem", fontWeight: 900, color: theme.colors.primary }}>
                    📿 Personalize o seu Terço
                </div>
                <div style={{ fontSize: "0.73rem", color: theme.colors.textSecondary, marginTop: "2px", lineHeight: 1.35 }}>
                    Responda abaixo como você gostaria que o seu terço fosse feito. A coordenação receberá tudo certinho para encomendar!
                </div>
            </div>

            {/* 1. CORES */}
            <div>
                <label style={labelStyle}>1. Cores preferidas *</label>
                <div style={hintStyle}>Toque nas sugestões (pode combinar mais de uma) ou digite abaixo:</div>
                {renderChips(COLOR_SUGGESTIONS, colors, setColors, true)}
                <input
                    type="text"
                    value={colors}
                    onChange={(e) => setColors(e.target.value)}
                    placeholder="Ex: preto, azul-marinho com detalhes dourados..."
                    style={inputStyle}
                    maxLength={200}
                    required
                />
            </div>

            {/* 2. ENTREMEIO */}
            <div>
                <label style={labelStyle}>2. Entremeio (medalha central) *</label>
                <div style={hintStyle}>Tem algum santo ou devoção especial?</div>
                {renderChips(CENTERPIECE_SUGGESTIONS, centerpiece, setCenterpiece, false)}
                <input
                    type="text"
                    value={centerpiece}
                    onChange={(e) => setCenterpiece(e.target.value)}
                    placeholder="Ex: São Tarcísio, São Bento, Nossa Senhora..."
                    style={inputStyle}
                    maxLength={200}
                    required
                />
            </div>

            {/* 3. CRUZ */}
            <div>
                <label style={labelStyle}>3. Modelo da Cruz *</label>
                <div style={hintStyle}>Tem preferência por algum modelo de cruz?</div>
                {renderChips(CROSS_SUGGESTIONS, crossModel, setCrossModel, false)}
                <input
                    type="text"
                    value={crossModel}
                    onChange={(e) => setCrossModel(e.target.value)}
                    placeholder="Ex: Cruz de São Bento, Tradicional, São Damião..."
                    style={inputStyle}
                    maxLength={200}
                    required
                />
            </div>

            {/* 4. NOME NAS CONTAS */}
            <div>
                <label style={labelStyle}>4. Nome nas contas *</label>
                <div style={hintStyle}>Gostaria de colocar o seu nome nas contas ou prefere sem nome?</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", marginBottom: includeName ? "7px" : 0 }}>
                    <button
                        type="button"
                        onClick={() => setIncludeName(true)}
                        style={{
                            padding: "8px 8px",
                            borderRadius: "10px",
                            border: `1.5px solid ${includeName ? theme.colors.secondary : theme.colors.border}`,
                            background: includeName ? theme.colors.primaryFill : theme.colors.surfaceSubtle,
                            color: includeName ? "#FDFBF7" : theme.colors.textSecondary,
                            fontSize: "0.75rem",
                            fontWeight: 800,
                            cursor: "pointer",
                        }}
                    >
                        Sim, com nome
                    </button>
                    <button
                        type="button"
                        onClick={() => setIncludeName(false)}
                        style={{
                            padding: "8px 8px",
                            borderRadius: "10px",
                            border: `1.5px solid ${!includeName ? theme.colors.secondary : theme.colors.border}`,
                            background: !includeName ? theme.colors.primaryFill : theme.colors.surfaceSubtle,
                            color: !includeName ? "#FDFBF7" : theme.colors.textSecondary,
                            fontSize: "0.75rem",
                            fontWeight: 800,
                            cursor: "pointer",
                        }}
                    >
                        Prefiro sem nome
                    </button>
                </div>
                {includeName && (
                    <input
                        type="text"
                        value={nameOnBeads}
                        onChange={(e) => setNameOnBeads(e.target.value)}
                        placeholder="Como quer o nome escrito nas contas?"
                        style={inputStyle}
                        maxLength={100}
                        required
                    />
                )}
            </div>

            {/* 5. MATERIAL DAS CONTAS E FIO */}
            <div>
                <label style={labelStyle}>5. Material das contas e fio *</label>
                <div style={hintStyle}>Escolha o material das contas e se prefere no cordão ou na corrente:</div>
                {renderChips(MATERIAL_SUGGESTIONS, beadsMaterial, setBeadsMaterial, true)}
                <input
                    type="text"
                    value={beadsMaterial}
                    onChange={(e) => setBeadsMaterial(e.target.value)}
                    placeholder="Ex: Madeira no cordão, Pérola na corrente..."
                    style={inputStyle}
                    maxLength={200}
                    required
                />
            </div>

            {/* 6. ACABAMENTO DOS METAIS */}
            <div>
                <label style={labelStyle}>6. Cor / acabamento das peças de metal *</label>
                <div style={hintStyle}>Qual acabamento prefere para a cruz e medalha?</div>
                {renderChips(METAL_SUGGESTIONS, metalFinish, setMetalFinish, false)}
                <input
                    type="text"
                    value={metalFinish}
                    onChange={(e) => setMetalFinish(e.target.value)}
                    placeholder="Ex: Dourado, Prateado, Ouro velho..."
                    style={inputStyle}
                    maxLength={160}
                    required
                />
            </div>

            {/* 7. OBSERVAÇÃO LIVRE */}
            <div>
                <label style={labelStyle}>7. Observação extra (opcional)</label>
                <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Algum detalhe adicional, combinação ou referência que gostaria de deixar?"
                    rows={2}
                    maxLength={500}
                    style={{
                        ...inputStyle,
                        resize: "vertical",
                        minHeight: "56px",
                    }}
                />
            </div>

            {errorMsg && (
                <div
                    style={{
                        padding: "8px 10px",
                        borderRadius: "10px",
                        background: theme.colors.dangerLight,
                        color: theme.colors.dangerDark,
                        fontSize: "0.76rem",
                        fontWeight: 700,
                    }}
                >
                    {errorMsg}
                </div>
            )}

            <div style={{ display: "flex", gap: "8px" }}>
                {existing && (
                    <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        style={{
                            padding: "10px 12px",
                            borderRadius: "10px",
                            border: `1px solid ${theme.colors.border}`,
                            background: theme.colors.surfaceSubtle,
                            color: theme.colors.textSecondary,
                            fontWeight: 700,
                            fontSize: "0.8rem",
                            cursor: "pointer",
                        }}
                    >
                        Cancelar
                    </button>
                )}
                <button
                    type="submit"
                    disabled={saving}
                    style={{
                        flex: 1,
                        padding: "10px 14px",
                        borderRadius: "10px",
                        border: "none",
                        background: theme.colors.primaryFill,
                        color: "#FDFBF7",
                        fontWeight: 800,
                        fontSize: "0.84rem",
                        cursor: saving ? "not-allowed" : "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                    }}
                >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <Send size={14} />}
                    <span>{saving ? "Enviando..." : existing ? "Salvar Alterações" : "Enviar Pedido do Terço 📿"}</span>
                </button>
            </div>
        </form>
    );
}
