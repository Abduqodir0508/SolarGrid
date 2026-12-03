-- ============================================================================
-- SolarGrid Account ID & Telegram ID Migration
-- Supabase SQL Editor da ishga tushiring
-- ============================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS account_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telegram_id TEXT;

-- Unikal indeks (agar mavjud bo'lmasa)
CREATE UNIQUE INDEX IF NOT EXISTS profiles_account_id_unique_idx
  ON public.profiles (account_id)
  WHERE account_id IS NOT NULL;

-- Mavjud foydalanuvchilar uchun SG-XXXXXX ko'rinishidagi Account ID generatsiya qilish
UPDATE public.profiles
SET account_id = 'SG-' || UPPER(SUBSTR(REPLACE(id::text, '-', ''), 1, 6))
WHERE account_id IS NULL OR account_id = '';

-- Yangi foydalanuvchi ro'yxatdan o'tganda avtomatik account_id bilan yaratish
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  generated_account_id TEXT;
BEGIN
  generated_account_id := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'account_id', ''),
    'SG-' || UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 6))
  );

  INSERT INTO public.profiles (id, email, full_name, account_id, is_pro, updated_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Foydalanuvchi'),
    generated_account_id,
    COALESCE((NEW.raw_user_meta_data->>'is_pro')::BOOLEAN, FALSE),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    account_id = COALESCE(public.profiles.account_id, EXCLUDED.account_id),
    updated_at = NOW();
  RETURN NEW;
END;
$$;
