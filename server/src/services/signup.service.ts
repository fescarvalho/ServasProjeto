import { prisma } from "../config/database";
import { SIGNUP_STATUS } from "../constants";
import { getActiveScaleSuspension, getSystemUserMeta, resolveUserGender } from "./user.service";
import {
    AUTO_RELEASE_START_WEEK_KEY,
    checkMassLimitExemption,
    computeReleaseInfoForMass,
    computeStaggeredReleaseInfoForMass,
    computeVeteranLimitUnlockDateForMass,
    getEffectiveVeteranLimitForMass,
    getScaleRulesConfig,
    isNewServoByInvestiture,
    toBrazilDateKey,
} from "./scaleRules.service";

/**
 * Promote the next person in line from RESERVE to CONFIRMED
 * Called when a CONFIRMED signup is removed
 */
export async function promoteNextInLine(massId: string): Promise<void> {
    const mass = await prisma.mass.findUnique({
        where: { id: massId },
        include: { signups: { orderBy: { createdAt: "asc" } } },
    });

    if (!mass) return;

    const nextInLine = mass.signups.find((s) => s.status === SIGNUP_STATUS.RESERVE);

    if (nextInLine) {
        await prisma.signup.update({
            where: { id: nextInLine.id },
            data: { status: SIGNUP_STATUS.CONFIRMED },
        });
    }
}

/**
 * Toggle signup (join or leave a mass)
 */
