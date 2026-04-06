import { z } from 'zod';

export const JDAnalysisSchema = z.object({
  company: z.string().optional().default(''),
  role: z.string(),
  seniority: z
    .enum(['junior', 'mid', 'senior', 'lead', 'staff', 'principal', 'director'])
    .optional(),
  required_skills: z.array(z.string()).optional().default([]),
  preferred_skills: z.array(z.string()).optional().default([]),
  responsibilities: z.array(z.string()).optional().default([]),
  keywords: z.array(z.string()).optional().default([]),
  industry: z.string().optional(),
  culture_signals: z.array(z.string()).optional().default([]),
});

export type JDAnalysis = z.infer<typeof JDAnalysisSchema>;
