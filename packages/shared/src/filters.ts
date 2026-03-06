import { z } from 'zod';

export const gameFiltersSchema = z.object({
  timeClass: z.enum(['bullet', 'blitz', 'rapid', 'daily']).optional(),
  rated: z.boolean().optional(),
  color: z.enum(['white', 'black']).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  opponentRatingMin: z.number().int().min(0).max(4000).optional(),
  opponentRatingMax: z.number().int().min(0).max(4000).optional(),
  eco: z.string().max(10).optional(),
  openingName: z.string().max(255).optional(),
  result: z.enum(['win', 'draw', 'loss']).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});

export type GameFilters = z.infer<typeof gameFiltersSchema>;

export const gameFiltersQuerySchema = z.object({
  timeClass: z.string().optional(),
  rated: z
    .string()
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  color: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  opponentRatingMin: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : undefined)),
  opponentRatingMax: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : undefined)),
  eco: z.string().optional(),
  openingName: z.string().optional(),
  result: z.string().optional(),
  page: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : 1)),
  pageSize: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : 20)),
});

export type GameFiltersQuery = z.input<typeof gameFiltersQuerySchema>;
