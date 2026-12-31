import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.API_GEMINI || "");

export interface ExtractedMass {
    date: string; // YYYY-MM-DD
    time: string; // HH:mm
    local: string; // Local/comunidade da missa (ex: SANTUARIO, SANTA TEREZINHA, SAO FRANCISCO, AGUA SANTA ou qualquer outro local)
    name?: string; // Nome opcional da celebração/solenidade
}

const EXTENSION_MIME_MAP: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".heic": "image/heic",
    ".heif": "image/heif",
    ".bmp": "image/bmp",
};

/**
 * Resolve e valida o MIME type aceito para importação de agenda (imagens/prints ou PDF).
 */
export function resolveScheduleMimeType(mimeType?: string | null, originalName?: string | null): string | null {
    const cleanMime = (mimeType || "").split(";")[0].trim().toLowerCase();

    if (cleanMime === "application/pdf" || cleanMime === "application/x-pdf") {
        return "application/pdf";
    }
    if (cleanMime === "image/jpg") {
        return "image/jpeg";
    }
    if (cleanMime.startsWith("image/")) {
        return cleanMime;
    }

    const lowerName = (originalName || "").trim().toLowerCase();
    const dotIdx = lowerName.lastIndexOf(".");
    if (dotIdx !== -1) {
        const ext = lowerName.slice(dotIdx);
        if (EXTENSION_MIME_MAP[ext]) {
            return EXTENSION_MIME_MAP[ext];
        }
    }

    return null;
}

function stripAccents(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function normalizeDate(rawDate: unknown): string | null {
    if (typeof rawDate !== "string") return null;
    const trimmed = rawDate.trim();

    // YYYY-MM-DD
    const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
        const year = Number(isoMatch[1]);
        const month = Number(isoMatch[2]);
        const day = Number(isoMatch[3]);
        if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        }
    }

    // DD/MM/YYYY ou DD-MM-YYYY
    const brMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (brMatch) {
        const day = Number(brMatch[1]);
        const month = Number(brMatch[2]);
        const year = Number(brMatch[3]);
        if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        }
    }

    return null;
}

