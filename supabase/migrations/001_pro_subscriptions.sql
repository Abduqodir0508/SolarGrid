-- ============================================================================
-- SolarGrid PRO Subscription & Profiles Migration
-- Supabase SQL Editor da ishga tushiring
-- ============================================================================

-- 1. Profiles jadvalini yaratish (yoki mavjud bo'lsa ustunlarni qo'shish)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  pro_activated_at TIMESTAMPTZ,
  pro_until TIMESTAMPTZ,
  pro_months_count INTEGER NOT NULL DEFAULT 0,
  pro_tokens INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Agar jadval avval yaratilgan bo'lsa, yetishmayotgan ustunlarni xavfsiz qo'shish
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_pro BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pro_activated_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pro_until TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pro_months_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pro_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Bot sozlamalari jadvali (Admin chat_id ni avtomatik saqlash uchun)
CREATE TABLE IF NOT EXISTS public.bot_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Row Level Security (RLS) ni yoqish
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;

-- Eski siyosatlarni tozalash (qayta ishga tushirishda xato bermasligi uchun)
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Service role full access on profiles" ON public.profiles;

-- Foydalanuvchi faqat o'z profilini ko'ra oladi
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

-- Foydalanuvchi o'z profilini yarata oladi (is_pro = false bo'lishi shart)
CREATE POLICY "Users can insert own profile"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id AND is_pro = FALSE);

-- Foydalanuvchi o'z ismini va avatarini yangilay oladi, lekin is_pro va pro_until ni o'zgartira olmaydi!
CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND is_pro IS NOT DISTINCT FROM (SELECT p.is_pro FROM public.profiles p WHERE p.id = auth.uid())
    AND pro_until IS NOT DISTINCT FROM (SELECT p.pro_until FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 4. Yangi foydalanuvchi ro'yxatdan o'tganda avtomatik profiles qatorini yaratish triggeri
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, is_pro, updated_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Foydalanuvchi'),
    COALESCE((NEW.raw_user_meta_data->>'is_pro')::BOOLEAN, FALSE),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5. Mavjud auth.users foydalanuvchilarini profiles jadvaliga sinxronlash (Backfill)
INSERT INTO public.profiles (id, email, full_name, is_pro, pro_activated_at, pro_until, updated_at)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name', 'Foydalanuvchi'),
  COALESCE((u.raw_user_meta_data->>'is_pro')::BOOLEAN, FALSE),
  NULLIF(u.raw_user_meta_data->>'pro_activated_at', '')::TIMESTAMPTZ,
  NULLIF(u.raw_user_meta_data->>'pro_expires_at', '')::TIMESTAMPTZ,
  NOW()
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 6. Supabase Realtime ni yoqish (Admin tasdiqlaganda saytda darhol PRO yonishi uchun)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END $$;
