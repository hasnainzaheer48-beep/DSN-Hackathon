import { z } from 'zod';

export const medicineSchema = z.object({
  name: z.string().min(1),
  dose: z.string().default(''),
  times: z.array(z.string()).default([]),
  instructions: z.string().default(''),
  confidence: z.enum(['high', 'low']).default('high'),
  note: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v || ''),
});

export const careInstructionSchema = z.object({
  category: z.enum(['diet', 'wound_care', 'activity', 'other']),
  text: z.string().min(1),
});

export const followUpSchema = z.object({
  date_or_timeframe: z.string().nullable(),
  with: z.string().nullable(),
});

export const checkinQuestionSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z][a-z0-9_]*$/, 'id must be snake_case'),
  text: z.string().min(1),
  type: z.enum(['yes_no', 'scale_1_10', 'number']),
  red_flag_hint: z.string().default(''),
});

export const planJsonSchema = z
  .object({
    condition: z.string().min(1),
    summary_plain: z.string().min(1),
    medicines: z.array(medicineSchema),
    care_instructions: z.array(careInstructionSchema),
    follow_up: followUpSchema,
    warning_signs: z.array(z.string()),
    unreadable_parts: z.array(z.string()).default([]),
    checkin_questions: z
      .array(checkinQuestionSchema)
      .min(3, 'Must include at least 3 check-in questions')
      .max(5, 'Must include at most 5 check-in questions'),
  })
  .superRefine((plan, ctx) => {
    const seen = new Set();
    plan.checkin_questions.forEach((q, idx) => {
      if (seen.has(q.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate checkin_questions id: ${q.id}`,
          path: ['checkin_questions', idx, 'id'],
        });
      }
      seen.add(q.id);
    });
  });
