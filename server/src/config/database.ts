import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
    __servasPrisma?: PrismaClient;
};

/**
 * Singleton instance of Prisma Client stored on globalThis
 * Prevents connection pool exhaustion during hot reload in development
 */
class Database {
    static getInstance(): PrismaClient {
        if (!globalForPrisma.__servasPrisma) {
            globalForPrisma.__servasPrisma = new PrismaClient();
        }
        return globalForPrisma.__servasPrisma;
    }

    static async disconnect(): Promise<void> {
        if (globalForPrisma.__servasPrisma) {
            await globalForPrisma.__servasPrisma.$disconnect();
        }
    }
}

export const prisma = Database.getInstance();
export default Database;
