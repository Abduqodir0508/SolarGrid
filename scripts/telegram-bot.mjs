/**
 * SolarGrid Standalone Telegram Bot Runner (Long-Polling)
 * Ishga tushirish: npm run bot
 */

import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

// .env / .env.local fayllaridan kalitlarni o'qish
const env = {};
for (const fileName of ['.env', '.env.local']) {
  try {
    const envPath = path.resolve(process.cwd(), fileName);
    if (fs.existsSync(envPath)) {
      const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          const [k, ...v] = trimmed.split('=');
          if (k && v.length > 0) {
            const val = v.join('=').trim();
            env[k.trim()] = val;
            if (!process.env[k.trim()]) {
              process.env[k.trim()] = val;
            }
          }
        }
      }
    }
  } catch (e) {}
}

const BOT_TOKEN = env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || '';
const ENV_ADMIN_ID = env.ADMIN_TELEGRAM_ID || process.env.ADMIN_TELEGRAM_ID || env.TELEGRAM_ADMIN_CHAT_ID || process.env.TELEGRAM_ADMIN_CHAT_ID || '2067464475';
const ADMIN_USERNAME = (env.ADMIN_TELEGRAM_USERNAME || process.env.ADMIN_TELEGRAM_USERNAME || 'A_Husanboyev')
  .replace('@', '')
  .toLowerCase();
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const PAYMENT_CARD = '5614 6887 1438 0671';
export const PAYMENT_CARD_HOLDER = 'M.S';
export const PRO_PRICE_UZS = Number(env.PRO_PRICE_UZS || process.env.PRO_PRICE_UZS || 99000);

if (!BOT_TOKEN) {
  console.error('❌ TELEGRAM_BOT_TOKEN topilmadi! .env.local faylini tekshiring.');
  process.exit(1);
}

if (!SUPABASE_SERVICE_KEY) {
  console.error('❌ SUPABASE_SERVICE_ROLE_KEY topilmadi! RLS tufayli bot foydalanuvchilarni o‘qiy olmaydi.');
  process.exit(1);
}

const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let dynamicAdminChatId = ENV_ADMIN_ID;
const sessionsMap = new Map();

function getSession(chatId) {
  let s = sessionsMap.get(chatId);
  if (!s) {
    s = { chatId, lang: 'uz', step: 'SELECT_LANG' };
    sessionsMap.set(chatId, s);
  }
  return s;
}

function updateSession(chatId, patch) {
  const updated = { ...getSession(chatId), ...patch };
  sessionsMap.set(chatId, updated);
  return updated;
}

function formatUzs(amount) {
  return Number(amount).toLocaleString('ru-RU').replace(/,/g, ' ') + " so'm";
}

function deriveAccountId(userId) {
  return `SG-${String(userId).replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

async function tgCall(method, payload) {
  try {
    const res = await fetch(`${TELEGRAM_API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    console.error(`Telegram API xatosi (${method}):`, err.message);
    return null;
  }
}

const sendMessage = (chatId, text, replyMarkup) =>
  tgCall('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', reply_markup: replyMarkup });

const sendPhoto = (chatId, photo, caption, replyMarkup) =>
  tgCall('sendPhoto', { chat_id: chatId, photo, caption, parse_mode: 'HTML', reply_markup: replyMarkup });

const answerCallbackQuery = (callbackQueryId, text) =>
  tgCall('answerCallbackQuery', { callback_query_id: callbackQueryId, text });

