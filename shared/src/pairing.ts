import { z } from 'zod';

/** Codes skip 0/O and 1/I/L, so they can be read off a screen. */
export const PAIR_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const PAIR_CODE_LENGTH = 6;

/** "k7q 4md" or "K7Q-4MD" → "K7Q4MD". */
export function normalizePairCode(input: string) {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** "K7Q4MD" → "K7Q-4MD" */
export function formatPairCode(code: string) {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

export const pairCodeSchema = z
  .string()
  .transform(normalizePairCode)
  .pipe(
    z
      .string()
      .length(PAIR_CODE_LENGTH, 'Codes have 6 letters and numbers')
      .regex(new RegExp(`^[${PAIR_ALPHABET}]+$`), 'Not a valid code')
  );

export const pairApproveSchema = z.object({ code: pairCodeSchema });

/** What the display shows while it waits to be linked. */
export type PairStart = {
  pairId: string;
  code: string;
  expiresAt: number;
};

export type PairStatus = { status: 'pending' | 'approved' | 'expired' };