function normalizeTime(rawTime: unknown): string | null {
    if (typeof rawTime !== "string") return null;
    const cleaned = rawTime.trim().toLowerCase().replace(/\s+/g, "");

    // HH:mm, H:mm, HH:mm:ss, HHh, HHhmm, HH.mm
    const match = cleaned.match(/^(\d{1,2})(?:[:h.](\d{1,2}))?(?::\d{1,2})?h?$/);
    if (!match) return null;

    const hour = Number(match[1]);
    const minute = match[2] !== undefined ? Number(match[2]) : 0;
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function normalizeLocalName(rawLocal: unknown): string {
    if (typeof rawLocal !== "string") return "SANTUARIO";
    const collapsed = rawLocal.trim().replace(/\s+/g, " ");
    if (!collapsed) return "SANTUARIO";

    const upper = collapsed.toUpperCase();
    const asciiUpper = stripAccents(upper);

    if (
        asciiUpper === "MATRIZ" ||
        asciiUpper === "IGREJA MATRIZ" ||
        asciiUpper === "SANTUARIO"
    ) {
        return "SANTUARIO";
    }
    if (
        asciiUpper === "SANTA TEREZINHA" ||
        asciiUpper === "SANTA TERESINHA" ||
        asciiUpper === "POPULAR NOVA" ||
        asciiUpper === "COMUNIDADE SANTA TEREZINHA" ||
        asciiUpper === "COMUNIDADE SANTA TERESINHA" ||
        asciiUpper === "CAPELA SANTA TEREZINHA" ||
        asciiUpper === "CAPELA SANTA TERESINHA"
    ) {
        return "SANTA TEREZINHA";
    }
    if (
        asciiUpper === "SAO FRANCISCO" ||
        asciiUpper === "BALNEARIO" ||
        asciiUpper === "COMUNIDADE SAO FRANCISCO" ||
        asciiUpper === "CAPELA SAO FRANCISCO"
    ) {
        return "SAO FRANCISCO";
    }
    if (
        asciiUpper === "AGUA SANTA" ||
        asciiUpper === "COQUEIROS" ||
        asciiUpper === "AGUA SANTA (COQUEIROS)" ||
        asciiUpper === "COMUNIDADE AGUA SANTA" ||
        asciiUpper === "CAPELA AGUA SANTA" ||
        asciiUpper === "COMUNIDADE COQUEIROS" ||
        asciiUpper === "CAPELA COQUEIROS"
    ) {
        return "AGUA SANTA";
    }

    return upper;
}

function normalizeName(rawName: unknown, normalizedLocal: string): string | undefined {
    if (typeof rawName !== "string") return undefined;
    const cleaned = rawName.trim().replace(/\s+/g, " ");
    if (!cleaned) return undefined;

    const asciiUpper = stripAccents(cleaned.toUpperCase());
    if (
        asciiUpper === "MISSA" ||
        asciiUpper === "SANTA MISSA" ||
        asciiUpper === "CELEBRACAO EUCARISTICA" ||
        asciiUpper === stripAccents(normalizedLocal.toUpperCase())
    ) {
        return undefined;
    }

    return cleaned;
}

/**
 * Faz o parse e a normalização do JSON retornado pela IA, mantendo TODAS as missas válidas
 * de todos os locais/comunidades sem filtrar por lista fixa.
 */
export function parseExtractedMassesResponse(rawText: string): ExtractedMass[] {
    const cleanText = rawText
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

    let jsonText = cleanText;
    const firstBracket = cleanText.indexOf("[");
    const lastBracket = cleanText.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket >= firstBracket) {
        jsonText = cleanText.slice(firstBracket, lastBracket + 1);
    }

    const parsed = JSON.parse(jsonText);
    const items: unknown[] = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object"
            ? (Array.isArray((parsed as any).masses)
                ? (parsed as any).masses
                : Array.isArray((parsed as any).missas)
                    ? (parsed as any).missas
                    : [])
            : [];

    const dedupMap = new Map<string, ExtractedMass>();

    for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        const date = normalizeDate(record.date ?? record.data);
        const time = normalizeTime(record.time ?? record.hora ?? record.horario);
        if (!date || !time) continue;

        const local = normalizeLocalName(record.local ?? record.comunidade ?? record.igreja);
        const name = normalizeName(record.name ?? record.nome ?? record.celebracao, local);
        const dedupKey = `${date}|${time}|${stripAccents(local.toUpperCase())}`;

        const existing = dedupMap.get(dedupKey);
        if (!existing) {
            dedupMap.set(dedupKey, name ? { date, time, local, name } : { date, time, local });
        } else if (!existing.name && name) {
            existing.name = name;
        }
    }

    return Array.from(dedupMap.values()).sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.time !== b.time) return a.time.localeCompare(b.time);
        return a.local.localeCompare(b.local);
    });
}

