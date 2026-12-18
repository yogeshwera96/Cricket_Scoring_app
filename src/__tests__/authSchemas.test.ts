import { describe, expect, it } from 'vitest';
import {
  forgotPasswordSchema,
  loginSchema,
  profileSetupSchema,
  registerSchema,
  resetPasswordSchema,
} from '@/validation/authSchemas';

describe('Auth & Profile Validation Schemas', () => {
  it('validates login credentials', () => {
    expect(loginSchema.safeParse({ email: 'virat@cricket.com', password: 'Password1' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad-email', password: '123' }).success).toBe(false);
  });

  it('enforces password strength and matching confirmation on registration', () => {
    const valid = registerSchema.safeParse({
      fullName: 'Rohit Sharma',
      email: 'rohit@cricket.com',
      password: 'Password1',
      confirmPassword: 'Password1',
    });
    expect(valid.success).toBe(true);

    const mismatch = registerSchema.safeParse({
      fullName: 'Rohit Sharma',
      email: 'rohit@cricket.com',
      password: 'Password1',
      confirmPassword: 'Password2',
    });
    expect(mismatch.success).toBe(false);

    const weak = registerSchema.safeParse({
      fullName: 'Rohit Sharma',
      email: 'rohit@cricket.com',
      password: 'password',
      confirmPassword: 'password',
    });
    expect(weak.success).toBe(false);
  });

  it('validates forgot and reset password schemas', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'player@club.org' }).success).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ password: 'NewPassword9', confirmPassword: 'NewPassword9' }).success,
    ).toBe(true);
  });

  it('validates player profile setup with optional DOB and jersey number range', () => {
    const valid = profileSetupSchema.safeParse({
      fullName: 'Jasprit Bumrah',
      city: 'Ahmedabad',
      dateOfBirth: '1993-12-06',
      playingRole: 'bowler',
      battingStyle: 'right_hand',
      bowlingStyle: 'right_arm_fast',
      preferredJerseyNumber: '93',
      bio: 'Right-arm fast bowler',
    });
    expect(valid.success).toBe(true);

    const invalidJersey = profileSetupSchema.safeParse({
      fullName: 'Jasprit Bumrah',
      playingRole: 'bowler',
      battingStyle: 'right_hand',
      bowlingStyle: 'right_arm_fast',
      preferredJerseyNumber: '1200',
    });
    expect(invalidJersey.success).toBe(false);
  });
});
