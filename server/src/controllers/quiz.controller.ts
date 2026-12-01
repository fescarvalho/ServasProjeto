import { Request, Response } from "express";
import { prisma } from "../config/database";

// Pegar todos os quizzes que o usuário pode responder ou já respondeu
export async function getAvailableQuizzes(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Não autorizado" });
      return;
    }

    const [currentUser, quizzes] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, name: true },
      }),
      prisma.quiz.findMany({
        where: { status: "PUBLICADO" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const isIndividualAccount = currentUser && currentUser.role !== "em_formacao";
    let myResultsByQuiz: Record<string, { totalScore: number; answers: any }> = {};

    if (isIndividualAccount && quizzes.length > 0) {
      const myResults = await prisma.quizResult.findMany({
        where: {
          userId,
          quizId: { in: quizzes.map((q) => q.id) },
        },
        select: { quizId: true, totalScore: true, answers: true },
      });
      for (const r of myResults) {
        myResultsByQuiz[r.quizId] = { totalScore: r.totalScore, answers: r.answers };
      }
    }

    const response = quizzes.map((quiz) => {
      const myRes = myResultsByQuiz[quiz.id];
      return {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        timeLimitMinutes: quiz.timeLimitMinutes,
        questions: quiz.questions,
        isAnswered: Boolean(myRes),
        score: myRes ? myRes.totalScore : undefined,
        answers: myRes ? myRes.answers : undefined,
      };
    });

    res.json(response);
  } catch (error) {
    console.error("Erro ao buscar quizzes:", error);
    res.status(500).json({ error: "Erro interno ao buscar quizzes" });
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
    const { timeSpentSeconds, answers, responderName } = req.body; 

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, name: true },
    });

    const resolvedName =
      currentUser && currentUser.role !== "em_formacao"
        ? currentUser.name
        : String(responderName || "").trim();

    if (!resolvedName) {
      res.status(400).json({ error: "O nome do respondente é obrigatório." });
      return;
    }

    const existingResult = await prisma.quizResult.findFirst({
      where:
        currentUser && currentUser.role !== "em_formacao"
          ? { quizId: id, userId }
          : { quizId: id, responderName: resolvedName },
    });

    if (existingResult) {
      res.status(400).json({ error: "Você já respondeu a este quiz." });
      return;
    }

    const quiz = await prisma.quiz.findUnique({
      where: { id },
    });

    if (!quiz) {
      res.status(404).json({ error: "Quiz não encontrado." });
      return;
    }

    // Calcular pontuação
    let totalScore = 0;
    const questions = quiz.questions as any[];

    if (Array.isArray(questions)) {
      questions.forEach((q, index) => {
        const userAnswerIndex = answers[index.toString()];
        
        if (q.type !== "OPEN_ENDED") {
          // Verifica se a resposta foi fornecida e se está correta
          if (userAnswerIndex !== undefined && userAnswerIndex !== null) {
            const selectedOption = q.options[userAnswerIndex];
            if (selectedOption && selectedOption.isCorrect) {
              totalScore += 1; // 1 ponto por acerto
            }
          }
        }
      });
    }

    // Salvar resultado
    const result = await prisma.quizResult.create({
      data: {
        quizId: id,
        userId,
        responderName: resolvedName,
        totalScore,
        timeSpentSeconds,
        answers: answers || {},
      },
    });

    res.json(result);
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

    const result = await prisma.quizResult.findFirst({
      where: { quizId: id, responderName }
    });

    if (result) {
      res.json({ isAnswered: true, score: result.totalScore, answers: result.answers });
    } else {
      res.json({ isAnswered: false });
    }
  } catch (error) {
    console.error("Erro ao verificar resultado:", error);
    res.status(500).json({ error: "Erro interno" });
  }
}
