import { Request, Response } from "express";
import { prisma } from "../config/database";
import { success, error, badRequest, unauthorized } from "../utils/response.utils";
import { finalizeIfExpiredInProgress } from "./quiz.controller";
import {
  getQuizConfigsMap,
  setQuizConfig,
  removeQuizConfig,
  isQuizExpired,
  computeQuizEarnedPoints,
} from "../services/quizDeadline.service";
import { sendPushToAllActiveServos } from "../services/push.service";

function buildQuizPublishedPushPayload(title: string, pointsValue: number, availableUntil: string | null) {
  const parts: string[] = [];
  if (pointsValue > 0) {
    parts.push(`vale +${pointsValue} ${pointsValue === 1 ? "ponto" : "pontos"} no ranking`);
  }
  if (availableUntil) {
    const dt = new Date(availableUntil).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    parts.push(`disponível até ${dt}`);
  }
  const extra = parts.length > 0 ? ` (${parts.join(" • ")})` : "";
  return {
    title: "🎓 Novo Quiz de Reciclagem!",
    body: `"${title}" já está liberado${extra}. Toque para responder!`,
    url: "/formacao/quizzes",
  };
}

export async function getAllQuizzesAdmin(req: Request, res: Response) {
  try {
    const quizzes = await prisma.quiz.findMany({
      include: {
        results: {
          orderBy: { createdAt: "desc" }
        }
      },
      orderBy: { createdAt: "desc" }
    });
    const configs = await getQuizConfigsMap();

    // Finaliza automaticamente tentativas abandonadas cujo tempo limite já expirou (sequencial para preservar o pool)
    const normalizedQuizzes = [];
    for (const quiz of quizzes) {
      const cfg = configs[quiz.id] || { availableUntil: null, pointsValue: 0 };
      const normalizedResults = [];
      for (const r of quiz.results) {
        const finalized = await finalizeIfExpiredInProgress(r, quiz.timeLimitMinutes);
        const meta =
          finalized.answers && typeof finalized.answers === "object"
            ? (finalized.answers as any).__meta
            : undefined;
        const pointsEarned = meta?.inProgress
          ? 0
          : computeQuizEarnedPoints(
              quiz.questions,
              finalized.totalScore,
              cfg.pointsValue,
              cfg.partialPoints
            );
        normalizedResults.push({
          ...finalized,
          pointsEarned,
        });
      }
      normalizedQuizzes.push({
        ...quiz,
        availableUntil: cfg.availableUntil,
        pointsValue: cfg.pointsValue,
        partialPoints: cfg.partialPoints,
        isExpired: isQuizExpired(cfg.availableUntil),
        results: normalizedResults,
      });
    }

    return success(res, normalizedQuizzes);
  } catch (err) {
    console.error("Error fetching quizzes for admin:", err);
    return error(res, "Erro ao buscar quizzes.");
  }
}

export async function createQuizAdmin(req: Request, res: Response) {
  try {
    const { title, description, timeLimitMinutes, status, questions, availableUntil, pointsValue } = req.body;

    if (!title || !questions || !Array.isArray(questions) || questions.length === 0) {
      return badRequest(res, "Título e perguntas são obrigatórios.");
    }

    const quiz = await prisma.quiz.create({
      data: {
        title,
        description: description || "",
        timeLimitMinutes: Number(timeLimitMinutes) || 10,
        status: status || "RASCUNHO",
        questions,
      }
    });

    const savedCfg = await setQuizConfig(quiz.id, { availableUntil, pointsValue });

    if (quiz.status === "PUBLICADO") {
      await sendPushToAllActiveServos(
        buildQuizPublishedPushPayload(quiz.title, savedCfg.pointsValue, savedCfg.availableUntil)
      );
    }

    return success(
      res,
      {
        ...quiz,
        availableUntil: savedCfg.availableUntil,
        pointsValue: savedCfg.pointsValue,
        isExpired: isQuizExpired(savedCfg.availableUntil),
      },
      201
    );
  } catch (err) {
    console.error("Error creating quiz:", err);
    return error(res, "Erro ao criar quiz.");
  }
}

