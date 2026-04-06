import { z } from 'zod';

export const ExperienceSchema = z.object({
  role: z.string(),
  company: z.string(),
  start_date: z.string(),
  end_date: z.string().or(z.literal('Present')),
  summary: z.string().optional().default(''),
  accomplishments: z.array(z.string()).optional().default([]),
  skills: z.array(z.string()).optional().default([]),
});

export const EducationEntrySchema = z.object({
  institution: z.string(),
  degree: z.string(),
  field: z.string().optional().default(''),
  start_year: z.string().or(z.number()).optional(),
  end_year: z.string().or(z.number()).optional(),
  gpa: z.string().optional(),
  accomplishments: z.array(z.string()).optional().default([]),
});

export const ParsedResumeSchema = z.object({
  contact: z.object({
    name: z.string(),
    email: z.string().optional(),
    phone: z.string().optional(),
    location: z.string().optional(),
    linkedin: z.string().optional(),
    portfolio: z.string().optional(),
  }),
  experience: z.array(ExperienceSchema).optional().default([]),
  education: z.array(EducationEntrySchema).optional().default([]),
  skills: z
    .array(
      z.object({
        name: z.string(),
        category: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string(),
        issuer: z.string().optional(),
        date: z.string().optional(),
      })
    )
    .optional()
    .default([]),
});

export type ParsedResume = z.infer<typeof ParsedResumeSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type EducationEntry = z.infer<typeof EducationEntrySchema>;
