import type { LogLevel } from '@logtape/logtape';
import { configure, getConsoleSink, getJsonLinesFormatter, getLogger } from '@logtape/logtape';
import { getOpenTelemetrySink } from '@logtape/otel';

export type { Logger, LogLevel } from '@logtape/logtape';

/**
 * Configures logging sinks and returns the application logger.
 * @param options - Logger settings.
 * @param options.level - The lowest level the application logger emits.
 * @returns The configured `app` logger.
 */
export const createLogger = async (options: { level: LogLevel }) => {
  await configure({
    reset: true,
    sinks: {
      console: getConsoleSink({ formatter: getJsonLinesFormatter() }),
      otel: getOpenTelemetrySink(),
    },
    loggers: [
      {
        category: ['logtape', 'meta'],
        sinks: ['console'],
        lowestLevel: 'warning',
      },
      {
        category: ['app'],
        sinks: ['console', 'otel'],
        lowestLevel: options.level,
      },
    ],
  });

  return getLogger(['app']);
};
