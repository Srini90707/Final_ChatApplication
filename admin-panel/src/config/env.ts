import { z } from 'zod'

const envSchema = z.object({
  VITE_API_BASE_URL: z.string().default('http://192.168.1.26:8085'),
  VITE_USE_MOCK: z
    .string()
    .optional()
    .transform((val) => val === 'true'),
  VITE_APP_TITLE: z.string().default('ChatApp Admin Panel'),
})

const parsedEnv = envSchema.safeParse(import.meta.env)

if (!parsedEnv.success) {
  console.error('Invalid environment variables:', parsedEnv.error.format())
}

const validated = parsedEnv.success
  ? parsedEnv.data
  : {
      VITE_API_BASE_URL: 'http://192.168.1.26:8085',
      VITE_USE_MOCK: false,
      VITE_APP_TITLE: 'ChatApp Admin Panel',
    }

export const env = {
  API_BASE_URL: validated.VITE_API_BASE_URL,
  USE_MOCK: validated.VITE_USE_MOCK,
  APP_TITLE: validated.VITE_APP_TITLE,
  IS_DEV: import.meta.env.DEV,
} as const
