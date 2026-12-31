import { apiClient } from "./client";
import { Mass, MassPhotoData } from "../../types/types";

export interface CreateMassData {
    date: string;
    time?: string;
    name?: string;
    local?: string;
    maxServers: number;
    deadline?: string | null;
    points?: number | null; // <-- Adicionado
}

export interface UpdateMassData extends Partial<CreateMassData> { }

export interface ScaleRulesConfig {
    autoReleaseEnabled: boolean;
    releaseDayOfWeek: number;
    releaseTime: string;
    staggeredReleaseEnabled?: boolean;
    veteranCutoffDate?: string;
    newServoReleaseDayOfWeek?: number;
    newServoReleaseTime?: string;
    veteranLimitPerMassEnabled?: boolean;
    maxVeteransPerMass?: number;
    maxVeteransPerTwoServerMass?: number;
    veteranLimitUnlockDayOfWeek?: number;
    veteranLimitUnlockTime?: string;
    reserveEnabled: boolean;
    limitsEnabled: boolean;
    monthlyLimit: number;
    weeklyLimit: number;
    lastMinuteUnlockHours: number;
    exemptHolyWeek: boolean;
    exemptNovenario: boolean;
    manuallyClosedMassIds?: string[];
}

export async function getScaleRules(): Promise<ScaleRulesConfig> {
    const response = await apiClient.get<ScaleRulesConfig>(`/masses/scale-rules?t=${Date.now()}`);
    return response.data;
}

export async function updateScaleRules(rules: Partial<ScaleRulesConfig>): Promise<ScaleRulesConfig> {
    const response = await apiClient.put<ScaleRulesConfig>("/masses/scale-rules", rules);
    return response.data;
}

/**
 * Busca todas as missas
 */
export async function getMasses(): Promise<Mass[]> {
    const timestamp = new Date().getTime();
    const response = await apiClient.get<Mass[]>(`/masses?t=${timestamp}`);

    // Ordena por data
    return response.data.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
}

/**
 * Cria uma nova missa
 */
export async function createMass(data: CreateMassData): Promise<Mass> {
    const response = await apiClient.post<Mass>("/masses", data);
    return response.data;
}

/**
 * Atualiza uma missa existente
 */
export async function updateMass(id: string, data: UpdateMassData): Promise<Mass> {
    const response = await apiClient.put<Mass>(`/masses/${id}`, data);
    return response.data;
}

/**
 * Deleta uma missa
 */
export async function deleteMass(id: string): Promise<void> {
    await apiClient.delete(`/masses/${id}`);
}

/**
 * Alterna o status de publicação de uma missa
 */
export async function togglePublish(id: string, published: boolean): Promise<Mass> {
    const response = await apiClient.patch<Mass>(`/masses/${id}`, { published });
    return response.data;
}

/**
 * Alterna o status de abertura de inscrições
 */
export async function toggleOpen(id: string, open: boolean): Promise<Mass> {
    const response = await apiClient.patch<Mass>(`/masses/${id}/toggle-open`, { open });
    return response.data;
}

/**
 * Patch mass (update genérico, ex: signups em aninhamento)
 */
export async function patchMass(id: string, data: any): Promise<Mass> {
    const response = await apiClient.patch<Mass>(`/masses/${id}`, data);
    return response.data;
}

/**
 * Envia imagem (print/foto) ou PDF da agenda para ser processado pela IA
 */
export async function uploadScheduleImage(file: File): Promise<any[]> {
    const formData = new FormData();
    formData.append("schedule", file);

    const response = await apiClient.post<any[]>("/admin/upload-schedule", formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });

    return response.data;
}

/**
 * Calcula o timestamp (ms) em que a cota de veteranas por escala deixa de valer na semana da missa
 * (padrão: Quarta-feira às 00:00 -03:00 — virada de terça para quarta).
 */
