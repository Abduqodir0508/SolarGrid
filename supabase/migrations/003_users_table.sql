-- SolarGrid: `public.users` jadvalini sayt va @solargridpro_bot bilan to'liq moslashtirish
-- Eslatma: `public.users` jadvali (account_id text PK, telegram_id int8 nullable, plan text)
-- allaqachon mavjud bo'lsa ham xavfsiz ishlaydi (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS public.users (
  account_id TEXT PRIMARY KEY,
  telegram_id BIGINT NULL,
  plan TEXT NOT NULL DEFAULT 'Standart',
  user_id UUID UNIQUE NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NULL,
  full_name TEXT NULL,
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  pro_until TIMESTAMPTZ NULL,
  pro_months_count INTEGER NOT NULL DEFAULT 0,
  pro_tokens INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Mavjud `public.users` jadvaliga yetishmayotgan ustunlarni qo'shish
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS user_id UUID NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email TEXT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS full_name TEXT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_pro BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pro_until TIMESTAMPTZ NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pro_months_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pro_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Default qiymatni 'Standart' ga moslash
ALTER TABLE public.users ALTER COLUMN plan SET DEFAULT 'Standart';

-- Indekslar
CREATE INDEX IF NOT EXISTS idx_users_account_id ON public.users (account_id);
CREATE INDEX IF NOT EXISTS idx_users_user_id ON public.users (user_id);
CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON public.users (telegram_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);

-- RLS (Row Level Security)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own row" ON public.users;
CREATE POLICY "Users can view own row"
  ON public.users
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR account_id = ('SG-' || UPPER(SUBSTRING(REPLACE(auth.uid()::text, '-', ''), 1, 6)))
  );

DROP POLICY IF EXISTS "Users can insert own row" ON public.users;
CREATE POLICY "Users can insert own row"
  ON public.users
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    OR account_id = ('SG-' || UPPER(SUBSTRING(REPLACE(auth.uid()::text, '-', ''), 1, 6)))
  );

DROP POLICY IF EXISTS "Users can update own row" ON public.users;
CREATE POLICY "Users can update own row"
  ON public.users
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR account_id = ('SG-' || UPPER(SUBSTRING(REPLACE(auth.uid()::text, '-', ''), 1, 6)))
  )
  WITH CHECK (
    auth.uid() = user_id
    OR account_id = ('SG-' || UPPER(SUBSTRING(REPLACE(auth.uid()::text, '-', ''), 1, 6)))
  );

-- Yangi foydalanuvchi ro'yxatdan o'tganda avtomatik `public.users` ga yozish triggeri
CREATE OR REPLACE FUNCTION public.handle_new_auth_user_to_users()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  generated_account_id TEXT;
BEGIN
  generated_account_id := COALESCE(
    NULLIF(UPPER(TRIM(NEW.raw_user_meta_data->>'account_id')), ''),
    'SG-' || UPPER(SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 6))
  );

  INSERT INTO public.users (
    account_id,
    user_id,
    email,
    full_name,
    plan,
    telegram_id,
    is_pro,
    created_at,
    updated_at
  )
  VALUES (
    generated_account_id,
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), 'Foydalanuvchi'),
    CASE WHEN COALESCE((NEW.raw_user_meta_data->>'is_pro')::boolean, FALSE) THEN 'PRO' ELSE 'Standart' END,
    NULL,
    COALESCE((NEW.raw_user_meta_data->>'is_pro')::boolean, FALSE),
    NOW(),
    NOW()
  )
  ON CONFLICT (account_id) DO UPDATE SET
    user_id = COALESCE(public.users.user_id, EXCLUDED.user_id),
    email = COALESCE(NULLIF(EXCLUDED.email, ''), public.users.email),
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.users.full_name),
    updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_users ON auth.users;
CREATE TRIGGER on_auth_user_created_users
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user_to_users();

-- Mavjud auth.users foydalanuvchilarini `public.users` ga ko'chirish (Backfill)
INSERT INTO public.users (
  account_id,
  user_id,
  email,
  full_name,
  plan,
  telegram_id,
  is_pro,
  pro_until,
  created_at,
  updated_at
)
SELECT
  COALESCE(
    NULLIF(UPPER(TRIM(au.raw_user_meta_data->>'account_id')), ''),
    'SG-' || UPPER(SUBSTRING(REPLACE(au.id::text, '-', ''), 1, 6))
  ) AS account_id,
  au.id AS user_id,
  au.email,
  COALESCE(NULLIF(TRIM(au.raw_user_meta_data->>'full_name'), ''), 'Foydalanuvchi') AS full_name,
  CASE WHEN COALESCE((au.raw_user_meta_data->>'is_pro')::boolean, FALSE) THEN 'PRO' ELSE 'Standart' END AS plan,
  NULL::BIGINT AS telegram_id,
  COALESCE((au.raw_user_meta_data->>'is_pro')::boolean, FALSE) AS is_pro,
  CASE
    WHEN NULLIF(TRIM(au.raw_user_meta_data->>'pro_expires_at'), '') IS NOT NULL
      THEN (au.raw_user_meta_data->>'pro_expires_at')::timestamptz
    ELSE NULL
  END AS pro_until,
  COALESCE(au.created_at, NOW()),
  NOW()
FROM auth.users au
ON CONFLICT (account_id) DO UPDATE SET
  user_id = COALESCE(public.users.user_id, EXCLUDED.user_id),
  email = COALESCE(NULLIF(EXCLUDED.email, ''), public.users.email),
  full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.users.full_name),
  updated_at = NOW();

-- Realtime uchun `public.users` jadvalini yoqish
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'users'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
  END IF;
END $$;
