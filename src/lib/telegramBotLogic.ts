import { supabaseAdmin } from './supabaseAdmin';

const TELEGRAM_BOT_TOKEN =
  process.env.TELEGRAM_BOT_TOKEN || '9272360178:AAFwtCPYDyLwsc7nHXPb0ZMf8x1YW8LKv_4';
const ENV_ADMIN_ID =
  process.env.ADMIN_TELEGRAM_ID || process.env.TELEGRAM_ADMIN_CHAT_ID || '2067464475';
const ADMIN_USERNAME = (process.env.ADMIN_TELEGRAM_USERNAME || 'A_Husanboyev')
  .replace('@', '')
  .toLowerCase();

let dynamicAdminChatId: number | string = ENV_ADMIN_ID;
const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;

// Karta va narx sozlamalari (env orqali oson o'zgartiriladi)
export const PAYMENT_CARD = '5614 6887 1438 0671';
export const PAYMENT_CARD_HOLDER = 'M.S';
export const PRO_PRICE_UZS = Number(process.env.PRO_PRICE_UZS || 99000);

export type BotLang = 'uz' | 'ru' | 'en';

export interface UserAccountInfo {
  id: string;
  accountId: string;
  email: string;
  fullName: string;
  isPro: boolean;
  proUntil?: string | null;
}

export interface UserBotSession {
  chatId: number;
  lang: BotLang;
  step: 'SELECT_LANG' | 'ENTER_ID' | 'CONFIRM_ACCOUNT' | 'WAITING_RECEIPT' | 'COMPLETED';
  pendingStartParam?: string;
  accountData?: UserAccountInfo;
}

const sessionsMap = new Map<number, UserBotSession>();

export function getSession(chatId: number): UserBotSession {
  let session = sessionsMap.get(chatId);
  if (!session) {
    session = {
      chatId,
      lang: 'uz',
      step: 'SELECT_LANG',
    };
    sessionsMap.set(chatId, session);
  }
  return session;
}

export function updateSession(chatId: number, update: Partial<UserBotSession>): UserBotSession {
  const current = getSession(chatId);
  const updated = { ...current, ...update };
  sessionsMap.set(chatId, updated);
  return updated;
}

