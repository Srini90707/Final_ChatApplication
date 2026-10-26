import { z } from 'zod'

const envSchema = z.object({
  VITE_API_BASE_URL: z.string().default('http://localhost:8085'),
  VITE_USE_MOCK: z
    .string()
    .optional()
    .transform((val) => val === undefined || val === 'true'),
  VITE_APP_TITLE: z.string().default('ChatApp Admin Panel'),
})

const parsedEnv = envSchema.safeParse(import.meta.env)

if (!parsedEnv.success) {
  console.error('Invalid environment variables:', parsedEnv.error.format())
}

const validated = parsedEnv.success
  ? parsedEnv.data
  : {
      VITE_API_BASE_URL: 'http://localhost:8085',
      VITE_USE_MOCK: true,
      VITE_APP_TITLE: 'ChatApp Admin Panel',
    }

export const env = {
  API_BASE_URL: validated.VITE_API_BASE_URL,
  USE_MOCK: validated.VITE_USE_MOCK,
  APP_TITLE: validated.VITE_APP_TITLE,
  IS_DEV: import.meta.env.DEV,
} as const
