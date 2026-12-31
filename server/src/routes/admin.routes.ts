import { Router } from "express";
import multer from "multer";
import { prisma } from "../config/database";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { success, unauthorized } from "../utils/response.utils";
import { parseScheduleImage, resolveScheduleMimeType } from "../services/ai.service";
import * as adminQuizController from "../controllers/admin.quiz.controller";

const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 }, // Máximo 15 MB (imagens/prints ou PDF)
    fileFilter: (_req, file, cb) => {
        if (resolveScheduleMimeType(file.mimetype, file.originalname)) {
            cb(null, true);
        } else {
            const err: any = new Error("Apenas arquivos de imagem (print/foto) ou PDF são permitidos.");
            err.status = 400;
            cb(err);
        }
    },
});

/**
 * POST /admin/upload-schedule — Processa imagem (print/foto) ou PDF da agenda com IA
 */
router.post("/upload-schedule", authMiddleware, (req, res, next) => {
    upload.single("schedule")(req, res, (err: any) => {
        if (err) {
            const message =
                err.code === "LIMIT_FILE_SIZE"
                    ? "Arquivo muito grande. O tamanho máximo permitido é 15 MB."
                    : err.message || "Arquivo inválido. Envie uma imagem (print/foto) ou PDF.";
            return res.status(400).json({ error: message });
        }
        return next();
    });
}, async (req, res) => {
    try {
        // Verificar se o usuário autenticado é ADMIN
        const requestingUser = await prisma.user.findUnique({
            where: { id: req.userId },
            select: { role: true },
        });

        if (!requestingUser || requestingUser.role !== "ADMIN") {
            return unauthorized(res, "Acesso restrito ao Admin");
        }

        if (!req.file) {
            return res.status(400).json({ error: "Nenhum arquivo (imagem ou PDF) enviado." });
        }

        const extractedMasses = await parseScheduleImage(
            req.file.buffer,
            req.file.mimetype,
            req.file.originalname
        );

        return success(res, extractedMasses);
    } catch (error: any) {
        console.error("Error processing schedule file:", error);
        return res.status(500).json({ error: error.message || "Internal server error" });
    }
});

/**
 * GET /admin/logs — Histórico de logins (últimos 100)
 * Acesso restrito a usuários com role ADMIN
 */
router.get("/logs", authMiddleware, async (req, res) => {
    try {
        // Verificar se o usuário autenticado é ADMIN
        const requestingUser = await prisma.user.findUnique({
            where: { id: req.userId },
            select: { role: true },
        });

        if (!requestingUser || requestingUser.role !== "ADMIN") {
            return unauthorized(res, "Acesso restrito ao Admin");
        }

        const logs = await prisma.loginLog.findMany({
            where: {
                user: {
                    role: {
                        notIn: ["ADMIN", "em_formacao", "INATIVO", "ENCERRADO"],
                    },
                    email: {
                        notIn: ["teste@servas.com", "formacao@serva.com", "formacao2026@servos.com"],
                    },
                },
            },
            orderBy: { timestamp: "desc" },
            take: 400,
            include: {
                user: {
                    select: { name: true },
                },
            },
        });

        // Remove acessos repetidos do mesmo servo dentro de 30 minutos (mantém o mais antigo de cada janela)
        const DEDUP_WINDOW_MS = 30 * 60 * 1000;
        const keptAsc: typeof logs = [];
        const lastKeptByUser = new Map<string, number>();
        for (const log of [...logs].reverse()) {
            const ts = log.timestamp.getTime();
            const last = lastKeptByUser.get(log.userId);
            if (last !== undefined && ts - last < DEDUP_WINDOW_MS) continue;
            lastKeptByUser.set(log.userId, ts);
            keptAsc.push(log);
        }
        const dedupedLogs = keptAsc.reverse().slice(0, 100);

        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return success(res, dedupedLogs);
    } catch (error) {
        console.error("Error fetching login logs:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

/**
 * Rotas de Gerenciamento de Quizzes
 */
router.get("/quizzes", authMiddleware, adminMiddleware, adminQuizController.getAllQuizzesAdmin);
router.post("/quizzes", authMiddleware, adminMiddleware, adminQuizController.createQuizAdmin);
router.put("/quizzes/:id", authMiddleware, adminMiddleware, adminQuizController.updateQuizAdmin);
router.post("/quizzes/:id/duplicate", authMiddleware, adminMiddleware, adminQuizController.duplicateQuizAdmin);
router.delete("/quizzes/:id", authMiddleware, adminMiddleware, adminQuizController.deleteQuizAdmin);
router.delete("/quiz-results/:id", authMiddleware, adminMiddleware, adminQuizController.deleteQuizResultAdmin);

export default router;
