import { apiClient } from "./client";

export interface RosaryOrderDetails {
    colors: string;
    centerpiece: string;
    crossModel: string;
    includeName: boolean;
    nameOnBeads?: string | null;
    beadsMaterial: string;
    metalFinish: string;
    notes?: string | null;
    submittedAt: string;
    updatedAt?: string;
}

export interface RosaryOrderInput {
    colors: string;
    centerpiece: string;
    crossModel: string;
    includeName: boolean;
    nameOnBeads?: string | null;
    beadsMaterial: string;
    metalFinish: string;
    notes?: string | null;
}

export function isRosaryPrize(prizeWon?: string | null): boolean {
    if (!prizeWon) return false;
    const normalized = String(prizeWon)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    return normalized.includes("terco");
}

export function formatRosaryOrderWhatsAppText(claim: PrizeClaimRecord, periodLabel?: string): string {
    const order = claim.rosaryOrder;
    if (!order) return "";
    const lines = [
        `📿 *Pedido de Terço Personalizado*`,
        `• *Servo(a):* ${claim.winnerName}${periodLabel ? ` (${periodLabel})` : ""}`,
        `• *Cores:* ${order.colors}`,
        `• *Entremeio (medalha central):* ${order.centerpiece}`,
        `• *Cruz:* ${order.crossModel}`,
        `• *Nome nas contas:* ${order.includeName && order.nameOnBeads ? `Sim — ${order.nameOnBeads}` : "Sem nome"}`,
        `• *Material das contas e fio:* ${order.beadsMaterial}`,
        `• *Acabamento dos metais:* ${order.metalFinish}`,
    ];
    if (order.notes?.trim()) {
        lines.push(`• *Observações:* ${order.notes.trim()}`);
    }
    return lines.join("\n");
}

export interface PrizeClaimRecord {
    ymKey: string;
    customLabel?: string | null;
    year: number;
    month: number;
    winnerId: string;
    winnerName: string;
    score: number;
    totalPresences: number;
    specialPresences: number;
    balloonIndex: number;
    prizeWon: string;
    allBalloons: string[];
    claimedAt: string;
    delivered: boolean;
    deliveredAt?: string | null;
    skippedPrevWinnerName?: string | null;
    rosaryOrder?: RosaryOrderDetails | null;
}

export interface ManualBalloonGrant {
    id: string;
    userId: string;
    userName: string;
    label: string;
    year: number;
    month: number;
    score: number;
    totalPresences: number;
    specialPresences: number;
    createdAt: string;
}

export interface MyPendingPrizeResponse {
    eligible: boolean;
    alreadyClaimed?: boolean;
    ymKey?: string;
    customLabel?: string;
    year?: number;
    month?: number;
    score?: number;
    totalPresences?: number;
    specialPresences?: number;
    claim?: PrizeClaimRecord;
}

export interface AdminPrizeOverview {
    prizes: string[];
    claims: PrizeClaimRecord[];
    pendingManualGrants?: ManualBalloonGrant[];
    testActive?: boolean;
    prizeStartYm?: string;
    notStartedYet?: boolean;
    lastClosedMonth: {
        ymKey: string;
        year: number;
        month: number;
        isInProgressPreview?: boolean;
        winner: {
            userId: string;
            name: string;
            score: number;
            totalPresences: number;
            specialPresences: number;
        } | null;
        skippedPrevWinner: {
            userId: string;
            name: string;
            score: number;
        } | null;
        claim: PrizeClaimRecord | null;
    };
}

export async function getMyPendingPrize(): Promise<MyPendingPrizeResponse> {
    const res = await apiClient.get<MyPendingPrizeResponse>(`/prizes/my-pending?_t=${Date.now()}`);
    return res.data;
}

export async function popWinnerBalloon(
    year: number,
    month: number,
    balloonIndex: number,
    ymKey?: string
): Promise<PrizeClaimRecord> {
    const res = await apiClient.post<PrizeClaimRecord>("/prizes/pop", {
        year,
        month,
        balloonIndex,
        ymKey,
    });
    return res.data;
}

export async function saveRosaryOrder(
    ymKey: string,
    order: RosaryOrderInput
): Promise<PrizeClaimRecord> {
    const res = await apiClient.put<PrizeClaimRecord>(
        `/prizes/claims/${encodeURIComponent(ymKey)}/rosary-order`,
        order
    );
    return res.data;
}

export async function getAdminPrizeOverview(): Promise<AdminPrizeOverview> {
    const res = await apiClient.get<AdminPrizeOverview>(`/prizes/admin?_t=${Date.now()}`);
    return res.data;
}

export async function updateBalloonPrizes(
    prizes: string[]
): Promise<{ prizes: string[] }> {
    const res = await apiClient.put<{ prizes: string[] }>("/prizes/admin/config", {
        prizes,
    });
    return res.data;
}

export async function setPrizeDelivered(
    ymKey: string,
    delivered: boolean
): Promise<PrizeClaimRecord> {
    const res = await apiClient.patch<PrizeClaimRecord>(
        `/prizes/admin/claims/${encodeURIComponent(ymKey)}/delivered`,
        { delivered }
    );
    return res.data;
}

export async function createManualBalloonGrant(data: {
    userId: string;
    year: number;
    month: number;
    customLabel?: string;
}): Promise<ManualBalloonGrant> {
    const res = await apiClient.post<ManualBalloonGrant>("/prizes/admin/grants", data);
    return res.data;
}

export async function deleteManualBalloonGrant(grantId: string): Promise<void> {
    await apiClient.delete(`/prizes/admin/grants/${encodeURIComponent(grantId)}`);
}

export async function sendDirectRosaryForm(data: {
    userId: string;
    year: number;
    month: number;
    customLabel?: string;
}): Promise<PrizeClaimRecord> {
    const res = await apiClient.post<PrizeClaimRecord>("/prizes/admin/rosary-form", data);
    return res.data;
}

export async function startOrResetTestBalloon(): Promise<void> {
    await apiClient.post("/prizes/admin/test/start");
}

export async function clearTestBalloon(): Promise<void> {
    await apiClient.delete("/prizes/admin/test");
}