export async function toggleSignup(userId: string, massId: string, isAdmin: boolean = false) {
    const mass = await prisma.mass.findUnique({
        where: { id: massId },
        include: {
            signups: {
                orderBy: { createdAt: "asc" },
                include: {
                    user: {
                        select: { id: true, name: true },
                    },
                },
            },
        },
    });

    if (!mass) {
        throw new Error("Missa não encontrada");
    }

    const now = new Date();
    const [rules, userMeta] = await Promise.all([
        getScaleRulesConfig(),
        getSystemUserMeta(),
    ]);
    const manuallyClosedSet = new Set(rules.manuallyClosedMassIds || []);
    const userInvestitureDate = userMeta.investitureDates?.[userId] || null;
    const {
        userReleaseDate,
        latestReleaseDate,
        weekCycleKey: targetWeekCycleKey,
        isNewServo,
    } = computeStaggeredReleaseInfoForMass(mass.date, rules, userInvestitureDate, isAdmin);

    const isAutoReleaseEligible =
        mass.date >= now &&
        rules.autoReleaseEnabled &&
        targetWeekCycleKey >= AUTO_RELEASE_START_WEEK_KEY &&
        !manuallyClosedSet.has(mass.id);

    const isFullyAutoOpenedNow =
        !mass.open &&
        isAutoReleaseEligible &&
        now >= latestReleaseDate;

    if (isFullyAutoOpenedNow) {
        await prisma.mass.update({ where: { id: mass.id }, data: { open: true } }).catch(() => {});
    }

    const isEffectivelyOpenForUser =
        mass.open || (isAutoReleaseEligible && now >= userReleaseDate);

    // Check if mass is open for signups (bypass for ADMIN)
    if (!isEffectivelyOpenForUser && !isAdmin) {
        if (isAutoReleaseEligible && now < userReleaseDate) {
            const relDay = userReleaseDate.toLocaleDateString("pt-BR", {
                timeZone: "America/Sao_Paulo",
                day: "2-digit",
                month: "2-digit",
            });
            const relTime = userReleaseDate.toLocaleTimeString("pt-BR", {
                timeZone: "America/Sao_Paulo",
                hour: "2-digit",
                minute: "2-digit",
            });
            if (isNewServo) {
                throw new Error(
                    `Para a sua turma de investidura, as inscrições abrem automaticamente em ${relDay} às ${relTime}.`
                );
            }
            throw new Error(`Inscrições para esta semana abrem automaticamente em ${relDay} às ${relTime}.`);
        }
        throw new Error("Inscrições fechadas para esta missa.");
    }

    // Check deadline (bypass for ADMIN)
    if (mass.deadline && now > mass.deadline && !isAdmin) {
        throw new Error("Prazo de inscrição encerrado.");
    }

    const existingSignup = mass.signups.find((s) => s.userId === userId);

    // SCENARIO A: LEAVE (remove signup)
    if (existingSignup) {
        await prisma.signup.delete({
            where: { id: existingSignup.id },
        });

        // If leaving person was CONFIRMED, promote next in line
        if (existingSignup.status === SIGNUP_STATUS.CONFIRMED) {
            await promoteNextInLine(massId);
        }

        return { message: "Signup removed successfully" };
    }

    // SCENARIO B: JOIN (create signup)
    const confirmedCount = mass.signups.filter(
        (s) => s.status === SIGNUP_STATUS.CONFIRMED
    ).length;

    if (!isAdmin) {
        const [suspension, joiningUser] = await Promise.all([
            getActiveScaleSuspension(userId, mass.date, userMeta),
            prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } }),
        ]);

        if (suspension) {
            const untilBr = new Date(suspension.until + "T12:00:00").toLocaleDateString("pt-BR");
            throw new Error(
                `Você está suspenso(a) de pegar escalas até ${untilBr}${suspension.reason ? ` (${suspension.reason})` : ""}. Seu acesso ao aplicativo continua normal.`
            );
        }

        const hoursUntilMass = (mass.date.getTime() - now.getTime()) / (1000 * 60 * 60);
        const unlockWindowHours = rules.lastMinuteUnlockHours > 0 ? rules.lastMinuteUnlockHours : 24;
        const isJoiningMale = resolveUserGender(userId, joiningUser?.name, userMeta.genders) === "M";

        const confirmedMalesCount = mass.signups.filter(
            (s) =>
                s.status === SIGNUP_STATUS.CONFIRMED &&
                resolveUserGender(s.userId, s.user?.name, userMeta.genders) === "M"
        ).length;

        // Em Missas Solenes (3+ vagas), reserva automaticamente 1 vaga para Servo (M - Turiferário) até 24h antes
        if (
            mass.isSolemnity &&
            mass.maxServers >= 3 &&
            confirmedMalesCount === 0 &&
            !isJoiningMale &&
            hoursUntilMass > unlockWindowHours &&
            confirmedCount >= mass.maxServers - 1
        ) {
            throw new Error(
                `A última vaga desta Missa Solene está reservada para um Servo (Turiferário). Faltando ${unlockWindowHours}h para a missa, caso nenhum menino tenha preenchido, a vaga abre para todas!`
            );
        }

        // Exceção de limite para garantir o Turiferário: se a Solenidade ainda está com 0 meninos, meninos podem assumir mesmo no limite
        const isFirstMaleForSolemnity =
            Boolean(mass.isSolemnity) &&
            mass.maxServers >= 3 &&
            confirmedMalesCount === 0 &&
            isJoiningMale &&
            confirmedCount < mass.maxServers;

        // Cota máxima de veteranas por escala (2 nas missas de 3+ vagas; 1 nas comunidades de 2 vagas)
        // Libera automaticamente a partir das 00h de terça para quarta (ou faltando 24h para missas de terça)
        const veteranCapUnlockDate = computeVeteranLimitUnlockDateForMass(mass.date, rules);
        const isPastVeteranCapWindow =
            now >= veteranCapUnlockDate || hoursUntilMass <= unlockWindowHours;

        if (
            rules.staggeredReleaseEnabled &&
            rules.veteranLimitPerMassEnabled &&
            !isNewServo &&
            !isFirstMaleForSolemnity &&
            confirmedCount < mass.maxServers &&
            !isPastVeteranCapWindow
        ) {
            const veteranCap = getEffectiveVeteranLimitForMass(mass.maxServers, rules);
            const confirmedVeteransCount = mass.signups.filter(
                (s) =>
                    s.status === SIGNUP_STATUS.CONFIRMED &&
                    !isNewServoByInvestiture(userMeta.investitureDates?.[s.userId], rules)
            ).length;

            if (confirmedVeteransCount >= veteranCap) {
                const unlockTimeBr = veteranCapUnlockDate.toLocaleTimeString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                    hour: "2-digit",
                    minute: "2-digit",
                });
                const unlockDayBr = veteranCapUnlockDate.toLocaleDateString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                });
                throw new Error(
                    `Cota de veteranas atingida nesta escala (${confirmedVeteransCount}/${veteranCap}). As vagas restantes ficam reservadas para os novos servos até ${unlockDayBr} às ${unlockTimeBr} (virada de terça p/ quarta), quando abrem para todos!`
                );
            }
        }

        // Verifica limites mensais (6) e semanais (2), respeitando exceções litúrgicas, Turiferário de Solenidade e repescagem de 24h
        if (rules.limitsEnabled && !isFirstMaleForSolemnity) {
            const exemptInfo = checkMassLimitExemption(mass.date, rules);
            const isLastMinuteUnlock =
                rules.lastMinuteUnlockHours > 0 &&
                hoursUntilMass <= rules.lastMinuteUnlockHours &&
                confirmedCount < mass.maxServers;

            if (!exemptInfo.exempt && !isLastMinuteUnlock) {
                const targetYmd = toBrazilDateKey(mass.date);
                const targetYm = targetYmd.slice(0, 7); // "YYYY-MM"
                const [tYear, tMonth] = targetYm.split("-").map(Number);

                // Janela de busca com margem de 10 dias antes e depois do mês para cobrir ciclos semanais cruzando meses
                const rangeStart = new Date(Date.UTC(tYear, tMonth - 1, 1, 0, 0, 0) - 10 * 24 * 3600 * 1000);
                const rangeEnd = new Date(Date.UTC(tYear, tMonth, 1, 0, 0, 0) + 10 * 24 * 3600 * 1000);

                const mySignups = await prisma.signup.findMany({
                    where: {
                        userId,
                        status: SIGNUP_STATUS.CONFIRMED,
                        isSubstitution: false,
                        mass: {
                            date: { gte: rangeStart, lte: rangeEnd },
                        },
                    },
                    include: {
                        mass: {
                            select: { id: true, date: true, name: true },
                        },
                    },
                });

                let weeklyCount = 0;
                let monthlyCount = 0;

                for (const s of mySignups) {
                    if (!s.mass || s.mass.name?.includes("Ajuste de Pontos")) continue;
                    // Missas da Semana Santa e do Novenário (30/08 a 08/09) não consomem o limite regular
                    if (checkMassLimitExemption(s.mass.date, rules).exempt) continue;

                    const sYmd = toBrazilDateKey(s.mass.date);
                    if (sYmd.slice(0, 7) === targetYm) {
                        monthlyCount += 1;
                    }
                    const { weekCycleKey: sWeekKey } = computeReleaseInfoForMass(s.mass.date, rules);
                    if (sWeekKey === targetWeekCycleKey) {
                        weeklyCount += 1;
                    }
                }

                const unlockHint =
                    rules.lastMinuteUnlockHours > 0
                        ? ` Se ainda sobrar vaga faltando ${rules.lastMinuteUnlockHours}h para a missa, a inscrição será liberada automaticamente!`
                        : "";

                if (weeklyCount >= rules.weeklyLimit) {
                    throw new Error(
                        `Limite semanal atingido (${weeklyCount}/${rules.weeklyLimit} escalas nesta semana).${unlockHint}`
                    );
                }

                if (monthlyCount >= rules.monthlyLimit) {
                    throw new Error(
                        `Limite mensal atingido (${monthlyCount}/${rules.monthlyLimit} escalas neste mês).${unlockHint}`
                    );
                }
            }
        }
    }

    let newStatus: "CONFIRMADO" | "RESERVA" = SIGNUP_STATUS.CONFIRMED;
    let message = "Signup confirmed successfully!";

    if (confirmedCount >= mass.maxServers) {
        if (!isAdmin && !rules.reserveEnabled) {
            throw new Error("Todas as vagas desta missa já foram preenchidas.");
        }
        newStatus = SIGNUP_STATUS.RESERVE;
        message = "Slots full. You are on the reserve list.";
    }

    await prisma.signup.create({
        data: {
            userId,
            massId,
            status: newStatus,
        },
    });

    return { message, status: newStatus };
}