export function computeVeteranCapUnlockMs(
    mass: Pick<Mass, "date" | "weekCycleKey">,
    rules: ScaleRulesConfig
): number {
    const relDow =
        typeof rules.releaseDayOfWeek === "number" && rules.releaseDayOfWeek >= 0 && rules.releaseDayOfWeek <= 6
            ? rules.releaseDayOfWeek
            : 1;
    let weekKey = mass.weekCycleKey && /^\d{4}-\d{2}-\d{2}$/.test(mass.weekCycleKey) ? mass.weekCycleKey : "";

    if (!weekKey) {
        const ymd = new Date(mass.date).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
        const [y, m, d] = ymd.split("-").map(Number);
        const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        const dow = utcNoon.getUTCDay();
        const daysBack = ((dow - relDow + 7) % 7) || 7;
        const relUtc = new Date(Date.UTC(y, m - 1, d - daysBack, 12, 0, 0));
        weekKey = `${relUtc.getUTCFullYear()}-${String(relUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(relUtc.getUTCDate()).padStart(2, "0")}`;
    }

    const [cY, cM, cD] = weekKey.split("-").map(Number);
    const unlockDow =
        typeof rules.veteranLimitUnlockDayOfWeek === "number" &&
        rules.veteranLimitUnlockDayOfWeek >= 0 &&
        rules.veteranLimitUnlockDayOfWeek <= 6
            ? rules.veteranLimitUnlockDayOfWeek
            : 3; // Quarta-feira (00:00 = virada de terça para quarta)
    const dayOffset = ((unlockDow - relDow) % 7 + 7) % 7;
    const unlockUtcNoon = new Date(Date.UTC(cY, cM - 1, cD + dayOffset, 12, 0, 0));
    const unlockYmd = `${unlockUtcNoon.getUTCFullYear()}-${String(unlockUtcNoon.getUTCMonth() + 1).padStart(2, "0")}-${String(unlockUtcNoon.getUTCDate()).padStart(2, "0")}`;
    const unlockTime =
        rules.veteranLimitUnlockTime && /^\d{2}:\d{2}$/.test(rules.veteranLimitUnlockTime)
            ? rules.veteranLimitUnlockTime
            : "00:00";

    return new Date(`${unlockYmd}T${unlockTime}:00-03:00`).getTime();
}

function sniffImageBytes(bytes: Uint8Array, fileName = "", rawType = ""): { mime: string; isHeic: boolean } {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return { mime: "image/jpeg", isHeic: false };
    }
    if (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
    ) {
        return { mime: "image/png", isHeic: false };
    }
    if (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
    ) {
        return { mime: "image/webp", isHeic: false };
    }
    if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
        return { mime: "image/gif", isHeic: false };
    }
    if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
        return { mime: "image/bmp", isHeic: false };
    }

    // ISO-BMFF container ("ftyp" at offset 4..8): HEIC / HEIF / AVIF (iPhone & Samsung)
    if (
        bytes.length >= 12 &&
        bytes[4] === 0x66 &&
        bytes[5] === 0x74 &&
        bytes[6] === 0x79 &&
        bytes[7] === 0x70
    ) {
        const headerAscii = Array.from(bytes.slice(8, Math.min(bytes.length, 36)))
            .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : " "))
            .join("")
            .toLowerCase();

        if (headerAscii.includes("avif") || headerAscii.includes("avis")) {
            return { mime: "image/avif", isHeic: false };
        }
        if (
            headerAscii.includes("heic") ||
            headerAscii.includes("heix") ||
            headerAscii.includes("hevc") ||
            headerAscii.includes("hevx") ||
            headerAscii.includes("heim") ||
            headerAscii.includes("heis") ||
            headerAscii.includes("mif1") ||
            headerAscii.includes("msf1")
        ) {
            return { mime: "image/heic", isHeic: true };
        }
    }

    const lowerName = fileName.toLowerCase();
    const lowerType = rawType.toLowerCase();
    if (
        lowerType.includes("heic") ||
        lowerType.includes("heif") ||
        lowerName.endsWith(".heic") ||
        lowerName.endsWith(".heif")
    ) {
        return { mime: "image/heic", isHeic: true };
    }

    const cleanMime = lowerType.startsWith("image/") ? lowerType : "image/jpeg";
    return { mime: cleanMime, isHeic: false };
}

