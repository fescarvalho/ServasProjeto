import { useState, useEffect, useMemo } from "react";
import { Mass } from "../types/types";
import {
  X,
  BarChart2,
  Calendar,
  Trophy,
  Download,
  Users,
  CheckCircle2,
  Repeat,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { getMassPoints } from "../utils/ranking.utils";
import { formatRole } from "../constants/roles";
import { formatServoName, registerUsersFromMasses, getRoleWeight } from "../utils/format.utils";
import { quizService, MonthlyQuizBonusItem, MonthlyQuizPointsEntry } from "../services/quizService";
import { theme } from "../theme/theme";

interface StatisticsModalProps {
  masses: Mass[];
  onClose: () => void;
}

type PeriodMode = "MONTH" | "YEAR";
type SortMode = "RANKING" | "PRESENCES" | "PERCENT" | "NAME";

interface ServoStatItem {
  userId: string;
  name: string;
  presencas: number;
  faltas: number;
  escalas: number;
  futureScales: number;
  specialPresences: number;
  substitutions: number;
  massScore: number;
  quizPoints: number;
  quizBonuses: MonthlyQuizBonusItem[];
  score: number;
  roles: Record<string, number>;
  scheduledRoles: Record<string, number>;
}

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function StatisticsModal({ masses, onClose }: StatisticsModalProps) {
  registerUsersFromMasses(masses);
  const nowBr = useMemo(
    () => new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })),
    []
  );
  const [periodMode, setPeriodMode] = useState<PeriodMode>("MONTH");
  const [selectedMonth, setSelectedMonth] = useState(nowBr.getMonth());
  const [selectedYear, setSelectedYear] = useState(nowBr.getFullYear());
  const [sortMode, setSortMode] = useState<SortMode>("RANKING");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [quizPointsList, setQuizPointsList] = useState<MonthlyQuizPointsEntry[]>([]);

  useEffect(() => {
    let active = true;
    const params =
      periodMode === "MONTH"
        ? { year: selectedYear, month: selectedMonth }
        : { year: selectedYear };
    quizService
      .getQuizPoints(params)
      .then((res) => {
        if (active && Array.isArray(res)) setQuizPointsList(res);
      })
      .catch(() => {
        if (active) setQuizPointsList([]);
      });
    return () => {
      active = false;
    };
  }, [periodMode, selectedMonth, selectedYear]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([2025, 2026, nowBr.getFullYear()]);
    for (const m of masses) {
      const d = new Date(m.date);
      if (!isNaN(d.getTime())) {
        const br = new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
        yrs.add(br.getFullYear());
      }
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [masses, nowBr]);

  const { stats, summary } = useMemo(() => {
    const data: Record<string, ServoStatItem> = {};
    const hoje = new Date();

    const filteredMasses = masses.filter((m) => {
      if (m.name?.includes("Ajuste de Pontos")) return false;
      const d = new Date(m.date);
      const brDate = new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      if (brDate.getFullYear() !== selectedYear) return false;
      if (periodMode === "MONTH" && brDate.getMonth() !== selectedMonth) return false;
      return true;
    });

    let pastMassesCount = 0;
    let totalPresencesAll = 0;
    let totalAbsencesAll = 0;
    let totalSubstitutionsAll = 0;

    filteredMasses.forEach((mass) => {
      const massDate = new Date(mass.date);
      const isPast = massDate < hoje;
      if (isPast) pastMassesCount += 1;

      const points =
        mass.points !== undefined && mass.points !== null
          ? mass.points
          : getMassPoints(mass.date, mass.local);

      mass.signups.forEach((signup) => {
        if ((signup as any).status === "RESERVA") return;

        const uid = signup.userId;
        const uName = signup.user?.name || "Servo(a)";
        if (uName === "Serva Teste" || uName === "serva teste2" || uName === "Servo(a)") {
          return;
        }

        if (!data[uid]) {
          data[uid] = {
            userId: uid,
            name: formatServoName(uName, uid),
            presencas: 0,
            faltas: 0,
            escalas: 0,
            futureScales: 0,
            specialPresences: 0,
            substitutions: 0,
            massScore: 0,
            quizPoints: 0,
            quizBonuses: [],
            score: 0,
            roles: {},
            scheduledRoles: {},
          };
        }

        data[uid].escalas += 1;

        if (signup.present) {
          data[uid].presencas += 1;
          data[uid].massScore += points;
          data[uid].score += points;
          totalPresencesAll += 1;
          if (points >= 2) {
            data[uid].specialPresences += 1;
          }
          if (signup.isSubstitution) {
            data[uid].substitutions += 1;
            totalSubstitutionsAll += 1;
          }
          const formattedRole = formatRole(signup.role || "Auxiliar", uName, uid);
          data[uid].roles[formattedRole] = (data[uid].roles[formattedRole] || 0) + 1;
        } else if (isPast) {
          data[uid].faltas += 1;
          totalAbsencesAll += 1;
        } else {
          data[uid].futureScales += 1;
          if (mass.published || signup.role) {
            const schedRole = formatRole(signup.role || "Auxiliar", uName, uid);
            data[uid].scheduledRoles[schedRole] = (data[uid].scheduledRoles[schedRole] || 0) + 1;
          }
        }
      });
    });

    // Soma pontos de quizzes de reciclagem acertados no período (mensal ou anual)
    quizPointsList.forEach((entry) => {
      if (!entry || entry.totalPoints <= 0) return;
      if (!data[entry.userId]) {
        data[entry.userId] = {
          userId: entry.userId,
          name: formatServoName(entry.userName, entry.userId),
          presencas: 0,
          faltas: 0,
          escalas: 0,
          futureScales: 0,
          specialPresences: 0,
          substitutions: 0,
          massScore: 0,
          quizPoints: 0,
          quizBonuses: [],
          score: 0,
          roles: {},
          scheduledRoles: {},
        };
      }
      data[entry.userId].quizPoints += entry.totalPoints;
      data[entry.userId].score += entry.totalPoints;
      data[entry.userId].quizBonuses = entry.items || [];
    });

    const list = Object.values(data);
    const totalRealizedSlots = totalPresencesAll + totalAbsencesAll;
    const avgAttendance =
      totalRealizedSlots > 0 ? Math.round((totalPresencesAll / totalRealizedSlots) * 100) : 100;

    const topByScales = [...list]
      .filter((i) => i.presencas > 0)
      .sort((a, b) => b.presencas - a.presencas || b.score - a.score)[0] || null;

    const topBySubstitutions = [...list]
      .filter((i) => i.substitutions > 0)
      .sort((a, b) => b.substitutions - a.substitutions || b.presencas - a.presencas)[0] || null;

    return {
      stats: list,
      summary: {
        totalMasses: filteredMasses.length,
        pastMassesCount,
        totalPresencesAll,
        totalAbsencesAll,
        totalSubstitutionsAll,
        avgAttendance,
        topByScales,
        topBySubstitutions,
      },
    };
  }, [masses, periodMode, selectedMonth, selectedYear, quizPointsList]);

  // Ranking oficial seguindo a escada de mérito: 1º Pontos, 2º Escalas totais, 3º Substituições, 4º Escalas 2+ pts, 5º Menos faltas
  const officialRanked = useMemo(() => {
    return [...stats]
      .filter((s) => s.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.presencas !== a.presencas) return b.presencas - a.presencas;
        if (b.substitutions !== a.substitutions) return b.substitutions - a.substitutions;
        if (b.specialPresences !== a.specialPresences) return b.specialPresences - a.specialPresences;
        if (a.faltas !== b.faltas) return a.faltas - b.faltas;
        return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
      });
  }, [stats]);

  const sortedData = useMemo(() => {
    const copy = [...stats];
    if (sortMode === "NAME") {
      return copy.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
    }
    if (sortMode === "PRESENCES") {
      return copy.sort((a, b) => {
        if (b.presencas !== a.presencas) return b.presencas - a.presencas;
        if (b.score !== a.score) return b.score - a.score;
        if (a.faltas !== b.faltas) return a.faltas - b.faltas;
        return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
      });
    }
    if (sortMode === "PERCENT") {
      return copy.sort((a, b) => {
        const pa = a.presencas + a.faltas > 0 ? a.presencas / (a.presencas + a.faltas) : 0;
        const pb = b.presencas + b.faltas > 0 ? b.presencas / (b.presencas + b.faltas) : 0;
        if (pb !== pa) return pb - pa;
        return b.presencas - a.presencas;
      });
    }
    // RANKING
    return copy.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.presencas !== a.presencas) return b.presencas - a.presencas;
      if (b.specialPresences !== a.specialPresences) return b.specialPresences - a.specialPresences;
      if (a.faltas !== b.faltas) return a.faltas - b.faltas;
      return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    });
  }, [stats, sortMode]);

  const periodLabel =
    periodMode === "YEAR"
      ? `Acumulado Anual — ${selectedYear}`
      : `${MONTHS[selectedMonth]} de ${selectedYear}`;

  const handleExportPDF = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.setTextColor(74, 50, 34);
    doc.text(
      periodMode === "YEAR"
        ? `Ranking e Relatório Anual — ${selectedYear}`
        : `Relatório Mensal de Assiduidade — ${MONTHS[selectedMonth]}/${selectedYear}`,
      14,
      18
    );

    doc.setFontSize(9.5);
    doc.setTextColor(90);
    doc.text(
      `Gerado em: ${new Date().toLocaleDateString("pt-BR")} • Missas realizadas: ${summary.pastMassesCount} (${summary.totalMasses} cadastradas) • Taxa geral de presença: ${summary.avgAttendance}%`,
      14,
      25
    );
    if (summary.topByScales) {
      doc.text(
        `Mais escalas no período: ${summary.topByScales.name} (${summary.topByScales.presencas} presenças / ${summary.topByScales.score} pts)`,
        14,
        31
      );
    }

    const rows = sortedData.map((s, idx) => {
      const realized = s.presencas + s.faltas;
      const pct = realized > 0 ? `${Math.round((s.presencas / realized) * 100)}%` : "100%";
      const rolesStr = Object.entries(s.roles)
        .map(([r, q]) => `${q}x ${r}`)
        .join(", ");
      return [
        `${idx + 1}º`,
        s.name,
        String(s.presencas),
        String(s.faltas),
        pct,
        `${s.massScore} pts`,
        s.quizPoints > 0 ? `+${s.quizPoints} pts` : "0",
        `${s.score} pts`,
        rolesStr || "-",
      ];
    });

    autoTable(doc, {
      startY: 37,
      head: [["#", "Servo(a)", "Pres.", "Faltas", "%", "Pts Missa", "Pts Quiz", "Total", "Funções Exercidas"]],
      body: rows.length > 0 ? rows : [["-", "Sem registros no período", "0", "0", "-", "0", "0", "0", "-"]],
      headStyles: { fillColor: [74, 50, 34], fontSize: 8 },
      styles: { fontSize: 7.8, cellPadding: 2.8 },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        2: { cellWidth: 12, halign: "center" },
        3: { cellWidth: 12, halign: "center" },
        4: { cellWidth: 12, halign: "center" },
        5: { cellWidth: 16, halign: "right" },
        6: { cellWidth: 15, halign: "right" },
        7: { cellWidth: 16, halign: "right", fontStyle: "bold" },
      },
    });

    const slug =
      periodMode === "YEAR"
        ? `ranking-anual-${selectedYear}.pdf`
        : `relatorio-${MONTHS[selectedMonth].toLowerCase()}-${selectedYear}.pdf`;
    doc.save(slug);
  };

  const podiumTop3 = officialRanked.slice(0, 3);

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
        zIndex: 1000,
        padding: "12px",
        backdropFilter: "blur(3px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "#FAF8F5",
          width: "100%",
          maxWidth: "860px",
          borderRadius: "18px",
          maxHeight: "88vh",
          overflowY: "auto",
          overflowX: "hidden",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
          boxSizing: "border-box",
          boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
          border: `1px solid ${theme.colors.border}`,
        }}
      >
        {/* HEADER STICKY */}
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 20,
            padding: "14px 16px",
            background: theme.colors.primaryGradient,
            color: "#FFFFFF",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <div
              style={{
                background: "rgba(255,255,255,0.18)",
                padding: "8px",
                borderRadius: "10px",
                display: "flex",
                flexShrink: 0,
              }}
            >
              <BarChart2 size={20} color="#FFFFFF" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ margin: 0, fontSize: "1.02rem", fontWeight: 800, color: "#FFFFFF", lineHeight: 1.2 }}>
                Relatório Geral & Ranking Anual
              </div>
              <div style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.88)", marginTop: "2px" }}>
                {periodLabel}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
            {sortedData.length > 0 && (
              <button
                type="button"
                onClick={handleExportPDF}
                style={{
                  background: "rgba(255,255,255,0.2)",
                  border: "1px solid rgba(255,255,255,0.35)",
                  color: "#FFFFFF",
                  padding: "6px 11px",
                  borderRadius: "8px",
                  fontSize: "0.76rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <Download size={14} />
                <span>PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.18)",
                border: "none",
                borderRadius: "50%",
                width: 30,
                height: 30,
                cursor: "pointer",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* CONTEÚDO INTERNO */}
        <div
          style={{
            boxSizing: "border-box",
          }}
        >
          {/* BARRA DE MODO (MENSAL vs ANUAL) + FILTROS */}
          <div
            style={{
              padding: "12px 14px",
              background: "#FFFFFF",
              borderBottom: "1px solid #ECE6DA",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              boxSizing: "border-box",
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setPeriodMode("MONTH")}
                style={{
                  padding: "8px 10px",
                  borderRadius: "10px",
                  border: periodMode === "MONTH" ? `2px solid ${theme.colors.primary}` : "1px solid #E5DEC9",
                  background: periodMode === "MONTH" ? "#F7F5F0" : "#FFFFFF",
                  color: periodMode === "MONTH" ? theme.colors.primary : "#666",
                  fontWeight: 800,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Calendar size={15} />
                <span>Visão Mensal</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeriodMode("YEAR");
                  setSortMode("RANKING");
                }}
                style={{
                  padding: "8px 10px",
                  borderRadius: "10px",
                  border: periodMode === "YEAR" ? "2px solid #B45309" : "1px solid #E5DEC9",
                  background: periodMode === "YEAR" ? "#FEF3C7" : "#FFFFFF",
                  color: periodMode === "YEAR" ? "#92400E" : "#666",
                  fontWeight: 800,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Trophy size={15} />
                <span>Ranking Anual</span>
              </button>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {periodMode === "MONTH" && (
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  style={{
                    padding: "7px 9px",
                    borderRadius: "8px",
                    border: "1px solid #DDD4C2",
                    flex: "1 1 130px",
                    minWidth: 0,
                    fontSize: "0.82rem",
                    fontWeight: 600,
                  }}
                >
                  {MONTHS.map((m, index) => (
                    <option key={index} value={index}>
                      {m}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                style={{
                  padding: "7px 9px",
                  borderRadius: "8px",
                  border: "1px solid #DDD4C2",
                  width: periodMode === "YEAR" ? "130px" : "95px",
                  fontSize: "0.82rem",
                  fontWeight: 700,
                }}
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                style={{
                  padding: "7px 9px",
                  borderRadius: "8px",
                  border: "1px solid #DDD4C2",
                  flex: "1 1 165px",
                  minWidth: 0,
                  fontSize: "0.82rem",
                  fontWeight: 600,
                }}
              >
                <option value="RANKING">Ordenar: 🏆 Ranking (Pontos)</option>
                <option value="PRESENCES">Ordenar: 📅 Mais Escalas Servidas</option>
                <option value="PERCENT">Ordenar: ✅ % Assiduidade</option>
                <option value="NAME">Ordenar: 🔤 Ordem Alfabética</option>
              </select>
            </div>
          </div>

          <div
            style={{
              padding: "14px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              boxSizing: "border-box",
            }}
          >
            {/* 4 CARDS DE RESUMO (KPIs) */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                gap: "10px",
              }}
            >
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5DEC9",
                  borderRadius: "12px",
                  padding: "11px 12px",
                }}
              >
                <div style={{ fontSize: "0.7rem", fontWeight: 800, color: "#8C7360", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "5px" }}>
                  <Calendar size={13} />
                  <span>Missas & Escalas</span>
                </div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#4A3222", marginTop: "3px" }}>
                  {summary.pastMassesCount} <span style={{ fontSize: "0.76rem", fontWeight: 600, color: "#785A3C" }}>missas realizadas</span>
                </div>
                <div style={{ fontSize: "0.72rem", color: "#8C7360", marginTop: "2px" }}>
                  {summary.totalPresencesAll} participações confirmadas ({summary.totalMasses} missas no período)
                </div>
              </div>

              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5DEC9",
                  borderRadius: "12px",
                  padding: "11px 12px",
                }}
              >
                <div style={{ fontSize: "0.7rem", fontWeight: 800, color: "#166534", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "5px" }}>
                  <CheckCircle2 size={13} />
                  <span>Assiduidade Geral</span>
                </div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#166534", marginTop: "3px" }}>
                  {summary.avgAttendance}%
                </div>
                <div style={{ fontSize: "0.72rem", color: "#666", marginTop: "2px" }}>
                  {summary.totalPresencesAll} presenças • {summary.totalAbsencesAll} faltas
                </div>
              </div>

              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5DEC9",
                  borderRadius: "12px",
                  padding: "11px 12px",
                }}
              >
                <div style={{ fontSize: "0.7rem", fontWeight: 800, color: "#B45309", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "5px" }}>
                  <Users size={13} />
                  <span>Mais Escalas Servidas</span>
                </div>
                <div
                  style={{
                    fontSize: "0.9rem",
                    fontWeight: 900,
                    color: "#4A3222",
                    marginTop: "4px",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                  title={summary.topByScales?.name || ""}
                >
                  {summary.topByScales ? summary.topByScales.name : "—"}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#92400E", fontWeight: 700, marginTop: "2px" }}>
                  {summary.topByScales
                    ? `${summary.topByScales.presencas} missas servidas (${summary.topByScales.score} pts)`
                    : "Sem presenças ainda"}
                </div>
              </div>

              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5DEC9",
                  borderRadius: "12px",
                  padding: "11px 12px",
                }}
              >
                <div style={{ fontSize: "0.7rem", fontWeight: 800, color: "#6D28D9", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "5px" }}>
                  <Repeat size={13} />
                  <span>Apoio em Substituições</span>
                </div>
                <div
                  style={{
                    fontSize: "0.9rem",
                    fontWeight: 900,
                    color: "#4A3222",
                    marginTop: "4px",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                  title={summary.topBySubstitutions?.name || ""}
                >
                  {summary.topBySubstitutions ? summary.topBySubstitutions.name : "—"}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 700, marginTop: "2px" }}>
                  {summary.topBySubstitutions
                    ? `${summary.topBySubstitutions.substitutions} substituição(ões) • ${summary.totalSubstitutionsAll} no total`
                    : "Nenhuma substituição no período"}
                </div>
              </div>
            </div>

            {/* PÓDIO TOP 3 (Destaque especial no Ranking Anual ou quando ordenado por Ranking) */}
            {podiumTop3.length > 0 && (periodMode === "YEAR" || sortMode === "RANKING") && (
              <div
                style={{
                  background: "linear-gradient(135deg, #FFFBF0 0%, #FDF2D6 100%)",
                  border: "1.5px solid #E6C77E",
                  borderRadius: "14px",
                  padding: "12px 14px",
                }}
              >
                <div style={{ fontSize: "0.74rem", fontWeight: 800, color: "#8C6530", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Trophy size={14} />
                  <span>
                    {periodMode === "YEAR"
                      ? `Pódio Anual ${selectedYear} (Geral)`
                      : `Top 3 de ${MONTHS[selectedMonth]}/${selectedYear}`}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "8px" }}>
                  {podiumTop3.map((item, idx) => {
                    const medal = idx === 0 ? "🥇 1º" : idx === 1 ? "🥈 2º" : "🥉 3º";
                    return (
                      <div
                        key={item.userId}
                        style={{
                          background: "#FFFFFF",
                          border: idx === 0 ? "1.5px solid #D97706" : "1px solid #E5DEC9",
                          borderRadius: "10px",
                          padding: "9px 11px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontSize: "0.76rem", fontWeight: 900, color: idx === 0 ? "#B45309" : "#5C4028" }}>
                            {medal}
                          </span>
                          <span style={{ fontSize: "0.76rem", fontWeight: 900, color: "#4A3222", background: "#FEF3C7", padding: "2px 7px", borderRadius: "999px" }}>
                            {item.score} pts
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: "0.86rem",
                            fontWeight: 800,
                            color: "#333",
                            marginTop: "4px",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={item.name}
                        >
                          {item.name}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#785A3C", marginTop: "3px", fontWeight: 700 }}>
                          ⛪ {item.massScore} pts presenças
                          {item.quizPoints > 0 && (
                            <span style={{ color: "#6B21A8", fontWeight: 800 }}>
                              {" "}
                              + 🎓 {item.quizPoints} pts quiz
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "0.7rem", color: "#8C7360", marginTop: "2px" }}>
                          {item.presencas} escalas servidas • {item.faltas} faltas
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* LISTA INTERATIVA DE RANKING + RAIO-X DE FUNÇÕES EXERCIDAS */}
            {sortedData.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  color: "#999",
                  padding: "40px 20px",
                  background: "#FFFFFF",
                  borderRadius: "14px",
                  border: "1px dashed #DDD",
                }}
              >
                <Calendar size={38} style={{ opacity: 0.25, marginBottom: 8 }} />
                <p style={{ margin: 0, fontWeight: 600 }}>Sem dados registrados neste período.</p>
              </div>
            ) : (
              <div
                style={{
                  background: "#FFFFFF",
                  borderRadius: "16px",
                  border: "1px solid #E5DEC9",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    padding: "10px 14px",
                    background: "#F5EFE6",
                    borderBottom: "1px solid #E5DEC9",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontSize: "0.75rem", color: "#4A3222", fontWeight: 800 }}>
                    👆 Toque em qualquer servo(a) para abrir o detalhamento de cada função exercida
                  </span>
                  <span style={{ fontSize: "0.7rem", color: "#785A3C", fontWeight: 700 }}>
                    {sortedData.length} {sortedData.length === 1 ? "membro" : "membros"}
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column" }}>
                  {sortedData.map((s, i) => {
                    const totalRealizadas = s.presencas + s.faltas;
                    const percent =
                      totalRealizadas > 0
                        ? Math.round((s.presencas / totalRealizadas) * 100)
                        : 100;
                    const pctColor =
                      percent < 50 ? "#DC2626" : percent < 80 ? "#D97706" : "#16A34A";
                    const isExpanded = expandedUserId === s.userId;
                    const roleEntries = Object.entries(s.roles).sort((a, b) => {
                      if (b[1] !== a[1]) return b[1] - a[1];
                      return getRoleWeight(a[0]) - getRoleWeight(b[0]);
                    });
                    const scheduledEntries = Object.entries(s.scheduledRoles).sort((a, b) => {
                      if (b[1] !== a[1]) return b[1] - a[1];
                      return getRoleWeight(a[0]) - getRoleWeight(b[0]);
                    });

                    return (
                      <ServoRankingRow
                        key={s.userId}
                        index={i}
                        item={s}
                        percent={percent}
                        pctColor={pctColor}
                        isExpanded={isExpanded}
                        roleEntries={roleEntries}
                        scheduledEntries={scheduledEntries}
                        onToggle={() => setExpandedUserId(isExpanded ? null : s.userId)}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function getRoleVisualStyle(roleName: string) {
  const norm = roleName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (norm.includes("cerimonia")) {
    return {
      icon: "👑",
      barGradient: "linear-gradient(90deg, #B45309 0%, #F59E0B 100%)",
      badgeBg: "#FEF3C7",
      badgeBorder: "#FDE68A",
      badgeText: "#92400E",
    };
  }
  if (norm.includes("librifer")) {
    return {
      icon: "📖",
      barGradient: "linear-gradient(90deg, #4A3222 0%, #8C6530 100%)",
      badgeBg: "#F5EFE6",
      badgeBorder: "#DFD3C0",
      badgeText: "#4A3222",
    };
  }
  if (norm.includes("turifer")) {
    return {
      icon: "🔥",
      barGradient: "linear-gradient(90deg, #7C2D12 0%, #C2410C 100%)",
      badgeBg: "#FFEDD5",
      badgeBorder: "#FED7AA",
      badgeText: "#9A3412",
    };
  }
  if (norm.includes("navet")) {
    return {
      icon: "⚱️",
      barGradient: "linear-gradient(90deg, #78350F 0%, #B8925A 100%)",
      badgeBg: "#FAF4EA",
      badgeBorder: "#E6D5B8",
      badgeText: "#78350F",
    };
  }
  return {
    icon: "🕯️",
    barGradient: "linear-gradient(90deg, #5A3E2B 0%, #9C7A5B 100%)",
    badgeBg: "#FAF8F5",
    badgeBorder: "#E5DEC9",
    badgeText: "#5A4332",
  };
}

function ServoRankingRow({
  index,
  item,
  percent,
  pctColor,
  isExpanded,
  roleEntries,
  scheduledEntries,
  onToggle,
}: {
  index: number;
  item: ServoStatItem;
  percent: number;
  pctColor: string;
  isExpanded: boolean;
  roleEntries: [string, number][];
  scheduledEntries: [string, number][];
  onToggle: () => void;
}) {
  const rankDisplay =
    index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}º`;

  return (
    <div
      style={{
        borderBottom: "1px solid #EFECE6",
        background: isExpanded ? "#FFFDF8" : "#FFFFFF",
        transition: "background 0.2s ease",
      }}
    >
      {/* LINHA PRINCIPAL CLICÁVEL */}
      <div
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        style={{
          padding: "12px 14px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
        }}
      >
        {/* Esquerda: Posição + Nome + Métricas rápidas */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: "30px",
              height: "30px",
              borderRadius: "9px",
              background: index < 3 ? "#FEF3C7" : "#F5EFE6",
              border: index < 3 ? "1px solid #FDE68A" : "1px solid #E5DEC9",
              color: index < 3 ? "#92400E" : "#5A4332",
              fontWeight: 900,
              fontSize: index < 3 ? "0.95rem" : "0.76rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {rankDisplay}
          </div>

          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontWeight: 800,
                fontSize: "0.9rem",
                color: theme.colors.textMain,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {item.name}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                flexWrap: "wrap",
                marginTop: "3px",
                fontSize: "0.72rem",
                fontWeight: 700,
              }}
            >
              <span style={{ color: "#166534" }}>
                ✓ {item.presencas} {item.presencas === 1 ? "presença" : "presenças"} ({item.massScore} pts)
              </span>
              {item.quizPoints > 0 && (
                <span style={{ color: "#6B21A8", fontWeight: 800 }}>
                  • 🎓 +{item.quizPoints} pts quiz
                </span>
              )}
              {item.faltas > 0 && (
                <span style={{ color: "#DC2626" }}>
                  • {item.faltas} {item.faltas === 1 ? "falta" : "faltas"}
                </span>
              )}
              <span style={{ color: pctColor }}>• {percent}%</span>
            </div>
          </div>
        </div>

        {/* Direita: Pontos + Botão Funções */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          <div
            style={{
              background: "#F5EFE6",
              border: "1px solid #DFD3C0",
              color: theme.colors.primary,
              padding: "4px 10px",
              borderRadius: "999px",
              fontWeight: 900,
              fontSize: "0.82rem",
              whiteSpace: "nowrap",
            }}
          >
            {item.score} <span style={{ fontSize: "0.66rem", fontWeight: 700 }}>pts</span>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "3px",
              padding: "5px 8px",
              borderRadius: "8px",
              background: isExpanded ? theme.colors.primaryFill : theme.colors.surfaceSubtle,
              color: isExpanded ? "#FFFFFF" : "#785A3C",
              border: `1px solid ${isExpanded ? theme.colors.primary : "#E5DEC9"}`,
              fontSize: "0.7rem",
              fontWeight: 800,
            }}
          >
            <span>Funções</span>
            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </div>
        </div>
      </div>

      {/* PAINEL EXPANDIDO: RAIO-X COMPLETO DE CADA FUNÇÃO EXERCIDA */}
      {isExpanded && (
        <div
          style={{
            padding: "0 14px 14px 14px",
          }}
        >
          <div
            style={{
              background: "#FAF6F0",
              border: "1px solid #E5DEC9",
              borderRadius: "12px",
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            {/* COMPOSIÇÃO SEPARADA DA PONTUAÇÃO: PRESENÇAS vs QUIZ = TOTAL */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "6px",
              }}
            >
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5DEC9",
                  borderRadius: "9px",
                  padding: "7px 8px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#166534", textTransform: "uppercase" }}>
                  ⛪ Presenças
                </div>
                <div style={{ fontSize: "0.88rem", fontWeight: 900, color: "#166534", marginTop: "2px" }}>
                  {item.massScore} pts
                </div>
              </div>

              <div
                style={{
                  background: "#FAF5FF",
                  border: "1px solid #D8B4FE",
                  borderRadius: "9px",
                  padding: "7px 8px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#6B21A8", textTransform: "uppercase" }}>
                  🎓 Quizzes
                </div>
                <div style={{ fontSize: "0.88rem", fontWeight: 900, color: "#6B21A8", marginTop: "2px" }}>
                  +{item.quizPoints} pts
                </div>
              </div>

              <div
                style={{
                  background: "#FEF3C7",
                  border: "1px solid #FCD34D",
                  borderRadius: "9px",
                  padding: "7px 8px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#92400E", textTransform: "uppercase" }}>
                  🏆 Total
                </div>
                <div style={{ fontSize: "0.88rem", fontWeight: 900, color: "#4A3222", marginTop: "2px" }}>
                  {item.score} pts
                </div>
              </div>
            </div>

            {item.quizBonuses && item.quizBonuses.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#6B21A8" }}>
                  🎓 Quizzes acertados:
                </span>
                {item.quizBonuses.map((qb) => (
                  <span
                    key={qb.quizId}
                    style={{
                      background: "#F3E8FF",
                      border: "1px solid #D8B4FE",
                      color: "#581C87",
                      borderRadius: "8px",
                      padding: "2px 8px",
                      fontSize: "0.7rem",
                      fontWeight: 700,
                    }}
                  >
                    {qb.title} (+{qb.points} {qb.points === 1 ? "pt" : "pts"})
                  </span>
                ))}
              </div>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#4A3222",
                }}
              >
                 Funções Exercidas no Período
              </span>

              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <span
                  style={{
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    color: "#785A3C",
                    background: "#FFFFFF",
                    border: "1px solid #E5DEC9",
                    padding: "2px 8px",
                    borderRadius: "999px",
                  }}
                >
                  {item.escalas} {item.escalas === 1 ? "escala inscrita" : "escalas inscritas"}
                </span>

                {item.substitutions > 0 && (
                  <span
                    style={{
                      background: "#FEF3C7",
                      border: "1px solid #FDE68A",
                      borderRadius: "999px",
                      padding: "2px 8px",
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      color: "#92400E",
                    }}
                  >
                    🤝 {item.substitutions} {item.substitutions === 1 ? "substituição" : "substituições"}
                  </span>
                )}
              </div>
            </div>

            {roleEntries.length === 0 ? (
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px dashed #DFD3C0",
                  borderRadius: "10px",
                  padding: "10px 12px",
                  fontSize: "0.78rem",
                  color: "#785A3C",
                }}
              >
                {scheduledEntries.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ fontWeight: 700 }}>
                      ⏳ Ainda sem presenças concluídas neste período — funções já escaladas para os próximos dias:
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {scheduledEntries.map(([rName, qty]) => {
                        const st = getRoleVisualStyle(rName);
                        return (
                          <span
                            key={rName}
                            style={{
                              background: st.badgeBg,
                              border: `1px solid ${st.badgeBorder}`,
                              color: st.badgeText,
                              padding: "3px 9px",
                              borderRadius: "8px",
                              fontSize: "0.74rem",
                              fontWeight: 800,
                            }}
                          >
                            {st.icon} {rName}: {qty}x
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <span>Nenhuma presença confirmada registrada para este(a) servo(a) no período selecionado.</span>
                )}
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "8px",
                }}
              >
                {roleEntries.map(([rName, qty]) => {
                  const sharePct =
                    item.presencas > 0 ? Math.round((qty / item.presencas) * 100) : 0;
                  const st = getRoleVisualStyle(rName);

                  return (
                    <div
                      key={rName}
                      style={{
                        background: "#FFFFFF",
                        border: `1px solid ${st.badgeBorder}`,
                        borderRadius: "10px",
                        padding: "9px 11px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "6px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.8rem",
                            fontWeight: 800,
                            color: theme.colors.textMain,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                          }}
                        >
                          <span>{st.icon}</span>
                          <span>{rName}</span>
                        </span>

                        <span
                          style={{
                            background: st.badgeBg,
                            border: `1px solid ${st.badgeBorder}`,
                            color: st.badgeText,
                            borderRadius: "999px",
                            padding: "2px 8px",
                            fontSize: "0.72rem",
                            fontWeight: 900,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {qty}x <span style={{ fontWeight: 700, opacity: 0.85 }}>({sharePct}%)</span>
                        </span>
                      </div>

                      <div
                        style={{
                          width: "100%",
                          height: "6px",
                          borderRadius: "999px",
                          background: "#EFECE6",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.max(8, sharePct)}%`,
                            height: "100%",
                            borderRadius: "999px",
                            background: st.barGradient,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {roleEntries.length > 0 && scheduledEntries.length > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  flexWrap: "wrap",
                  paddingTop: "4px",
                  borderTop: "1px dashed #DFD3C0",
                  fontSize: "0.72rem",
                  color: "#785A3C",
                }}
              >
                <span style={{ fontWeight: 700 }}>📅 Próximas escalas já agendadas:</span>
                {scheduledEntries.map(([rName, qty]) => (
                  <span
                    key={rName}
                    style={{
                      background: "#FFFFFF",
                      border: "1px solid #E5DEC9",
                      borderRadius: "6px",
                      padding: "1px 7px",
                      fontWeight: 700,
                    }}
                  >
                    {rName}: {qty}x
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
