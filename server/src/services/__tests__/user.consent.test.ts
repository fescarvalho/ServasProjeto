jest.mock("../../config/database", () => ({
    prisma: {
        notice: {
            findFirst: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
        },
    },
}));

import { prisma } from "../../config/database";
import {
    clearUserImageConsent,
    IMAGE_CONSENT_VERSION,
    saveUserImageConsent,
} from "../user.service";

const mockFindFirst = prisma.notice.findFirst as jest.Mock;
const mockUpdate = prisma.notice.update as jest.Mock;

describe("user.service — autorização de uso de imagem", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    const mockMetaRecord = (meta: Record<string, unknown> = {}) => {
        mockFindFirst.mockResolvedValue({
            id: "meta-1",
            active: false,
            text: `__SYS_USER_META__:${JSON.stringify({
                genders: {},
                unavailabilities: {},
                imageConsents: {},
                ...meta,
            })}`,
        });
        mockUpdate.mockResolvedValue({});
    };

    it("salva autorização positiva com nome do responsável normalizado", async () => {
        mockMetaRecord();

        const record = await saveUserImageConsent("u-1", {
            authorized: true,
            guardianName: "  Maria   Aparecida Silva  ",
        });

        expect(record.authorized).toBe(true);
        expect(record.guardianName).toBe("Maria Aparecida Silva");
        expect(record.version).toBe(IMAGE_CONSENT_VERSION);
        expect(record.respondedAt).toBeTruthy();
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("salva recusa (authorized=false) com nome do responsável", async () => {
        mockMetaRecord();

        const record = await saveUserImageConsent("u-2", {
            authorized: false,
            guardianName: "Carlos Eduardo Souza",
        });

        expect(record.authorized).toBe(false);
        expect(record.guardianName).toBe("Carlos Eduardo Souza");
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("rejeita nome do responsável vazio ou muito curto", async () => {
        mockMetaRecord();

        await expect(
            saveUserImageConsent("u-3", { authorized: true, guardianName: "  " })
        ).rejects.toThrow("INVALID_GUARDIAN_NAME");

        await expect(
            saveUserImageConsent("u-3", { authorized: true, guardianName: "Jo" })
        ).rejects.toThrow("INVALID_GUARDIAN_NAME");
    });

    it("permite à coordenação limpar/resetar a autorização para novo aceite", async () => {
        mockMetaRecord({
            imageConsents: {
                "u-1": {
                    authorized: true,
                    guardianName: "Maria Silva",
                    respondedAt: "2027-01-02T12:00:00.000Z",
                    version: IMAGE_CONSENT_VERSION,
                },
            },
        });

        await clearUserImageConsent("u-1");
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        const savedPayload = mockUpdate.mock.calls[0][0].data.text as string;
        const parsed = JSON.parse(savedPayload.replace("__SYS_USER_META__:", ""));
        expect(parsed.imageConsents["u-1"]).toBeUndefined();
    });
});
