import { z } from "zod";

export const TELEGRAM_COMMANDS = [
  "/start",
  "/help",
  "/market",
  "/price",
  "/analyze",
  "/compare",
  "/watch",
  "/watchlist",
  "/alert",
  "/alerts",
] as const;

export type TelegramCommand = (typeof TELEGRAM_COMMANDS)[number];

export const telegramUpdateSchema = z.object({
  update_id: z.number().int().nonnegative(),
  message: z
    .object({
      message_id: z.number().int(),
      date: z.number().int(),
      text: z.string().optional(),
      chat: z.object({
        id: z.number().int(),
        type: z.string(),
      }),
      from: z
        .object({
          id: z.number().int(),
          is_bot: z.boolean().optional(),
          first_name: z.string().optional(),
          username: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export type TelegramUpdatePayload = z.infer<typeof telegramUpdateSchema>;
