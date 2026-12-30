import { Request, Response } from "express";
import crypto from "crypto";
import { prisma } from "../config/database";
import {
  getQuizConfigsMap,
  isQuizExpired,
  computeQuizEarnedPoints,
  getQuizPointsByUser,
} from "../services/quizDeadline.service";

const IN_PROGRESS_EXPIRY_GRACE_SECONDS = 15;

/**
 * Remove o gabarito (isCorrect, rationale, expectedAnswer) antes de o usuário finalizar o quiz,
 * impedindo consulta via DevTools/F12 antes do envio.
 */
function sanitizeQuestionsForTaking(questions: any): any[] {
  if (!Array.isArray(questions)) return [];
  return questions.map((q) => ({
    id: q.id,
    type: q.type,
    text: q.text,
    options: Array.isArray(q.options)
      ? q.options.map((opt: any) => ({ text: opt.text }))
      : [],
  }));
}

export async function finalizeIfExpiredInProgress<
  T extends { id: string; answers: any; totalScore: number; timeSpentSeconds: number }
>(result: T, timeLimitMinutes: number): Promise<T> {
  const answersObj = result.answers && typeof result.answers === "object" ? (result.answers as Record<string, any>) : {};
  const meta = answersObj.__meta;
  if (!meta?.inProgress) return result;

  const startedMs = meta.startedAt ? new Date(meta.startedAt).getTime() : 0;
  const maxSeconds = Math.max(60, (Number(timeLimitMinutes) || 10) * 60);
  const elapsedSeconds = startedMs > 0 ? Math.floor((Date.now() - startedMs) / 1000) : maxSeconds + 1;

  if (elapsedSeconds <= maxSeconds + IN_PROGRESS_EXPIRY_GRACE_SECONDS) {
    return result;
  }

  const nextMeta = { ...meta, inProgress: false, autoClosedTimeout: true, finishedAt: new Date().toISOString() };
  delete nextMeta.sessionToken;

  const nextAnswers = {
    ...answersObj,
    __meta: nextMeta,
  };

  await prisma.quizResult.update({
    where: { id: result.id },
    data: {
      timeSpentSeconds: maxSeconds,
      answers: nextAnswers,
    },
  });

  return {
    ...result,
    timeSpentSeconds: maxSeconds,
    answers: nextAnswers,
  };
}

// Pegar todos os quizzes que o usuário pode responder ou já respondeu
export async function getAvailableQuizzes(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Não autorizado" });
      return;
    }

    const currentUser =
      (req as any).currentUser ||
      (await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, name: true },
      }));

    // Executa sequencialmente para usar apenas 1 conexão do pool por requisição
    const quizzes = await prisma.quiz.findMany({
      where: { status: "PUBLICADO" },
      orderBy: { createdAt: "desc" },
    });
    const configs = await getQuizConfigsMap();

    const isIndividualAccount = currentUser && currentUser.role !== "em_formacao";
    const myResultsByQuiz: Record<
      string,
      { id: string; totalScore: number; timeSpentSeconds: number; answers: any }
    > = {};

    if (isIndividualAccount && quizzes.length > 0) {
      const myResults = await prisma.quizResult.findMany({
        where: {
          userId,
          quizId: { in: quizzes.map((q) => q.id) },
        },
        select: { id: true, quizId: true, totalScore: true, timeSpentSeconds: true, answers: true },
        orderBy: { createdAt: "asc" },
      });
      for (const r of myResults) {
        if (!myResultsByQuiz[r.quizId]) {
          myResultsByQuiz[r.quizId] = {
            id: r.id,
            totalScore: r.totalScore,
            timeSpentSeconds: r.timeSpentSeconds,
            answers: r.answers,
          };
        }
      }
    }

    const response = [];
    for (const quiz of quizzes) {
      let myRes = myResultsByQuiz[quiz.id];
      if (myRes) {
        myRes = await finalizeIfExpiredInProgress(myRes, quiz.timeLimitMinutes);
      }

      const meta = myRes?.answers && typeof myRes.answers === "object" ? (myRes.answers as any).__meta : undefined;
      const isInProgress = Boolean(meta?.inProgress);
      const isAnswered = Boolean(myRes && !isInProgress);
      const questionCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
      const cfg = configs[quiz.id] || { availableUntil: null, pointsValue: 0 };
      const availableUntil = cfg.availableUntil;
      const pointsValue = cfg.pointsValue;
      const expired = isQuizExpired(availableUntil);
      const pointsEarned = isAnswered
        ? computeQuizEarnedPoints(quiz.questions, myRes!.totalScore, pointsValue, cfg.partialPoints)
        : 0;

      response.push({
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        timeLimitMinutes: quiz.timeLimitMinutes,
        availableUntil,
        pointsValue,
        pointsEarned: isAnswered ? pointsEarned : undefined,
        isExpired: expired,
        questionCount,
        // Só envia perguntas após clicar em "Iniciar Quiz" (ou já respondido com gabarito)
        questions: isAnswered ? quiz.questions : [],
        isAnswered,
        inProgressOnServer: isInProgress,
        score: isAnswered ? myRes!.totalScore : undefined,
        answers: isAnswered ? myRes!.answers : undefined,
      });
    }

    res.json(response);
  } catch (error) {
    console.error("Erro ao buscar quizzes:", error);
    res.status(500).json({ error: "Erro interno ao buscar quizzes" });
  }
}

