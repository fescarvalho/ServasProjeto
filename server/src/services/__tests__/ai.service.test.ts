import {
    buildScheduleExtractionPrompt,
    normalizeLocalName,
    parseExtractedMassesResponse,
    resolveScheduleMimeType,
} from "../ai.service";

describe("ai.service", () => {
    describe("resolveScheduleMimeType", () => {
        it("accepts PDF files by mimetype and extension fallback", () => {
            expect(resolveScheduleMimeType("application/pdf", "escala.pdf")).toBe("application/pdf");
            expect(resolveScheduleMimeType("application/x-pdf", "escala.pdf")).toBe("application/pdf");
            expect(resolveScheduleMimeType("application/octet-stream", "agenda-janeiro.PDF")).toBe("application/pdf");
            expect(resolveScheduleMimeType("", "missas.pdf")).toBe("application/pdf");
        });

        it("accepts screenshots and photos by mimetype or extension", () => {
            expect(resolveScheduleMimeType("image/png", "print.png")).toBe("image/png");
            expect(resolveScheduleMimeType("image/jpeg", "foto.jpg")).toBe("image/jpeg");
            expect(resolveScheduleMimeType("image/jpg", "foto.jpg")).toBe("image/jpeg");
            expect(resolveScheduleMimeType("image/webp", "print.webp")).toBe("image/webp");
            expect(resolveScheduleMimeType("application/octet-stream", "print.PNG")).toBe("image/png");
        });

        it("rejects unsupported file types", () => {
            expect(resolveScheduleMimeType("text/plain", "notes.txt")).toBeNull();
            expect(resolveScheduleMimeType("application/zip", "archive.zip")).toBeNull();
        });
    });

    describe("normalizeLocalName", () => {
        it("normalizes known parish locations while preserving any other community or chapel", () => {
            expect(normalizeLocalName("Matriz")).toBe("SANTUARIO");
            expect(normalizeLocalName("Igreja Matriz")).toBe("SANTUARIO");
            expect(normalizeLocalName("Popular Nova")).toBe("SANTA TEREZINHA");
            expect(normalizeLocalName("Balneário")).toBe("SAO FRANCISCO");
            expect(normalizeLocalName("Água Santa")).toBe("AGUA SANTA");
            expect(normalizeLocalName("Coqueiros")).toBe("AGUA SANTA");
            expect(normalizeLocalName("Água Santa (Coqueiros)")).toBe("AGUA SANTA");

            // Outras comunidades/capelas NÃO devem ser descartadas nem sobrescritas
            expect(normalizeLocalName("Capela São José")).toBe("CAPELA SÃO JOSÉ");
            expect(normalizeLocalName("Nossa Senhora de Fátima")).toBe("NOSSA SENHORA DE FÁTIMA");
            expect(normalizeLocalName("Comunidade Santo Antônio")).toBe("COMUNIDADE SANTO ANTÔNIO");
            expect(normalizeLocalName("")).toBe("SANTUARIO");
        });
    });

    describe("parseExtractedMassesResponse", () => {
        it("keeps all masses from every location without filtering by allowlist", () => {
            const raw = `\`\`\`json
            [
                { "date": "2027-01-03", "time": "19:00", "local": "Capela São José", "name": "Missa da Comunidade" },
                { "date": "2027-01-01", "time": "09:00", "local": "Matriz", "name": "Solenidade de Maria Mãe de Deus" },
                { "date": "2027-01-01", "time": "19h30", "local": "Nossa Senhora de Fátima" },
                { "date": "02/01/2027", "time": "7h", "local": "Popular Nova", "name": "Missa" },
                { "date": "2027-01-01", "time": "19:30", "local": "São Francisco" }
            ]
            \`\`\``;

            const result = parseExtractedMassesResponse(raw);

            expect(result).toEqual([
                {
                    date: "2027-01-01",
                    time: "09:00",
                    local: "SANTUARIO",
                    name: "Solenidade de Maria Mãe de Deus",
                },
                {
                    date: "2027-01-01",
                    time: "19:30",
                    local: "NOSSA SENHORA DE FÁTIMA",
                },
                {
                    date: "2027-01-01",
                    time: "19:30",
                    local: "SAO FRANCISCO",
                },
                {
                    date: "2027-01-02",
                    time: "07:00",
                    local: "SANTA TEREZINHA",
                },
                {
                    date: "2027-01-03",
                    time: "19:00",
                    local: "CAPELA SÃO JOSÉ",
                    name: "Missa da Comunidade",
                },
            ]);
        });

        it("deduplicates identical masses while preserving different locations at the same time", () => {
            const raw = JSON.stringify([
                { date: "2027-02-10", time: "19:00", local: "Matriz" },
                { date: "2027-02-10", time: "19:00", local: "Santuário", name: "Missa de Cinzas" },
                { date: "2027-02-10", time: "19:00", local: "Capela São Pedro" },
            ]);

            const result = parseExtractedMassesResponse(raw);

            expect(result).toEqual([
                { date: "2027-02-10", time: "19:00", local: "CAPELA SÃO PEDRO" },
                { date: "2027-02-10", time: "19:00", local: "SANTUARIO", name: "Missa de Cinzas" },
            ]);
        });
    });

    describe("buildScheduleExtractionPrompt", () => {
        it("instructs extraction of all masses across PDFs and images without ignoring communities", () => {
            const prompt = buildScheduleExtractionPrompt(new Date("2026-12-31T15:00:00Z"));

            expect(prompt).toContain("PDF");
            expect(prompt).toContain("TODAS as missas");
            expect(prompt).toContain("NÃO ignore nem filtre nenhuma comunidade");
            expect(prompt).toContain("2026");
            expect(prompt).toContain("2027");
        });
    });
});