export async function tgCall(method: string, payload: any) {
  if (!TELEGRAM_BOT_TOKEN) return null;
  try {
    const res = await fetch(`${TELEGRAM_API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    console.error(`Telegram API xatosi (${method}):`, err);
    return null;
  }
}

export async function sendMessage(chatId: number | string, text: string, replyMarkup?: any) {
  return tgCall('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: replyMarkup,
  });
}

export async function sendPhoto(
  chatId: number | string,
  photoFileId: string,
  caption: string,
  replyMarkup?: any
) {
  return tgCall('sendPhoto', {
    chat_id: chatId,
    photo: photoFileId,
    caption,
    parse_mode: 'HTML',
    reply_markup: replyMarkup,
  });
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string) {
  return tgCall('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text,
  });
}

export async function editMessageText(
  chatId: number | string,
  messageId: number,
  text: string,
  replyMarkup?: any
) {
  return tgCall('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    reply_markup: replyMarkup,
  });
}

export async function editMessageCaption(
  chatId: number | string,
  messageId: number,
  caption: string,
  replyMarkup?: any
) {
  return tgCall('editMessageCaption', {
    chat_id: chatId,
    message_id: messageId,
    caption,
    parse_mode: 'HTML',
    reply_markup: replyMarkup,
  });
}

export function formatUzs(amount: number): string {
  return amount.toLocaleString('ru-RU').replace(/,/g, ' ') + " so'm";
}

function deriveAccountId(userId: string): string {
  return `SG-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

async function getAdminChatId(): Promise<string | number> {
  if (dynamicAdminChatId) return dynamicAdminChatId;
  try {
    const { data } = await supabaseAdmin
      .from('bot_settings')
      .select('value')
      .eq('key', 'admin_chat_id')
      .maybeSingle();
    if (data?.value) {
      dynamicAdminChatId = data.value;
      return data.value;
    }
  } catch (e) {}
  return ENV_ADMIN_ID || '2067464475';
}

async function saveAdminChatIdIfMatch(msg: any) {
  const username = msg.from?.username?.toLowerCase();
  const chatId = msg.chat?.id;
  if (!chatId) return;

  if (username === ADMIN_USERNAME || String(chatId) === String(ENV_ADMIN_ID)) {
    dynamicAdminChatId = chatId;
    try {
      await supabaseAdmin.from('bot_settings').upsert({
        key: 'admin_chat_id',
        value: String(chatId),
        updated_at: new Date().toISOString(),
      });
    } catch (e) {}
  }
}

export const BOT_TEXTS = {
  uz: {
    welcome:
      `☀️ <b>SolarGrid PRO Rasmiy Botiga Xush Kelibsiz!</b>\n\n` +
      `Iltimos, muloqot tilini tanlang:\n` +
      `Пожалуйста, выберите язык:\n` +
      `Please select a language:`,
    langSelected: `🇺🇿 <b>O‘zbekcha tanlandi.</b>`,
    enterId: `🆔 Iltimos, saytdagi akkauntingizda ko‘rsatilgan <b>ID raqamingizni</b> yuboring (masalan: <code>SG-A1B2C3</code>):`,
    notFound: (term: string) =>
      `⚠️ <b>"<code>${term}</code>" ID raqami bo‘yicha akkaunt topilmadi.</b>\n\n` +
      `Iltimos, saytga kirib Profilingizdagi <b>Akkaunt ID</b> raqamini tekshiring va qaytadan yuboring:\n` +
      `👉 <a href="https://solargrid-uz.vercel.app">https://solargrid-uz.vercel.app</a>`,
    confirmAccount: (name: string, email: string, accountId: string) =>
      `🔍 <b>Akkaunt topildi! Bu sizmisiz?</b>\n\n` +
      `🆔 <b>ID:</b> <code>${accountId}</code>\n` +
      `👤 <b>Ism:</b> ${name}\n` +
      `📧 <b>Email:</b> <code>${email}</code>\n\n` +
      `Tasdiqlash uchun quyidagi tugmalardan birini tanlang:`,
    btnConfirm: `✅ Ha, bu men`,
    btnReject: `❌ Yo‘q, boshqa ID`,
    retryIdMsg: `🔄 Tushunarli! Iltimos, saytdagi profilingizdan to‘g‘ri <b>Akkaunt ID</b> raqamingizni tekshirib qaytadan yuboring:`,
    paymentInfo: (priceStr: string) =>
      `⭐️ <b>SolarGrid PRO — Tarif va To‘lov Ma’lumotlari</b>\n\n` +
      `✅ <b>Akkaunt tasdiqlandi!</b>\n\n` +
      `📦 <b>Tarif imkoniyatlari:</b>\n` +
      `• Cheksiz loyihalar va papkalar boshqaruvi\n` +
      `• AI Avto-terish va simmetrik optimizatsiya\n` +
      `• PDF Montaj chizmasi va batafsil smeta eksporti\n\n` +
      `💰 <b>PRO obuna narxi:</b> <b>${priceStr}</b> (30 kun)\n` +
      `💳 <b>To‘lov kartasi:</b> <code>${PAYMENT_CARD}</code>\n` +
      `👤 <b>Karta egasi:</b> <b>${PAYMENT_CARD_HOLDER}</b>\n\n` +
      `📌 <i>Ushbu kartaga to‘lovni amalga oshiring va to‘lov chekini (skrinshotini) rasm ko‘rinishida shu yerga yuboring.</i>`,
    receiptReceived:
      `✅ <b>So‘rovingiz qabul qilindi!</b> Admin tasdiqlashini kuting.\n` +
      `Savollar bo‘lsa: @A_Husanboyev`,
    sendPhotoReminder: `📸 Iltimos, to‘lov chekini (skrinshotini) <b>rasm (photo)</b> ko‘rinishida yuboring.`,
    proApprovedUser:
      `🎉 <b>Tabriklaymiz! To‘lovingiz tasdiqlandi va akkauntingiz PRO rejimiga o‘tkazildi!</b>\n\n` +
      `Endi <a href="https://solargrid-uz.vercel.app">SolarGrid</a> saytiga kirib barcha PRO imkoniyatlardan cheklovsiz foydalanishingiz mumkin! ☀️`,
    proRejectedUser:
      `❌ <b>Afsuski, to‘lovingiz rad etildi.</b>\n\n` +
      `Ma’lumot uchun admin bilan bog‘laning: @A_Husanboyev`,
  },
  ru: {
    welcome: `☀️ <b>Добро пожаловать в официальный бот SolarGrid PRO!</b>\n\nПожалуйста, выберите язык:`,
    langSelected: `🇷🇺 <b>Выбран русский язык.</b>`,
    enterId: `🆔 Пожалуйста, отправьте ваш <b>Account ID</b>, указанный в профиле на сайте (например: <code>SG-A1B2C3</code>):`,
    notFound: (term: string) =>
      `⚠️ <b>Аккаунт с ID "<code>${term}</code>" не найден.</b>\n\n` +
      `Проверьте ваш <b>Account ID</b> в профиле на сайте и отправьте его снова:\n` +
      `👉 <a href="https://solargrid-uz.vercel.app">https://solargrid-uz.vercel.app</a>`,
    confirmAccount: (name: string, email: string, accountId: string) =>
      `🔍 <b>Аккаунт найден! Это вы?</b>\n\n` +
      `🆔 <b>ID:</b> <code>${accountId}</code>\n` +
      `👤 <b>Имя:</b> ${name}\n` +
      `📧 <b>Email:</b> <code>${email}</code>\n\n` +
      `Выберите один из вариантов ниже:`,
    btnConfirm: `✅ Да, это я`,
    btnReject: `❌ Нет, другой ID`,
    retryIdMsg: `🔄 Хорошо! Пожалуйста, проверьте ваш правильный <b>Account ID</b> на сайте и отправьте его снова:`,
    paymentInfo: (priceStr: string) =>
      `⭐️ <b>SolarGrid PRO — Тарифы и реквизиты оплаты</b>\n\n` +
      `✅ <b>Аккаунт подтвержден!</b>\n\n` +
      `📦 <b>Возможности тарифа:</b>\n` +
      `• Неограниченные проекты и папки\n` +
      `• AI Авто-расстановка и оптимизация\n` +
      `• Экспорт PDF монтажной схемы и сметы\n\n` +
      `💰 <b>Стоимость PRO:</b> <b>${priceStr}</b> (30 дней)\n` +
      `💳 <b>Номер карты:</b> <code>${PAYMENT_CARD}</code>\n` +
      `👤 <b>Владелец карты:</b> <b>${PAYMENT_CARD_HOLDER}</b>\n\n` +
      `📌 <i>Оплатите указанную сумму на эту карту и отправьте чек (скриншот) в виде фотографии сюда.</i>`,
    receiptReceived:
      `✅ <b>Ваш запрос принят!</b> Ожидайте подтверждения администратора.\n` +
      `По вопросам: @A_Husanboyev`,
    sendPhotoReminder: `📸 Пожалуйста, отправьте чек об оплате в виде <b>фотографии (скриншота)</b>.`,
    proApprovedUser:
      `🎉 <b>Поздравляем! Ваш платеж подтвержден, и ваш аккаунт переведен в режим PRO!</b>\n\n` +
      `Теперь вы можете зайти на <a href="https://solargrid-uz.vercel.app">SolarGrid</a> и пользоваться всеми функциями PRO без ограничений! ☀️`,
    proRejectedUser:
      `❌ <b>К сожалению, ваш платеж был отклонен.</b>\n\n` +
      `Для уточнения свяжитесь с администратором: @A_Husanboyev`,
  },
  en: {
    welcome: `☀️ <b>Welcome to the Official SolarGrid PRO Bot!</b>\n\nPlease select your language:`,
    langSelected: `🇬🇧 <b>English selected.</b>`,
    enterId: `🆔 Please send your <b>Account ID</b> shown in your website profile (e.g. <code>SG-A1B2C3</code>):`,
    notFound: (term: string) =>
      `⚠️ <b>No account found with ID "<code>${term}</code>".</b>\n\n` +
      `Please check your <b>Account ID</b> in your website profile and try again:\n` +
      `👉 <a href="https://solargrid-uz.vercel.app">https://solargrid-uz.vercel.app</a>`,
    confirmAccount: (name: string, email: string, accountId: string) =>
      `🔍 <b>Account found! Is this you?</b>\n\n` +
      `🆔 <b>ID:</b> <code>${accountId}</code>\n` +
      `👤 <b>Name:</b> ${name}\n` +
      `📧 <b>Email:</b> <code>${email}</code>\n\n` +
      `Please confirm below:`,
    btnConfirm: `✅ Yes, it's me`,
    btnReject: `❌ No, another ID`,
    retryIdMsg: `🔄 Got it! Please check your correct <b>Account ID</b> in your website profile and send it again:`,
    paymentInfo: (priceStr: string) =>
      `⭐️ <b>SolarGrid PRO — Plans & Payment Details</b>\n\n` +
      `✅ <b>Account confirmed!</b>\n\n` +
      `📦 <b>PRO Features:</b>\n` +
      `• Unlimited projects & folders\n` +
      `• AI Smart Layout & symmetric optimization\n` +
      `• PDF Mounting schematic & cost estimate export\n\n` +
      `💰 <b>PRO Price:</b> <b>${priceStr}</b> (30 days)\n` +
      `💳 <b>Card number:</b> <code>${PAYMENT_CARD}</code>\n` +
      `👤 <b>Cardholder:</b> <b>${PAYMENT_CARD_HOLDER}</b>\n\n` +
      `📌 <i>Transfer the amount to this card and send the payment receipt (screenshot) as a photo here.</i>`,
    receiptReceived:
      `✅ <b>Your request has been received!</b> Please wait for admin approval.\n` +
      `For questions: @A_Husanboyev`,
    sendPhotoReminder: `📸 Please send your payment receipt as a <b>photo/screenshot</b>.`,
    proApprovedUser:
      `🎉 <b>Congratulations! Your payment has been approved and your account is now PRO!</b>\n\n` +
      `Visit <a href="https://solargrid-uz.vercel.app">SolarGrid</a> to enjoy all PRO features! ☀️`,
    proRejectedUser:
      `❌ <b>Unfortunately, your payment was rejected.</b>\n\n` +
      `Please contact the admin for details: @A_Husanboyev`,
  },
};

function toNullableBigInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(String(value).trim());
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

async function upsertPublicUserRow(payload: {
  account_id: string;
  user_id?: string | null;
  email?: string | null;
  full_name?: string | null;
  plan?: string;
  telegram_id?: unknown;
  is_pro?: boolean;
  pro_until?: string | null;
  pro_months_count?: number;
  pro_tokens?: number;
}) {
  const safeTelegramId = toNullableBigInt(payload.telegram_id);
  const safePlan = payload.plan || (payload.is_pro ? 'PRO' : 'Standart');

  const fullRow: Record<string, any> = {
    account_id: payload.account_id,
    telegram_id: safeTelegramId,
    plan: safePlan,
  };
  if (payload.user_id !== undefined) fullRow.user_id = payload.user_id;
  if (payload.email !== undefined) fullRow.email = payload.email || null;
  if (payload.full_name !== undefined) fullRow.full_name = payload.full_name || null;
  if (payload.is_pro !== undefined) fullRow.is_pro = payload.is_pro;
  if (payload.pro_until !== undefined) fullRow.pro_until = payload.pro_until;
  if (payload.pro_months_count !== undefined) fullRow.pro_months_count = payload.pro_months_count;
  if (payload.pro_tokens !== undefined) fullRow.pro_tokens = payload.pro_tokens;
  fullRow.updated_at = new Date().toISOString();

  const { error } = await supabaseAdmin.from('users').upsert(fullRow, { onConflict: 'account_id' });
  if (error && (error.code === 'PGRST204' || String(error.message || '').includes('schema cache'))) {
    const { error: minErr } = await supabaseAdmin.from('users').upsert(
      {
        account_id: payload.account_id,
        telegram_id: safeTelegramId,
        plan: safePlan,
      },
      { onConflict: 'account_id' }
    );
    if (minErr) {
      console.error('[Bot] public.users minimal upsert error:', minErr);
    }
  } else if (error) {
    console.error('[Bot] public.users upsert error:', error);
  }
}

export interface LookupResult {
  account: UserAccountInfo | null;
  errorMessage?: string | null;
}

/**
 * Supabase `users` va `auth.users` dan Account ID (SG-XXXXXX yoki UUID) bo'yicha foydalanuvchini topish
 * Service Role Key bilan ishlaydi (RLS cheklovlarisiz)
 */
export async function findUserWithStatus(term: string): Promise<LookupResult> {
  try {
    const rawTerm = term.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!rawTerm) return { account: null };

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const msg =
        'SUPABASE_SERVICE_ROLE_KEY muhit o‘zgaruvchisi topilmadi (Vercel Environment Variables ni tekshiring).';
      console.error('[Bot]', msg);
      return { account: null, errorMessage: msg };
    }

    const normalizedId = rawTerm.replace(/\s+/g, '').toUpperCase();
    const rawCode = normalizedId.replace(/^SG-/, '');
    const sgId = `SG-${rawCode}`;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTerm);

    // 1. `public.users` jadvalidan `account_id` (yoki `user_id`) bo'yicha qidirish
    const { data: userRow, error: userQueryError } = isUuid
      ? await supabaseAdmin.from('users').select('*').eq('user_id', rawTerm.toLowerCase()).maybeSingle()
      : await supabaseAdmin.from('users').select('*').ilike('account_id', sgId).maybeSingle();

    if (userQueryError) {
      console.error('Supabase lookup error:', userQueryError);
    }

    // 2. Auth foydalanuvchilarini tekshirish (UUID boshi `d7aade` bo'yicha fallback ham qo'llab-quvvatlanadi)
    const { data, error: listUsersError } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (listUsersError) {
      console.error('Supabase auth.admin.listUsers error:', listUsersError);
    }

    const authUsers = data?.users || [];
    const matchedAuth = authUsers.find((u) => {
      const derived = deriveAccountId(u.id);
      const metaId = String(u.user_metadata?.account_id || '').trim().toUpperCase();
      return (
        u.id.toLowerCase() === rawTerm.toLowerCase() ||
        (rawCode.length >= 6 && u.id.toLowerCase().startsWith(rawCode.toLowerCase())) ||
        derived === normalizedId ||
        derived === sgId ||
        (metaId && (metaId === normalizedId || metaId === sgId)) ||
        (userRow?.user_id && u.id === userRow.user_id)
      );
    });

    if (userRow && userRow.account_id) {
      const resolvedId = userRow.user_id || matchedAuth?.id || userRow.account_id;
      const meta = matchedAuth?.user_metadata || {};
      const isPro =
        String(userRow.plan || '').toUpperCase() === 'PRO' ||
        !!userRow.is_pro ||
        !!meta.is_pro;

      return {
        account: {
          id: resolvedId,
          accountId: userRow.account_id,
          email: userRow.email || matchedAuth?.email || '',
          fullName: userRow.full_name || meta.full_name || 'Foydalanuvchi',
          isPro,
          proUntil: userRow.pro_until || meta.pro_expires_at || null,
        },
      };
    }

    if (userQueryError && listUsersError) {
      return {
        account: null,
        errorMessage: `Supabase ulanish xatosi (${userQueryError.code || 'ERR'}): ${userQueryError.message}`,
      };
    }

    if (!matchedAuth) {
      if (userQueryError) {
        return {
          account: null,
          errorMessage: `Supabase qidiruv xatosi (${userQueryError.code || 'ERR'}): ${userQueryError.message}`,
        };
      }
      console.warn(
        `[Bot] User not found in public.users (account_id="${sgId}") or auth.users for input "${rawTerm}"`
      );
      return { account: null };
    }

    const metadata = matchedAuth.user_metadata || {};
    const resolvedAccountId = metadata.account_id || deriveAccountId(matchedAuth.id);
    const isPro = !!metadata.is_pro;

    // `auth.users` dan topilgan foydalanuvchini `public.users` jadvaliga ham saqlab qo'yamiz
    await upsertPublicUserRow({
      account_id: resolvedAccountId,
      user_id: matchedAuth.id,
      email: matchedAuth.email || null,
      full_name: metadata.full_name || 'Foydalanuvchi',
      plan: isPro ? 'PRO' : 'Standart',
      telegram_id: toNullableBigInt(metadata.telegram_id),
      is_pro: isPro,
      pro_until: metadata.pro_expires_at || null,
    });

    return {
      account: {
        id: matchedAuth.id,
        accountId: resolvedAccountId,
        email: matchedAuth.email || '',
        fullName: metadata.full_name || 'Foydalanuvchi',
        isPro,
        proUntil: metadata.pro_expires_at || null,
      },
    };
  } catch (err: any) {
    console.error('[Bot] findUserInSupabase unexpected error:', err);
    return { account: null, errorMessage: err?.message || 'Kutilmagan server xatosi' };
  }
}