const editMessageText = (chatId, messageId, text, replyMarkup) =>
  tgCall('editMessageText', { chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML', reply_markup: replyMarkup });

const editMessageCaption = (chatId, messageId, caption, replyMarkup) =>
  tgCall('editMessageCaption', { chat_id: chatId, message_id: messageId, caption, parse_mode: 'HTML', reply_markup: replyMarkup });

async function getAdminChatId() {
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

async function saveAdminChatIdIfMatch(msg) {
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

const TEXTS = {
  uz: {
    welcome:
      `☀️ <b>SolarGrid PRO Rasmiy Botiga Xush Kelibsiz!</b>\n\n` +
      `Iltimos, muloqot tilini tanlang:\nПожалуйста, выберите язык:\nPlease select a language:`,
    langSelected: `🇺🇿 <b>O‘zbekcha tanlandi.</b>`,
    enterId: `🆔 Iltimos, saytdagi akkauntingizda ko‘rsatilgan <b>ID raqamingizni</b> yuboring (masalan: <code>SG-A1B2C3</code>):`,
    notFound: (term) =>
      `⚠️ <b>"<code>${term}</code>" ID raqami bo‘yicha akkaunt topilmadi.</b>\n\n` +
      `Iltimos, saytga kirib Profilingizdagi <b>Akkaunt ID</b> raqamini tekshiring va qaytadan yuboring:\n` +
      `👉 <a href="https://solargrid-uz.vercel.app">https://solargrid-uz.vercel.app</a>`,
    confirmAccount: (name, email, accountId) =>
      `🔍 <b>Akkaunt topildi! Bu sizmisiz?</b>\n\n` +
      `🆔 <b>ID:</b> <code>${accountId}</code>\n` +
      `👤 <b>Ism:</b> ${name}\n` +
      `📧 <b>Email:</b> <code>${email}</code>\n\n` +
      `Tasdiqlash uchun quyidagi tugmalardan birini tanlang:`,
    btnConfirm: `✅ Ha, bu men`,
    btnReject: `❌ Yo‘q, boshqa ID`,
    retryIdMsg: `🔄 Tushunarli! Iltimos, saytdagi profilingizdan to‘g‘ri <b>Akkaunt ID</b> raqamingizni tekshirib qaytadan yuboring:`,
    paymentInfo: (priceStr) =>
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
    receiptReceived: `✅ <b>So‘rovingiz qabul qilindi!</b> Admin tasdiqlashini kuting.\nSavollar bo‘lsa: @A_Husanboyev`,
    sendPhotoReminder: `📸 Iltimos, to‘lov chekini (skrinshotini) <b>rasm (photo)</b> ko‘rinishida yuboring.`,
    proApprovedUser:
      `🎉 <b>Tabriklaymiz! To‘lovingiz tasdiqlandi va akkauntingiz PRO rejimiga o‘tkazildi!</b>\n\n` +
      `Endi <a href="https://solargrid-uz.vercel.app">SolarGrid</a> saytiga kirib barcha PRO imkoniyatlardan cheklovsiz foydalanishingiz mumkin! ☀️`,
    proRejectedUser: `❌ <b>Afsuski, to‘lovingiz rad etildi.</b>\n\nMa’lumot uchun admin bilan bog‘laning: @A_Husanboyev`,
  },
  ru: {
    welcome: `☀️ <b>Добро пожаловать в официальный бот SolarGrid PRO!</b>\n\nПожалуйста, выберите язык:`,
    langSelected: `🇷🇺 <b>Выбран русский язык.</b>`,
    enterId: `🆔 Пожалуйста, отправьте ваш <b>Account ID</b>, указанный в профиле на сайте (например: <code>SG-A1B2C3</code>):`,
    notFound: (term) =>
      `⚠️ <b>Аккаунт с ID "<code>${term}</code>" не найден.</b>\n\nПроверьте ваш <b>Account ID</b> в профиле на сайте и отправьте его снова:\n👉 <a href="https://solargrid-uz.vercel.app">https://solargrid-uz.vercel.app</a>`,
    confirmAccount: (name, email, accountId) =>
      `🔍 <b>Аккаунт найден! Это вы?</b>\n\n🆔 <b>ID:</b> <code>${accountId}</code>\n👤 <b>Имя:</b> ${name}\n📧 <b>Email:</b> <code>${email}</code>\n\nВыберите один из вариантов ниже:`,
    btnConfirm: `✅ Да, это я`,
    btnReject: `❌ Нет, другой ID`,
    retryIdMsg: `🔄 Хорошо! Пожалуйста, проверьте ваш правильный <b>Account ID</b> на сайте и отправьте его снова:`,
    paymentInfo: (priceStr) =>
      `⭐️ <b>SolarGrid PRO — Тарифы и реквизиты оплаты</b>\n\n✅ <b>Аккаунт подтвержден!</b>\n\n📦 <b>Возможности:</b>\n• Неограниченные проекты и папки\n• AI Авто-расстановка\n• PDF сметы и чертежи\n\n💰 <b>Стоимость PRO:</b> <b>${priceStr}</b> (30 дней)\n💳 <b>Номер карты:</b> <code>${PAYMENT_CARD}</code>\n👤 <b>Владелец карты:</b> <b>${PAYMENT_CARD_HOLDER}</b>\n\n📌 <i>Оплатите указанную сумму на эту карту и отправьте чек (скриншот) в виде фотографии сюда.</i>`,
    receiptReceived: `✅ <b>Ваш запрос принят!</b> Ожидайте подтверждения администратора.\nПо вопросам: @A_Husanboyev`,
    sendPhotoReminder: `📸 Пожалуйста, отправьте чек об оплате в виде <b>фотографии (скриншота)</b>.`,
    proApprovedUser: `🎉 <b>Поздравляем! Ваш платеж подтвержден, и ваш аккаунт переведен в режим PRO!</b>\n\nПерейдите на <a href="https://solargrid-uz.vercel.app">SolarGrid</a> и пользуйтесь всеми функциями PRO! ☀️`,
    proRejectedUser: `❌ <b>К сожалению, ваш платеж был отклонен.</b>\n\nСвяжитесь с администратором: @A_Husanboyev`,
  },
  en: {
    welcome: `☀️ <b>Welcome to the Official SolarGrid PRO Bot!</b>\n\nPlease select your language:`,
    langSelected: `🇬🇧 <b>English selected.</b>`,
    enterId: `🆔 Please send your <b>Account ID</b> shown in your website profile (e.g. <code>SG-A1B2C3</code>):`,
    notFound: (term) =>
      `⚠️ <b>No account found with ID "<code>${term}</code>".</b>\n\nPlease check your <b>Account ID</b> in your website profile and try again:\n👉 <a href="https://solargrid-uz.vercel.app">https://solargrid-uz.vercel.app</a>`,
    confirmAccount: (name, email, accountId) =>
      `🔍 <b>Account found! Is this you?</b>\n\n🆔 <b>ID:</b> <code>${accountId}</code>\n👤 <b>Name:</b> ${name}\n📧 <b>Email:</b> <code>${email}</code>\n\nPlease confirm below:`,
    btnConfirm: `✅ Yes, it's me`,
    btnReject: `❌ No, another ID`,
    retryIdMsg: `🔄 Got it! Please check your correct <b>Account ID</b> in your website profile and send it again:`,
    paymentInfo: (priceStr) =>
      `⭐️ <b>SolarGrid PRO — Plans & Payment Details</b>\n\n✅ <b>Account confirmed!</b>\n\n📦 <b>Features:</b>\n• Unlimited projects & folders\n• AI Smart Layout\n• PDF schematics & cost estimates\n\n💰 <b>PRO Price:</b> <b>${priceStr}</b> (30 days)\n💳 <b>Card number:</b> <code>${PAYMENT_CARD}</code>\n👤 <b>Cardholder:</b> <b>${PAYMENT_CARD_HOLDER}</b>\n\n📌 <i>Transfer the amount to this card and send the payment receipt (screenshot) as a photo here.</i>`,
    receiptReceived: `✅ <b>Your request has been received!</b> Please wait for admin approval.\nFor questions: @A_Husanboyev`,
    sendPhotoReminder: `📸 Please send your payment receipt as a <b>photo/screenshot</b>.`,
    proApprovedUser: `🎉 <b>Congratulations! Your payment has been approved and your account is now PRO!</b>\n\nVisit <a href="https://solargrid-uz.vercel.app">SolarGrid</a> to enjoy all PRO features! ☀️`,
    proRejectedUser: `❌ <b>Unfortunately, your payment was rejected.</b>\n\nPlease contact the admin: @A_Husanboyev`,
  },
};

async function findUserInSupabase(term) {
  try {
    const rawTerm = term.trim();
    if (!rawTerm) return null;

    const normalizedId = rawTerm.toUpperCase();
    const sgId = normalizedId.startsWith('SG-') ? normalizedId : `SG-${normalizedId}`;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTerm);

    const { data: profile, error: profileError } = isUuid
      ? await supabaseAdmin.from('profiles').select('*').eq('id', rawTerm.toLowerCase()).maybeSingle()
      : await supabaseAdmin.from('profiles').select('*').ilike('account_id', sgId).maybeSingle();

    if (profileError) {
      console.error('[Bot] Supabase query error on table "public.profiles" (column "account_id"):', {
        table: 'public.profiles',
        column: isUuid ? 'id' : 'account_id',
        queriedValue: isUuid ? rawTerm.toLowerCase() : sgId,
        code: profileError.code,
        message: profileError.message,
        details: profileError.details,
        hint: profileError.hint,
      });
    }

    if (profile && profile.id) {
      return {
        id: profile.id,
        accountId: profile.account_id || deriveAccountId(profile.id),
        email: profile.email || '',
        fullName: profile.full_name || 'Foydalanuvchi',
        isPro: !!profile.is_pro,
        proUntil: profile.pro_until || null,
      };
    }

    const { data, error: listUsersError } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listUsersError || !data?.users) {
      console.error('[Bot] Supabase auth.admin.listUsers error:', listUsersError);
      return null;
    }

    const matched = data.users.find((u) => {
      const derived = deriveAccountId(u.id);
      const metaId = String(u.user_metadata?.account_id || '').trim().toUpperCase();
      return (
        u.id.toLowerCase() === rawTerm.toLowerCase() ||
        derived === normalizedId ||
        derived === sgId ||
        (metaId && (metaId === normalizedId || metaId === sgId))
      );
    });

    if (!matched) {
      console.warn(
        `[Bot] User not found in public.profiles (account_id="${sgId}") or auth.users for input "${rawTerm}"`
      );
      return null;
    }

    const meta = matched.user_metadata || {};
    return {
      id: matched.id,
      accountId: meta.account_id || deriveAccountId(matched.id),
      email: matched.email || '',
      fullName: meta.full_name || 'Foydalanuvchi',
      isPro: !!meta.is_pro,
      proUntil: meta.pro_expires_at || null,
    };
  } catch (err) {
    console.error('[Bot] findUserInSupabase unexpected error:', err);
    return null;
  }
}

async function linkTelegramIdToUser(userId, telegramChatId) {
  try {
    const tgIdStr = String(telegramChatId);
    const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
    const existingMeta = userData?.user?.user_metadata || {};
    const accountId = existingMeta.account_id || deriveAccountId(userId);

    const { error: profileErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      email: userData?.user?.email || '',
      full_name: existingMeta.full_name || 'Foydalanuvchi',
      account_id: accountId,
      telegram_id: tgIdStr,
      updated_at: new Date().toISOString(),
    });
    if (profileErr) console.error('[Bot] linkTelegramIdToUser profiles error:', profileErr);

    await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: { ...existingMeta, account_id: accountId, telegram_id: tgIdStr },
    });
  } catch (err) {
    console.error('[Bot] linkTelegramIdToUser error:', err);
  }
}

