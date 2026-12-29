import { TimezoneValidation } from '@sundae/app-churches/validations';
import * as z from 'zod';

const text = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

export const ServiceTypeValidation = z.strictObject({
  id: z.uuid(),
  version: z.int32().nonnegative(),
  name: text.min(1).max(100),
  venue: text.max(200),
  time: z.iso.time({ precision: -1 }),
  timezone: TimezoneValidation,
});
