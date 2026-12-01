import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Clock, GraduationCap, CheckCircle2, CalendarClock, Trophy } from "lucide-react";
import { quizService } from "../services/quizService";
import { getStoredUser } from "../services/storage/localStorage.service";
import { Quiz } from "../types/types";
import { theme } from "../theme/theme";
import "./FormacaoPage.css";

function formatDeadlineShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function QuizListPage() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const currentUser = getStoredUser();
  const isActiveServo = currentUser?.role === "USER";
  const isAdmin = currentUser?.role === "ADMIN";

  const handleBack = () => {
    if (isAdmin) navigate("/admin");
    else if (isActiveServo) navigate("/escalas");
    else navigate("/formacao");
  };

  useEffect(() => {
    async function loadQuizzes() {
      try {
        const data = await quizService.getAvailableQuizzes();
        setQuizzes(data);
      } catch (error) {
        console.error("Erro ao carregar quizzes", error);
      } finally {
        setLoading(false);
      }
    }
    loadQuizzes();
  }, []);

  return (
    <div
      style={{
        background: theme.colors.background,
        minHeight: "100vh",
        width: "100%",
        boxSizing: "border-box",
        padding: "0 16px 48px",
      }}
    >
      <div
        style={{
          maxWidth: "760px",
          margin: "0 auto",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            padding: "18px 0 8px",
          }}
        >
          <button
            onClick={handleBack}
            style={{
              background: "#FFFFFF",
              border: `1px solid ${theme.colors.border}`,
              borderRadius: "10px",
              padding: "8px 14px",
              color: theme.colors.primary,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
              fontWeight: 800,
              fontSize: "0.84rem",
              boxShadow: "0 2px 6px rgba(44, 26, 16, 0.05)",
            }}
          >
            <ArrowLeft size={18} />
            <span>{isActiveServo ? "Voltar para Escalas" : isAdmin ? "Voltar ao Painel Admin" : "Voltar"}</span>
          </button>
        </div>

        <div style={{ textAlign: "center", margin: "16px 0 28px", padding: "0 8px" }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: "14px",
              background: theme.colors.primaryGradient,
              border: `1px solid ${theme.colors.secondary}`,
              color: "#FDFBF7",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "12px",
              boxShadow: theme.colors.shadowPrimary,
            }}
          >
            <GraduationCap size={26} />
          </div>
          <h1
            className="formacao-title"
            style={{ margin: "0 0 8px 0", fontSize: "1.85rem", textAlign: "center" }}
          >
            {isActiveServo ? "Reciclagem Litúrgica" : "AVA & Reciclagem"}
          </h1>
          <p
            className="formacao-subtitle"
            style={{ margin: "0 auto", maxWidth: "520px", fontSize: "0.94rem", textAlign: "center" }}
          >
            {isActiveServo
              ? "Quizzes rápidos para fortalecer sua formação litúrgica no serviço do altar."
              : "Teste seus conhecimentos para avançar na sua formação."}
          </p>
        </div>

        {loading ? (
          <div
            style={{
              textAlign: "center",
              padding: "40px 20px",
              color: theme.colors.textSecondary,
              fontWeight: 600,
            }}
          >
            Carregando quizzes...
          </div>
        ) : quizzes.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              width: "100%",
              maxWidth: "460px",
              margin: "0 auto",
              background: "#FFFFFF",
              border: `1px dashed ${theme.colors.border}`,
              borderRadius: "16px",
              padding: "36px 24px",
              boxSizing: "border-box",
              color: theme.colors.textSecondary,
              boxShadow: "0 4px 14px rgba(44, 26, 16, 0.04)",
            }}
          >
            <GraduationCap size={38} color={theme.colors.secondary} style={{ opacity: 0.75, marginBottom: "10px" }} />
            <div style={{ fontWeight: 800, fontSize: "0.98rem", color: theme.colors.primary }}>
              Nenhum quiz de reciclagem publicado no momento.
            </div>
            <div style={{ fontSize: "0.84rem", marginTop: "6px", lineHeight: 1.45 }}>
              Assim que a coordenação lançar o próximo quiz mensal, ele aparecerá aqui!
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                quizzes.length === 1
                  ? "minmax(0, 480px)"
                  : "repeat(auto-fit, minmax(280px, 1fr))",
              justifyContent: "center",
              gap: "18px",
              width: "100%",
            }}
          >
            {quizzes.map((quiz) => {
              const totalMC = Array.isArray(quiz.questions)
                ? quiz.questions.filter((q) => q.type !== "OPEN_ENDED").length
                : 0;
              const isExpiredUnanswered = Boolean(quiz.isExpired && !quiz.isAnswered);

              return (
                <div
                  key={quiz.id}
                  className="module-card accessible"
                  style={{
                    borderTop: `4px solid ${quiz.isAnswered
                      ? "#166534"
                      : isExpiredUnanswered
                        ? "#9CA3AF"
                        : theme.colors.primary
                      }`,
                    opacity: isExpiredUnanswered ? 0.78 : 1,
                    boxSizing: "border-box",
                  }}
                  onClick={() => navigate(`/formacao/quizzes/${quiz.id}`)}
                >
                  <div className="module-icon-wrapper">
                    {quiz.isAnswered ? (
                      <CheckCircle2 size={28} style={{ color: "#166534" }} />
                    ) : (
                      <GraduationCap
                        size={28}
                        style={{ color: isExpiredUnanswered ? "#6B7280" : theme.colors.primary }}
                      />
                    )}
                  </div>

                  <div className="module-content">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <h3 style={{ margin: 0 }}>{quiz.title}</h3>
                      {quiz.isAnswered && (
                        <span
                          style={{
                            background: "#DCFCE7",
                            color: "#166534",
                            border: "1px solid #86EFAC",
                            borderRadius: "999px",
                            padding: "2px 9px",
                            fontSize: "0.72rem",
                            fontWeight: 800,
                          }}
                        >
                          ✓ Concluído
                          {typeof quiz.score === "number"
                            ? ` (${quiz.score}${totalMC > 0 ? `/${totalMC}` : ""})`
                            : ""}
                        </span>
                      )}
                      {isExpiredUnanswered && (
                        <span
                          style={{
                            background: "#F3F4F6",
                            color: "#4B5563",
                            border: "1px solid #D1D5DB",
                            borderRadius: "999px",
                            padding: "2px 9px",
                            fontSize: "0.72rem",
                            fontWeight: 800,
                          }}
                        >
                          ⌛ Prazo encerrado
                        </span>
                      )}
                      {!quiz.isAnswered && !isExpiredUnanswered && quiz.inProgressOnServer && (
                        <span
                          style={{
                            background: "#FEF2F2",
                            color: "#B91C1C",
                            border: "1px solid #FCA5A5",
                            borderRadius: "999px",
                            padding: "2px 9px",
                            fontSize: "0.72rem",
                            fontWeight: 800,
                          }}
                        >
                          🔒 Em andamento em outro aparelho
                        </span>
                      )}
                    </div>
                    <p style={{ marginTop: "6px" }}>{quiz.description}</p>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                        marginTop: "10px",
                        fontSize: "0.82rem",
                        color: theme.colors.textSecondary,
                        fontWeight: 600,
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <Clock size={14} /> {quiz.timeLimitMinutes} min
                      </span>
                      {(() => {
                        const qCount = quiz.questionCount ?? (Array.isArray(quiz.questions) ? quiz.questions.length : 0);
                        return qCount > 0 ? (
                          <span>
                            • {qCount} {qCount === 1 ? "questão" : "questões"}
                          </span>
                        ) : null;
                      })()}
                      {Boolean(quiz.pointsValue && quiz.pointsValue > 0) && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            background: "#F3E8FF",
                            color: "#6B21A8",
                            border: "1px solid #D8B4FE",
                            padding: "1px 8px",
                            borderRadius: "999px",
                            fontSize: "0.75rem",
                            fontWeight: 800,
                          }}
                        >
                          <Trophy size={12} />
                          {quiz.isAnswered
                            ? quiz.pointsEarned && quiz.pointsEarned > 0
                              ? `+${quiz.pointsEarned} ${quiz.pointsEarned === 1 ? "pt ganho" : "pts ganhos"}`
                              : `Valia ${quiz.pointsValue} ${quiz.pointsValue === 1 ? "pt" : "pts"}`
                            : `Vale ${quiz.pointsValue} ${quiz.pointsValue === 1 ? "pt" : "pts"} no ranking`}
                        </span>
                      )}
                      {quiz.availableUntil && !quiz.isAnswered && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            color: isExpiredUnanswered ? "#991B1B" : "#92400E",
                            fontWeight: 700,
                          }}
                        >
                          <CalendarClock size={14} />
                          {isExpiredUnanswered
                            ? `Encerrou ${formatDeadlineShort(quiz.availableUntil)}`
                            : `Até ${formatDeadlineShort(quiz.availableUntil)}`}
                        </span>
                      )}
                    </div>

                    <div
                      className="module-open-hint"
                      style={{
                        color: quiz.isAnswered
                          ? "#166534"
                          : isExpiredUnanswered
                            ? "#6B7280"
                            : theme.colors.primary,
                        marginTop: "14px",
                      }}
                    >
                      {quiz.isAnswered
                        ? "Ver Resultado & Gabarito →"
                        : isExpiredUnanswered
                          ? "Prazo encerrado"
                          : "Responder Quiz →"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