// Inicia o quiz com trava de aparelho único no servidor (impede abrir no PC e celular simultaneamente)
export async function startQuizSession(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Não autorizado" });
      return;
    }

    const id = req.params.id as string;
    const { responderName, resumeSessionToken } = req.body || {};

    const currentUser =
      (req as any).currentUser ||
      (await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, name: true },
      }));
    const quiz = await prisma.quiz.findUnique({ where: { id } });
    const configs = await getQuizConfigsMap();

    if (!quiz || quiz.status !== "PUBLICADO") {
      res.status(404).json({ error: "Quiz não encontrado ou indisponível." });
      return;
    }

    const availableUntil = configs[quiz.id]?.availableUntil || null;

    const isIndividualAccount = Boolean(currentUser && currentUser.role !== "em_formacao");
    const resolvedName = isIndividualAccount
      ? currentUser!.name
      : String(responderName || "").trim();

    if (!resolvedName) {
      res.status(400).json({ error: "O nome do respondente é obrigatório." });
      return;
    }

    const whereExisting = isIndividualAccount
      ? { quizId: id, userId }
      : { quizId: id, responderName: resolvedName };

    const existing = await prisma.quizResult.findFirst({
      where: whereExisting,
      orderBy: { createdAt: "asc" },
    });

    if (existing) {
      const checked = await finalizeIfExpiredInProgress(existing, quiz.timeLimitMinutes);
      const checkedAnswers =
        checked.answers && typeof checked.answers === "object" ? (checked.answers as Record<string, any>) : {};
      const meta = checkedAnswers.__meta;

      if (!meta?.inProgress) {
        res.json({
          alreadyCompleted: true,
          score: checked.totalScore,
          answers: checked.answers,
          questions: quiz.questions,
        });
        return;
      }

      // Recuperação segura na mesma sessão/aba (ex.: falha de chunk/renderização antes de exibir a pergunta)
      if (
        resumeSessionToken &&
        typeof resumeSessionToken === "string" &&
        meta.sessionToken &&
        resumeSessionToken === meta.sessionToken
      ) {
        const startedMs = meta.startedAt ? new Date(meta.startedAt).getTime() : Date.now();
        const maxSeconds = Math.max(60, (Number(quiz.timeLimitMinutes) || 10) * 60);
        const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
        const remainingSeconds = Math.max(5, maxSeconds - elapsedSeconds);

        res.json({
          sessionToken: meta.sessionToken,
          startedAt: meta.startedAt,
          timeLimitMinutes: quiz.timeLimitMinutes,
          remainingSeconds,
          questions: sanitizeQuestionsForTaking(quiz.questions),
        });
        return;
      }

      // Já está em andamento em outro aparelho/sessão! Marca alerta para o Admin e bloqueia.
      await prisma.quizResult.update({
        where: { id: checked.id },
        data: {
          answers: {
            ...checkedAnswers,
            __meta: {
              ...meta,
              multiDeviceBlocked: true,
              multiDeviceBlockedCount: (Number(meta.multiDeviceBlockedCount) || 0) + 1,
              multiDeviceBlockedAt: new Date().toISOString(),
            },
          },
        },
      });

      res.status(409).json({
        code: "ALREADY_STARTED_OTHER_DEVICE",
        error:
          "Este questionário já foi iniciado em outro aparelho ou aba. Por segurança, o acesso simultâneo é bloqueado.",
      });
      return;
    }

    // Impede iniciar um quiz cujo prazo de disponibilidade já foi encerrado
    if (isQuizExpired(availableUntil)) {
      res.status(403).json({
        code: "QUIZ_EXPIRED",
        error: "O prazo de disponibilidade deste questionário já foi encerrado.",
      });
      return;
    }

    const sessionToken = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const deviceHint = String(req.headers["user-agent"] || "").slice(0, 120);

    const created = await prisma.quizResult.create({
      data: {
        quizId: id,
        userId,
        responderName: resolvedName,
        totalScore: 0,
        timeSpentSeconds: 0,
        answers: {
          __meta: {
            inProgress: true,
            sessionToken,
            startedAt,
            deviceHint,
          },
        },
      },
    });

    // Proteção contra cliques simultâneos no mesmo milissegundo (PC + celular ao mesmo tempo)
    const allForUser = await prisma.quizResult.findMany({
      where: whereExisting,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    if (allForUser.length > 1 && allForUser[0].id !== created.id) {
      await prisma.quizResult.delete({ where: { id: created.id } }).catch(() => {});
      const winner = allForUser[0];
      const winnerAnswers =
        winner.answers && typeof winner.answers === "object" ? (winner.answers as Record<string, any>) : {};
      const winnerMeta = winnerAnswers.__meta || {};
      await prisma.quizResult
        .update({
          where: { id: winner.id },
          data: {
            answers: {
              ...winnerAnswers,
              __meta: {
                ...winnerMeta,
                multiDeviceBlocked: true,
                multiDeviceBlockedCount: (Number(winnerMeta.multiDeviceBlockedCount) || 0) + 1,
                multiDeviceBlockedAt: new Date().toISOString(),
              },
            },
          },
        })
        .catch(() => {});

      res.status(409).json({
        code: "ALREADY_STARTED_OTHER_DEVICE",
        error:
          "Este questionário já foi iniciado em outro aparelho ou aba. Por segurança, o acesso simultâneo é bloqueado.",
      });
      return;
    }

    res.json({
      alreadyCompleted: false,
      sessionToken,
      startedAt,
      timeLimitMinutes: quiz.timeLimitMinutes,
      questions: sanitizeQuestionsForTaking(quiz.questions),
    });
  } catch (error) {
    console.error("Erro ao iniciar quiz:", error);
    res.status(500).json({ error: "Erro interno ao iniciar o quiz." });
  }
}

