import { useEffect, useState, useRef, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Clock, CheckCircle, ShieldAlert, ArrowLeft, AlertTriangle, Lock, CalendarClock, Trophy } from "lucide-react";
import { quizService } from "../services/quizService";
import { getStoredUser } from "../services/storage/localStorage.service";
import { API_CONFIG } from "../constants/config";
import { Quiz, QuizQuestion } from "../types/types";
import { theme } from "../theme/theme";

function formatDeadlineFull(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface DisplayQuestionItem {
  originalIndex: number;
  question: QuizQuestion;
  optionOrder: number[]; // mapeia posição exibida -> índice original da alternativa
}

function shuffleIndices(length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function QuizTakingPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const storedUser = getStoredUser();
  const isIndividualAccount = Boolean(storedUser && storedUser.role !== "em_formacao");

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [timeoutMsg, setTimeoutMsg] = useState(false);
  const [leftScreenMsg, setLeftScreenMsg] = useState(false);
  const [showConfirmFinish, setShowConfirmFinish] = useState(false);
  const [startingQuiz, setStartingQuiz] = useState(false);
  const [blockedOtherDevice, setBlockedOtherDevice] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | undefined>(undefined);

  // Tela inicial de aviso anti-pesquisa (exibida antes de revelar qualquer pergunta)
  const [responderName, setResponderName] = useState(() =>
    isIndividualAccount && storedUser?.name ? storedUser.name : ""
  );
  const [started, setStarted] = useState(false);
  const [displayQuestions, setDisplayQuestions] = useState<DisplayQuestionItem[]>([]);

  const submittedOnceRef = useRef(false);
  const questionsPaintedRef = useRef(false);
  const stateRef = useRef({
    id,
    quiz: null as Quiz | null,
    answers: {} as Record<string, any>,
    timeSpentSeconds: 0,
    responderName: isIndividualAccount && storedUser?.name ? storedUser.name : "",
    started: false,
    finished: false,
    sessionToken: undefined as string | undefined,
  });

  useEffect(() => {
    stateRef.current.quiz = quiz;
    stateRef.current.answers = answers;
    stateRef.current.responderName = responderName;
    stateRef.current.started = started;
    stateRef.current.finished = finished;
    stateRef.current.sessionToken = sessionToken;
  }, [quiz, answers, responderName, started, finished, sessionToken]);

  const buildShuffledDisplay = (questions: QuizQuestion[]): DisplayQuestionItem[] => {
    const qOrder = shuffleIndices(questions.length);
    return qOrder.map((origQIdx) => {
      const q = questions[origQIdx];
      const optLen = Array.isArray(q.options) ? q.options.length : 0;
      return {
        originalIndex: origQIdx,
        question: q,
        optionOrder: q.type === "OPEN_ENDED" ? [] : shuffleIndices(optLen),
      };
    });
  };

  const submitFinal = async (opts: { isAutoTimeout?: boolean; autoClosedOnLeave?: boolean }) => {
    if (submittedOnceRef.current) return;
    const currentQuiz = stateRef.current.quiz;
    const currentId = stateRef.current.id;
    if (!currentQuiz || !currentId) return;

    submittedOnceRef.current = true;
    setFinished(true);
    setShowConfirmFinish(false);
    setSubmitting(true);

    const limitSec = Math.max(1, Number(currentQuiz.timeLimitMinutes) || 10) * 60;
    const finalTimeSpent = opts.isAutoTimeout
      ? limitSec
      : Math.min(limitSec, Math.max(0, stateRef.current.timeSpentSeconds));

    const latestUser = getStoredUser();
    const finalName = stateRef.current.responderName || latestUser?.name || storedUser?.name || "Servo(a)";
    const activeSessionToken = stateRef.current.sessionToken;

    try {
      let result: any;

      if (opts.autoClosedOnLeave && latestUser?.token) {
        // Usa UMA única requisição fetch com keepalive: true para sobreviver à troca de app sem duplicar envios
        const base = API_CONFIG.BASE_URL.replace(/\/$/, "");
        const res = await fetch(`${base}/quizzes/${currentId}/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${latestUser.token}`,
          },
          body: JSON.stringify({
            timeSpentSeconds: finalTimeSpent,
            answers: stateRef.current.answers,
            responderName: finalName,
            autoClosedOnLeave: true,
            sessionToken: activeSessionToken,
          }),
          keepalive: true,
        });

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          const err: any = new Error(errBody.error || `HTTP ${res.status}`);
          err.status = res.status;
          err.code = errBody.code;
          throw err;
        }
        result = await res.json();
      } else {
        result = await quizService.submitQuiz(
          currentId,
          finalTimeSpent,
          stateRef.current.answers,
          finalName,
          Boolean(opts.autoClosedOnLeave),
          activeSessionToken
        );
      }

      setScore(result.totalScore);
      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              questions: Array.isArray(result.questions) ? result.questions : prev.questions,
              isAnswered: true,
              inProgressOnServer: false,
              score: result.totalScore,
              pointsValue: result.pointsValue ?? prev.pointsValue,
              pointsEarned: result.pointsEarned ?? (result.answers as any)?.__meta?.pointsEarned ?? prev.pointsEarned,
              answers: result.answers as any,
            }
          : prev
      );
      localStorage.removeItem(`quiz_progress_${currentId}`);
      localStorage.removeItem(`quiz_started_lock_${currentId}`);
    } catch (error) {
      console.error("Erro ao enviar quiz:", error);
      // Verifica o estado real no servidor para nunca ficar preso numa tela falsa sem salvar
      try {
        const refreshed = await quizService.getAvailableQuizzes();
        const updated = refreshed.find((q) => q.id === currentId);
        if (updated && updated.isAnswered) {
          setQuiz(updated);
          setScore(updated.score ?? 0);
          localStorage.removeItem(`quiz_progress_${currentId}`);
          localStorage.removeItem(`quiz_started_lock_${currentId}`);
          setSubmitting(false);
          return;
        }

        // Se o servidor não salvou (ex.: token obsoleto ou tentativa apagada pelo admin), limpa o lock e resincroniza
        localStorage.removeItem(`quiz_progress_${currentId}`);
        localStorage.removeItem(`quiz_started_lock_${currentId}`);
        submittedOnceRef.current = false;
        setFinished(false);
        setLeftScreenMsg(false);
        setStarted(false);

        if (updated) {
          setQuiz(updated);
          stateRef.current.quiz = updated;
          if (updated.inProgressOnServer) {
            setBlockedOtherDevice(
              "Este questionário já foi iniciado em outro aparelho ou aba. Por segurança, o acesso simultâneo é bloqueado."
            );
          }
        }
        if (!opts.autoClosedOnLeave) {
          alert("Houve um erro ao salvar suas respostas. Tente novamente.");
        }
      } catch {
        submittedOnceRef.current = false;
        setFinished(false);
        if (!opts.autoClosedOnLeave) {
          alert("Houve um erro ao salvar suas respostas. Tente novamente.");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const loadQuizData = async () => {
    setLoading(true);
    try {
      const quizzes = await quizService.getAvailableQuizzes();
      if (!isMountedRef.current) return;
      const found = quizzes.find((q) => q.id === id);
      if (!found) {
        alert("Quiz não encontrado.");
        navigate("/formacao/quizzes", { replace: true });
        return;
      }

      setQuiz(found);
      stateRef.current.quiz = found;

      if (found.isAnswered) {
        setBlockedOtherDevice(null);
        localStorage.removeItem(`quiz_progress_${id}`);
        localStorage.removeItem(`quiz_started_lock_${id}`);
        setLoading(false);
        return;
      }

      setTimeLeft(Math.max(1, Number(found.timeLimitMinutes) || 10) * 60);

      // Se NÃO existe tentativa em andamento no servidor, qualquer trava antiga no localStorage é obsoleta e deve ser limpa!
      if (!found.inProgressOnServer) {
        localStorage.removeItem(`quiz_progress_${id}`);
        localStorage.removeItem(`quiz_started_lock_${id}`);
        setBlockedOtherDevice(null);
        setLoading(false);
        return;
      }

      // Existe tentativa ativa no servidor: verifica se este aparelho foi quem iniciou (recarregou/F5)
      const startedLockRaw = localStorage.getItem(`quiz_started_lock_${id}`);
      if (startedLockRaw && isIndividualAccount) {
        let savedAnswers: Record<string, any> = {};
        let savedTimeSpent = 0;
        let savedSessionToken: string | undefined;
        let savedQuestionsRendered = true;
        try {
          const parsed = JSON.parse(startedLockRaw);
          savedAnswers = parsed.answers || {};
          savedTimeSpent = parsed.timeSpentSeconds || 0;
          savedSessionToken = parsed.sessionToken;
          if (typeof parsed.questionsRendered === "boolean") {
            savedQuestionsRendered = parsed.questionsRendered;
          }
        } catch {
          // ignore
        }
        if (savedSessionToken) {
          let crashRecoveryToken: string | null = null;
          try {
            crashRecoveryToken = sessionStorage.getItem(`servas_quiz_crash_recovery_${id}`);
            if (crashRecoveryToken) {
              sessionStorage.removeItem(`servas_quiz_crash_recovery_${id}`);
            }
          } catch {
            // ignore
          }

          // Se houve falha técnica/tela branca antes das perguntas aparecerem (ou capturada pelo ErrorBoundary),
          // retoma a mesma sessão com o tempo restante em vez de bloquear injustamente por "saída de tela"!
          if (id && (crashRecoveryToken === savedSessionToken || !savedQuestionsRendered)) {
            try {
              const resumed = await quizService.startQuiz(id, undefined, savedSessionToken);
              if (!resumed.alreadyCompleted && Array.isArray(resumed.questions) && resumed.questions.length > 0) {
                setSessionToken(savedSessionToken);
                stateRef.current.sessionToken = savedSessionToken;
                setAnswers(savedAnswers);
                stateRef.current.answers = savedAnswers;
                setQuiz((prev) =>
                  prev
                    ? {
                        ...prev,
                        questions: resumed.questions || prev.questions,
                        timeLimitMinutes: resumed.timeLimitMinutes || prev.timeLimitMinutes,
                      }
                    : prev
                );
                setDisplayQuestions(buildShuffledDisplay(resumed.questions));
                setTimeLeft(
                  typeof resumed.remainingSeconds === "number"
                    ? resumed.remainingSeconds
                    : Math.max(10, (resumed.timeLimitMinutes || found.timeLimitMinutes) * 60 - savedTimeSpent)
                );
                setStarted(true);
                setLoading(false);
                return;
              }
            } catch {
              // Se não foi possível retomar, segue fluxo padrão abaixo
            }
          }

          stateRef.current.answers = savedAnswers;
          stateRef.current.timeSpentSeconds = savedTimeSpent;
          stateRef.current.sessionToken = savedSessionToken;
          setSessionToken(savedSessionToken);
          setAnswers(savedAnswers);
          setLeftScreenMsg(true);
          setLoading(false);
          await submitFinal({ autoClosedOnLeave: true });
          return;
        }
        localStorage.removeItem(`quiz_started_lock_${id}`);
      }

      // Trava de aparelho único no servidor: outro aparelho já iniciou este quiz!
      setBlockedOtherDevice(
        "Este questionário já foi iniciado em outro aparelho ou aba. Por segurança, o acesso simultâneo é bloqueado."
      );
    } catch (error) {
      console.error("Erro ao carregar quiz", error);
      navigate("/formacao/quizzes", { replace: true });
    } finally {
      setLoading(false);
    }
  };

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    loadQuizData();
    return () => {
      isMountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, navigate]);

  // Marca que a tela de perguntas realmente renderizou no aparelho (evita penalizar caso ocorra erro de tela antes de pintar)
  useEffect(() => {
    if (!started || finished || !id || quiz?.isAnswered || !sessionToken || displayQuestions.length === 0) {
      questionsPaintedRef.current = false;
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        questionsPaintedRef.current = true;
        try {
          localStorage.setItem(
            `quiz_started_lock_${id}`,
            JSON.stringify({
              sessionToken,
              answers: stateRef.current.answers,
              timeSpentSeconds: stateRef.current.timeSpentSeconds,
              responderName: stateRef.current.responderName,
              questionsRendered: true,
            })
          );
        } catch {
          // ignore
        }
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [started, finished, id, quiz?.isAnswered, sessionToken, displayQuestions.length]);

  // Salva trava local enquanto o quiz está ativo (impede F5 para recomeçar)
  useEffect(() => {
    if (!started || finished || !id || quiz?.isAnswered || !sessionToken) return;
    try {
      localStorage.setItem(
        `quiz_started_lock_${id}`,
        JSON.stringify({
          sessionToken,
          answers,
          timeSpentSeconds: quiz ? quiz.timeLimitMinutes * 60 - timeLeft : 0,
          responderName,
          questionsRendered: questionsPaintedRef.current,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [id, started, finished, answers, timeLeft, responderName, quiz, sessionToken]);

  // DETECTOR ANTI-PESQUISA: saiu do app ou trocou de aba -> encerra e envia automaticamente na hora!
  useEffect(() => {
    if (!started || finished || quiz?.isAnswered) return;

    const hasCrashRecoveryFlag = () => {
      try {
        return Boolean(id && sessionStorage.getItem(`servas_quiz_crash_recovery_${id}`));
      } catch {
        return false;
      }
    };

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "hidden" &&
        !submittedOnceRef.current &&
        questionsPaintedRef.current &&
        !hasCrashRecoveryFlag()
      ) {
        setLeftScreenMsg(true);
        submitFinal({ autoClosedOnLeave: true });
      }
    };

    const handlePageHide = () => {
      if (
        !submittedOnceRef.current &&
        stateRef.current.started &&
        !stateRef.current.finished &&
        questionsPaintedRef.current &&
        !hasCrashRecoveryFlag()
      ) {
        setLeftScreenMsg(true);
        submitFinal({ autoClosedOnLeave: true });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, finished, quiz?.isAnswered]);

  const isTimeUp = timeLeft <= 0;

  // Cronômetro regressivo
  useEffect(() => {
    if (loading || !started || finished || isTimeUp || quiz?.isAnswered) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, started, finished, isTimeUp, quiz?.isAnswered]);

  // Auto-envio quando o tempo acaba
  useEffect(() => {
    if (quiz) {
      stateRef.current.timeSpentSeconds = quiz.timeLimitMinutes * 60 - timeLeft;
    }
    if (isTimeUp && started && !finished && !loading && !quiz?.isAnswered) {
      setTimeoutMsg(true);
      submitFinal({ isAutoTimeout: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, started, finished, loading, quiz, isTimeUp]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const selectOption = (originalQuestionIndex: number, originalOptionIndex: number) => {
    if (finished || quiz?.isAnswered) return;
    setAnswers((prev) => ({
      ...prev,
      [originalQuestionIndex]: originalOptionIndex,
    }));
  };

  const setAnswerText = (originalQuestionIndex: number, text: string) => {
    if (finished || quiz?.isAnswered) return;
    setAnswers((prev) => ({
      ...prev,
      [originalQuestionIndex]: text,
    }));
  };

  const handleStartQuiz = async () => {
    if (!quiz || !id || startingQuiz) return;
    const trimmedName = responderName.trim();
    if (!isIndividualAccount && trimmedName.length < 3) {
      alert("Por favor, digite seu nome completo antes de iniciar.");
      return;
    }

    setStartingQuiz(true);
    try {
      const startRes = await quizService.startQuiz(id, isIndividualAccount ? undefined : trimmedName);

      if (startRes.alreadyCompleted) {
        setQuiz((prev) =>
          prev
            ? {
                ...prev,
                isAnswered: true,
                score: startRes.score,
                answers: startRes.answers as any,
                questions: startRes.questions || prev.questions,
              }
            : prev
        );
        return;
      }

      const loadedQuestions = startRes.questions || [];
      const activeToken = startRes.sessionToken;

      setSessionToken(activeToken);
      stateRef.current.sessionToken = activeToken;

      if (activeToken) {
        questionsPaintedRef.current = false;
        try {
          localStorage.setItem(
            `quiz_started_lock_${id}`,
            JSON.stringify({
              sessionToken: activeToken,
              answers: {},
              timeSpentSeconds: 0,
              responderName: isIndividualAccount ? storedUser?.name || responderName : trimmedName,
              questionsRendered: false,
            })
          );
        } catch {
          // ignore
        }
      }

      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              questions: loadedQuestions,
              timeLimitMinutes: startRes.timeLimitMinutes || prev.timeLimitMinutes,
            }
          : prev
      );
      setDisplayQuestions(buildShuffledDisplay(loadedQuestions));
      setTimeLeft((startRes.timeLimitMinutes || quiz.timeLimitMinutes) * 60);
      setStarted(true);
    } catch (error: any) {
      const status = error?.response?.status;
      const code = error?.response?.data?.code;
      const errMsg = error?.response?.data?.error;

      if (status === 409 || code === "ALREADY_STARTED_OTHER_DEVICE") {
        setBlockedOtherDevice(
          errMsg ||
            "Este questionário já foi iniciado em outro aparelho ou aba. Por segurança, o acesso simultâneo é bloqueado."
        );
        return;
      }

      if (status === 403 && code === "QUIZ_EXPIRED") {
        setQuiz((prev) => (prev ? { ...prev, isExpired: true } : prev));
        return;
      }

      console.error("Erro ao iniciar quiz:", error);
      alert(errMsg || "Não foi possível iniciar o quiz agora. Tente novamente.");
    } finally {
      setStartingQuiz(false);
    }
  };

  const answeredCount = useMemo(() => {
    if (!quiz?.questions) return 0;
    return quiz.questions.filter((q, idx) => {
      const val = answers[idx];
      if (q.type === "OPEN_ENDED") return typeof val === "string" && val.trim().length > 0;
      return val !== undefined && val !== null;
    }).length;
  }, [answers, quiz]);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "60px 20px", color: theme.colors.textMain, minHeight: "100vh", background: theme.colors.background }}>
        Carregando quiz...
      </div>
    );
  }

  if (!quiz) return null;

  // TELA DE RESULTADO E GABARITO (APÓS FINALIZAR OU JÁ RESPONDIDO)
  if (quiz.isAnswered || finished) {
    const displayScore = quiz.isAnswered ? quiz.score : score;
    const displayAnswers: Record<string, any> = (quiz.isAnswered ? quiz.answers : answers) || {};
    const wasAutoClosedOnLeave = leftScreenMsg || Boolean(displayAnswers?.__meta?.autoClosedOnLeave);

    const mcQuestionsCount = (quiz.questions || []).filter((q) => q.type !== "OPEN_ENDED").length;
    const reviewItems =
      quiz.questions?.map((q, index) => {
        if (q.type === "OPEN_ENDED") {
          return { q, index, isCorrect: false, userAnswerIndex: undefined, isError: false, isOpenEnded: true };
        }
        const userAnswerIndex = displayAnswers?.[index] ?? displayAnswers?.[String(index)];
        const isCorrect =
          userAnswerIndex !== undefined &&
          Array.isArray(q.options) &&
          Boolean(q.options[userAnswerIndex]?.isCorrect);
        return { q, index, isCorrect, userAnswerIndex, isError: !isCorrect, isOpenEnded: false };
      }) || [];

    const errorsCount = reviewItems.filter((item) => item.isError).length;

    return (
      <div style={{ minHeight: "100vh", background: theme.colors.background, padding: "24px 16px 48px", display: "flex", flexDirection: "column", alignItems: "center", boxSizing: "border-box" }}>
        <div style={{ background: "white", padding: "28px 22px", borderRadius: "18px", border: `1px solid ${theme.colors.border}`, boxShadow: `0 6px 20px ${theme.colors.shadowBase}`, textAlign: "center", maxWidth: "600px", width: "100%", marginBottom: "20px", boxSizing: "border-box" }}>
          {wasAutoClosedOnLeave ? (
            <AlertTriangle size={56} color="#DC2626" style={{ marginBottom: "14px" }} />
          ) : (
            <CheckCircle size={56} color={theme.colors.success} style={{ marginBottom: "14px" }} />
          )}

          <h2 style={{ color: theme.colors.primary, margin: "0 0 10px 0", fontSize: "1.35rem" }}>
            {wasAutoClosedOnLeave ? "Quiz Encerrado Automaticamente" : "Quiz Concluído!"}
          </h2>

          {wasAutoClosedOnLeave && (
            <div style={{ color: "#991B1B", fontWeight: 700, marginBottom: "16px", padding: "12px 14px", background: "#FEE2E2", border: "1px solid #FCA5A5", borderRadius: "10px", fontSize: "0.86rem", lineHeight: 1.45 }}>
              🚫 Foi detectada saída da tela do aplicativo durante o questionário. Por segurança contra pesquisa externa, o quiz foi encerrado na hora e a saída foi registrada para a coordenação.
            </div>
          )}

          {timeoutMsg && !wasAutoClosedOnLeave && (
            <div style={{ color: "#991B1B", fontWeight: 700, marginBottom: "16px", padding: "10px 12px", background: "#FEE2E2", borderRadius: "10px", fontSize: "0.86rem" }}>
              ⏰ O tempo esgotou! Suas respostas marcadas até o momento foram enviadas.
            </div>
          )}

          {submitting ? (
            <p style={{ color: theme.colors.textSecondary, fontWeight: 600 }}>Salvando resultado...</p>
          ) : mcQuestionsCount > 0 ? (
            <>
              {errorsCount === 0 ? (
                <p style={{ fontSize: "1.08rem", margin: "6px 0 12px", color: "#166534", fontWeight: 800 }}>
                  🎉 Parabéns! Você acertou {displayScore ?? mcQuestionsCount} de {mcQuestionsCount}!
                </p>
              ) : (
                <p style={{ fontSize: "1.05rem", margin: "6px 0 12px", color: theme.colors.textMain }}>
                  Você acertou <strong>{displayScore ?? 0}</strong> de <strong>{mcQuestionsCount}</strong>{" "}
                  {mcQuestionsCount === 1 ? "questão" : "questões"}.
                </p>
              )}
              {(() => {
                const earned =
                  quiz.pointsEarned ??
                  (displayAnswers?.__meta?.pointsEarned as number | undefined) ??
                  (errorsCount === 0 && quiz.pointsValue ? quiz.pointsValue : 0);
                return earned > 0 ? (
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      background: "#F3E8FF",
                      color: "#6B21A8",
                      border: "1.5px solid #D8B4FE",
                      borderRadius: "12px",
                      padding: "8px 14px",
                      marginBottom: "16px",
                      fontSize: "0.88rem",
                      fontWeight: 800,
                    }}
                  >
                    <Trophy size={16} />
                    <span>
                      +{earned} {earned === 1 ? "ponto somado" : "pontos somados"} ao seu Ranking Mensal!
                    </span>
                  </div>
                ) : null;
              })()}
            </>
          ) : (
            <p style={{ fontSize: "0.95rem", margin: "6px 0 18px", color: theme.colors.textSecondary }}>
              Sua resposta foi enviada para a coordenação!
            </p>
          )}

          <button
            onClick={() => navigate("/formacao/quizzes", { replace: true })}
            style={{
              padding: "11px 22px",
              borderRadius: "10px",
              border: "none",
              background: theme.colors.primaryGradient,
              color: "#FFFFFF",
              fontWeight: 800,
              fontSize: "0.88rem",
              cursor: "pointer",
            }}
          >
            Voltar para Quizzes
          </button>
        </div>

        {/* REVISÃO E GABARITO */}
        {!submitting && reviewItems.length > 0 && (
          <div style={{ maxWidth: "600px", width: "100%" }}>
            <h3 style={{ color: theme.colors.primary, marginBottom: "12px", fontSize: "1.02rem" }}>
              Revisão & Gabarito
            </h3>
            {reviewItems.map(({ q, index, userAnswerIndex, isOpenEnded, isCorrect }) => (
              <div
                key={q.id || index}
                style={{
                  background: "white",
                  padding: "18px",
                  borderRadius: "14px",
                  marginBottom: "14px",
                  border: `1px solid ${theme.colors.borderLight}`,
                  borderLeft: `4px solid ${isOpenEnded ? theme.colors.primary : isCorrect ? "#16A34A" : "#DC2626"}`,
                }}
              >
                <h4 style={{ fontSize: "0.98rem", color: theme.colors.textMain, margin: "0 0 12px 0", lineHeight: 1.4 }}>
                  {index + 1}. {q.text}
                </h4>

                {isOpenEnded ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ padding: "11px", background: "#FAF8F5", borderRadius: "8px", fontSize: "0.88rem" }}>
                      <strong style={{ color: theme.colors.textSecondary }}>Sua resposta:</strong>
                      <div style={{ marginTop: "4px" }}>
                        {displayAnswers?.[index] || <span style={{ color: "#999", fontStyle: "italic" }}>Não respondido</span>}
                      </div>
                    </div>
                    {q.expectedAnswer && (
                      <div style={{ padding: "11px", background: "#ECFDF5", border: "1px solid #86EFAC", color: "#166534", borderRadius: "8px", fontSize: "0.88rem" }}>
                        <strong>Gabarito Esperado:</strong>
                        <div style={{ marginTop: "4px" }}>{q.expectedAnswer}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      {q.options?.map((opt, oIndex) => {
                        const isUserAnswer = userAnswerIndex === oIndex;
                        const optIsCorrect = Boolean(opt.isCorrect);

                        let bg = "#FFFFFF";
                        let border = `1px solid ${theme.colors.borderLight}`;
                        let color = theme.colors.textMain;

                        if (optIsCorrect) {
                          bg = "#ECFDF5";
                          border = "1px solid #4ADE80";
                          color = "#166534";
                        } else if (isUserAnswer) {
                          bg = "#FEF2F2";
                          border = "1px solid #F87171";
                          color = "#991B1B";
                        }

                        return (
                          <div
                            key={oIndex}
                            style={{
                              padding: "10px 13px",
                              borderRadius: "9px",
                              background: bg,
                              border,
                              color,
                              fontSize: "0.88rem",
                              fontWeight: optIsCorrect || isUserAnswer ? 700 : 500,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "8px",
                            }}
                          >
                            <span>{opt.text}</span>
                            {optIsCorrect && <CheckCircle size={16} color="#16A34A" style={{ flexShrink: 0 }} />}
                          </div>
                        );
                      })}
                    </div>
                    {q.rationale && (
                      <div style={{ marginTop: "12px", padding: "10px 12px", background: "#FAF8F5", border: `1px solid ${theme.colors.borderLight}`, borderRadius: "9px", fontSize: "0.84rem", color: theme.colors.textSecondary }}>
                        <strong>💡 Explicação:</strong> {q.rationale}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // TELA DE PRAZO ENCERRADO (SE NÃO RESPONDEU A TEMPO)
  if (quiz.isExpired && !started && !quiz.isAnswered) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: theme.colors.background,
          padding: "24px 16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            background: "#FFFFFF",
            padding: "28px 22px",
            borderRadius: "18px",
            border: `1px solid ${theme.colors.border}`,
            boxShadow: `0 10px 30px ${theme.colors.shadowBase}`,
            maxWidth: "460px",
            width: "100%",
            textAlign: "center",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "16px",
              background: "#F3F4F6",
              border: "1.5px solid #D1D5DB",
              color: "#4B5563",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "14px",
            }}
          >
            <CalendarClock size={28} />
          </div>
          <h2 style={{ color: theme.colors.primary, margin: "0 0 8px 0", fontSize: "1.22rem", fontWeight: 900 }}>
            Prazo Encerrado
          </h2>
          <p style={{ color: theme.colors.textMain, margin: "0 0 8px 0", fontSize: "0.9rem", fontWeight: 700 }}>
            {quiz.title}
          </p>
          <p style={{ color: theme.colors.textSecondary, margin: "0 0 20px 0", fontSize: "0.85rem", lineHeight: 1.5 }}>
            O prazo de disponibilidade deste questionário encerrou
            {quiz.availableUntil ? ` em ${formatDeadlineFull(quiz.availableUntil)}` : ""} e não aceita mais novas respostas.
          </p>
          <button
            type="button"
            onClick={() => navigate("/formacao/quizzes")}
            style={{
              width: "100%",
              padding: "12px",
              border: "none",
              borderRadius: "10px",
              background: theme.colors.primaryGradient,
              color: "#FFFFFF",
              fontWeight: 800,
              fontSize: "0.9rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
            }}
          >
            <ArrowLeft size={16} /> Voltar para Quizzes
          </button>
        </div>
      </div>
    );
  }

  // TELA DE BLOQUEIO: QUIZ JÁ INICIADO EM OUTRO APARELHO
  if (blockedOtherDevice && !started && !quiz.isAnswered) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: theme.colors.background,
          padding: "24px 16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            background: "#FFFFFF",
            padding: "28px 22px",
            borderRadius: "18px",
            border: "1.5px solid #FCA5A5",
            boxShadow: `0 10px 30px ${theme.colors.shadowBase}`,
            maxWidth: "460px",
            width: "100%",
            textAlign: "center",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "16px",
              background: "#FEF2F2",
              border: "1.5px solid #F87171",
              color: "#DC2626",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "14px",
            }}
          >
            <Lock size={28} />
          </div>
          <h2 style={{ color: "#991B1B", margin: "0 0 10px 0", fontSize: "1.22rem", fontWeight: 900 }}>
            Quiz Bloqueado Neste Aparelho
          </h2>
          <p style={{ color: "#7F1D1D", margin: "0 0 14px 0", fontSize: "0.88rem", lineHeight: 1.5, fontWeight: 600 }}>
            {blockedOtherDevice}
          </p>
          <p style={{ color: theme.colors.textSecondary, margin: "0 0 20px 0", fontSize: "0.82rem", lineHeight: 1.45 }}>
            Conclua no aparelho em que iniciou (ou aguarde o término do tempo limite). Esta tentativa de acesso simultâneo também foi registrada para a coordenação.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <button
              type="button"
              onClick={loadQuizData}
              style={{
                width: "100%",
                padding: "12px",
                border: "none",
                borderRadius: "10px",
                background: theme.colors.primaryGradient,
                color: "#FFFFFF",
                fontWeight: 800,
                fontSize: "0.9rem",
                cursor: "pointer",
              }}
            >
              Atualizar Status
            </button>
            <button
              type="button"
              onClick={() => navigate("/formacao/quizzes")}
              style={{
                width: "100%",
                padding: "10px",
                border: `1px solid ${theme.colors.border}`,
                borderRadius: "10px",
                background: "#FFFFFF",
                color: theme.colors.textSecondary,
                fontWeight: 700,
                fontSize: "0.84rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
              }}
            >
              <ArrowLeft size={16} /> Voltar para Quizzes
            </button>
          </div>
        </div>
      </div>
    );
  }

  // TELA DE AVISO ANTI-PESQUISA ANTES DE REVELAR A PERGUNTA
  if (!started) {
    const totalQuestionCount = quiz.questionCount ?? quiz.questions?.length ?? 0;
    return (
      <div
        style={{
          minHeight: "100vh",
          background: theme.colors.background,
          padding: "24px 16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            background: "#FFFFFF",
            padding: "26px 22px",
            borderRadius: "18px",
            border: `1px solid ${theme.colors.border}`,
            boxShadow: `0 10px 30px ${theme.colors.shadowBase}`,
            maxWidth: "460px",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "16px" }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "14px",
                background: "#FEF2F2",
                border: "1.5px solid #FCA5A5",
                color: "#DC2626",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "10px",
              }}
            >
              <ShieldAlert size={28} />
            </div>
            <h2 style={{ color: theme.colors.primary, margin: "0 0 6px 0", fontSize: "1.25rem", fontWeight: 900 }}>
              {quiz.title}
            </h2>
            {quiz.description && (
              <p style={{ color: theme.colors.textSecondary, margin: 0, fontSize: "0.86rem", lineHeight: 1.45 }}>
                {quiz.description}
              </p>
            )}
          </div>

          {/* RESUMO DO QUIZ */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: quiz.pointsValue && quiz.pointsValue > 0 ? "1fr 1fr 1fr" : "1fr 1fr",
              gap: "8px",
              marginBottom: "14px",
            }}
          >
            <div style={{ background: "#FAF8F5", border: `1px solid ${theme.colors.borderLight}`, borderRadius: "10px", padding: "9px 8px", textAlign: "center" }}>
              <div style={{ fontSize: "0.66rem", color: "#785A3C", fontWeight: 700, textTransform: "uppercase" }}>Questões</div>
              <div style={{ fontSize: "0.92rem", fontWeight: 900, color: theme.colors.primary, marginTop: "2px" }}>
                {totalQuestionCount} {totalQuestionCount === 1 ? "pergunta" : "perguntas"}
              </div>
            </div>
            <div style={{ background: "#FAF8F5", border: `1px solid ${theme.colors.borderLight}`, borderRadius: "10px", padding: "9px 8px", textAlign: "center" }}>
              <div style={{ fontSize: "0.66rem", color: "#785A3C", fontWeight: 700, textTransform: "uppercase" }}>Tempo</div>
              <div style={{ fontSize: "0.92rem", fontWeight: 900, color: theme.colors.primary, marginTop: "2px" }}>
                {quiz.timeLimitMinutes} min
              </div>
            </div>
            {Boolean(quiz.pointsValue && quiz.pointsValue > 0) && (
              <div style={{ background: "#FAF5FF", border: "1px solid #D8B4FE", borderRadius: "10px", padding: "9px 8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.66rem", color: "#6B21A8", fontWeight: 700, textTransform: "uppercase" }}>Ranking</div>
                <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#6B21A8", marginTop: "2px" }}>
                  +{quiz.pointsValue} {quiz.pointsValue === 1 ? "pt" : "pts"}
                </div>
              </div>
            )}
          </div>

          {quiz.availableUntil && (
            <div
              style={{
                background: "#FFFBEB",
                border: "1px solid #FCD34D",
                borderRadius: "10px",
                padding: "8px 12px",
                marginBottom: "14px",
                color: "#92400E",
                fontSize: "0.8rem",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
              }}
            >
              <CalendarClock size={15} />
              <span>Disponível até {formatDeadlineFull(quiz.availableUntil)}</span>
            </div>
          )}

          {/* AVISO CLARO ANTI-PESQUISA */}
          <div
            style={{
              background: "#FEF2F2",
              border: "1.5px solid #F87171",
              borderRadius: "12px",
              padding: "13px 14px",
              marginBottom: "16px",
              color: "#991B1B",
              fontSize: "0.82rem",
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 900, fontSize: "0.86rem", marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>Atenção — Proteção Anti-Pesquisa Ativa</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px" }}>
              <li>
                <strong>Não saia do aplicativo</strong> nem troque de aba após iniciar. Caso você saia da tela para pesquisar, o quiz será <strong>encerrado e enviado automaticamente na hora</strong>!
              </li>
              <li>
                <strong>Aparelho único:</strong> ao iniciar, o quiz fica travado neste dispositivo (não pode ser aberto no PC e celular ao mesmo tempo).
              </li>
              <li>Não recarregue a página e não copie o texto da pergunta.</li>
            </ul>
          </div>

          {/* IDENTIFICAÇÃO */}
          {isIndividualAccount ? (
            <div
              style={{
                background: "#FAF8F5",
                border: `1px solid ${theme.colors.border}`,
                borderRadius: "10px",
                padding: "9px 12px",
                marginBottom: "16px",
                fontSize: "0.82rem",
                color: theme.colors.primary,
                textAlign: "center",
                fontWeight: 700,
              }}
            >
              Respondendo como: <strong>{responderName}</strong>
            </div>
          ) : (
            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: theme.colors.textSecondary, marginBottom: "5px" }}>
                Seu nome completo *
              </label>
              <input
                type="text"
                placeholder="Digite seu nome completo"
                value={responderName}
                onChange={(e) => setResponderName(e.target.value)}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "10px",
                  border: `1px solid ${theme.colors.border}`,
                  boxSizing: "border-box",
                  fontSize: "0.95rem",
                }}
              />
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <button
              type="button"
              onClick={handleStartQuiz}
              disabled={startingQuiz}
              style={{
                width: "100%",
                padding: "13px",
                border: "none",
                borderRadius: "10px",
                background: theme.colors.primaryGradient,
                color: "#FFFFFF",
                fontWeight: 800,
                fontSize: "0.94rem",
                cursor: startingQuiz ? "wait" : "pointer",
                opacity: startingQuiz ? 0.75 : 1,
                boxShadow: theme.colors.shadowPrimary,
              }}
            >
              <span key={startingQuiz ? "starting" : "idle"}>
                {startingQuiz ? "Iniciando sessão protegida..." : "Entendi — Iniciar Quiz Agora"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/formacao/quizzes")}
              style={{
                width: "100%",
                padding: "10px",
                border: `1px solid ${theme.colors.border}`,
                borderRadius: "10px",
                background: "#FFFFFF",
                color: theme.colors.textSecondary,
                fontWeight: 700,
                fontSize: "0.84rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
              }}
            >
              <ArrowLeft size={15} /> Voltar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isLowTime = timeLeft <= 60;

  return (
    <div
      onCopy={(e) => {
        if ((e.target as HTMLElement)?.tagName !== "TEXTAREA") e.preventDefault();
      }}
      onCut={(e) => {
        if ((e.target as HTMLElement)?.tagName !== "TEXTAREA") e.preventDefault();
      }}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement)?.tagName !== "TEXTAREA") e.preventDefault();
      }}
      style={{
        minHeight: "100vh",
        background: theme.colors.background,
        paddingBottom: "90px",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
    >
      {/* Sticky Header with Timer + Anti-Cheat Reminder */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "white", boxShadow: "0 2px 10px rgba(0,0,0,0.06)" }}>
        <div
          style={{
            background: "#FEF2F2",
            borderBottom: "1px solid #FECACA",
            color: "#991B1B",
            padding: "6px 14px",
            fontSize: "0.73rem",
            fontWeight: 800,
            textAlign: "center",
          }}
        >
          🛡️ Proteção ativa: não saia do app ou troque de aba, ou o quiz encerrará automaticamente!
        </div>
        <div style={{ padding: "12px 16px" }}>
          <div style={{ maxWidth: "600px", margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
            <div style={{ fontWeight: 800, color: theme.colors.primary, fontSize: "0.95rem" }}>
              {quiz.title}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontWeight: 900,
                fontSize: "1.05rem",
                color: isLowTime ? "#DC2626" : theme.colors.primary,
                background: isLowTime ? "#FEE2E2" : "#FAF8F5",
                border: `1px solid ${isLowTime ? "#FCA5A5" : theme.colors.border}`,
                padding: "4px 12px",
                borderRadius: "999px",
                flexShrink: 0,
              }}
            >
              <Clock size={16} />
              <span>{formatTime(timeLeft)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* QUESTÕES EMBARALHADAS */}
      <div style={{ padding: "20px 16px", maxWidth: "600px", margin: "0 auto", boxSizing: "border-box" }}>
        {displayQuestions.map(({ originalIndex, question: q, optionOrder }, displayIdx) => (
          <div
            key={q.id || originalIndex}
            style={{
              background: "white",
              padding: "20px",
              borderRadius: "14px",
              marginBottom: "16px",
              border: `1px solid ${theme.colors.borderLight}`,
              boxShadow: `0 3px 12px ${theme.colors.shadowBase}`,
            }}
          >
            <h3 style={{ fontSize: "1.05rem", color: theme.colors.textMain, margin: "0 0 14px 0", lineHeight: 1.45 }}>
              {displayIdx + 1}. {q.text}
            </h3>

            {q.type === "OPEN_ENDED" ? (
              <textarea
                value={answers[originalIndex] || ""}
                onChange={(e) => setAnswerText(originalIndex, e.target.value)}
                readOnly={finished || quiz?.isAnswered}
                placeholder="Digite sua resposta aqui..."
                style={{
                  width: "100%",
                  minHeight: "120px",
                  padding: "13px",
                  borderRadius: "10px",
                  border: `1.5px solid ${theme.colors.border}`,
                  boxSizing: "border-box",
                  fontSize: "0.95rem",
                  resize: "vertical",
                  fontFamily: "inherit",
                  userSelect: "text",
                  WebkitUserSelect: "text",
                }}
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "9px" }}>
                {optionOrder.map((origOptIdx) => {
                  const opt = q.options?.[origOptIdx];
                  if (!opt) return null;
                  const isSelected = answers[originalIndex] === origOptIdx;
                  return (
                    <label
                      key={origOptIdx}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "12px 14px",
                        borderRadius: "10px",
                        border: `2px solid ${isSelected ? theme.colors.primary : theme.colors.borderLight}`,
                        background: isSelected ? "#FAF6F0" : "#FFFFFF",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <input
                        type="radio"
                        name={`question-${originalIndex}`}
                        checked={isSelected}
                        onChange={() => selectOption(originalIndex, origOptIdx)}
                        style={{ accentColor: theme.colors.primary, width: "18px", height: "18px", flexShrink: 0 }}
                      />
                      <span style={{ color: theme.colors.textMain, fontWeight: isSelected ? 700 : 500, fontSize: "0.93rem" }}>
                        {opt.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Floating Submit Button */}
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "white", padding: "12px 16px", borderTop: `1px solid ${theme.colors.border}`, display: "flex", justifyContent: "center" }}>
        <button
          type="button"
          className="quiz-submit-btn"
          onClick={() => setShowConfirmFinish(true)}
          style={{
            width: "100%",
            maxWidth: "600px",
            padding: "13px",
            borderRadius: "10px",
            border: "none",
            background: theme.colors.primaryGradient,
            color: "white",
            fontWeight: 800,
            fontSize: "0.98rem",
            display: "flex",
            justifyContent: "center",
            gap: "8px",
            alignItems: "center",
            cursor: "pointer",
            boxShadow: theme.colors.shadowPrimary,
          }}
        >
          <CheckCircle size={20} />
          <span>Finalizar Quiz ({answeredCount}/{quiz.questions?.length || 0})</span>
        </button>
      </div>

      {/* MODAL INTERNO DE CONFIRMAÇÃO (EVITA window.confirm QUE PODE PERDER FOCO) */}
      {showConfirmFinish && (
        <div
          onClick={() => setShowConfirmFinish(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 10030,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: "16px",
              padding: "22px 20px",
              maxWidth: "360px",
              width: "100%",
              border: `1px solid ${theme.colors.border}`,
              boxShadow: "0 20px 50px rgba(0,0,0,0.3)",
              textAlign: "center",
            }}
          >
            <h3 style={{ margin: "0 0 8px 0", color: theme.colors.primary, fontSize: "1.05rem" }}>
              Enviar resposta agora?
            </h3>
            <p style={{ margin: "0 0 18px 0", fontSize: "0.86rem", color: theme.colors.textSecondary, lineHeight: 1.45 }}>
              Você respondeu <strong>{answeredCount}</strong> de <strong>{quiz.questions?.length || 0}</strong>. Após enviar, não será possível alterar.
            </p>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setShowConfirmFinish(false)}
                style={{
                  flex: 1,
                  padding: "10px",
                  borderRadius: "9px",
                  border: `1px solid ${theme.colors.border}`,
                  background: "#FAF8F5",
                  color: theme.colors.textSecondary,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Revisar
              </button>
              <button
                type="button"
                onClick={() => submitFinal({})}
                style={{
                  flex: 1,
                  padding: "10px",
                  borderRadius: "9px",
                  border: "none",
                  background: theme.colors.primaryGradient,
                  color: "#FFFFFF",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                Confirmar Envio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
