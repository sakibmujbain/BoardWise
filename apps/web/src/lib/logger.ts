import pino from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino(
  isDev
    ? {
        level: 'debug',
        transport: { target: 'pino-pretty', options: { colorize: true, ignore: 'pid,hostname' } },
      }
    : {
        level: process.env.LOG_LEVEL ?? 'info',
        formatters: {
          level(label) {
            return { level: label };
          },
        },
        base: { service: 'boardwise-web' },
      },
);

export function childLogger(component: string) {
  return logger.child({ component });
}