export async function submitQuizResult(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Não autorizado" });
      return;
    }

    const id = req.params.id as string;
    const { timeSpentSeconds, answers, responderName, autoClosedOnLeave, sessionToken } = req.body;

    const currentUser =
      (req as any).currentUser ||
      (await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, name: true },
      }));

    const isIndividualAccount = Boolean(currentUser && currentUser.role !== "em_formacao");
    const resolvedName = isIndividualAccount
      ? currentUser!.name
      : String(responderName || "").trim();

    if (!resolvedName) {
      res.status(400).json({ error: "O nome do respondente é obrigatório." });
      return;
    }

    const existingResult = await prisma.quizResult.findFirst({
      where: isIndividualAccount
        ? { quizId: id, userId }
        : { quizId: id, responderName: resolvedName },
      orderBy: { createdAt: "asc" },
    });
    const quiz = await prisma.quiz.findUnique({
      where: { id },
    });

    if (!quiz) {
      res.status(404).json({ error: "Quiz não encontrado." });
      return;
    }

    if (!existingResult) {
      res.status(400).json({ error: "Você precisa iniciar o quiz antes de enviar suas respostas." });
      return;
    }

    const existingAnswersObj =
      existingResult.answers && typeof existingResult.answers === "object"
        ? (existingResult.answers as Record<string, any>)
        : {};
    const existingMeta = existingAnswersObj.__meta;

    if (!existingMeta?.inProgress) {
      res.status(400).json({ error: "Você já respondeu a este quiz." });
      return;
    }

    // Valida trava de aparelho único (somente a sessão que iniciou pode enviar)
    if (!sessionToken || existingMeta.sessionToken !== sessionToken) {
      res.status(403).json({
        code: "INVALID_QUIZ_SESSION",
        error: "Sessão inválida: este quiz foi iniciado em outro aparelho.",
      });
      return;
    }

    // Calcular pontuação
    let totalScore = 0;
    const questions = quiz.questions as any[];
    const safeAnswers = answers && typeof answers === "object" ? answers : {};

    if (Array.isArray(questions)) {
      questions.forEach((q, index) => {
        const userAnswerIndex = safeAnswers[index.toString()];

        if (q.type !== "OPEN_ENDED") {
          if (userAnswerIndex !== undefined && userAnswerIndex !== null) {
            const selectedOption = q.options[userAnswerIndex];
            if (selectedOption && selectedOption.isCorrect) {
              totalScore += 1;
            }
          }
        }
      });
    }

    // Calcula tempo real no servidor para evitar adulteração do cronômetro
    const maxSeconds = Math.max(60, (Number(quiz.timeLimitMinutes) || 10) * 60);
    const startedMs = existingMeta.startedAt ? new Date(existingMeta.startedAt).getTime() : 0;
    const serverElapsed = startedMs > 0 ? Math.max(0, Math.round((Date.now() - startedMs) / 1000)) : 0;
    const finalTimeSpent = Math.min(maxSeconds, Math.max(Number(timeSpentSeconds) || 0, serverElapsed));

    const quizCfg = (await getQuizConfigsMap())[quiz.id] || { availableUntil: null, pointsValue: 0 };
    const pointsEarned = computeQuizEarnedPoints(
      questions,
      totalScore,
      quizCfg.pointsValue,
      quizCfg.partialPoints
    );

    const nextMeta: Record<string, any> = {
      ...existingMeta,
      inProgress: false,
      finishedAt: new Date().toISOString(),
      pointsEarned,
    };
    delete nextMeta.sessionToken;
    if (autoClosedOnLeave) {
      nextMeta.autoClosedOnLeave = true;
      nextMeta.closedAt = new Date().toISOString();
    }

    const answersToStore: Record<string, any> = {};
    for (const [k, v] of Object.entries(safeAnswers)) {
      if (k !== "__meta") answersToStore[k] = v;
    }
    answersToStore.__meta = nextMeta;

    const result = await prisma.quizResult.update({
      where: { id: existingResult.id },
      data: {
        totalScore,
        timeSpentSeconds: finalTimeSpent,
        answers: answersToStore,
      },
    });

    res.json({
      ...result,
      pointsValue: quizCfg.pointsValue,
      pointsEarned,
      questions: quiz.questions,
    });
  } catch (error) {
    console.error("Erro ao submeter quiz:", error);
    res.status(500).json({ error: "Erro interno ao salvar resultado do quiz" });
  }
}

