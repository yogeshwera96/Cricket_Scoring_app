import * as Linking from 'expo-linking';
import { supabase } from '@/services/supabase';

export const authService = {
  async signUpWithEmail(params: { email: string; password: string; fullName: string }) {
    const emailRedirectTo = Linking.createURL('/(auth)/verify-email');
    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        emailRedirectTo,
        data: {
          full_name: params.fullName,
        },
      },
    });
    if (error) throw error;
    return data;
  },

  async signInWithEmail(params: { email: string; password: string }) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: params.email,
      password: params.password,
    });
    if (error) throw error;
    return data;
  },

  async resendVerificationEmail(email: string) {
    const emailRedirectTo = Linking.createURL('/(auth)/verify-email');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo },
    });
    if (error) throw error;
  },

  async sendPasswordResetEmail(email: string) {
    const redirectTo = Linking.createURL('/(auth)/reset-password');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    if (error) throw error;
  },

  async updatePassword(newPassword: string) {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw error;
    return data;
  },

  async signInWithGoogle() {
    const redirectTo = Linking.createURL('/(auth)/login');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: false,
      },
    });
    if (error) throw error;
    if (data?.url) {
      await Linking.openURL(data.url);
    }
    return data;
  },

  async signOut(scope: 'local' | 'global' = 'local') {
    const { error } = await supabase.auth.signOut({ scope });
    if (error) throw error;
  },
};