export async function findUserInSupabase(term: string): Promise<UserAccountInfo | null> {
  const res = await findUserWithStatus(term);
  return res.account;
}

/**
 * Foydalanuvchining Telegram ID sini akkauntiga bog'lash
 */
export async function linkTelegramIdToUser(userId: string, telegramChatId: number | string) {
  try {
    const safeTgId = toNullableBigInt(telegramChatId);
    const tgIdStr = safeTgId !== null ? String(safeTgId) : null;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);

    let existingMeta: Record<string, any> = {};
    let email: string | null = null;
    let accountId = isUuid ? deriveAccountId(userId) : userId.toUpperCase();

    if (isUuid) {
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
      existingMeta = userData?.user?.user_metadata || {};
      email = userData?.user?.email || null;
      accountId = existingMeta.account_id || deriveAccountId(userId);
    }

    await upsertPublicUserRow({
      account_id: accountId,
      user_id: isUuid ? userId : null,
      email,
      full_name: existingMeta.full_name || 'Foydalanuvchi',
      plan: existingMeta.is_pro ? 'PRO' : 'Standart',
      telegram_id: safeTgId,
      is_pro: !!existingMeta.is_pro,
    });

    if (isUuid) {
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMeta,
          account_id: accountId,
          telegram_id: tgIdStr,
        },
      });
    }
  } catch (err) {
    console.error('[Bot] linkTelegramIdToUser error:', err);
  }
}

