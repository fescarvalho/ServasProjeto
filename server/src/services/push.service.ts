import webpush from "web-push";
import { prisma } from "../config/database";

const publicVapidKey = process.env.VAPID_PUBLIC_KEY || "";
const privateVapidKey = process.env.VAPID_PRIVATE_KEY || "";

let vapidConfigured = false;
if (publicVapidKey && privateVapidKey) {
  try {
    webpush.setVapidDetails("mailto:contato@servas.com", publicVapidKey, privateVapidKey);
    vapidConfigured = true;
  } catch (err) {
    console.error("[PushService] Erro ao configurar VAPID:", err);
  }
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
}

const EXCLUDED_PUSH_EMAILS = [
  "teste@servas.com",
  "formacao@serva.com",
  "formacao2026@servos.com",
];

async function deliverToSubscriptions(
  subscriptions: { endpoint: string; keys_p256dh: string | null; keys_auth: string | null }[],
  payload: PushNotificationPayload
): Promise<number> {
  if (!vapidConfigured || subscriptions.length === 0) return 0;

  const serialized = JSON.stringify(payload);
  let sent = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      if (!sub.keys_p256dh || !sub.keys_auth) return;
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.keys_p256dh, auth: sub.keys_auth },
          },
          serialized,
          { timeout: 4500 }
        );
        sent += 1;
      } catch (err: any) {
        if (err?.statusCode === 410 || err?.statusCode === 404) {
          await prisma.pushSubscription.delete({ where: { endpoint: sub.endpoint } }).catch(() => {});
        }
      }
    })
  );

  return sent;
}

/**
 * Envia notificação Push para todos os servos ativos (ex.: novo Quiz publicado).
 */
export async function sendPushToAllActiveServos(payload: PushNotificationPayload): Promise<number> {
  if (!vapidConfigured) return 0;
  try {
    const subs = await prisma.pushSubscription.findMany({
      where: {
        user: {
          role: { notIn: ["INATIVO", "ENCERRADO", "ADMIN"] },
          email: { notIn: EXCLUDED_PUSH_EMAILS },
        },
      },
      select: {
        endpoint: true,
        keys_p256dh: true,
        keys_auth: true,
      },
    });
    return await deliverToSubscriptions(subs, payload);
  } catch (err) {
    console.error("[PushService] Erro ao enviar push geral:", err);
    return 0;
  }
}

/**
 * Envia notificações personalizadas por usuário (ex.: Escala Oficial publicada informando função e horário).
 */
export async function sendPersonalizedPushByUser(
  messages: { userId: string; payload: PushNotificationPayload }[]
): Promise<number> {
  if (!vapidConfigured || messages.length === 0) return 0;
  try {
    const userIds = Array.from(new Set(messages.map((m) => m.userId)));
    const subs = await prisma.pushSubscription.findMany({
      where: { userId: { in: userIds } },
      select: {
        userId: true,
        endpoint: true,
        keys_p256dh: true,
        keys_auth: true,
      },
    });

    if (subs.length === 0) return 0;

    const subsByUser: Record<string, typeof subs> = {};
    for (const s of subs) {
      if (!subsByUser[s.userId]) subsByUser[s.userId] = [];
      subsByUser[s.userId].push(s);
    }

    let totalSent = 0;
    await Promise.allSettled(
      messages.map(async (msg) => {
        const userSubs = subsByUser[msg.userId] || [];
        totalSent += await deliverToSubscriptions(userSubs, msg.payload);
      })
    );
    return totalSent;
  } catch (err) {
    console.error("[PushService] Erro ao enviar push personalizado:", err);
    return 0;
  }
}
