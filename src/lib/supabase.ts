import { createClient } from '@supabase/supabase-js';
import { ProjectData } from '@/types/solar';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://rcurwgkxpiivcfasahfh.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_JVyT166Gyz8pJ-1qN9rY2g_SPM-nsQB';

// Brauzer Cookie va LocalStorage xavfsiz saqlash adapteri (JWT & Cookie Session)
// Sahifa yangilanganda (F5 / Refresh) foydalanuvchi akkauntdan chiqib ketmasligini kafolatlaydi
const customAuthStorage = {
  getItem: (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      const item = localStorage.getItem(key);
      if (item) return item;

      // Agar localStorage da bo'lmasa, Cookie dan qidirish
      const match = document.cookie.match(new RegExp('(^|;\\s*)' + key + '=([^;]*)'));
      if (match) return decodeURIComponent(match[2]);
    } catch (e) {}
    return null;
  },
  setItem: (key: string, value: string): void => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(key, value);
      // Cookie da 30 kunlik xavfsiz JWT sessiya saqlash
      const maxAge = 30 * 24 * 60 * 60; // 30 kun
      document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
    } catch (e) {}
  },
  removeItem: (key: string): void => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(key);
      document.cookie = `${key}=; path=/; max-age=0; SameSite=Lax`;
    } catch (e) {}
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: customAuthStorage,
  },
});

/**
 * Auth (email tasdiqlash / callback) uchun dinamik Redirect URL qaytaradi.
 * Production (Vercel) da joriy domen yoki NEXT_PUBLIC_SITE_URL ishlatiladi;
 * localhost faqat local development muhitida ishlatiladi.
 */
export function getAuthRedirectUrl(path = '/auth/callback'): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const envSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');

  if (typeof window !== 'undefined') {
    const { origin, hostname } = window.location;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
    if (!isLocalhost) {
      return `${origin.replace(/\/+$/, '')}${normalizedPath}`;
    }
    if (envSiteUrl && !envSiteUrl.includes('localhost')) {
      return `${origin.replace(/\/+$/, '')}${normalizedPath}`;
    }
    return `${origin.replace(/\/+$/, '')}${normalizedPath}`;
  }

  if (envSiteUrl) {
    return `${envSiteUrl}${normalizedPath}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/+$/, '')}${normalizedPath}`;
  }
  return `https://solargrid-uz.vercel.app${normalizedPath}`;
}

// Eski noto'g'ri global pro kalitlarini xavfsiz tozalash
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('solargrid_pro_active');
    localStorage.removeItem('solargrid_pro_guest');
    localStorage.removeItem('solargrid_is_pro');
  } catch (e) {}
}

export interface UserProfile {
  id: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
  isPro: boolean;
  proExpiresAt?: string | null;
}

/**
 * Dastlabki render vaqtida (F5 / Refresh) sessiyani bir zumda tiklash
 */
export function getStoredUserSession(): any | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('solargrid_cached_user');
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {}
  return null;
}

