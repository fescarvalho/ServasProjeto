import { useEffect, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Clock, CheckCircle } from "lucide-react";
import { quizService } from "../services/quizService";
import { getStoredUser } from "../services/storage/localStorage.service";
import { Quiz } from "../types/types";
import { theme } from "../theme/theme";

export function QuizTakingPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const storedUser = getStoredUser();
  const isIndividualAccount = Boolean(storedUser && storedUser.role !== "em_formacao");
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [timeoutMsg, setTimeoutMsg] = useState(false);

  // Para contas individuais (servos ativos), já identifica automaticamente; para conta compartilhada de formação, pede nome
  const [responderName, setResponderName] = useState(() =>
    isIndividualAccount && storedUser?.name ? storedUser.name : ""
  );
  const [nameConfirmed, setNameConfirmed] = useState(() => isIndividualAccount);

  // Use ref to keep track of latest values for auto-submit
  const stateRef = useRef({ id, answers, timeSpentSeconds: 0, responderName: "" });

  useEffect(() => {
    stateRef.current.answers = answers;
    stateRef.current.responderName = responderName;
  }, [answers, responderName]);

  useEffect(() => {
    async function loadQuiz() {
      try {
        const quizzes = await quizService.getAvailableQuizzes();
        const found = quizzes.find((q) => q.id === id);
        if (found) {
          setQuiz(found);
          if (found.isAnswered) {
            setLoading(false);
            return;
          }
          const saved = localStorage.getItem(`quiz_progress_${id}`);
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (!isIndividualAccount) {
                setResponderName(parsed.responderName || "");
                setNameConfirmed(parsed.nameConfirmed || false);
              }
              
              if (!isIndividualAccount && parsed.nameConfirmed && parsed.responderName) {
                // Check if already answered in background
                const resultCheck = await quizService.checkResult(id!, parsed.responderName);
                if (resultCheck.isAnswered) {
                  setQuiz(prev => prev ? { ...prev, isAnswered: true, score: resultCheck.score, answers: resultCheck.answers } : prev);
                  setLoading(false);
                  return; // Don't load saved answers if already answered
                }
              }

              setAnswers(parsed.answers || {});
              if (parsed.timeLeft !== undefined && parsed.timeLeft > 0) {
                setTimeLeft(parsed.timeLeft);
              } else {
                setTimeLeft(found.timeLimitMinutes * 60);
              }
            } catch (e) {
              setTimeLeft(found.timeLimitMinutes * 60);
            }
          } else {
            setTimeLeft(found.timeLimitMinutes * 60);
          }
        } else {
          alert("Quiz não encontrado.");
          navigate("/formacao/quizzes", { replace: true });
        }
      } catch (error) {
        console.error("Erro ao carregar quiz", error);
        navigate("/formacao/quizzes", { replace: true });
      } finally {
        setLoading(false);
      }
    }
    loadQuiz();
  }, [id, navigate]);

  useEffect(() => {
    if (loading || finished || !id || quiz?.isAnswered) return;
    
    localStorage.setItem(`quiz_progress_${id}`, JSON.stringify({
      timeLeft,
      answers,
      responderName,
      nameConfirmed
    }));
  }, [id, timeLeft, answers, responderName, nameConfirmed, loading, finished, quiz?.isAnswered]);

  const isTimeUp = timeLeft <= 0;

  useEffect(() => {
    if (loading || finished || !nameConfirmed || isTimeUp || quiz?.isAnswered) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, finished, nameConfirmed, isTimeUp, quiz?.isAnswered]);

  useEffect(() => {
    if (quiz) {
      stateRef.current.timeSpentSeconds = quiz.timeLimitMinutes * 60 - timeLeft;
    }
    if (isTimeUp && nameConfirmed && !finished && !loading && !quiz?.isAnswered) {
      handleAutoSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, nameConfirmed, finished, loading, quiz, isTimeUp]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleAutoSubmit = async () => {
    if (finished) return;
    setFinished(true);
    setTimeoutMsg(true);
    await submitFinal(true);
  };

  const submitFinal = async (isAuto: boolean) => {
    try {
      if (!quiz || !id) return;
      const finalTimeSpent = isAuto ? quiz.timeLimitMinutes * 60 : stateRef.current.timeSpentSeconds;
      
      const result = await quizService.submitQuiz(id, finalTimeSpent, stateRef.current.answers, stateRef.current.responderName);
      setScore(result.totalScore);
      localStorage.removeItem(`quiz_progress_${id}`);
    } catch (error) {
      console.error("Erro ao enviar quiz:", error);
      alert("Houve um erro ao salvar suas respostas. Verifique se você já não respondeu a este quiz antes.");
    }
  };

  const selectOption = (questionIndex: number, optionIndex: number) => {
    if (finished || quiz?.isAnswered) return;
    setAnswers((prev) => ({
      ...prev,
      [questionIndex]: optionIndex,
    }));
  };

  const setAnswerText = (questionIndex: number, text: string) => {
    if (finished || quiz?.isAnswered) return;
    setAnswers((prev) => ({
      ...prev,
      [questionIndex]: text,
    }));
  };

  const handleConfirmName = async () => {
    if (responderName.trim().length < 3) {
      alert("Por favor, digite seu nome completo.");
      return;
    }
    
    setLoading(true);
    try {
      const resultCheck = await quizService.checkResult(id!, responderName);
      if (resultCheck.isAnswered) {
        setQuiz(prev => prev ? { ...prev, isAnswered: true, score: resultCheck.score, answers: resultCheck.answers } : prev);
      } else {
        setNameConfirmed(true);
      }
    } catch (e) {
      console.error(e);
      alert("Erro ao verificar nome. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div style={{ textAlign: "center", padding: "50px", color: theme.colors.textMain }}>Carregando...</div>;
  }

  if (!quiz) return null;

  if (quiz.isAnswered || (finished && score !== null)) {
    const displayScore = quiz.isAnswered ? quiz.score : score;
    const displayAnswers = quiz.isAnswered ? quiz.answers : answers;
    
    // Find items for review (erros de múltipla escolha + todas abertas)
    const reviewItems = quiz.questions?.map((q, index) => {
      if (q.type === "OPEN_ENDED") return { q, index, isCorrect: false, userAnswerIndex: undefined, isError: false, isOpenEnded: true };
      const userAnswerIndex = displayAnswers?.[index];
      const isCorrect = userAnswerIndex !== undefined && q.options && q.options[userAnswerIndex]?.isCorrect;
      return { q, index, isCorrect, userAnswerIndex, isError: !isCorrect, isOpenEnded: false };
    }).filter(item => item.isError || item.isOpenEnded) || [];

    const errorsCount = reviewItems.filter(item => item.isError).length;

    return (
      <div style={{ minHeight: "100vh", background: theme.colors.background, padding: "20px", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ background: "white", padding: "30px", borderRadius: "16px", boxShadow: `0 4px 12px ${theme.colors.shadowBase}`, textAlign: "center", maxWidth: "600px", width: "100%", marginBottom: "20px" }}>
          <CheckCircle size={64} color={theme.colors.success} style={{ marginBottom: "20px" }} />
          <h2 style={{ color: theme.colors.textMain, marginBottom: "10px" }}>Quiz Concluído!</h2>
          
          {timeoutMsg && (
            <p style={{ color: theme.colors.dangerDark, fontWeight: "bold", marginBottom: "15px", padding: "10px", background: "#ffebee", borderRadius: "8px" }}>
              O tempo esgotou! Suas respostas até o momento foram salvas.
            </p>
          )}

          {errorsCount === 0 ? (
            <p style={{ fontSize: "1.2rem", marginBottom: "30px", color: theme.colors.success, fontWeight: "bold" }}>
              Parabéns! Você acertou todas as questões de múltipla escolha!
            </p>
          ) : (
            <p style={{ fontSize: "1.2rem", marginBottom: "30px" }}>
              Nas questões de múltipla escolha, você acertou <strong>{displayScore}</strong>.
            </p>
          )}
          
          <button
            onClick={() => navigate("/formacao/quizzes", { replace: true })}
            style={{ marginTop: "20px", padding: "12px 20px", borderRadius: "8px", border: `1px solid ${theme.colors.border}`, background: "white", color: theme.colors.textSecondary, fontWeight: "bold", cursor: "pointer" }}
          >
            Voltar para o AVA
          </button>
        </div>

        {reviewItems.length > 0 && (
          <div style={{ maxWidth: "600px", width: "100%" }}>
            <h3 style={{ color: theme.colors.textMain, marginBottom: "15px" }}>Revisão e Gabarito</h3>
            {reviewItems.map(({ q, index, userAnswerIndex, isOpenEnded }) => (
              <div key={q.id || index} style={{ background: "white", padding: "20px", borderRadius: "12px", marginBottom: "20px", boxShadow: `0 2px 8px ${theme.colors.shadowBase}`, borderLeft: `4px solid ${isOpenEnded ? theme.colors.primary : theme.colors.danger}` }}>
                <h4 style={{ fontSize: "1.05rem", color: theme.colors.textMain, marginBottom: "15px" }}>
                  {index + 1}. {q.text}
                </h4>
                
                {isOpenEnded ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ padding: "12px", background: "#f5f5f5", borderRadius: "8px", fontSize: "0.95rem" }}>
                      <strong style={{ color: theme.colors.textSecondary }}>Sua resposta:</strong><br/>
                      <div style={{ marginTop: "5px" }}>
                        {displayAnswers?.[index] || <span style={{ color: "#999", fontStyle: "italic" }}>Não respondido</span>}
                      </div>
                    </div>
                    {q.expectedAnswer && (
                      <div style={{ padding: "12px", background: "#e8f5e9", border: "1px solid #4caf50", color: "#2e7d32", borderRadius: "8px", fontSize: "0.95rem" }}>
                        <strong>Gabarito Esperado (Modelo):</strong><br/>
                        <div style={{ marginTop: "5px" }}>{q.expectedAnswer}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {q.options?.map((opt, oIndex) => {
                        const isUserAnswer = userAnswerIndex === oIndex;
                        const isCorrect = opt.isCorrect;
                        
                        let bg = "transparent";
                        let border = `1px solid ${theme.colors.border}`;
                        let color = theme.colors.textMain;

                        if (isCorrect) {
                          bg = "#e8f5e9";
                          border = "1px solid #4caf50";
                          color = "#2e7d32";
                        } else if (isUserAnswer) {
                          bg = "#ffebee";
                          border = "1px solid #f44336";
                          color = "#c62828";
                        }

                        return (
                          <div 
                            key={oIndex} 
                            style={{ 
                              padding: "10px 15px", borderRadius: "8px", background: bg, border: border, color: color,
                              display: "flex", alignItems: "center", justifyContent: "space-between"
                            }}
                          >
                            <span>{opt.text}</span>
                            {isCorrect && <CheckCircle size={18} color="#4caf50" />}
                          </div>
                        );
                      })}
                    </div>
                    {q.rationale && (
                      <div style={{ marginTop: "15px", padding: "10px", background: "#f5f5f5", borderRadius: "8px", fontSize: "0.9rem", color: theme.colors.textSecondary }}>
                        <strong>Explicação:</strong> {q.rationale}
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

  if (!nameConfirmed) {
    return (
      <div style={{ minHeight: "100vh", background: theme.colors.background, padding: "20px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ background: "white", padding: "30px", borderRadius: "16px", boxShadow: `0 4px 12px ${theme.colors.shadowBase}`, maxWidth: "400px", width: "100%" }}>
          <h2 style={{ color: theme.colors.textMain, marginBottom: "10px", textAlign: "center" }}>Identificação</h2>
          <p style={{ color: theme.colors.textSecondary, marginBottom: "20px", textAlign: "center", fontSize: "0.9rem" }}>
            Como todos usam a mesma conta de Formação, precisamos do seu nome para registrar sua nota e checar se você já fez a prova.
          </p>
          
          <input
            type="text"
            placeholder="Digite seu nome completo"
            value={responderName}
            onChange={(e) => setResponderName(e.target.value)}
            style={{ width: "100%", padding: "12px", borderRadius: "8px", border: `1px solid ${theme.colors.border}`, marginBottom: "20px", boxSizing: "border-box", fontSize: "1rem" }}
          />
          
          <button
            onClick={handleConfirmName}
            style={{ width: "100%", padding: "14px", border: "none", borderRadius: "8px", background: theme.colors.primary, color: "white", fontWeight: "bold", cursor: "pointer" }}
          >
            Acessar Prova
          </button>
        </div>
      </div>
    );
  }

  const isLowTime = timeLeft <= 60;

  return (
    <div style={{ minHeight: "100vh", background: theme.colors.background, paddingBottom: "80px" }}>
      {/* Sticky Header with Timer */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "white", padding: "14px 16px", boxShadow: "0 2px 10px rgba(0,0,0,0.05)" }}>
        <div style={{ maxWidth: "600px", margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
          <div style={{ fontWeight: "bold", color: theme.colors.textMain }}>
            {quiz.title}
          </div>
          <div style={{
            display: "flex", alignItems: "center", gap: "8px", fontWeight: "bold", fontSize: "1.1rem",
            color: isLowTime ? theme.colors.dangerDark : theme.colors.primary,
            background: isLowTime ? "#ffebee" : "#f5f5f5", padding: "5px 12px", borderRadius: "20px", flexShrink: 0
          }}>
            <Clock size={18} />
            <span>{formatTime(timeLeft)}</span>
          </div>
        </div>
      </div>

      <div style={{ padding: "20px", maxWidth: "600px", margin: "0 auto" }}>
        {quiz.questions?.map((q, qIndex) => (
          <div key={q.id || qIndex} style={{ background: "white", padding: "20px", borderRadius: "12px", marginBottom: "20px", boxShadow: `0 2px 8px ${theme.colors.shadowBase}` }}>
            <h3 style={{ fontSize: "1.1rem", color: theme.colors.textMain, marginBottom: "15px" }}>
              {qIndex + 1}. {q.text}
            </h3>
            {q.type === "OPEN_ENDED" ? (
              <textarea
                value={answers[qIndex] || ""}
                onChange={(e) => setAnswerText(qIndex, e.target.value)}
                readOnly={finished || quiz?.isAnswered}
                placeholder="Digite sua resposta aqui..."
                style={{ width: "100%", minHeight: "120px", padding: "15px", borderRadius: "8px", border: `2px solid ${theme.colors.border}`, boxSizing: "border-box", fontSize: "1rem", resize: "vertical", fontFamily: "inherit" }}
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {q.options?.map((opt, oIndex) => {
                  const isSelected = answers[qIndex] === oIndex;
                  return (
                    <label 
                      key={oIndex} 
                      style={{ 
                        display: "flex", alignItems: "center", gap: "10px", padding: "12px 15px", 
                        borderRadius: "8px", border: `2px solid ${isSelected ? theme.colors.primary : theme.colors.border}`, 
                        background: isSelected ? `${theme.colors.primary}10` : "transparent",
                        cursor: "pointer", transition: "all 0.2s"
                      }}
                    >
                      <input
                        type="radio"
                        name={`question-${qIndex}`}
                        checked={isSelected}
                        onChange={() => selectOption(qIndex, oIndex)}
                        style={{ accentColor: theme.colors.primary, width: "18px", height: "18px" }}
                      />
                      <span style={{ color: theme.colors.textMain }}>{opt.text}</span>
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
          className="quiz-submit-btn"
          onClick={() => {
            if (confirm("Tem certeza que deseja finalizar e enviar o quiz?")) {
              setFinished(true);
              submitFinal(false);
            }
          }}
          style={{ width: "100%", maxWidth: "600px", padding: "14px", borderRadius: "10px", border: "none", background: theme.colors.primary, color: "white", fontWeight: "bold", fontSize: "1.02rem", display: "flex", justifyContent: "center", gap: "8px", alignItems: "center", cursor: "pointer" }}
        >
          <CheckCircle size={22} />
          <span>Finalizar Quiz</span>
        </button>
      </div>
    </div>
  );
}
