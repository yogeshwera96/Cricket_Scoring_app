import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileSetupSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(80),
  city: z.string().trim().max(60).optional().or(z.literal('')),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Use YYYY-MM-DD format')
    .optional()
    .or(z.literal('')),
  playingRole: z.enum(['batsman', 'bowler', 'all_rounder', 'wicketkeeper']),
  battingStyle: z.enum(['right_hand', 'left_hand']),
  bowlingStyle: z.enum([
    'none',
    'right_arm_fast',
    'right_arm_medium',
    'right_arm_off_spin',
    'right_arm_leg_spin',
    'left_arm_fast',
    'left_arm_medium',
    'left_arm_orthodox',
    'left_arm_chinaman',
  ]),
  preferredJerseyNumber: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || (/^\d+$/.test(val) && Number(val) >= 0 && Number(val) <= 999),
      'Jersey number must be between 0 and 999',
    ),
  bio: z.string().trim().max(300, 'Bio cannot exceed 300 characters').optional().or(z.literal('')),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
export type ProfileSetupFormValues = z.infer<typeof profileSetupSchema>;
