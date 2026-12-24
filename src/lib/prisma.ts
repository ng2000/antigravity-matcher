import { PrismaClient } from "@prisma/client";
import { noteIfSlow } from "./slow";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function connect() {
  const client = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
  // Timed from the moment a query is asked for, so a wait for a free or new connection counts too.
  client.$use(async (params, next) => {
    const started = Date.now();
    try {
      return await next(params);
    } finally {
      noteIfSlow(`db ${params.model ?? "raw"}.${params.action}`, started);
    }
  });
  return client;
}

export const prisma = globalForPrisma.prisma ?? connect();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
