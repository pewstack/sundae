import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth';
import { db } from '@/libs/DB';
import { Env } from '@/libs/Env';
import { accountSchema, sessionSchema, userSchema, verificationSchema } from '@/models/Schema';

export const auth = betterAuth({
  baseURL: Env.NEXT_PUBLIC_APP_URL,
  secret: Env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: userSchema,
      session: sessionSchema,
      account: accountSchema,
      verification: verificationSchema,
    },
  }),
  emailAndPassword: {
    enabled: true,
  },
});
