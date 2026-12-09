import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { prisma } from "../config/database";
import { env } from "../config/env";
import { checkAndAutoInactivateUser } from "./user.service";

const BCRYPT_HASH_REGEX = /^\$2[aby]\$\d{2}\$/;
const ACCESS_LOG_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutos entre registros da mesma sessão
const IGNORED_LOG_EMAILS = new Set([
    "teste@servas.com",
    "formacao@serva.com",
    "formacao2026@servos.com",
]);
const lastAccessLoggedByUser = new Map<string, number>();
const inFlightAccessByUser = new Map<string, Promise<boolean>>();

/**
 * Registra o acesso de um(a) servo(a) ativo(a), inclusive quando abre o app já logado(a) (PWA/sessão salva),
 * evitando duplicatas dentro de uma janela de 30 minutos e validando inatividade de 30 dias.
 * Retorna true caso o usuário tenha acabado de ser inativado automaticamente por 1 mês sem escalas.
 */
export async function recordUserAccess(
    userId: string,
    role?: string | null,
    email?: string | null,
    name?: string | null
): Promise<boolean> {
    if (!userId) return false;
    if (!role || role === "ADMIN" || role === "em_formacao" || role === "INATIVO" || role === "ENCERRADO") {
        return false;
    }
    const cleanEmail = (email || "").trim().toLowerCase();
    if (cleanEmail && IGNORED_LOG_EMAILS.has(cleanEmail)) {
        return false;
    }

    const now = Date.now();
    const cachedLast = lastAccessLoggedByUser.get(userId);
    if (cachedLast && now - cachedLast < ACCESS_LOG_COOLDOWN_MS) {
        return false;
    }

    // Várias requisições simultâneas ao abrir o app reaproveitam a mesma verificação (evita logs repetidos)
    const inFlight = inFlightAccessByUser.get(userId);
    if (inFlight) {
        return inFlight;
    }

    const task = (async (): Promise<boolean> => {
        try {
            const wasInactivated = await checkAndAutoInactivateUser(userId, role, email, undefined, name);
            if (wasInactivated) {
                return true;
            }

            // Trava por usuário no PostgreSQL: serializa entre instâncias serverless e impede duplicatas
            const createdAt = await prisma.$transaction(async (tx) => {
                await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"loginlog:" + userId}))`;

                const latest = await tx.loginLog.findFirst({
                    where: { userId },
                    orderBy: { timestamp: "desc" },
                    select: { timestamp: true },
                });

                if (latest && Date.now() - latest.timestamp.getTime() < ACCESS_LOG_COOLDOWN_MS) {
                    return latest.timestamp.getTime();
                }

                const created = await tx.loginLog.create({ data: { userId } });
                return created.timestamp.getTime();
            });

            lastAccessLoggedByUser.set(userId, createdAt);
        } catch (logError: any) {
            console.error("[LoginLog] Falha ao registrar acesso:", logError?.message);
            // Evita nova tentativa imediata em rajada caso o banco esteja oscilando
            lastAccessLoggedByUser.set(userId, Date.now() - ACCESS_LOG_COOLDOWN_MS + 60 * 1000);
        }
        return false;
    })();

    inFlightAccessByUser.set(userId, task);
    try {
        return await task;
    } finally {
        inFlightAccessByUser.delete(userId);
    }
}

interface LoginData {
    email: string;
    password: string;
}

interface UserResponse {
    id: string;
    name: string;
    email: string;
    role: string;
    token: string;
}

/**
 * Authenticate user and generate JWT token
 */
export async function login(data: LoginData): Promise<UserResponse | null> {
    const { email, password } = data;

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
        return null;
    }

    const isHashed = BCRYPT_HASH_REGEX.test(user.password);
    if (isHashed) {
        const passwordMatches = await bcrypt.compare(password, user.password);
        if (!passwordMatches) {
            return null;
        }
    } else {
        // Migração transparente de contas antigas em texto puro para bcrypt
        if (user.password !== password) {
            return null;
        }
        try {
            const hashedPassword = await bcrypt.hash(password, 10);
            await prisma.user.update({
                where: { id: user.id },
                data: { password: hashedPassword },
            });
        } catch (migrateErr: any) {
            console.error("[Auth] Falha ao migrar senha para bcrypt:", migrateErr?.message);
        }
    }

    if (user.role === "ENCERRADO") {
        throw new Error("USER_ENCERRADO");
    }

    if (user.role === "INATIVO") {
        throw new Error("USER_INATIVO");
    }

    // Verifica se passou de 3 meses (90 dias) sem nenhuma escala e inativa automaticamente
    const wasAutoInactivated = await checkAndAutoInactivateUser(user.id, user.role, user.email, undefined, user.name);
    if (wasAutoInactivated) {
        throw new Error("USER_INATIVO_3_MESES");
    }

    // Registrar log de acesso apenas para Servas/Servos ativos (com janela de 30 min contra duplicatas)
    await recordUserAccess(user.id, user.role, user.email);

    const token = generateToken(user.id);

    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        token,
    };
}

/**
 * Generate JWT token for user
 */
export function generateToken(userId: string): string {
    return jwt.sign({ id: userId }, env.JWT_SECRET, {
        expiresIn: "180d",
    });
}
