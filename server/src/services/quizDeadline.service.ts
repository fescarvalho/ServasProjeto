import { prisma } from "../config/database";

const QUIZ_CONFIG_PREFIX = "__SYS_QUIZ_DEADLINES__:";
const CACHE_TTL_MS = 60 * 1000;

export interface QuizMetaConfig {
  availableUntil: string | null;
  pointsValue: number;
  partialPoints?: Record<string, number>;
}

export interface MonthlyQuizBonusItem {
  quizId: string;
  title: string;
  points: number;
  completedAt: string;
}

export interface MonthlyQuizPointsEntry {
  userId: string;
  userName: string;
  totalPoints: number;
  items: MonthlyQuizBonusItem[];
}

let cachedConfigs: Record<string, QuizMetaConfig> | null = null;
let cachedExpiresAt = 0;
let inFlightConfigsPromise: Promise<Record<string, QuizMetaConfig>> | null = null;

export function invalidateQuizDeadlinesCache(): void {
  cachedConfigs = null;
  cachedExpiresAt = 0;
}

export function isQuizExpired(availableUntil?: string | null): boolean {
  if (!availableUntil) return false;
  const ts = new Date(availableUntil).getTime();
  if (isNaN(ts)) return false;
  return Date.now() > ts;
}

export function sanitizePointsValue(val: any): number {
  const num = Number(val);
  if (isNaN(num) || num <= 0) return 0;
  return Math.min(50, Math.floor(num));
}

export function sanitizePartialPoints(raw: any): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const cleaned: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const scoreKey = String(Math.floor(Number(k)));
    const pts = sanitizePointsValue(v);
    if (!isNaN(Number(k)) && Number(k) >= 0 && pts > 0) {
      cleaned[scoreKey] = pts;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function computeQuizEarnedPoints(
  questions: any,
  totalScore: number,
  pointsValue: number,
  partialPoints?: Record<string, number>
): number {
  const pts = sanitizePointsValue(pointsValue);
  if (!Array.isArray(questions)) return 0;
  const mcCount = questions.filter((q) => q && q.type !== "OPEN_ENDED").length;
  if (mcCount <= 0) return 0;
  if (totalScore >= mcCount) {
    return pts;
  }
  if (partialPoints && typeof partialPoints === "object") {
    const partial = sanitizePointsValue(partialPoints[String(totalScore)]);
    if (partial > 0) return partial;
  }
  return 0;
}

function normalizeStoredEntry(raw: any): QuizMetaConfig | null {
  if (typeof raw === "string") {
    const valid = !isNaN(new Date(raw).getTime()) ? raw : null;
    return valid ? { availableUntil: valid, pointsValue: 0 } : null;
  }
  if (raw && typeof raw === "object") {
    const validDeadline =
      typeof raw.availableUntil === "string" && !isNaN(new Date(raw.availableUntil).getTime())
        ? raw.availableUntil
        : null;
    const pts = sanitizePointsValue(raw.pointsValue);
    const partial = sanitizePartialPoints(raw.partialPoints);
    if (!validDeadline && pts <= 0 && !partial) return null;
    return partial
      ? { availableUntil: validDeadline, pointsValue: pts, partialPoints: partial }
      : { availableUntil: validDeadline, pointsValue: pts };
  }
  return null;
}

export async function getQuizConfigsMap(): Promise<Record<string, QuizMetaConfig>> {
  const now = Date.now();
  if (cachedConfigs && now < cachedExpiresAt) {
    return cachedConfigs;
  }

  if (inFlightConfigsPromise) {
    return inFlightConfigsPromise;
  }

  inFlightConfigsPromise = (async () => {
    try {
      const record = await prisma.notice.findFirst({
        where: {
          active: false,
          text: { startsWith: QUIZ_CONFIG_PREFIX },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!record) {
        cachedConfigs = {};
        cachedExpiresAt = Date.now() + CACHE_TTL_MS;
        return {};
      }

      const parsed = JSON.parse(record.text.slice(QUIZ_CONFIG_PREFIX.length));
      const map: Record<string, QuizMetaConfig> = {};
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof k !== "string") continue;
          const norm = normalizeStoredEntry(v);
          if (norm) map[k] = norm;
        }
      }

      cachedConfigs = map;
      cachedExpiresAt = Date.now() + CACHE_TTL_MS;
      return map;
    } catch (err) {
      console.error("[QuizConfig] Erro ao carregar configurações dos quizzes:", err);
      return cachedConfigs || {};
    } finally {
      inFlightConfigsPromise = null;
    }
  })();

  return inFlightConfigsPromise;
}

