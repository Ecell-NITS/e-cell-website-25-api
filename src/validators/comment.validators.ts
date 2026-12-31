import { z } from 'zod';

/* createApiComment — author details come from the logged-in user on the server */
export const createCommentSchema = z.object({
  text: z.string().trim().min(1).max(2000),
});
