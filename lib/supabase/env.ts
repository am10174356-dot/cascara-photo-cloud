/** Supabase が設定済みか(未設定ならローカル変換のみのフォールバック動作) */
export const isSupabaseConfigured = !!process.env.NEXT_PUBLIC_SUPABASE_URL;
