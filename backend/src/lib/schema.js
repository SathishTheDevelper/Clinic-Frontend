import { z } from 'zod';

const hex = /^[0-9a-f]{24}$/i;
const blank = (v) => (v === '' ? null : v);
/** Building blocks for request checks. Text is trimmed and length-limited; amounts are whole paise. */
export const id = z.string().regex(hex, 'Invalid selection');
export const optId = z.preprocess(blank, id.nullable()).optional();
export const text = (max = 200) => z.string().trim().max(max);
export const need = (max = 200) => z.string().trim().min(1, 'Required').max(max);
export const opt = (max = 200) => text(max).nullable().optional();
export const phone = z.string().trim().regex(/^\+?[0-9 ()-]{8,18}$/, 'Enter a valid phone number');
export const optPhone = z.union([z.literal(''), phone]).nullable().optional();
export const email = z.string().trim().toLowerCase().max(200).pipe(z.email('Enter a valid email'));
export const optEmail = z.union([z.literal(''), email]).nullable().optional();
export const paise = z.number().int('Amount must be whole paise').min(0).max(1e11);
export const percent = z.number().min(0).max(100);
export const date = z.coerce.date();
export const optDate = z.preprocess(blank, z.coerce.date().nullable()).optional();
export const password = z.string().min(10, 'Use at least 10 characters').max(72).regex(/[A-Za-z]/, 'Add a letter').regex(/[0-9]/, 'Add a number');
export const url = z.union([z.literal(''), z.string().trim().max(500).regex(/^https?:\/\//i, 'Start with https://')]).nullable().optional();
export const link = z.string().trim().max(500).regex(/^$|^\/(?!\/)|^#|^https?:\/\/|^tel:|^mailto:/i, 'Use a page like /book or a full https:// link');
export const colour = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a colour like #033956');
export { z };
