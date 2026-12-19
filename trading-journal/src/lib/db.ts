import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;

/** Guardrail + goal settings (single row). Created with your defaults on first read. */
export const getSettings = () => prisma.setting.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
