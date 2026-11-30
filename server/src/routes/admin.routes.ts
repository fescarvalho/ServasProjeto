import { Router } from "express";
import multer from "multer";
import { prisma } from "../config/database";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { success, unauthorized } from "../utils/response.utils";
import { parseScheduleImage } from "../services/ai.service";
import * as adminQuizController from "../controllers/admin.quiz.controller";

const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // Máximo 5 MB
    fileFilter: (_req, file, cb) => {
        if (file.mimetype && file.mimetype.startsWith("image/")) {
            cb(null, true);
        } else {
            cb(new Error("Apenas arquivos de imagem são permitidos."));
        }
    },
});

/**
 * POST /admin/upload-schedule — Processa imagem da agenda com IA
 */
router.post("/upload-schedule", authMiddleware, upload.single("schedule"), async (req, res) => {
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
            return res.status(400).json({ error: "Nenhuma imagem enviada." });
        }

        const extractedMasses = await parseScheduleImage(req.file.buffer, req.file.mimetype);

        return success(res, extractedMasses);
    } catch (error: any) {
        console.error("Error processing schedule image:", error);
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
                        notIn: ["ADMIN", "em_formacao", "INATIVO"],
                    },
                    email: {
                        notIn: ["teste@servas.com", "formacao@serva.com", "formacao2026@servos.com"],
                    },
                },
            },
            orderBy: { timestamp: "desc" },
            take: 100,
            include: {
                user: {
                    select: { name: true },
                },
            },
        });

        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return success(res, logs);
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
