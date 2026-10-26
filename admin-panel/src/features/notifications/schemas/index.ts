import { z } from 'zod'

export const broadcastSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters')
    .max(100, 'Title cannot exceed 100 characters'),
  body: z
    .string()
    .min(10, 'Announcement message must be at least 10 characters')
    .max(1000, 'Message cannot exceed 1000 characters'),
  target: z.enum(['ALL', 'ACTIVE_USERS', 'INACTIVE_30_DAYS']),
})

export type BroadcastFormValues = z.infer<typeof broadcastSchema>