export async function getQuizDeadlinesMap(): Promise<Record<string, string>> {
  const configs = await getQuizConfigsMap();
  const deadlines: Record<string, string> = {};
  for (const [id, cfg] of Object.entries(configs)) {
    if (cfg.availableUntil) deadlines[id] = cfg.availableUntil;
  }
  return deadlines;
}

async function persistConfigsMap(map: Record<string, QuizMetaConfig>): Promise<void> {
  const payload = `${QUIZ_CONFIG_PREFIX}${JSON.stringify(map)}`;
  const existing = await prisma.notice.findFirst({
    where: {
      active: false,
      text: { startsWith: QUIZ_CONFIG_PREFIX },
    },
    orderBy: { createdAt: "desc" },
  });

  if (existing) {
    await prisma.notice.update({
      where: { id: existing.id },
      data: { text: payload, active: false },
    });
  } else {
    await prisma.notice.create({
      data: { text: payload, active: false },
    });
  }

  cachedConfigs = { ...map };
  cachedExpiresAt = Date.now() + CACHE_TTL_MS;
}

export async function setQuizConfig(
  quizId: string,
  partial: {
    availableUntil?: string | null;
    pointsValue?: number | null;
    partialPoints?: Record<string, number> | null;
  }
): Promise<QuizMetaConfig> {
  const map = { ...(await getQuizConfigsMap()) };
  const current = map[quizId] || { availableUntil: null, pointsValue: 0 };

  let nextDeadline = current.availableUntil;
  if (partial.availableUntil !== undefined) {
    if (!partial.availableUntil || typeof partial.availableUntil !== "string" || !partial.availableUntil.trim()) {
      nextDeadline = null;
    } else {
      const parsed = new Date(partial.availableUntil);
      nextDeadline = isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
  }

  let nextPoints = current.pointsValue;
  if (partial.pointsValue !== undefined) {
    nextPoints = sanitizePointsValue(partial.pointsValue);
  }

  let nextPartialPoints = current.partialPoints;
  if (partial.partialPoints !== undefined) {
    nextPartialPoints = sanitizePartialPoints(partial.partialPoints);
  }

  const nextCfg: QuizMetaConfig = nextPartialPoints
    ? { availableUntil: nextDeadline, pointsValue: nextPoints, partialPoints: nextPartialPoints }
    : { availableUntil: nextDeadline, pointsValue: nextPoints };

  if (!nextCfg.availableUntil && nextCfg.pointsValue <= 0 && !nextCfg.partialPoints) {
    delete map[quizId];
  } else {
    map[quizId] = nextCfg;
  }

  await persistConfigsMap(map);
  return nextCfg;
}

export async function setQuizDeadline(
  quizId: string,
  availableUntil?: string | null
): Promise<string | null> {
  const saved = await setQuizConfig(quizId, { availableUntil });
  return saved.availableUntil;
}

export async function removeQuizConfig(quizId: string): Promise<void> {
  const map = { ...(await getQuizConfigsMap()) };
  if (quizId in map) {
    delete map[quizId];
    await persistConfigsMap(map);
  }
}

export const removeQuizDeadline = removeQuizConfig;

/**
 * Calcula os pontos de quizzes acertados por cada servo.
 * - Se year e monthZeroBased forem informados: filtra pelo mês específico.
 * - Se apenas year for informado: soma o acumulado anual inteiro daquele ano.
 * - Se nenhum for informado: soma todo o histórico acumulado.
 * Ignora tentativas ainda em andamento, admins, inativos e contas de teste/formação.
 */
export async function getQuizPointsByUser(opts: {
  year?: number;
  monthZeroBased?: number;
}): Promise<Record<string, MonthlyQuizPointsEntry>> {
  const configs = await getQuizConfigsMap();
  const scoringQuizIds = Object.entries(configs)
    .filter(([, cfg]) => cfg.pointsValue > 0 || (cfg.partialPoints && Object.keys(cfg.partialPoints).length > 0))
    .map(([id]) => id);

  if (scoringQuizIds.length === 0) {
    return {};
  }

  const whereClause: any = {
    quizId: { in: scoringQuizIds },
  };

  if (opts.year !== undefined) {
    if (opts.monthZeroBased !== undefined) {
      const monthStart = new Date(Date.UTC(opts.year, opts.monthZeroBased, 1, 0, 0, 0) - 48 * 3600 * 1000);
      const monthEnd = new Date(Date.UTC(opts.year, opts.monthZeroBased + 1, 1, 0, 0, 0) + 48 * 3600 * 1000);
      whereClause.createdAt = { gte: monthStart, lte: monthEnd };
    } else {
      const yearStart = new Date(Date.UTC(opts.year, 0, 1, 0, 0, 0) - 48 * 3600 * 1000);
      const yearEnd = new Date(Date.UTC(opts.year + 1, 0, 1, 0, 0, 0) + 48 * 3600 * 1000);
      whereClause.createdAt = { gte: yearStart, lte: yearEnd };
    }
  }

  const results = await prisma.quizResult.findMany({
    where: whereClause,
    include: {
      quiz: {
        select: { id: true, title: true, questions: true },
      },
      user: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const excludedEmails = new Set([
    "teste@servas.com",
    "formacao@serva.com",
    "formacao2026@servos.com",
  ]);

  const byUser: Record<string, MonthlyQuizPointsEntry> = {};

  for (const r of results) {
    const u = r.user;
    if (!u || u.role === "ADMIN" || u.role === "INATIVO" || u.role === "ENCERRADO" || u.role === "em_formacao") continue;
    if (excludedEmails.has(u.email)) continue;

    const meta = r.answers && typeof r.answers === "object" ? (r.answers as any).__meta : undefined;
    if (meta?.inProgress) continue;

    const completedDate = meta?.finishedAt ? new Date(meta.finishedAt) : r.createdAt;
    const brDate = new Date(completedDate.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));

    if (opts.year !== undefined && brDate.getFullYear() !== opts.year) {
      continue;
    }
    if (opts.monthZeroBased !== undefined && brDate.getMonth() !== opts.monthZeroBased) {
      continue;
    }

    const cfg = configs[r.quizId];
    const pts = computeQuizEarnedPoints(
      r.quiz.questions,
      r.totalScore,
      cfg?.pointsValue || 0,
      cfg?.partialPoints
    );
    if (pts <= 0) continue;

    if (!byUser[u.id]) {
      byUser[u.id] = {
        userId: u.id,
        userName: u.name,
        totalPoints: 0,
        items: [],
      };
    }

    if (byUser[u.id].items.some((it) => it.quizId === r.quizId)) continue;

    byUser[u.id].totalPoints += pts;
    byUser[u.id].items.push({
      quizId: r.quizId,
      title: r.quiz.title,
      points: pts,
      completedAt: completedDate.toISOString(),
    });
  }

  return byUser;
}

export async function getMonthlyQuizPointsByUser(
  year: number,
  monthZeroBased: number
): Promise<Record<string, MonthlyQuizPointsEntry>> {
  return getQuizPointsByUser({ year, monthZeroBased });
}
