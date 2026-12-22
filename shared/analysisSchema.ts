import { z } from 'zod';

export const SupportedCodeLanguageSchema = z.enum([
  'python',
  'javascript',
  'java',
  'c',
  'cpp',
]);

export const ConfirmedErrorSchema = z.object({
  line: z.number().int().positive(),
  message: z.string(),
  severity: z.literal('error'),
});

export const SuspectedIssueSchema = z.object({
  line: z.number().int().positive().optional(),
  message: z.string(),
  reason: z.string(),
  confidence: z.enum(['low', 'medium', 'high']),
});

export const AnalysisSchema = z.object({
  language: SupportedCodeLanguageSchema,
  syntaxValid: z.boolean(),
  confirmedErrors: z.array(ConfirmedErrorSchema),
  suspectedIssues: z.array(SuspectedIssueSchema),
  complexity: z.object({
    time: z.string(),
    space: z.string(),
    explanation: z.string(),
  }),
  edgeCases: z.array(z.string()),
  algorithmSummary: z.string(),
});

export type SupportedCodeLanguage = z.infer<typeof SupportedCodeLanguageSchema>;
export type ConfirmedError = z.infer<typeof ConfirmedErrorSchema>;
export type SuspectedIssue = z.infer<typeof SuspectedIssueSchema>;
export type CodeAnalysis = z.infer<typeof AnalysisSchema>;
