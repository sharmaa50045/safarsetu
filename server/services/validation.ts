import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { sendApiError } from './security.ts';

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
});

export const packageEnquirySchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ''))
    .refine((v) => /^[6-9]\d{9}$/.test(v), 'Please enter a valid 10-digit Indian mobile number.'),
  travellers: z.coerce.number().int().min(1).max(20).default(2),
  preferredDate: z.string().trim().max(32).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const fareCalendarQuerySchema = z.object({
  from: z.string().trim().toUpperCase().min(2).max(5).default('DEL'),
  to: z.string().trim().toUpperCase().min(2).max(5).default('BOM'),
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'Invalid month format. Expected YYYY-MM.')
    .optional(),
});

export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = issue.message;
      }
      sendApiError(res, 400, 'VALIDATION_ERROR', firstIssue?.message || 'Invalid request payload.', fieldErrors);
      return;
    }
    req.body = parsed.data;
    next();
  };
}
