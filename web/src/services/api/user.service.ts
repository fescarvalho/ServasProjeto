import { apiClient } from "./client";

export interface UnavailabilityItem {
    date: string;
    endDate?: string;
    reason?: string;
}

export interface ScaleSuspension {
    from: string;
    until: string;
    reason?: string;
    createdAt?: string;
}

export interface ImageConsentRecord {
    authorized: boolean;
    guardianName: string;
    respondedAt: string;
    updatedAt?: string;
    version: string;
}

export interface ServaData {
    id: string;
    name: string;
    email: string;
    role: string;
    birthDate: string | null;
    investitureDate?: string | null;
    endedServiceAt?: string | null;
    reactivatedAt?: string | null;
    gender?: "M" | "F" | null;
    unavailabilities?: UnavailabilityItem[];
    suspension?: ScaleSuspension | null;
    imageConsent?: ImageConsentRecord | null;
    lastMassDate?: string | null;
    firstLoginDate?: string | null;
}

export interface UserMetadataResponse {
    genders: Record<string, "M" | "F">;
    unavailabilities: Record<string, UnavailabilityItem[]>;
    myUnavailabilities?: UnavailabilityItem[];
    suspensions?: Record<string, ScaleSuspension>;
    mySuspension?: ScaleSuspension | null;
    investitureDates?: Record<string, string>;
    myInvestitureDate?: string | null;
    imageConsents?: Record<string, ImageConsentRecord>;
    myImageConsent?: ImageConsentRecord | null;
    shortNames?: Record<string, string>;
    shortNamesByFull?: Record<string, string>;
}

/**
 * Busca metadados de todos os usuários (gênero + indisponibilidades)
 */
export async function getUserMetadata(): Promise<UserMetadataResponse> {
    const response = await apiClient.get<UserMetadataResponse>("/users/metadata", {
        params: { _t: Date.now() },
    });
    return response.data;
}

/**
 * Busca as indisponibilidades programadas do próprio usuário autenticado
 */
export async function getMyUnavailabilities(): Promise<UnavailabilityItem[]> {
    const response = await apiClient.get<UnavailabilityItem[]>("/users/unavailability", {
        params: { _t: Date.now() },
    });
    return response.data;
}

/**
 * Registra uma data ou período de indisponibilidade para o usuário autenticado
 */
export async function addUnavailability(
    date: string,
    reason?: string,
    endDate?: string
): Promise<UnavailabilityItem[]> {
    const response = await apiClient.post<UnavailabilityItem[]>("/users/unavailability", {
        date,
        endDate: endDate && endDate > date ? endDate : undefined,
        reason,
    });
    return response.data;
}

/**
 * Remove uma data ou período de indisponibilidade do usuário autenticado
 */
export async function removeUnavailability(key: string): Promise<UnavailabilityItem[]> {
    const response = await apiClient.delete<UnavailabilityItem[]>(`/users/unavailability/${encodeURIComponent(key)}`);
    return response.data;
}

/**
 * Registra o aceite (ou recusa) do termo de autorização de uso de imagem do usuário autenticado
 */
export async function saveMyImageConsent(data: {
    authorized: boolean;
    guardianName: string;
}): Promise<ImageConsentRecord> {
    const response = await apiClient.put<ImageConsentRecord>("/users/image-consent", data);
    return response.data;
}

/**
 * Reseta a autorização de uso de imagem de um membro (admin only), fazendo o termo reaparecer ao abrir o app
 */
export async function clearUserImageConsent(id: string): Promise<void> {
    await apiClient.delete(`/users/${id}/image-consent`);
}

/**
 * Busca lista completa de servos(as) (admin only)
 */
export async function getServasList(): Promise<ServaData[]> {
    const response = await apiClient.get<ServaData[]>("/users/list-full");
    return response.data;
}

/**
 * Cria um(a) novo(a) servo(a)
 */
export async function createServa(data: {
    name: string;
    email: string;
    password: string;
    birthDate?: string;
    investitureDate?: string | null;
    role?: string;
    gender?: "M" | "F" | "";
}): Promise<ServaData> {
    const response = await apiClient.post<ServaData>("/users", data);
    return response.data;
}

/**
 * Atualiza dados de um(a) servo(a) existente
 */
export async function updateServa(
    id: string,
    data: {
        name?: string;
        email?: string;
        birthDate?: string;
        investitureDate?: string | null;
        role?: string;
        gender?: "M" | "F" | "";
    }
): Promise<ServaData> {
    const response = await apiClient.put<ServaData>(`/users/${id}`, data);
    return response.data;
}

/**
 * Remove um(a) servo(a) e todos os dados relacionados
 */
export async function deleteServa(id: string): Promise<void> {
    await apiClient.delete(`/users/${id}`);
}

/**
 * Define suspensão temporária de escalas (o membro mantém acesso ao app, mas não pode pegar escalas)
 */
export async function setUserSuspension(
    id: string,
    data: { from: string; until: string; reason?: string }
): Promise<ScaleSuspension> {
    const response = await apiClient.put<ScaleSuspension>(`/users/${id}/suspension`, data);
    return response.data;
}

/**
 * Remove a suspensão temporária de escalas de um membro
 */
export async function removeUserSuspension(id: string): Promise<void> {
    await apiClient.delete(`/users/${id}/suspension`);
}