export async function deleteQuizAdmin(req: Request, res: Response) {
  try {
    const id = req.params.id as string;

    await prisma.quiz.delete({
      where: { id }
    });
    await removeQuizConfig(id);

    return success(res, { message: "Quiz removido com sucesso." });
  } catch (err) {
    console.error("Error deleting quiz:", err);
    return error(res, "Erro ao excluir quiz.");
  }
}

export async function deleteQuizResultAdmin(req: Request, res: Response) {
  try {
    const id = req.params.id as string;

    await prisma.quizResult.delete({
      where: { id }
    });

    return success(res, { message: "Resultado removido com sucesso." });
  } catch (err) {
    console.error("Error deleting quiz result:", err);
    return error(res, "Erro ao excluir resultado.");
  }
}

export async function updateQuizAdmin(req: Request, res: Response) {
  try {
    const id = req.params.id as string;
    const { title, description, timeLimitMinutes, status, questions, availableUntil, pointsValue } = req.body;

    const previousQuiz = await prisma.quiz.findUnique({
      where: { id },
      select: { status: true },
    });

    // Check if there are any results for this quiz
    const resultsCount = await prisma.quizResult.count({
      where: { quizId: id }
    });

    const dataToUpdate: any = {
      title,
      description,
      status,
      timeLimitMinutes: Number(timeLimitMinutes),
    };

    // If there are no results, we can update questions
    if (resultsCount === 0 && questions) {
      dataToUpdate.questions = questions;
    }

    const quiz = await prisma.quiz.update({
      where: { id },
      data: dataToUpdate
    });

    const savedCfg =
      availableUntil !== undefined || pointsValue !== undefined
        ? await setQuizConfig(id, { availableUntil, pointsValue })
        : (await getQuizConfigsMap())[id] || { availableUntil: null, pointsValue: 0 };

    // Dispara push automático quando o quiz passa de Rascunho/Inativo para Publicado
    if (previousQuiz && previousQuiz.status !== "PUBLICADO" && quiz.status === "PUBLICADO") {
      await sendPushToAllActiveServos(
        buildQuizPublishedPushPayload(quiz.title, savedCfg.pointsValue, savedCfg.availableUntil)
      );
    }

    return success(res, {
      ...quiz,
      availableUntil: savedCfg.availableUntil,
      pointsValue: savedCfg.pointsValue,
      isExpired: isQuizExpired(savedCfg.availableUntil),
    });
  } catch (err) {
    console.error("Error updating quiz:", err);
    return error(res, "Erro ao atualizar quiz.");
  }
}

export async function duplicateQuizAdmin(req: Request, res: Response) {
  try {
    const id = req.params.id as string;

    const originalQuiz = await prisma.quiz.findUnique({
      where: { id }
    });

    if (!originalQuiz) {
      return badRequest(res, "Quiz não encontrado.");
    }

    const duplicatedQuiz = await prisma.quiz.create({
      data: {
        title: `${originalQuiz.title} (Cópia)`,
        description: originalQuiz.description,
        timeLimitMinutes: originalQuiz.timeLimitMinutes,
        status: "RASCUNHO",
        questions: originalQuiz.questions as any,
      }
    });

    const origCfg = (await getQuizConfigsMap())[id];
    const savedCfg = origCfg?.pointsValue
      ? await setQuizConfig(duplicatedQuiz.id, { pointsValue: origCfg.pointsValue, availableUntil: null })
      : { availableUntil: null, pointsValue: 0 };

    return success(
      res,
      {
        ...duplicatedQuiz,
        availableUntil: savedCfg.availableUntil,
        pointsValue: savedCfg.pointsValue,
        isExpired: false,
      },
      201
    );
  } catch (err) {
    console.error("Error duplicating quiz:", err);
    return error(res, "Erro ao duplicar quiz.");
  }
}
