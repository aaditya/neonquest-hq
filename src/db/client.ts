// PrismaClient singleton. Prisma generates this from prisma/schema.prisma
// at build time (npm run build runs `prisma generate` via the Dockerfile).
//
// IMPORTANT: do NOT pass `log: ["warn", "error"]` to PrismaClient. In
// Prisma 5.x those levels write to stdout, which Armagetron interprets as
// console commands — a single Prisma error then floods the game console
// with bogus "Command FOO unknown" warnings. Route via event emission and
// hand off to our stderr logger instead.
import { PrismaClient } from "@prisma/client";
import { log } from "../log.js";

export const prisma = new PrismaClient({
  log: [
    { level: "error", emit: "event" },
    { level: "warn", emit: "event" },
  ],
});

prisma.$on("error", (e) => log.error("prisma error", { message: e.message, target: e.target }));
prisma.$on("warn", (e) => log.warn("prisma warn", { message: e.message, target: e.target }));