export function saveStoredUserSession(user: any | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      localStorage.setItem('solargrid_cached_user', JSON.stringify(user));
      document.cookie = `solargrid_logged_in=true; path=/; max-age=${30 * 24 * 3600}; SameSite=Lax`;
    } else {
      localStorage.removeItem('solargrid_cached_user');
      document.cookie = `solargrid_logged_in=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch (e) {}
}

export function clearStoredUserSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('solargrid_cached_user');
    localStorage.removeItem('solargrid_is_pro');
    document.cookie = `solargrid_logged_in=; path=/; max-age=0; SameSite=Lax`;
  } catch (e) {}
}

/**
 * Numeric/bigint ustunlar uchun xavfsiz konverter (bo'sh satr "" hech qachon yuborilmaydi)
 */
export function toNullableBigInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(String(value).trim());
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function isMinimalUsersSchemaCached(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem('solargrid_users_minimal_schema') === '1';
  } catch {
    return false;
  }
}

function markMinimalUsersSchema(isMinimal: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (isMinimal) {
      sessionStorage.setItem('solargrid_users_minimal_schema', '1');
    } else {
      sessionStorage.removeItem('solargrid_users_minimal_schema');
    }
  } catch {}
}

/**
 * `public.users` jadvaliga xavfsiz upsert:
 * - Bo'sh telegram_id uchun har doim null yuboradi
 * - Bazada faqat (account_id, telegram_id, plan) bo'lsa, 400 xatosini takrorlamasdan minimal sxemada saqlaydi
 */
async function upsertPublicUserRow(
  payload: {
    account_id: string;
    email?: string | null;
    full_name?: string | null;
    plan?: string;
    telegram_id?: unknown;
    is_pro?: boolean;
  },
  forceMinimal?: boolean
) {
  const safeTelegramId = toNullableBigInt(payload.telegram_id);
  const safePlan = payload.plan || (payload.is_pro ? 'PRO' : 'Standart');

  const minimalRow = {
    account_id: payload.account_id,
    telegram_id: safeTelegramId,
    plan: safePlan,
  };

  if (forceMinimal || isMinimalUsersSchemaCached()) {
    const { error: minErr } = await supabase
      .from('users')
      .upsert(minimalRow, { onConflict: 'account_id' });
    if (minErr) {
      console.warn('public.users minimal upsert xatosi:', minErr.message);
    }
    return;
  }

  const extendedRow: Record<string, any> = {
    ...minimalRow,
    email: payload.email || null,
    full_name: payload.full_name || null,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('users')
    .upsert(extendedRow, { onConflict: 'account_id' });

  if (error && (error.code === 'PGRST204' || String(error.message || '').includes('schema cache'))) {
    markMinimalUsersSchema(true);
    const { error: minErr } = await supabase
      .from('users')
      .upsert(minimalRow, { onConflict: 'account_id' });
    if (minErr) {
      console.warn('public.users minimal upsert xatosi:', minErr.message);
    }
  } else if (error) {
    console.warn('public.users upsert xatosi:', error.message);
  }
}

/**
 * Foydalanuvchi uchun unikal va oson nusxalanadigan Account ID (SG-XXXXXX) olish
 */
export function getUserAccountId(user: any): string {
  if (!user?.id) return '';
  if (user.user_metadata?.account_id) {
    return String(user.user_metadata.account_id).toUpperCase();
  }
  return `SG-${String(user.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

/**
 * Supabase `users` jadvalida foydalanuvchi qatori va Account ID mavjudligini kafolatlash
 */
export async function ensureUserProfile(user: any): Promise<string | null> {
  if (!user?.id) return null;
  const accountId = getUserAccountId(user);

  try {
    const { data: existing } = await supabase
      .from('users')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle();

    const hasExtendedCols = existing ? 'email' in existing : false;
    if (existing && !hasExtendedCols) {
      markMinimalUsersSchema(true);
    } else if (existing && hasExtendedCols) {
      markMinimalUsersSchema(false);
    }

    const finalAccountId = existing?.account_id || accountId;
    const isProMeta = !!user.user_metadata?.is_pro;
    const finalPlan = existing?.plan || (isProMeta ? 'PRO' : 'Standart');
    const finalTelegramId = toNullableBigInt(
      existing?.telegram_id ?? user.user_metadata?.telegram_id
    );

    await upsertPublicUserRow(
      {
        account_id: finalAccountId,
        email: user.email || null,
        full_name: user.user_metadata?.full_name || 'Foydalanuvchi',
        plan: finalPlan,
        telegram_id: finalTelegramId,
        is_pro: finalPlan.toUpperCase() === 'PRO' || isProMeta,
      },
      existing ? !hasExtendedCols : undefined
    );

    if (!user.user_metadata?.account_id || user.user_metadata.account_id !== finalAccountId) {
      await supabase.auth.updateUser({
        data: { account_id: finalAccountId },
      });
    }

    return finalAccountId;
  } catch (e) {
    return accountId;
  }
}

/**
 * Foydalanuvchi profilini tahrirlash (Ism, Avatar rasmi va `users` jadvalini yangilash)
 */
export async function updateUserProfile(data: {
  fullName?: string;
  avatarUrl?: string;
}): Promise<{ success: boolean; user?: any; error?: string }> {
  try {
    const { data: currentAuth } = await supabase.auth.getUser();
    const currentUser = currentAuth?.user;
    const accountId = getUserAccountId(currentUser);

    const metadataUpdate: Record<string, any> = {};
    if (data.fullName !== undefined) metadataUpdate.full_name = data.fullName.trim();
    if (data.avatarUrl !== undefined) metadataUpdate.avatar_url = data.avatarUrl.trim();
    if (accountId) metadataUpdate.account_id = accountId;

    const { data: result, error } = await supabase.auth.updateUser({
      data: metadataUpdate,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const updatedUser = result.user || currentUser;
    if (updatedUser?.id) {
      try {
        await upsertPublicUserRow({
          account_id: getUserAccountId(updatedUser),
          email: updatedUser.email || null,
          full_name:
            data.fullName !== undefined
              ? data.fullName.trim()
              : updatedUser.user_metadata?.full_name || 'Foydalanuvchi',
          plan: updatedUser.user_metadata?.is_pro ? 'PRO' : 'Standart',
          telegram_id: toNullableBigInt(updatedUser.user_metadata?.telegram_id),
          is_pro: !!updatedUser.user_metadata?.is_pro,
        });
      } catch (dbErr) {
        console.warn('Users jadvalini yangilashda ogohlantirish:', dbErr);
      }

      saveStoredUserSession(updatedUser);
      return { success: true, user: updatedUser };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Profilni yangilashda xatolik' };
  }
}

export interface ProDetails {
  isPro: boolean;
  expiresAt: string | null;
  daysRemaining: number;
  isExpiringSoon: boolean;
  isExpired: boolean;
  monthsCount: number;
  tokens?: number;
}

/**
 * Foydalanuvchi PRO statusi va muddatini to'liq tekshirish
 * Supabase auth metadata va profiles jadvalidan sinxron tekshiradi
 * Muddat o'tgan bo'lsa avtomatik is_pro = false qilinadi!
 */
export async function getUserProDetails(userId?: string): Promise<ProDetails> {
  const defaultRes: ProDetails = {
    isPro: false,
    expiresAt: null,
    daysRemaining: 0,
    isExpiringSoon: false,
    isExpired: false,
    monthsCount: 0,
    tokens: 0,
  };

  if (typeof window === 'undefined' || !userId) return defaultRes;

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.id !== userId) return defaultRes;

    const metadata = user.user_metadata || {};
    let rawIsPro = !!metadata.is_pro;
    let expiresAtStr = metadata.pro_expires_at || null;
    let monthsCount = Number(metadata.pro_months_count || 0);
    let tokens = Number(metadata.pro_tokens || (rawIsPro ? 1000 : 0));

    // Supabase `users` jadvali mavjud bo'lsa tekshirish
    const accountId = getUserAccountId(user);
    try {
      const { data: userRow } = await supabase
        .from('users')
        .select('*')
        .eq('account_id', accountId)
        .maybeSingle();

      if (userRow) {
        if (String(userRow.plan || '').toUpperCase() === 'PRO') {
          rawIsPro = true;
        } else if (userRow.is_pro !== undefined) {
          rawIsPro = !!userRow.is_pro;
        }
        if (userRow.pro_until) expiresAtStr = userRow.pro_until;
        if (userRow.pro_months_count) monthsCount = Number(userRow.pro_months_count);
        if (userRow.pro_tokens) tokens = Number(userRow.pro_tokens);
      }
    } catch (e) {
      // users jadvali o'qilmasa metadata asos bo'ladi
    }

    if (!rawIsPro) {
      localStorage.setItem(`solargrid_pro_user_${userId}`, 'false');
      return { ...defaultRes, monthsCount, tokens };
    }

    if (expiresAtStr) {
      const now = new Date();
      const expiresDate = new Date(expiresAtStr);

      // Agar muddati tugagan bo'lsa
      if (now > expiresDate) {
        localStorage.setItem(`solargrid_pro_user_${userId}`, 'false');
        // Supabase da is_pro ni false ga tushirish
        supabase.auth.updateUser({
          data: { is_pro: false },
        }).catch(() => {});

        try {
          supabase
            .from('users')
            .update({ plan: 'Standart' })
            .eq('account_id', accountId)
            .then(() => {});
        } catch (e) {}

        return {
          isPro: false,
          expiresAt: expiresAtStr,
          daysRemaining: 0,
          isExpiringSoon: false,
          isExpired: true,
          monthsCount,
          tokens: 0,
        };
      }

      // Hali muddati bor
      const diffMs = expiresDate.getTime() - now.getTime();
      const daysRemaining = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      const isExpiringSoon = daysRemaining <= 3;

      localStorage.setItem(`solargrid_pro_user_${userId}`, 'true');

      return {
        isPro: true,
        expiresAt: expiresAtStr,
        daysRemaining,
        isExpiringSoon,
        isExpired: false,
        monthsCount,
        tokens,
      };
    }

    // Agar expiresAt ko'rsatilmagan bo'lsa, lekin is_pro true bo'lsa
    localStorage.setItem(`solargrid_pro_user_${userId}`, 'true');
    return {
      isPro: true,
      expiresAt: null,
      daysRemaining: 30,
      isExpiringSoon: false,
      isExpired: false,
      monthsCount,
      tokens,
    };
  } catch (err) {
    console.warn('Pro tafsilotlarini olishda ogohlantirish:', err);
    return defaultRes;
  }
}

/**
 * Foydalanuvchi PRO statusini tekshirish
 */
export async function getUserProStatus(userId?: string): Promise<boolean> {
  if (typeof window === 'undefined' || !userId) return false;
  const details = await getUserProDetails(userId);
  return details.isPro;
}

/**
 * PRO statusini faollashtirish
 * Muddat 30 kunga belgilanadi, tokenlar to'ldiriladi va Supabase bazasiga saqlanadi
 */
export async function activateProStatus(
  userId?: string,
  referenceCode?: string,
  paymentMethod?: 'uzcard' | 'click' | 'payme'
): Promise<boolean> {
  if (typeof window === 'undefined' || !userId) return false;

  try {
    const userProKey = `solargrid_pro_user_${userId}`;
    localStorage.setItem(userProKey, 'true');

    // 30 kunlik muddat hisoblash
    const expiresDate = new Date();
    expiresDate.setDate(expiresDate.getDate() + 30);
    const expiresAtStr = expiresDate.toISOString();

    const { data: { user } } = await supabase.auth.getUser();
    const currentMonths = Number(user?.user_metadata?.pro_months_count || 0) + 1;

    // Supabase auth metadatasiga yozish
    if (user && user.id === userId) {
      const { data: updated } = await supabase.auth.updateUser({
        data: {
          is_pro: true,
          pro_expires_at: expiresAtStr,
          pro_months_count: currentMonths,
          pro_tokens: 1000,
          pro_activated_at: new Date().toISOString(),
          payment_ref: referenceCode || 'UZCARD_ACTIVATION',
          payment_method: paymentMethod || 'uzcard',
        },
      });

      if (updated?.user) {
        saveStoredUserSession(updated.user);
      }
    }

    // Supabase `users` jadvaliga ham sinxron saqlash
    try {
      const accountId = user ? getUserAccountId(user) : `SG-${String(userId).replace(/-/g, '').slice(0, 6).toUpperCase()}`;
      await upsertPublicUserRow({
        account_id: accountId,
        email: user?.email || null,
        full_name: user?.user_metadata?.full_name || null,
        plan: 'PRO',
        telegram_id: toNullableBigInt(user?.user_metadata?.telegram_id),
        is_pro: true,
      });
    } catch (dbErr) {
      console.warn('Users jadvaliga yozishda eslatma:', dbErr);
    }

    return true;
  } catch (err) {
    console.error('PRO aktivlashtirishda xatolik:', err);
    return true;
  }
}

function isProjectsTableMissing(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem('solargrid_projects_table_missing') === '1';
  } catch {
    return false;
  }
}

function markProjectsTableMissing(error: any) {
  if (typeof window === 'undefined' || !error) return;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  if (code === 'PGRST205' || code === '42P01' || msg.includes('schema cache') || msg.includes('not found')) {
    try {
      sessionStorage.setItem('solargrid_projects_table_missing', '1');
    } catch {}
  }
}

/**
 * Loyihalarni Supabase bulut bazasiga sinxronizatsiya qilish (Multi-Roof qo'llab-quvvatlanadi)
 */
export async function syncProjectsToCloud(userId: string, projects: ProjectData[]): Promise<boolean> {
  if (!userId || !projects || projects.length === 0 || isProjectsTableMissing()) return false;

  try {
    const payload = projects.map((p) => ({
      id: p.id,
      user_id: userId,
      project_name: p.projectName,
      client_name: p.clientName,
      address: p.address || '',
      roof_data: p.roof,
      roofs_data: p.roofs || [p.roof],
      active_roof_id: p.activeRoofId || p.roof?.id,
      panels_data: p.panels,
      financial_data: p.financialSettings,
      updated_at: p.updatedAt || new Date().toISOString(),
    }));

    const { error } = await supabase.from('projects').upsert(payload, { onConflict: 'id' });
    if (error) {
      markProjectsTableMissing(error);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Loyihalarni Supabase bulut bazasidan yuklash (Multi-Roof tiklanadi)
 */
export function ensureProjectRoofsFromData(item: any): ProjectData {
  const rawRoofs = item.roofs_data || (item.roof_data ? [item.roof_data] : []);
  const roofs = rawRoofs.length > 0 ? rawRoofs : [{
    id: 'roof-1',
    name: '1-Tom (Janub)',
    width: 1200,
    height: 800,
    pitch: 32,
    azimuth: 180,
    tiltAngle: 30,
    material: 'metal_sheet',
  }];

  const activeRoofId = item.active_roof_id || roofs[0].id;
  const activeRoof = roofs.find((r: any) => r.id === activeRoofId) || roofs[0];

  return {
    id: item.id,
    version: '1.0',
    projectName: item.project_name || 'Loyiha',
    clientName: item.client_name || 'Mijoz',
    clientPhone: item.client_phone || '',
    address: item.address || '',
    roof: activeRoof,
    roofs,
    activeRoofId,
    panels: item.panels_data || [],
    financialSettings: item.financial_data,
    createdAt: item.created_at || new Date().toISOString(),
    updatedAt: item.updated_at || new Date().toISOString(),
  };
}

export async function fetchProjectsFromCloud(userId: string): Promise<ProjectData[] | null> {
  if (!userId || isProjectsTableMissing()) return null;

  try {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) {
      markProjectsTableMissing(error);
      return null;
    }
    if (!data || data.length === 0) return null;

    return data.map((item: any) => ensureProjectRoofsFromData(item));
  } catch {
    return null;
  }
}