export function buildScheduleExtractionPrompt(referenceDate: Date = new Date()): string {
    const brDateStr = referenceDate.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const [refYearStr] = brDateStr.split("-");
    const refYear = Number(refYearStr) || referenceDate.getUTCFullYear();

    return `
        Você é um assistente especializado em extrair horários de missas de agendas e escalas paroquiais enviadas como imagem (print/foto) ou arquivo PDF.
        Analise TODO o conteúdo do arquivo fornecido (todas as páginas, colunas, quadros e seções, se for um PDF ou imagem longa) e extraia TODAS as missas encontradas, sem exceção.

        IMPORTANTE:
        - Extraia TODAS as missas de TODOS os locais, comunidades, capelas, igrejas e bairros presentes no arquivo.
        - NÃO ignore nem filtre nenhuma comunidade, capela ou local.
        - Se um mesmo dia tiver várias missas (em horários diferentes ou em locais diferentes no mesmo horário), crie um objeto separado no array JSON para cada missa.
        - Ignore apenas compromissos que claramente NÃO são missas (ex.: confissões, reuniões, atendimento de secretaria, catequese, cursos), mantendo todas as missas (dominicais, semanais, comunitárias, solenidades, novenários, festas, votivas etc.).

        Regras de extração:
        1. "date": formato YYYY-MM-DD. Use o ano informado no documento/imagem. Se o ano não estiver escrito, considere a data atual de referência (${brDateStr}, ano ${refYear}; se estivermos no fim do ano e a agenda for de janeiro/início do ano seguinte, use ${refYear + 1}).
        2. "time": formato HH:mm (24h, ex: "07:00", "19:30").
        3. "local": padronize os locais abaixo quando aparecerem:
           - "SANTUARIO" para missas na Matriz / Igreja Matriz / Santuário (ou quando estiver escrito apenas MATRIZ)
           - "SANTA TEREZINHA" para missas em Santa Terezinha ou Popular Nova
           - "SAO FRANCISCO" para missas em São Francisco ou Balneário
           - "AGUA SANTA" para missas em Água Santa ou Coqueiros
           - Para QUALQUER OUTRA comunidade, capela, igreja ou local (ex: "QUERENDO", "OURANIA", "TUBIACANGA (SAO BENEDITO)", "CANTINHO", "BANANEIRAS", "SANTA LUZIA (BELO MORRO)", "BARRO BRANCO", "SAO LOURENCO I", "SAO LOURENCO II", "CRUZEIRO" ou qualquer outra), informe o nome do local em MAIÚSCULAS.
           - Se a missa não especificar um local, use o local indicado no título/cabeçalho da seção ou "SANTUARIO".
        4. "name" (opcional): inclua apenas quando houver um título específico de celebração/solenidade (ex: "Missa da Família", "Solenidade de Maria Mãe de Deus", "Missa de Cinzas"). Para missas comuns, omita o campo "name".

        Retorne APENAS um array JSON válido no seguinte formato:
        [
            { "date": "${refYear}-03-01", "time": "07:00", "local": "SANTUARIO" },
            { "date": "${refYear}-03-01", "time": "09:00", "local": "SANTA TEREZINHA" },
            { "date": "${refYear}-03-01", "time": "19:00", "local": "SAO FRANCISCO" },
            { "date": "${refYear}-03-01", "time": "19:00", "local": "AGUA SANTA" },
            { "date": "${refYear}-03-01", "time": "19:30", "local": "BANANEIRAS", "name": "Missa da Comunidade" }
        ]
        Não inclua nenhuma explicação ou formatação markdown. Apenas o array JSON puro (ou [] se não houver nenhuma missa no arquivo).
    `;
}

/**
 * Service to parse mass schedule images or PDFs using Google Gemini AI
 */
export async function parseScheduleImage(fileBuffer: Buffer, mimeType: string, originalName?: string): Promise<ExtractedMass[]> {
    const resolvedMimeType = resolveScheduleMimeType(mimeType, originalName);
    if (!resolvedMimeType) {
        throw new Error("Formato de arquivo não suportado. Envie uma imagem (print/foto) ou arquivo PDF.");
    }

    // Lista de modelos para tentar (baseado na disponibilidade da chave)
    const modelsToTry = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-pro-latest"];
    let lastError: any = null;
    const prompt = buildScheduleExtractionPrompt();

    for (const modelName of modelsToTry) {
        try {
            console.log(`Tentando processar agenda (${resolvedMimeType}) com o modelo: ${modelName}...`);
            const model = genAI.getGenerativeModel({
                model: modelName,
                generationConfig: {
                    responseMimeType: "application/json",
                    temperature: 0.1,
                },
            });

            const filePart = {
                inlineData: { data: fileBuffer.toString("base64"), mimeType: resolvedMimeType },
            };

            const result = await model.generateContent([prompt, filePart]);
            const response = await result.response;
            const text = response.text().trim();

            return parseExtractedMassesResponse(text);
        } catch (error: any) {
            console.error(`Erro no modelo ${modelName}:`, error.message);
            lastError = error;

            // Se for erro de quota (429), serviço ocupado (503) ou modelo indisponível (404), tenta o próximo modelo da lista
            if (error.message?.includes("429") || error.message?.includes("503") || error.message?.includes("404")) {
                continue;
            }
            break; // Se for outro tipo de erro, para a execução
        }
    }

    // Se chegar aqui, todos os modelos falharam
    let userMessage = "O serviço de IA está temporariamente indisponível (limite de cota atingido). Tente novamente em alguns minutos.";
    if (lastError?.message?.includes("404")) {
        userMessage = "Modelo de IA não encontrado. Por favor, verifique se a sua chave API do Gemini está ativa e configurada corretamente no .env";
    }

    throw new Error(userMessage);
}

