import { useState, useEffect, useMemo, useRef } from "react";
import { X, Share2, Download, Sparkles, Crown, Shield, HeartHandshake, GraduationCap, MapPin } from "lucide-react";
import { Mass } from "../types/types";
import { getMassPoints } from "../utils/ranking.utils";
import { formatRole, getUserGender } from "../constants/roles";
import { formatServoName } from "../utils/format.utils";
import { quizService } from "../services/quizService";
import { theme } from "../theme/theme";

interface YearReviewModalProps {
  masses: Mass[];
  userId: string;
  userName: string;
  onClose: () => void;
}

export function YearReviewModal({ masses, userId, userName, onClose }: YearReviewModalProps) {
  const posterRef = useRef<HTMLDivElement>(null);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [quizPointsYear, setQuizPointsYear] = useState(0);
  const [quizzesWonYear, setQuizzesWonYear] = useState(0);
  const [sharing, setSharing] = useState(false);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear]);
    for (const m of masses) {
      const myS = m.signups?.find((s) => s.userId === userId && s.present);
      if (myS) {
        const y = new Date(new Date(m.date).toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })).getFullYear();
        if (!isNaN(y)) yrs.add(y);
      }
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [masses, userId, currentYear]);

  useEffect(() => {
    let active = true;
    quizService
      .getQuizPoints({ year: selectedYear })
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const me = list.find((e) => e.userId === userId);
        setQuizPointsYear(me ? me.totalPoints : 0);
        setQuizzesWonYear(me?.items?.length || 0);
      })
      .catch(() => {
        if (active) {
          setQuizPointsYear(0);
          setQuizzesWonYear(0);
        }
      });
    return () => {
      active = false;
    };
  }, [selectedYear, userId]);

  const stats = useMemo(() => {
    const now = new Date();
    const gender = getUserGender(userId, userName);
    let presences = 0;
    let absences = 0;
    let massPoints = 0;
    let solemnities = 0;
    let substitutions = 0;
    const roleCounts: Record<string, number> = {};
    const localCounts: Record<string, number> = {};
    const activeMonths = new Set<number>();

    for (const m of masses || []) {
      if (m.name?.includes("Ajuste de Pontos")) continue;
      const d = new Date(m.date);
      const br = new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      if (br.getFullYear() !== selectedYear) continue;

      const mySignup = m.signups?.find(
        (s) => s.userId === userId && (s as any).status !== "RESERVA"
      );
      if (!mySignup) continue;

      const pts = m.points !== undefined && m.points !== null ? m.points : getMassPoints(m.date);

      if (mySignup.present) {
        presences += 1;
        massPoints += pts;
        activeMonths.add(br.getMonth());
        if (m.isSolemnity) solemnities += 1;
        if (mySignup.isSubstitution) substitutions += 1;

        const rLabel = formatRole(mySignup.role || "Auxiliar", gender);
        roleCounts[rLabel] = (roleCounts[rLabel] || 0) + 1;

        const loc = m.local || "Santuário";
        localCounts[loc] = (localCounts[loc] || 0) + 1;
      } else if (d < now) {
        absences += 1;
      }
    }

    const realized = presences + absences;
    const attendancePct = realized > 0 ? Math.round((presences / realized) * 100) : 100;

    const topRoleEntry = Object.entries(roleCounts).sort((a, b) => b[1] - a[1])[0];
    const topLocalEntry = Object.entries(localCounts).sort((a, b) => b[1] - a[1])[0];

    let titleBadge = "🌱 Iniciante do Altar";
    if (presences >= 50) titleBadge = "👑 Guardião(ã) do Altar";
    else if (presences >= 30) titleBadge = "⭐ Coluna do Santuário";
    else if (presences >= 15) titleBadge = "🛡️ Servo(a) Fiel";
    else if (presences >= 5) titleBadge = "🕯️ Servo(a) Dedicado(a)";

    return {
      presences,
      attendancePct,
      massPoints,
      totalPoints: massPoints + quizPointsYear,
      solemnities,
      substitutions,
      topRole: topRoleEntry ? `${topRoleEntry[0]} (${topRoleEntry[1]}x)` : "Auxiliar",
      topLocal: topLocalEntry ? topLocalEntry[0] : "Santuário",
      activeMonthsCount: activeMonths.size,
      titleBadge,
    };
  }, [masses, userId, userName, selectedYear, quizPointsYear]);

  const handleShareOrDownload = async (forceDownload = false) => {
    if (!posterRef.current || sharing) return;
    setSharing(true);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(posterRef.current, {
        backgroundColor: "#2C1A10",
        scale: 2.5,
        logging: false,
        useCORS: true,
      });

      const downloadCanvas = () => {
        const link = document.createElement("a");
        link.download = `meu-${selectedYear}-no-altar-${formatServoName(userName, userId).toLowerCase().replace(/\s+/g, "-")}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      };

      if (forceDownload) {
        downloadCanvas();
        setSharing(false);
        return;
      }

      canvas.toBlob(async (blob) => {
        if (!blob) {
          setSharing(false);
          return;
        }
        const file = new File([blob], `retrospectiva-${selectedYear}-altar.png`, { type: "image/png" });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: `Meu ${selectedYear} no Altar`,
              text: `Minha retrospectiva ${selectedYear} servindo no Santuário Santa Terezinha! ⛪✨`,
            });
          } catch {
            downloadCanvas();
          }
        } else {
          downloadCanvas();
        }
        setSharing(false);
      }, "image/png");
    } catch (err) {
      console.error("Erro ao gerar card da retrospectiva:", err);
      alert("Não foi possível gerar a imagem agora.");
      setSharing(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(18, 10, 6, 0.78)",
        zIndex: 10020,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "14px",
        backdropFilter: "blur(5px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "410px",
          maxHeight: "92vh",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        {/* BARRA SUPERIOR DE CONTROLES */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <div style={{ display: "flex", gap: "6px" }}>
            {availableYears.length > 1 &&
              availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  style={{
                    padding: "5px 12px",
                    borderRadius: "999px",
                    border: selectedYear === yr ? "1.5px solid #E6C786" : "1px solid rgba(255,255,255,0.25)",
                    background: selectedYear === yr ? "#4A3222" : "rgba(255,255,255,0.12)",
                    color: "#FFFFFF",
                    fontSize: "0.76rem",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {yr}
                </button>
              ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.18)",
              border: "1px solid rgba(255,255,255,0.28)",
              color: "#FFFFFF",
              width: 34,
              height: 34,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* CARD COMPARTILHÁVEL (POSTER CARMELITA) */}
        <div
          ref={posterRef}
          style={{
            background: "linear-gradient(160deg, #3A2416 0%, #4A3222 48%, #26160D 100%)",
            borderRadius: "22px",
            padding: "22px 18px 20px",
            border: "2px solid #C8A46B",
            boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
            color: "#FDFBF7",
            position: "relative",
            overflow: "hidden",
            boxSizing: "border-box",
          }}
        >
          {/* Moldura dourada sutil interna */}
          <div
            style={{
              border: "1px solid rgba(230, 199, 134, 0.32)",
              borderRadius: "16px",
              padding: "18px 14px 16px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                background: "rgba(230, 199, 134, 0.16)",
                border: "1px solid rgba(230, 199, 134, 0.42)",
                borderRadius: "999px",
                padding: "3px 11px",
                fontSize: "0.64rem",
                fontWeight: 800,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                color: "#F3D99B",
                marginBottom: "8px",
              }}
            >
              <Sparkles size={11} />
              <span>Retrospectiva {selectedYear}</span>
            </div>

            <div style={{ fontSize: "0.68rem", color: "#D9C3A3", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Santuário Santa Terezinha • Servos do Altar
            </div>

            <h2
              style={{
                margin: "6px 0 4px",
                fontSize: "1.45rem",
                fontWeight: 900,
                color: "#FFF9EE",
                letterSpacing: "-0.02em",
              }}
            >
              {formatServoName(userName, userId)}
            </h2>

            <div
              style={{
                display: "inline-block",
                background: "linear-gradient(90deg, #B8925A 0%, #D4AF72 100%)",
                color: "#26160D",
                fontWeight: 900,
                fontSize: "0.73rem",
                padding: "3px 12px",
                borderRadius: "999px",
                marginBottom: "16px",
              }}
            >
              {stats.titleBadge}
            </div>

            {/* DESTAQUE CENTRAL: TOTAL DE MISSAS SERVIDAS */}
            <div
              style={{
                background: "#FAF8F5",
                color: theme.colors.primary,
                borderRadius: "16px",
                padding: "16px 12px",
                marginBottom: "12px",
                border: "1.5px solid #E6C786",
                boxShadow: "0 8px 20px rgba(0,0,0,0.18)",
              }}
            >
              <div style={{ fontSize: "2.45rem", fontWeight: 900, lineHeight: 1, color: "#4A3222" }}>
                {stats.presences}
              </div>
              <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#6A4932", marginTop: "4px" }}>
                {stats.presences === 1 ? "Santa Missa Servida em " : "Santas Missas Servidas em "}
                {selectedYear}
              </div>
              <div style={{ fontSize: "0.71rem", color: "#166534", fontWeight: 800, marginTop: "4px" }}>
                ✓ {stats.attendancePct}% de assiduidade • {stats.activeMonthsCount}{" "}
                {stats.activeMonthsCount === 1 ? "mês ativo" : "meses ativos"}
              </div>
            </div>

            {/* GRADE 2x2 DE CONQUISTAS DO ANO */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px",
                textAlign: "left",
                marginBottom: "14px",
              }}
            >
              <div
                style={{
                  background: "rgba(255, 250, 242, 0.1)",
                  border: "1px solid rgba(230, 199, 134, 0.28)",
                  borderRadius: "12px",
                  padding: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.64rem", color: "#E6C786", fontWeight: 800, textTransform: "uppercase" }}>
                  <Crown size={12} /> Função Principal
                </div>
                <div style={{ fontSize: "0.83rem", fontWeight: 800, color: "#FFFFFF", marginTop: "4px", lineHeight: 1.25 }}>
                  {stats.topRole}
                </div>
              </div>

              <div
                style={{
                  background: "rgba(255, 250, 242, 0.1)",
                  border: "1px solid rgba(230, 199, 134, 0.28)",
                  borderRadius: "12px",
                  padding: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.64rem", color: "#E6C786", fontWeight: 800, textTransform: "uppercase" }}>
                  <Shield size={12} /> Pontuação Anual
                </div>
                <div style={{ fontSize: "0.86rem", fontWeight: 900, color: "#FFFFFF", marginTop: "3px" }}>
                  {stats.totalPoints} pts
                </div>
                <div style={{ fontSize: "0.64rem", color: "#E5D3B3", fontWeight: 600 }}>
                  ⛪ {stats.massPoints} pres.
                  {quizPointsYear > 0 ? ` + 🎓 ${quizPointsYear} quiz` : ""}
                </div>
              </div>

              <div
                style={{
                  background: "rgba(255, 250, 242, 0.1)",
                  border: "1px solid rgba(230, 199, 134, 0.28)",
                  borderRadius: "12px",
                  padding: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.64rem", color: "#E6C786", fontWeight: 800, textTransform: "uppercase" }}>
                  <HeartHandshake size={12} /> Apoio & Festas
                </div>
                <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#FFFFFF", marginTop: "4px", lineHeight: 1.25 }}>
                  {stats.substitutions} subst. • {stats.solemnities} solen.
                </div>
              </div>

              <div
                style={{
                  background: "rgba(255, 250, 242, 0.1)",
                  border: "1px solid rgba(230, 199, 134, 0.28)",
                  borderRadius: "12px",
                  padding: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.64rem", color: "#E6C786", fontWeight: 800, textTransform: "uppercase" }}>
                  {quizzesWonYear > 0 ? <GraduationCap size={12} /> : <MapPin size={12} />}
                  {quizzesWonYear > 0 ? "Formação" : "Altar Principal"}
                </div>
                <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "#FFFFFF", marginTop: "4px", lineHeight: 1.25 }}>
                  {quizzesWonYear > 0
                    ? `${quizzesWonYear} ${quizzesWonYear === 1 ? "quiz acertado" : "quizzes acertados"}`
                    : stats.topLocal}
                </div>
              </div>
            </div>

            <div style={{ fontSize: "0.72rem", fontStyle: "italic", color: "#E8D5B5", lineHeight: 1.4 }}>
              “Servir ao Altar é estar mais perto do Coração de Jesus.”
            </div>
          </div>
        </div>

        {/* BOTÕES DE COMPARTILHAR / BAIXAR */}
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            disabled={sharing}
            onClick={() => handleShareOrDownload(false)}
            style={{
              flex: 1,
              padding: "12px",
              borderRadius: "12px",
              border: "1.5px solid #E6C786",
              background: "linear-gradient(135deg, #B8925A 0%, #8C6530 100%)",
              color: "#FFFFFF",
              fontWeight: 900,
              fontSize: "0.88rem",
              cursor: sharing ? "wait" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "7px",
              boxShadow: "0 6px 18px rgba(0,0,0,0.3)",
            }}
          >
            <Share2 size={16} />
            <span>{sharing ? "Gerando card..." : "Compartilhar Card"}</span>
          </button>

          <button
            type="button"
            disabled={sharing}
            onClick={() => handleShareOrDownload(true)}
            title="Baixar imagem PNG"
            style={{
              padding: "12px 14px",
              borderRadius: "12px",
              border: "1px solid rgba(255,255,255,0.28)",
              background: "rgba(255,255,255,0.14)",
              color: "#FFFFFF",
              fontWeight: 800,
              cursor: sharing ? "wait" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Download size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

