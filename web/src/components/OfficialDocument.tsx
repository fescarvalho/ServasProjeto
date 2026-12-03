import { useMemo } from "react";
import { Mass } from "../types/types";
import { Cross, ArrowLeft, Calendar, Clock, MapPin, Users, Sparkles, Printer } from "lucide-react";
import { theme } from "../theme/theme";
import { formatRole } from "../constants/roles";
import { formatServoName, registerUsersFromMasses } from "../utils/format.utils";

interface OfficialDocumentProps {
  masses: Mass[];
  onBack?: () => void;
  currentUserId?: string;
}

const getRolePriority = (role: string) => {
  const normalized = role
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (normalized.includes("cerimonia")) return 1;
  if (normalized.includes("librifer")) return 2;
  if (normalized.includes("turifer")) return 3;
  if (normalized.includes("navet")) return 4;
  return 99;
};

const getRoleAccent = (role: string) => {
  const normalized = role
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (normalized.includes("cerimonia")) {
    return { bg: "#FFFBEB", border: "#FDE68A", badgeBg: "#FEF3C7", text: "#92400E" };
  }
  if (normalized.includes("librifer")) {
    return { bg: "#FAF6F0", border: "#E5DEC9", badgeBg: "#EFE8DC", text: "#4A3222" };
  }
  if (normalized.includes("turifer") || normalized.includes("navet")) {
    return { bg: "#FDF8F3", border: "#E6D5C3", badgeBg: "#F5E6D3", text: "#7C2D12" };
  }
  return { bg: "#FFFFFF", border: "#EAE3D5", badgeBg: "#F7F5F0", text: "#5A4332" };
};