async function setProStatusInSupabase(userId, isPro, amountPaid, telegramId) {
  try {
    const now = new Date();
    const nowIso = now.toISOString();

    if (!isPro) {
      await supabaseAdmin.from('profiles').update({ is_pro: false, updated_at: nowIso }).eq('id', userId);
      await supabaseAdmin.auth.admin.updateUserById(userId, { user_metadata: { is_pro: false } });
      return { success: true, expiresAt: null };
    }

    const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
    const existingMeta = userData?.user?.user_metadata || {};
    const currentMonths = Number(existingMeta.pro_months_count || 0);
    const currentExpiry = existingMeta.pro_expires_at ? new Date(existingMeta.pro_expires_at) : null;
    const accountId = existingMeta.account_id || deriveAccountId(userId);

    let newExpiryDate = new Date();
    if (currentExpiry && currentExpiry > now) {
      newExpiryDate = new Date(currentExpiry);
    }
    newExpiryDate.setDate(newExpiryDate.getDate() + 30);
    const newExpiryIso = newExpiryDate.toISOString();

    await supabaseAdmin.from('profiles').upsert({
      id: userId,
      email: userData?.user?.email || existingMeta.email || '',
      full_name: existingMeta.full_name || 'Foydalanuvchi',
      account_id: accountId,
      telegram_id: telegramId || existingMeta.telegram_id || null,
      is_pro: true,
      pro_activated_at: nowIso,
      pro_until: newExpiryIso,
      pro_months_count: currentMonths + 1,
      pro_tokens: 1000,
      updated_at: nowIso,
    });

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...existingMeta,
        account_id: accountId,
        telegram_id: telegramId || existingMeta.telegram_id || null,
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

    if (error) return { success: false, expiresAt: null };
    return { success: true, expiresAt: newExpiryIso };
  } catch (err) {
    console.error('[Bot] setProStatusInSupabase xatosi:', err);
    return { success: false, expiresAt: null };
  }
}

