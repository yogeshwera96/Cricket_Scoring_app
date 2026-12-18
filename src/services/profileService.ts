import { supabase } from '@/services/supabase';
import { Profile } from '@/types/database';

export interface UpdateProfileInput {
  full_name?: string;
  avatar_url?: string | null;
  date_of_birth?: string | null;
  playing_role?: Profile['playing_role'];
  batting_style?: Profile['batting_style'];
  bowling_style?: Profile['bowling_style'];
  preferred_jersey_number?: number | null;
  city?: string | null;
  bio?: string | null;
  notification_prefs?: Profile['notification_prefs'];
  privacy_prefs?: Profile['privacy_prefs'];
  language_pref?: string;
}

export const profileService = {
  async getProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    return data as Profile | null;
  },

  async ensureProfile(userId: string, fallbackName: string): Promise<Profile> {
    const existing = await this.getProfile(userId);
    if (existing) return existing;

    const { data, error } = await supabase
      .from('profiles')
      .upsert({ id: userId, full_name: fallbackName }, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) throw error;
    return data as Profile;
  },

  async updateProfile(userId: string, updates: UpdateProfileInput): Promise<Profile> {
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;
    return data as Profile;
  },

  async uploadAvatar(userId: string, localUri: string): Promise<string> {
    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();
    const filePath = `${userId}/avatar_${Date.now()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, arrayBuffer, {
        contentType: 'image/jpeg',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return data.publicUrl;
  },
};
