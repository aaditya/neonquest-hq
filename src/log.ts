// Structured logger backed by Winston.
//
// Critical constraint: Armagetron treats every line our process writes to
// stdout as a console command. Winston's Console transport defaults to
// writing info/debug to STDOUT — that would desync the game protocol.
// We force every level to stderr via `stderrLevels` and additionally write
// to a rotating file at logs/neonquest.log so it can be tailed from the
// host (docker-compose mounts ./logs into /app/nq/logs).

import path from "node:path";
import winston from "winston";

const LOG_LEVEL = process.env["LOG_LEVEL"] ?? "info";
const LOG_DIR = process.env["LOG_DIR"] ?? "logs";
const LOG_FILE = path.join(LOG_DIR, "neonquest.log");

const allLevels = ["error", "warn", "info", "debug"];

const logger = winston.createLogger({
  level: LOG_LEVEL,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  ),
  transports: [
    new winston.transports.File({
      filename: LOG_FILE,
      maxsize: 10 * 1024 * 1024, // 10 MB
      maxFiles: 5,
      tailable: true,
    }),
    new winston.transports.Console({
      // Force ALL levels to stderr. Default routes info/debug to stdout
      // which would be interpreted as Armagetron commands.
      stderrLevels: allLevels,
      consoleWarnLevels: [],
    }),
  ],
});

type Extra = Record<string, unknown>;

export const log = {
  debug: (msg: string, extra?: Extra) => logger.debug(msg, extra),
  info: (msg: string, extra?: Extra) => logger.info(msg, extra),
  warn: (msg: string, extra?: Extra) => logger.warn(msg, extra),
  error: (msg: string, extra?: Extra) => logger.error(msg, extra),
};
