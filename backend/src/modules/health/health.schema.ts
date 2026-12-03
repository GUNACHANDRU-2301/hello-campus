import { z } from 'zod';

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'ready', 'degraded']),
  service: z.string(),
  environment: z.string().optional(),
  uptimeSeconds: z.number().optional(),
  database: z.enum(['up', 'down']).optional(),
  timestamp: z.string(),
});

export type HealthResponseDto = z.infer<typeof healthResponseSchema>;
