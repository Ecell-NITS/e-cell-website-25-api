import { z } from 'zod';

/** Email-only request bodies (event /check and /single endpoints). */
export const emailPayloadSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address'),
});

export type EmailPayload = z.infer<typeof emailPayloadSchema>;