/**
 * Supabase `users` va `auth.users` da foydalanuvchiga PRO status berish
 */
export async function setProStatusInSupabase(
  userId: string,
  isPro: boolean,
  amountPaid?: number,
  telegramId?: string | null
) {
  try {
    const now = new Date();
    const nowIso = now.toISOString();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);

    let existingMeta: Record<string, any> = {};
    let userEmail: string | null = null;
    let accountId = isUuid ? deriveAccountId(userId) : userId.toUpperCase();

    if (isUuid) {
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
      existingMeta = userData?.user?.user_metadata || {};
      userEmail = userData?.user?.email || existingMeta.email || null;
      accountId = existingMeta.account_id || deriveAccountId(userId);
    }

    const safeTgId = toNullableBigInt(telegramId ?? existingMeta.telegram_id);

    if (!isPro) {
      await upsertPublicUserRow({
        account_id: accountId,
        user_id: isUuid ? userId : null,
        email: userEmail,
        full_name: existingMeta.full_name || null,
        plan: 'Standart',
        telegram_id: safeTgId,
        is_pro: false,
      });

      if (isUuid) {
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          user_metadata: { ...existingMeta, is_pro: false },
        });
      }
      return { success: true, expiresAt: null };
    }

    const currentMonths = Number(existingMeta.pro_months_count || 0);
    const currentExpiry = existingMeta.pro_expires_at ? new Date(existingMeta.pro_expires_at) : null;

    let newExpiryDate = new Date();
    if (currentExpiry && currentExpiry > now) {
      newExpiryDate = new Date(currentExpiry);
    }
    newExpiryDate.setDate(newExpiryDate.getDate() + 30);
    const newExpiryIso = newExpiryDate.toISOString();

    await upsertPublicUserRow({
      account_id: accountId,
      user_id: isUuid ? userId : null,
      email: userEmail,
      full_name: existingMeta.full_name || 'Foydalanuvchi',
      plan: 'PRO',
      telegram_id: safeTgId,
      is_pro: true,
      pro_until: newExpiryIso,
      pro_months_count: currentMonths + 1,
      pro_tokens: 1000,
    });

    if (isUuid) {
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMeta,
          account_id: accountId,
          telegram_id: safeTgId !== null ? String(safeTgId) : null,
          is_pro: true,
          pro_activated_at: nowIso,
          pro_expires_at: newExpiryIso,
          pro_months_count: currentMonths + 1,
          pro_tokens: 1000,
          last_payment_amount: amountPaid || PRO_PRICE_UZS,
          payment_verified_via: 'telegram_bot',
          payment_verified_at: nowIso,
        },
      });

      if (authError) {
        console.error('[Bot] Supabase auth update PRO error:', authError);
        return { success: false, expiresAt: null };
      }
    }

    return { success: true, expiresAt: newExpiryIso };
  } catch (err) {
    console.error('[Bot] setProStatusInSupabase error:', err);
    return { success: false, expiresAt: null };
  }
}