/**
 * Change role of a signup
 */
export async function changeRole(signupId: string, role: string) {
    return await prisma.signup.update({
        where: { id: signupId },
        data: { role },
    });
}

/**
 * Toggle presence status
 */
export async function togglePresence(signupId: string) {
    const existing = await prisma.signup.findUnique({ where: { id: signupId } });

    if (!existing) {
        throw new Error("Signup not found");
    }

    return await prisma.signup.update({
        where: { id: signupId },
        data: { present: !existing.present },
    });
}

const VALID_QR_TOKENS = new Set(["SACRISTIA_ST_2026", "1"]);

// Coordenadas do Santuário Diocesano Nossa Senhora da Natividade (Praça Ferreira Rabello, Centro, Natividade - RJ)
const SANTUARIO_LAT = -21.0422;
const SANTUARIO_LNG = -41.9732;
const MAX_DISTANCE_METERS = 300; // Raio de tolerância para GPS interno na sacristia

function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Raio da Terra em metros
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function isSantuarioMass(local?: string | null): boolean {
    if (!local || !local.trim()) return true; // Quando vazio, o padrão do sistema é o Santuário
    const norm = local
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    return norm.includes("SANTUARIO") || norm.includes("MATRIZ");
}

/**
 * Self check-in by the server on the day/time window of the mass via Sacristy QR Code + GPS
 */
