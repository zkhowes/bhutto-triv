import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient(): PrismaClient {
  const client = new PrismaClient();
  // Acceptance runs can simulate network distance to the database so
  // performance checks measure round trips, not a loopback socket.
  const latency = Number(process.env.BWIZ_E2E === "1" ? process.env.BWIZ_DB_LATENCY_MS : 0);
  if (!latency) return client;
  return client.$extends({
    query: {
      async $allOperations({ args, query }) {
        await new Promise((resolve) => setTimeout(resolve, latency));
        return query(args);
      },
    },
  }) as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