export function OfficialDocument({ masses, onBack, currentUserId }: OfficialDocumentProps) {
  registerUsersFromMasses(masses);

  const groupedDays = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const validMasses = masses
      .filter((mass) => {
        const confirmadas = mass.signups
          ? mass.signups.filter((s: any) => s.status !== "RESERVA")
          : [];
        return confirmadas.length > 0 && mass.published && new Date(mass.date) >= hoje;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const map = new Map<string, { dateKey: string; dateObj: Date; masses: Mass[] }>();
    const list: { dateKey: string; dateObj: Date; masses: Mass[] }[] = [];

    for (const m of validMasses) {
      const d = new Date(m.date);
      const dateKey = d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      let group = map.get(dateKey);
      if (!group) {
        group = { dateKey, dateObj: d, masses: [] };
        map.set(dateKey, group);
        list.push(group);
      }
      group.masses.push(m);
    }

    return list;
  }, [masses]);

  return (
    <div
      className="document-container"
      style={{
        padding: "20px 16px 32px",
        maxWidth: "820px",
        margin: "8px auto",
        backgroundColor: "#FAF8F5",
        borderRadius: "18px",
        border: `1px solid ${theme.colors.borderLight}`,
        boxShadow: theme.colors.shadowBase,
        fontFamily: "'Inter', sans-serif",
        color: theme.colors.textMain,
        boxSizing: "border-box",
      }}
    >
      {/* BARRA DE AÇÕES (Oculta na impressão) */}
      <div
        className="no-print"
        style={{
          display: "flex",
          justifyContent: onBack ? "space-between" : "flex-end",
          alignItems: "center",
          gap: "10px",
          marginBottom: "20px",
          flexWrap: "wrap",
        }}
      >
        {onBack && (
          <button
            onClick={onBack}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#FFFFFF",
              border: `1px solid ${theme.colors.border}`,
              padding: "9px 16px",
              borderRadius: "10px",
              cursor: "pointer",
              color: theme.colors.primary,
              fontWeight: 700,
              fontSize: "0.84rem",
            }}
          >
            <ArrowLeft size={16} /> Voltar
          </button>
        )}
        <button
          onClick={() => window.print()}
          style={{
            background: theme.colors.primaryGradient,
            color: "#FDFBF7",
            border: `1px solid ${theme.colors.secondary}`,
            padding: "10px 18px",
            borderRadius: "10px",
            cursor: "pointer",
            fontWeight: 800,
            fontSize: "0.84rem",
            boxShadow: theme.colors.shadowPrimary,
            display: "inline-flex",
            alignItems: "center",
            gap: "7px",
          }}
        >
          <Printer size={16} /> Baixar / Imprimir PDF
        </button>
      </div>

      {/* CABEÇALHO INSTITUCIONAL */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: "16px",
          padding: "22px 16px",
          textAlign: "center",
          border: `1px solid ${theme.colors.border}`,
          marginBottom: "20px",
          boxShadow: "0 2px 10px rgba(74, 50, 34, 0.04)",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "48px",
            height: "48px",
            background: theme.colors.primaryGradient,
            border: `1px solid ${theme.colors.secondary}`,
            borderRadius: "12px",
            marginBottom: "10px",
            color: "#FDFBF7",
          }}
        >
          <Cross size={24} strokeWidth={2.2} />
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: "1.25rem",
            color: theme.colors.primary,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            fontWeight: 800,
            fontFamily: "'Cinzel', Georgia, serif",
          }}
        >
          Escala Oficial do Altar
        </h1>
        <div
          style={{
            height: "3px",
            width: "44px",
            background: theme.colors.secondary,
            margin: "8px auto",
            borderRadius: "2px",
          }}
        />
        <div style={{ fontSize: "0.86rem", fontWeight: 700, color: theme.colors.textMain }}>
          Santuário Diocesano Nossa Senhora da Natividade
        </div>
        <div style={{ marginTop: "4px", fontSize: "0.74rem", color: theme.colors.textMuted }}>
          Atualizado em {new Date().toLocaleDateString("pt-BR")}
        </div>
      </div>

      {/* CONTEÚDO AGRUPADO POR DIA */}
      {groupedDays.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "48px 20px",
            backgroundColor: "#FFFFFF",
            borderRadius: "16px",
            border: `1px dashed ${theme.colors.border}`,
          }}
        >
          <Calendar size={34} color={theme.colors.secondary} style={{ opacity: 0.6, marginBottom: "8px" }} />
          <p style={{ margin: 0, color: theme.colors.textSecondary, fontWeight: 600, fontSize: "0.92rem" }}>
            Nenhuma escala oficial publicada para os próximos dias.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {groupedDays.map((group) => {
            const dayNum = group.dateObj.toLocaleDateString("pt-BR", {
              timeZone: "America/Sao_Paulo",
              day: "2-digit",
            });
            const monthShort = group.dateObj
              .toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "short" })
              .replace(".", "")
              .toUpperCase();
            const weekday = group.dateObj.toLocaleDateString("pt-BR", {
              timeZone: "America/Sao_Paulo",
              weekday: "long",
            });
            const hasSolemnity = group.masses.some((m) => m.isSolemnity);
            const dayCelebration = group.masses.find((m) => m.name)?.name || weekday;

            return (
              <div
                key={group.dateKey}
                className="official-day-card"
                style={{
                  background: "#FFFFFF",
                  borderRadius: "16px",
                  border: hasSolemnity ? "1.5px solid #D97706" : `1px solid ${theme.colors.border}`,
                  overflow: "hidden",
                  boxShadow: "0 4px 14px rgba(44, 26, 16, 0.05)",
                }}
              >
                {/* CABEÇALHO DO DIA */}
                <div
                  className="official-day-header"
                  style={{
                    background: hasSolemnity
                      ? "linear-gradient(135deg, #92400E 0%, #D97706 100%)"
                      : "linear-gradient(135deg, #3E2723 0%, #5A3E2B 100%)",
                    color: "#FDFBF7",
                    padding: "12px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                    <div
                      style={{
                        background: "rgba(255,255,255,0.14)",
                        border: "1px solid rgba(230, 199, 134, 0.5)",
                        borderRadius: "10px",
                        padding: "6px 11px",
                        textAlign: "center",
                        lineHeight: 1.05,
                        flexShrink: 0,
                      }}
                    >
                      <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "#E6C786" }}>{dayNum}</div>
                      <div style={{ fontSize: "0.66rem", fontWeight: 800, letterSpacing: "0.06em", marginTop: "2px" }}>
                        {monthShort}
                      </div>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.96rem", lineHeight: 1.25 }}>
                        {dayCelebration}
                      </div>
                      <div style={{ fontSize: "0.74rem", opacity: 0.88, textTransform: "capitalize", marginTop: "2px" }}>
                        {weekday} • {group.masses.length} {group.masses.length === 1 ? "celebração" : "celebrações"}
                      </div>
                    </div>
                  </div>
                  {hasSolemnity && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        background: "rgba(255,255,255,0.22)",
                        padding: "4px 9px",
                        borderRadius: "999px",
                        fontSize: "0.68rem",
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      <Sparkles size={12} /> Solenidade
                    </span>
                  )}
                </div>

                {/* HORÁRIOS E EQUIPES DO DIA */}
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {group.masses.map((mass, mIdx) => {
                    const confirmadas = mass.signups.filter((s: any) => s.status !== "RESERVA");
                    const hasMeInMass = Boolean(
                      currentUserId && confirmadas.some((s) => s.userId === currentUserId)
                    );

                    const roleGroups: Record<
                      string,
                      { items: { label: string; isMe: boolean }[]; priority: number; hasMe: boolean }
                    > = {};

                    confirmadas.forEach((s) => {
                      const roleLabel = formatRole(s.role, s.user?.name, s.userId);
                      const isMe = Boolean(currentUserId && s.userId === currentUserId);
                      if (!roleGroups[roleLabel]) {
                        roleGroups[roleLabel] = {
                          items: [],
                          priority: getRolePriority(roleLabel),
                          hasMe: false,
                        };
                      }
                      if (isMe) roleGroups[roleLabel].hasMe = true;
                      const shortName = formatServoName(s.user.name, s.userId);
                      roleGroups[roleLabel].items.push({
                        label: s.isSubstitution ? `${shortName} (Subst.)` : shortName,
                        isMe,
                      });
                    });

                    const orderedRoles = Object.entries(roleGroups).sort(
                      (a, b) => a[1].priority - b[1].priority
                    );

                    const timeStr = new Date(mass.date).toLocaleTimeString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      hour: "2-digit",
                      minute: "2-digit",
                    });

                    return (
                      <div
                        key={mass.id}
                        style={{
                          padding: "14px 16px",
                          borderTop: mIdx > 0 ? `1px solid ${theme.colors.borderLight}` : "none",
                          background: hasMeInMass ? "linear-gradient(180deg, #FFFDF7 0%, #FFFFFF 100%)" : undefined,
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        {/* Linha de Horário + Local + Total */}
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                background: "#F5EFE6",
                                color: theme.colors.primary,
                                border: `1px solid ${theme.colors.border}`,
                                padding: "4px 10px",
                                borderRadius: "8px",
                                fontWeight: 900,
                                fontSize: "0.88rem",
                              }}
                            >
                              <Clock size={14} strokeWidth={2.5} /> {timeStr}
                            </span>

                            {mass.local && (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  fontSize: "0.76rem",
                                  fontWeight: 700,
                                  color: theme.colors.textSecondary,
                                  background: "#FAF8F5",
                                  border: `1px solid ${theme.colors.borderLight}`,
                                  padding: "4px 9px",
                                  borderRadius: "8px",
                                }}
                              >
                                <MapPin size={12} color={theme.colors.secondary} /> {mass.local}
                              </span>
                            )}
                          </div>

                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              color: "#785A3C",
                            }}
                          >
                            <Users size={13} /> {confirmadas.length} escalados(as)
                          </span>
                        </div>

                        {/* Grade moderna de Funções */}
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                            gap: "8px",
                          }}
                        >
                          {orderedRoles.map(([roleName, info]) => {
                            const acc = getRoleAccent(roleName);
                            const isFullRow =
                              roleName.toLowerCase().includes("auxiliar") || info.items.length > 1;
                            const isMyRoleCard = info.hasMe;

                            return (
                              <div
                                key={roleName}
                                style={{
                                  gridColumn: isFullRow ? "1 / -1" : undefined,
                                  background: isMyRoleCard ? "#FFFBEB" : acc.bg,
                                  border: isMyRoleCard ? "2px solid #D97706" : `1px solid ${acc.border}`,
                                  boxShadow: isMyRoleCard ? "0 4px 12px rgba(217, 119, 6, 0.14)" : undefined,
                                  borderRadius: "10px",
                                  padding: "9px 11px",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "6px",
                                }}
                              >
                                <span
                                  style={{
                                    alignSelf: "flex-start",
                                    fontSize: "0.66rem",
                                    fontWeight: 900,
                                    textTransform: "uppercase",
                                    letterSpacing: "0.05em",
                                    color: isMyRoleCard ? "#92400E" : acc.text,
                                    background: isMyRoleCard ? "#FDE68A" : acc.badgeBg,
                                    padding: "2px 8px",
                                    borderRadius: "6px",
                                  }}
                                >
                                  {isFullRow && info.items.length > 1 && roleName === "Auxiliar"
                                    ? "Auxiliares"
                                    : roleName}
                                </span>
                                <div
                                  style={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    gap: "6px",
                                    alignItems: "center",
                                  }}
                                >
                                  {info.items.map((person, nIdx) => (
                                    <span
                                      key={`${person.label}-${nIdx}`}
                                      style={{
                                        display: "inline-block",
                                        whiteSpace: "nowrap",
                                        fontSize: "0.85rem",
                                        fontWeight: person.isMe ? 900 : 700,
                                        color: person.isMe ? "#FFFDF7" : theme.colors.textMain,
                                        background: person.isMe ? theme.colors.primaryGradient : "#FAF8F5",
                                        border: person.isMe ? "1.5px solid #C8A46B" : `1px solid ${theme.colors.borderLight}`,
                                        borderRadius: "8px",
                                        padding: "3px 10px",
                                        lineHeight: 1.3,
                                        boxShadow: person.isMe ? "0 2px 6px rgba(74, 50, 34, 0.22)" : undefined,
                                      }}
                                    >
                                      {person.isMe ? `★ ${person.label}` : person.label}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* RODAPÉ */}
      <div style={{ marginTop: "28px", textAlign: "center" }}>
        <p
          style={{
            margin: 0,
            fontSize: "0.78rem",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: theme.colors.primary,
            fontWeight: 800,
            fontFamily: "'Cinzel', Georgia, serif",
          }}
        >
          "Servir ao Altar com zelo e alegria"
        </p>
      </div>

      <style>{`
        @media print {
          @page { margin: 1cm; size: A4; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: white !important; }
          .document-container {
            box-shadow: none !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 !important;
            border: none !important;
            background: white !important;
          }
          .no-print { display: none !important; }
          .official-day-card { break-inside: avoid; page-break-inside: avoid; margin-bottom: 12px; }
        }
      `}</style>
    </div>
  );
}
