import { configure, getConsoleSink, getJsonLinesFormatter, getLogger } from '@logtape/logtape';
import { getOpenTelemetrySink } from '@logtape/otel';
import { Env } from './Env';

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
      lowestLevel: Env.NEXT_PUBLIC_LOGGING_LEVEL,
    },
  ],
});

export const logger = getLogger(['app']);