function drawSourceToJpegDataUrl(
    source: CanvasImageSource,
    srcWidth: number,
    srcHeight: number,
    maxDimension: number,
    quality: number
): string {
    if (!srcWidth || !srcHeight) {
        throw new Error("Dimensões de imagem inválidas.");
    }

    const renderPass = (targetMax: number, targetQual: number): string => {
        let width = srcWidth;
        let height = srcHeight;
        if (width > targetMax || height > targetMax) {
            if (width >= height) {
                height = Math.max(1, Math.round((height * targetMax) / width));
                width = targetMax;
            } else {
                width = Math.max(1, Math.round((width * targetMax) / height));
                height = targetMax;
            }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            throw new Error("Falha ao processar imagem no navegador.");
        }

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(source, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", targetQual);
        canvas.width = 0;
        canvas.height = 0;
        return dataUrl;
    };

    let result = renderPass(maxDimension, quality);
    // Garante folga segura abaixo do limite de 3.5 MB do servidor mesmo em fotos muito detalhadas
    if (result.length > 3_100_000) {
        result = renderPass(Math.min(maxDimension, 780), Math.min(quality, 0.6));
    }
    return result;
}

async function decodeBlobToJpegDataUrl(blob: Blob, maxDimension: number, quality: number): Promise<string> {
    // 1ª tentativa: createImageBitmap (baixo uso de RAM em fotos de 12MP–50MP e respeita rotação EXIF automaticamente)
    if (typeof createImageBitmap === "function") {
        try {
            const bitmap = await createImageBitmap(blob);
            try {
                return drawSourceToJpegDataUrl(bitmap, bitmap.width, bitmap.height, maxDimension, quality);
            } finally {
                bitmap.close?.();
            }
        } catch {
            // Continua para fallback via ObjectURL + HTMLImageElement
        }
    }

    // 2ª tentativa: ObjectURL + HTMLImageElement (evita estourar memória com strings base64 gigantes)
    return await new Promise<string>((resolve, reject) => {
        const objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        const cleanup = () => {
            try {
                URL.revokeObjectURL(objectUrl);
            } catch {
                // ignore
            }
        };
        img.onerror = () => {
            cleanup();
            reject(new Error("IMAGE_DECODE_FAILED"));
        };
        img.onload = () => {
            try {
                const w = img.naturalWidth || img.width;
                const h = img.naturalHeight || img.height;
                const dataUrl = drawSourceToJpegDataUrl(img, w, h, maxDimension, quality);
                cleanup();
                resolve(dataUrl);
            } catch (err) {
                cleanup();
                reject(err);
            }
        };
        img.src = objectUrl;
    });
}

async function convertHeicBlobToJpeg(rawBuffer: ArrayBuffer): Promise<Blob> {
    const heicMod = await import("heic2any");
    const heic2anyFn = (heicMod as any).default || heicMod;
    const heicBlob = new Blob([rawBuffer], { type: "image/heic" });
    const converted = await heic2anyFn({
        blob: heicBlob,
        toType: "image/jpeg",
        quality: 0.85,
    });
    return Array.isArray(converted) ? converted[0] : converted;
}

/**
 * Comprime e redimensiona a foto da equipe no próprio celular antes do envio (~70-120 KB),
 * com suporte completo a fotos HEIC/HEIF de iPhone/Samsung, MIME vazio do WhatsApp/Android
 * e captura direta de câmera de alta resolução.
 */
export async function compressMassPhotoFile(
    file: File,
    maxDimension = 960,
    quality = 0.72
): Promise<string> {
    if (!file || file.size === 0) {
        throw new Error("A câmera ou galeria retornou um arquivo vazio. Tente escolher ou tirar a foto novamente.");
    }

    let rawBuffer: ArrayBuffer;
    try {
        rawBuffer = await file.arrayBuffer();
    } catch {
        throw new Error("Não foi possível ler a foto selecionada. Tente novamente.");
    }

    if (!rawBuffer || rawBuffer.byteLength === 0) {
        throw new Error("A foto selecionada está vazia. Tente escolher ou tirar a foto novamente.");
    }

    const headBytes = new Uint8Array(rawBuffer.slice(0, 64));
    const { mime, isHeic } = sniffImageBytes(headBytes, file.name || "", file.type || "");
    const normalizedBlob = new Blob([rawBuffer], { type: mime });

    // Tenta decodificação nativa primeiro (funciona direto para JPG/PNG/WebP e também para HEIC no Safari/iOS)
    try {
        return await decodeBlobToJpegDataUrl(normalizedBlob, maxDimension, quality);
    } catch {
        // Se for HEIC/HEIF (ou arquivo renomeado pelo celular) e o navegador não suportar nativamente (ex: Chrome Android),
        // converte automaticamente para JPEG via heic2any sob demanda.
        try {
            const convertedJpegBlob = await convertHeicBlobToJpeg(rawBuffer);
            return await decodeBlobToJpegDataUrl(convertedJpegBlob, maxDimension, quality);
        } catch {
            if (isHeic) {
                throw new Error(
                    "Não foi possível converter esta foto HEIC neste aparelho. Tente tirar a foto pelo botão Abrir Câmera ou enviar um print/JPG."
                );
            }
            throw new Error(
                "Não foi possível abrir este arquivo como imagem. Escolha uma foto (JPG, PNG ou HEIC) da galeria ou use o botão Abrir Câmera."
            );
        }
    }
}

/**
 * Busca a foto da equipe de uma missa sob demanda
 */
export async function getMassPhoto(massId: string): Promise<MassPhotoData> {
    const response = await apiClient.get<MassPhotoData>(`/masses/${massId}/photo?t=${Date.now()}`);
    return response.data;
}

/**
 * Envia/substitui a foto da equipe de uma missa (com timeout para detectar rede fraca e salvar offline)
 */
export async function uploadMassPhoto(
    massId: string,
    imageDataUrl: string,
    capturedAt?: string
): Promise<{ uploadedById: string; uploadedByName: string; uploadedAt: string }> {
    const response = await apiClient.post<{ uploadedById: string; uploadedByName: string; uploadedAt: string }>(
        `/masses/${massId}/photo`,
        { imageDataUrl, capturedAt },
        { timeout: 25000 }
    );
    return response.data;
}

/**
 * Remove a foto da equipe de uma missa (Admin)
 */
export async function deleteMassPhoto(massId: string): Promise<void> {
    await apiClient.delete(`/masses/${massId}/photo`);
}

/**
 * Confirma a presença de todos os servos confirmados de uma missa (Admin)
 */
export async function confirmAllMassPresence(massId: string): Promise<{ count: number }> {
    const response = await apiClient.post<{ count: number }>(`/masses/${massId}/confirm-all-presence`);
    return response.data;
}

/**
 * Faz o download da foto da equipe (converte dataURL em Blob para compatibilidade mobile e desktop)
 */
export function downloadMassPhotoFile(imageDataUrl: string, massDateIso: string): void {
    const d = new Date(massDateIso);
    const dateSlug = isNaN(d.getTime())
        ? "missa"
        : d
              .toLocaleString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
              })
              .replace(/[^\d]+/g, "-");

    const mimeMatch = imageDataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,/);
    const rawExt = mimeMatch ? mimeMatch[1].toLowerCase() : "jpeg";
    const ext = rawExt === "jpeg" ? "jpg" : rawExt;
    const filename = `foto-equipe-${dateSlug}.${ext}`;

    try {
        const commaIdx = imageDataUrl.indexOf(",");
        if (commaIdx !== -1) {
            const header = imageDataUrl.slice(0, commaIdx);
            const base64 = imageDataUrl.slice(commaIdx + 1);
            const mime = header.match(/data:([^;]+)/)?.[1] || "image/jpeg";
            const binary = atob(base64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: mime });
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
            return;
        }
    } catch {
        // fallback para dataURL direto abaixo
    }

    const a = document.createElement("a");
    a.href = imageDataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}