export async function sendLanguageSelection(chatId: number, startParam?: string) {
  const suffix = startParam ? `:${startParam}` : '';
  const keyboard = {
    inline_keyboard: [
      [
        { text: '🇺🇿 O‘zbekcha', callback_data: `lang_uz${suffix}` },
        { text: '🇷🇺 Русский', callback_data: `lang_ru${suffix}` },
        { text: '🇬🇧 English', callback_data: `lang_en${suffix}` },
      ],
    ],
  };

  await sendMessage(chatId, BOT_TEXTS.uz.welcome, keyboard);
}

export async function showAccountConfirmation(chatId: number, account: UserAccountInfo, lang: BotLang) {
  const t = BOT_TEXTS[lang] || BOT_TEXTS.uz;

  const keyboard = {
    inline_keyboard: [
      [
        { text: t.btnConfirm, callback_data: `confirm_acc:${account.id}:${lang}` },
        { text: t.btnReject, callback_data: `reject_acc:${lang}` },
      ],
    ],
  };

  await sendMessage(
    chatId,
    t.confirmAccount(account.fullName || 'Foydalanuvchi', account.email, account.accountId),
    keyboard
  );
}

export async function handleTelegramUpdate(update: any) {
  try {
    // 1. Callback query
    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = cq.message.chat.id;
      const data = cq.data as string;
      const session = getSession(chatId);

      await answerCallbackQuery(cq.id);

      // A) Til tanlash (`lang_uz` yoki `lang_uz:<ID>`)
      if (data.startsWith('lang_')) {
        const [langPart, paramId] = data.split(':');
        const lang = (langPart.replace('lang_', '') || 'uz') as BotLang;
        const t = BOT_TEXTS[lang] || BOT_TEXTS.uz;

        updateSession(chatId, { lang, step: 'ENTER_ID' });
        await sendMessage(chatId, t.langSelected);

        const lookupId = paramId || session.pendingStartParam;
        let account = session.accountData;
        if (!account && lookupId) {
          account = (await findUserInSupabase(lookupId)) || undefined;
          if (account) updateSession(chatId, { accountData: account });
        }

        if (account) {
          updateSession(chatId, { step: 'CONFIRM_ACCOUNT' });
          await showAccountConfirmation(chatId, account, lang);
        } else {
          await sendMessage(chatId, t.enterId);
        }
        return;
      }

      // B) Akkauntni tasdiqlash (`✅ Ha, bu men`) -> Telegram ID bog'lanadi va PRO tariflar/narxlar chiqadi
      if (data.startsWith('confirm_acc:')) {
        const parts = data.split(':');
        const targetUserId = parts[1] || session.accountData?.id;
        const lang = (parts[2] as BotLang) || session.lang || 'uz';

        if (targetUserId && !session.accountData) {
          const found = await findUserInSupabase(targetUserId);
          if (found) updateSession(chatId, { accountData: found });
        }

        if (targetUserId) {
          await linkTelegramIdToUser(targetUserId, chatId);
        }

        const t = BOT_TEXTS[lang] || BOT_TEXTS.uz;
        updateSession(chatId, { lang, step: 'WAITING_RECEIPT' });

        await sendMessage(chatId, t.paymentInfo(formatUzs(PRO_PRICE_UZS)));
        return;
      }

      // C) `❌ Yo'q, boshqa ID` -> qayta ID so'rash
      if (data.startsWith('reject_acc:')) {
        const lang = (data.split(':')[1] as BotLang) || session.lang || 'uz';
        const t = BOT_TEXTS[lang] || BOT_TEXTS.uz;
        updateSession(chatId, {
          lang,
          step: 'ENTER_ID',
          accountData: undefined,
          pendingStartParam: undefined,
        });
        await sendMessage(chatId, t.retryIdMsg);
        return;
      }

      // D) ADMIN: Tasdiqlash
      if (data.startsWith('approve_')) {
        const clean = data.replace('approve_pro_', '').replace('approve_', '');
        const parts = clean.split('_');
        const targetUserId = parts[0];
        const userTgId = parts[1] && /^\d+$/.test(parts[1]) ? parts[1] : null;
        const userLang = (parts[2] as BotLang) || 'uz';

        const res = await setProStatusInSupabase(targetUserId, true, PRO_PRICE_UZS, userTgId);

        if (res.success) {
          const originalText = cq.message.caption || cq.message.text || '';
          const updatedText = `${originalText}\n\n✅ <b>Tasdiqlandi</b>`;

          if (cq.message.photo) {
            await editMessageCaption(chatId, cq.message.message_id, updatedText, { inline_keyboard: [] });
          } else {
            await editMessageText(chatId, cq.message.message_id, updatedText, { inline_keyboard: [] });
          }

          if (userTgId) {
            const t = BOT_TEXTS[userLang] || BOT_TEXTS.uz;
            await sendMessage(userTgId, t.proApprovedUser);
          }
        }
        return;
      }

      // E) ADMIN: Rad etish
      if (data.startsWith('reject_')) {
        const clean = data.replace('reject_pro_', '').replace('reject_', '');
        const parts = clean.split('_');
        const userTgId = parts[1] && /^\d+$/.test(parts[1]) ? parts[1] : null;
        const userLang = (parts[2] as BotLang) || 'uz';

        const originalText = cq.message.caption || cq.message.text || '';
        const updatedText = `${originalText}\n\n❌ <b>Rad etildi</b>`;

        if (cq.message.photo) {
          await editMessageCaption(chatId, cq.message.message_id, updatedText, { inline_keyboard: [] });
        } else {
          await editMessageText(chatId, cq.message.message_id, updatedText, { inline_keyboard: [] });
        }

        if (userTgId) {
          const t = BOT_TEXTS[userLang] || BOT_TEXTS.uz;
          await sendMessage(userTgId, t.proRejectedUser);
        }
        return;
      }

      return;
    }

    // 2. Oddiy xabar (Message)
    if (update.message) {
      const msg = update.message;
      const chatId = msg.chat.id;
      const text = msg.text ? msg.text.trim() : '';
      const session = getSession(chatId);
      const lang = session.lang || 'uz';
      const t = BOT_TEXTS[lang] || BOT_TEXTS.uz;

      await saveAdminChatIdIfMatch(msg);

      if (text.startsWith('/start')) {
        const parts = text.split(' ');
        const startParam = parts.length > 1 ? parts[1].trim() : '';

        if (startParam) {
          const user = await findUserInSupabase(startParam);
          updateSession(chatId, {
            pendingStartParam: startParam,
            accountData: user || undefined,
          });
          await sendLanguageSelection(chatId, user ? user.accountId : startParam);
        } else {
          updateSession(chatId, { pendingStartParam: undefined, accountData: undefined });
          await sendLanguageSelection(chatId);
        }
        return;
      }

      if (text === '/lang' || text === '/language') {
        await sendLanguageSelection(chatId, session.accountData?.accountId || session.pendingStartParam);
        return;
      }

      if (text === '/admin' || text === '/setadmin') {
        dynamicAdminChatId = chatId;
        try {
          await supabaseAdmin.from('bot_settings').upsert({
            key: 'admin_chat_id',
            value: String(chatId),
            updated_at: new Date().toISOString(),
          });
        } catch (e) {}
        await sendMessage(
          chatId,
          `👑 <b>Siz SolarGrid bosh administratorisiz!</b>\n\nAdmin ID: <code>${chatId}</code>\nBarcha yangi to‘lov cheklari ushbu chatga keladi.`
        );
        return;
      }

      // Rasm (To'lov cheki) yuborilganda
      if (msg.photo && msg.photo.length > 0) {
        const photoFileId = msg.photo[msg.photo.length - 1].file_id;
        const currentAccount = session.accountData;
        const senderName = msg.from?.first_name || 'Foydalanuvchi';
        const senderUsername = msg.from?.username ? `@${msg.from.username}` : "Username yo'q";

        await sendMessage(chatId, t.receiptReceived);

        const targetUserId = currentAccount?.id || 'unknown';
        const adminCaption =
          `🔔 <b>YANGI TO‘LOV CHEKI KELDI!</b>\n\n` +
          `👤 <b>Telegram:</b> ${senderName} (${senderUsername})\n` +
          `🆔 <b>Telegram ID:</b> <code>${chatId}</code>\n\n` +
          `🌐 <b>SolarGrid Akkaunt:</b>\n` +
          `🆔 <b>Account ID:</b> <code>${currentAccount?.accountId || "Noma'lum"}</code>\n` +
          `👤 <b>Ism:</b> ${currentAccount?.fullName || "Ko'rsatilmagan"}\n` +
          `📧 <b>Email:</b> <code>${currentAccount?.email || "Ko'rsatilmagan"}</code>\n\n` +
          `💰 <b>Tarif narxi:</b> <b>${formatUzs(PRO_PRICE_UZS)}</b>\n` +
          `💳 <b>Karta:</b> ${PAYMENT_CARD} (${PAYMENT_CARD_HOLDER})\n\n` +
          `Iltimos, to‘lovni tekshirib tasdiqlang:`;

        const targetAdminId = await getAdminChatId();
        await sendPhoto(targetAdminId, photoFileId, adminCaption, {
          inline_keyboard: [
            [
              {
                text: '✅ Tasdiqlash',
                callback_data: `approve_${targetUserId}_${chatId}_${lang}`,
              },
              {
                text: '❌ Rad etish',
                callback_data: `reject_${targetUserId}_${chatId}_${lang}`,
              },
            ],
          ],
        });
        updateSession(chatId, { step: 'COMPLETED' });
        return;
      }

      // Matnli xabar kelganda (Account ID qidirish)
      if (text) {
        if (session.step === 'WAITING_RECEIPT') {
          await sendMessage(chatId, t.sendPhotoReminder);
          return;
        }

        const { account: found, errorMessage } = await findUserWithStatus(text);
        if (errorMessage) {
          await sendMessage(
            chatId,
            `⚠️ <b>Texnik xatolik (Supabase):</b>\n<code>${errorMessage}</code>\n\nIltimos, administratorga (@A_Husanboyev) murojaat qiling.`
          );
        } else if (!found) {
          await sendMessage(chatId, t.notFound(text));
        } else {
          updateSession(chatId, { accountData: found, step: 'CONFIRM_ACCOUNT' });
          await showAccountConfirmation(chatId, found, lang);
        }
      }
    }
  } catch (error) {
    console.error('handleTelegramUpdate global xatosi:', error);
  }
}