async function sendLanguageSelection(chatId, startParam) {
  const suffix = startParam ? `:${startParam}` : '';
  return sendMessage(chatId, TEXTS.uz.welcome, {
    inline_keyboard: [
      [
        { text: '🇺🇿 O‘zbekcha', callback_data: `lang_uz${suffix}` },
        { text: '🇷🇺 Русский', callback_data: `lang_ru${suffix}` },
        { text: '🇬🇧 English', callback_data: `lang_en${suffix}` },
      ],
    ],
  });
}

async function showAccountConfirmation(chatId, account, lang) {
  const t = TEXTS[lang] || TEXTS.uz;
  return sendMessage(
    chatId,
    t.confirmAccount(account.fullName || 'Foydalanuvchi', account.email, account.accountId),
    {
      inline_keyboard: [
        [
          { text: t.btnConfirm, callback_data: `confirm_acc:${account.id}:${lang}` },
          { text: t.btnReject, callback_data: `reject_acc:${lang}` },
        ],
      ],
    }
  );
}

async function processUpdate(update) {
  try {
    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = cq.message.chat.id;
      const data = cq.data;
      const session = getSession(chatId);

      await answerCallbackQuery(cq.id);

      if (data.startsWith('lang_')) {
        const [langPart, paramId] = data.split(':');
        const lang = langPart.replace('lang_', '') || 'uz';
        const t = TEXTS[lang] || TEXTS.uz;
        updateSession(chatId, { lang, step: 'ENTER_ID' });
        await sendMessage(chatId, t.langSelected);

        const lookupId = paramId || session.pendingStartParam;
        let account = session.accountData;
        if (!account && lookupId) {
          account = await findUserInSupabase(lookupId);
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

      if (data.startsWith('confirm_acc:')) {
        const parts = data.split(':');
        const targetUserId = parts[1] || session.accountData?.id;
        const lang = parts[2] || session.lang || 'uz';
        if (targetUserId && !session.accountData) {
          const found = await findUserInSupabase(targetUserId);
          if (found) updateSession(chatId, { accountData: found });
        }
        if (targetUserId) {
          await linkTelegramIdToUser(targetUserId, chatId);
        }
        const t = TEXTS[lang] || TEXTS.uz;
        updateSession(chatId, { lang, step: 'WAITING_RECEIPT' });
        await sendMessage(chatId, t.paymentInfo(formatUzs(PRO_PRICE_UZS)));
        return;
      }

      if (data.startsWith('reject_acc:')) {
        const lang = data.split(':')[1] || session.lang || 'uz';
        const t = TEXTS[lang] || TEXTS.uz;
        updateSession(chatId, {
          lang,
          step: 'ENTER_ID',
          accountData: undefined,
          pendingStartParam: undefined,
        });
        await sendMessage(chatId, t.retryIdMsg);
        return;
      }

      if (data.startsWith('approve_')) {
        const clean = data.replace('approve_pro_', '').replace('approve_', '');
        const parts = clean.split('_');
        const targetUserId = parts[0];
        const userTgId = parts[1] && /^\d+$/.test(parts[1]) ? parts[1] : null;
        const userLang = parts[2] || 'uz';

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
            const t = TEXTS[userLang] || TEXTS.uz;
            await sendMessage(userTgId, t.proApprovedUser);
          }
        }
        return;
      }

      if (data.startsWith('reject_')) {
        const clean = data.replace('reject_pro_', '').replace('reject_', '');
        const parts = clean.split('_');
        const userTgId = parts[1] && /^\d+$/.test(parts[1]) ? parts[1] : null;
        const userLang = parts[2] || 'uz';

        const originalText = cq.message.caption || cq.message.text || '';
        const updatedText = `${originalText}\n\n❌ <b>Rad etildi</b>`;

        if (cq.message.photo) {
          await editMessageCaption(chatId, cq.message.message_id, updatedText, { inline_keyboard: [] });
        } else {
          await editMessageText(chatId, cq.message.message_id, updatedText, { inline_keyboard: [] });
        }

        if (userTgId) {
          const t = TEXTS[userLang] || TEXTS.uz;
          await sendMessage(userTgId, t.proRejectedUser);
        }
        return;
      }
      return;
    }

    if (update.message) {
      const msg = update.message;
      const chatId = msg.chat.id;
      const text = msg.text ? msg.text.trim() : '';
      const session = getSession(chatId);
      const lang = session.lang || 'uz';
      const t = TEXTS[lang] || TEXTS.uz;

      await saveAdminChatIdIfMatch(msg);

      if (text.startsWith('/start')) {
        const parts = text.split(' ');
        const startParam = parts.length > 1 ? parts[1].trim() : '';

        if (startParam) {
          const user = await findUserInSupabase(startParam);
          updateSession(chatId, { pendingStartParam: startParam, accountData: user || undefined });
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
              { text: '✅ Tasdiqlash', callback_data: `approve_${targetUserId}_${chatId}_${lang}` },
              { text: '❌ Rad etish', callback_data: `reject_${targetUserId}_${chatId}_${lang}` },
            ],
          ],
        });
        updateSession(chatId, { step: 'COMPLETED' });
        return;
      }

      if (text) {
        if (session.step === 'WAITING_RECEIPT') {
          await sendMessage(chatId, t.sendPhotoReminder);
          return;
        }
        const found = await findUserInSupabase(text);
        if (!found) {
          await sendMessage(chatId, t.notFound(text));
        } else {
          updateSession(chatId, { accountData: found, step: 'CONFIRM_ACCOUNT' });
          await showAccountConfirmation(chatId, found, lang);
        }
      }
    }
  } catch (err) {
    console.error('Update xatosi:', err);
  }
}

let offset = 0;
async function startPolling() {
  console.log('🚀 SolarGrid Telegram Bot Polling ishga tushdi!');
  console.log(`Bot: @solargridpro_bot | Admin ID: ${ENV_ADMIN_ID} | Narx: ${formatUzs(PRO_PRICE_UZS)}`);

  while (true) {
    try {
      const res = await fetch(`${TELEGRAM_API}/getUpdates?offset=${offset}&timeout=20`);
      const data = await res.json();

      if (data.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          await processUpdate(update);
        }
      }
    } catch (err) {
      console.error('Polling xatosi:', err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

startPolling();