export async function selfCheckIn(
    signupId: string,
    userId: string,
    isAdmin: boolean = false,
    qrToken?: string,
    lat?: number,
    lng?: number,
    scannedAt?: string
) {
    if (!isAdmin && (!qrToken || !VALID_QR_TOKENS.has(String(qrToken)))) {
        throw new Error("Check-in permitido apenas escaneando o QR Code oficial na sacristia.");
    }

    const existing = await prisma.signup.findUnique({
        where: { id: signupId },
        include: { mass: true },
    });

    if (!existing) {
        throw new Error("Inscrição não encontrada.");
    }

    if (existing.userId !== userId && !isAdmin) {
        throw new Error("Você só pode confirmar sua própria presença.");
    }

    if (existing.status === SIGNUP_STATUS.RESERVE) {
        throw new Error("Inscrições na fila de espera não podem fazer check-in.");
    }

    // 1. Verifica se a missa é exclusivamente no Santuário (bloqueia São Francisco, Santa Terezinha, Água Santa, etc.)
    if (!isSantuarioMass(existing.mass.local)) {
        throw new Error(
            `O check-in por QR Code é exclusivo para missas no Santuário (esta missa é em ${existing.mass.local}).`
        );
    }

    if (!isAdmin) {
        // 2. Valida localização GPS para impedir check-in feito de casa com foto do QR Code
        if (typeof lat !== "number" || typeof lng !== "number" || isNaN(lat) || isNaN(lng)) {
            throw new Error(
                "Para confirmar presença pelo QR Code, permita o acesso à localização (GPS) do celular para validar que você está no Santuário."
            );
        }

        const distance = getDistanceMeters(lat, lng, SANTUARIO_LAT, SANTUARIO_LNG);
        if (distance > MAX_DISTANCE_METERS) {
            throw new Error(
                "Check-in recusado: você precisa estar presencialmente na sacristia do Santuário para confirmar sua presença."
            );
        }

        // 3. Valida janela de horário da missa (suporta horário salvo offline pelo aparelho)
        const now = new Date();
        let checkTime = now;
        if (scannedAt) {
            const parsedScan = new Date(scannedAt);
            const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
            if (
                !isNaN(parsedScan.getTime()) &&
                parsedScan.getTime() <= now.getTime() + 5 * 60 * 1000 &&
                now.getTime() - parsedScan.getTime() <= sevenDaysMs
            ) {
                checkTime = parsedScan;
            }
        }

        const massTime = new Date(existing.mass.date);
        const diffMinutes = (checkTime.getTime() - massTime.getTime()) / (1000 * 60);

        // Permite check-in desde 2h antes do início da missa até 4h após o início
        if (diffMinutes < -120 || diffMinutes > 240) {
            throw new Error("O check-in só fica disponível a partir de 2 horas antes do início da missa.");
        }
    }

    return await prisma.signup.update({
        where: { id: signupId },
        data: { present: true },
    });
}

/**
 * Promote a signup from RESERVE to CONFIRMED
 */
export async function promoteSignup(signupId: string) {
    return await prisma.signup.update({
        where: { id: signupId },
        data: { status: SIGNUP_STATUS.CONFIRMED },
    });
}

/**
 * Remove a signup
 */
export async function removeSignup(signupId: string) {
    const signupToDelete = await prisma.signup.findUnique({
        where: { id: signupId },
    });

    if (!signupToDelete) {
        throw new Error("Signup not found");
    }

    await prisma.signup.delete({ where: { id: signupId } });

    // If removed signup was CONFIRMED, promote next in line
    if (signupToDelete.status === SIGNUP_STATUS.CONFIRMED) {
        await promoteNextInLine(signupToDelete.massId);
    }

    return { message: "Signup removed successfully" };
}

/**
 * Swap a signup (replace one user with another)
 */
export async function swapSignup(oldSignupId: string, newUserId: string) {
    const oldSignup = await prisma.signup.findUnique({
        where: { id: oldSignupId },
        include: { user: true },
    });

    if (!oldSignup) {
        throw new Error("Signup not found");
    }

    const outgoingName = oldSignup.user.name;

    await prisma.$transaction([
        prisma.signup.delete({ where: { id: oldSignupId } }),
        prisma.signup.create({
            data: {
                userId: newUserId,
                massId: oldSignup.massId,
                role: oldSignup.role,
                status: SIGNUP_STATUS.CONFIRMED,
                isSubstitution: true,
                substitutedName: outgoingName,
            },
        }),
    ]);

    return { message: "Swap completed successfully!" };
}
