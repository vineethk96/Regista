import { z } from 'zod';

export const ParsedStorySchema = z.object({
  title: z.string(),
  company: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  situation: z.string(),
  action: z.string(),
  result: z.string(),
  key_deliverables: z.array(z.string()).optional().default([]),
  skills: z.array(z.string()).optional().default([]),
  impact_type: z
    .enum(['efficiency', 'revenue', 'quality', 'leadership', 'cost'])
    .optional(),
  quantified_impact: z.string().nullable().optional(),
});

export type ParsedStory = z.infer<typeof ParsedStorySchema>;