export async function getQuizResultForResponder(req: Request, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const responderName = req.query.responderName as string;

    if (!responderName) {
      res.status(400).json({ error: "Nome é obrigatório." });
      return;
    }

    const [result, quiz] = await Promise.all([
      prisma.quizResult.findFirst({
        where: { quizId: id, responderName },
        orderBy: { createdAt: "asc" },
      }),
      prisma.quiz.findUnique({
        where: { id },
        select: { questions: true, timeLimitMinutes: true },
      }),
    ]);

    if (result && quiz) {
      const checked = await finalizeIfExpiredInProgress(result, quiz.timeLimitMinutes);
      const isInProgress = Boolean((checked.answers as any)?.__meta?.inProgress);
      if (isInProgress) {
        res.json({ isAnswered: false, inProgressOnServer: true });
        return;
      }
      res.json({
        isAnswered: true,
        score: checked.totalScore,
        answers: checked.answers,
        questions: quiz.questions,
      });
    } else {
      res.json({ isAnswered: false, inProgressOnServer: false });
    }
  } catch (error) {
    console.error("Erro ao verificar resultado:", error);
    res.status(500).json({ error: "Erro interno" });
  }
}

// Retorna os pontos ganhos em quizzes por cada servo (mês específico, ano inteiro ou histórico completo)
export async function getMonthlyQuizPointsController(req: Request, res: Response): Promise<void> {
  try {
    const allFlag = req.query.all === "true" || req.query.all === "1";
    if (allFlag) {
      const byUser = await getQuizPointsByUser({});
      res.json(Object.values(byUser));
      return;
    }

    const now = new Date();
    const brNow = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const year = req.query.year !== undefined ? Number(req.query.year) : brNow.getFullYear();
    if (isNaN(year) || year < 2020 || year > 2100) {
      res.status(400).json({ error: "Ano inválido." });
      return;
    }

    const hasMonth = req.query.month !== undefined && req.query.month !== "";
    if (hasMonth) {
      const month = Number(req.query.month);
      if (isNaN(month) || month < 0 || month > 11) {
        res.status(400).json({ error: "Mês inválido." });
        return;
      }
      const byUser = await getQuizPointsByUser({ year, monthZeroBased: month });
      res.json(Object.values(byUser));
      return;
    }

    // Sem month => acumulado anual inteiro daquele ano
    const byUser = await getQuizPointsByUser({ year });
    res.json(Object.values(byUser));
  } catch (error) {
    console.error("Erro ao buscar pontos de quizzes:", error);
    res.status(500).json({ error: "Erro interno ao calcular pontos de quizzes." });
  }
}
