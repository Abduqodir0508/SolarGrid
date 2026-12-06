'use client';

import React, { useState } from 'react';
import { supabase, saveStoredUserSession, clearStoredUserSession, getAuthRedirectUrl, ensureUserProfile } from '@/lib/supabase';
import {
  X,
  User,
  Lock,
  Mail,
  LogIn,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Crown,
  LogOut,
  Sparkles,
  ShieldAlert,
  Loader2,
  Send,
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: any;
  onAuthSuccess: (user: any) => void;
  onOpenPricing: () => void;
  isPro: boolean;
  notice?: string | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onAuthSuccess,
  onOpenPricing,
  isPro,
  notice,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [showResendBtn, setShowResendBtn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // Qat'iy email formati tekshiruvi (@ va domen)
  const isValidEmail = (emailStr: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowResendBtn(false);

    const cleanEmail = email.trim().toLowerCase();

    // 1. Validatsiyalar (O'zbek tilida)
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setErrorMsg('Iltimos, to\'g\'ri formatdagi elektron pochta manzilini kiriting (masalan: foydalanuvchi@gmail.com)');
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg('Parol kamida 6 ta belgidan iborat bo\'lishi kerak');
      return;
    }

    setLoading(true);

    try {
      if (mode === 'signup') {
        const cleanName = fullName.trim();
        if (!cleanName) {
          setErrorMsg('Iltimos, to\'liq ismingizni kiriting');
          setLoading(false);
          return;
        }

        // To'g'ridan-to'g'ri Supabase Client orqali xavfsiz ro'yxatdan o'tish
        // (Serverdagi "Bearer token" xatosini butunlay bartaraf etadi)
        const redirectUrl = getAuthRedirectUrl('/auth/callback');

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: redirectUrl,
            data: {
              full_name: cleanName,
              is_pro: false,
            },
          },
        });

        if (signUpError) {
          const errLower = signUpError.message.toLowerCase();
          if (
            errLower.includes('already registered') ||
            errLower.includes('already exists') ||
            errLower.includes('duplicate')
          ) {
            setErrorMsg('Ushbu email bilan akkaunt allaqachon ro\'yxatdan o\'tgan. Iltimos, "Kirish" bo\'limidan kiring.');
            setMode('signin');
            setLoading(false);
            return;
          }
          if (errLower.includes('password') && (errLower.includes('6') || errLower.includes('least') || errLower.includes('weak'))) {
            setErrorMsg('Parol kamida 6 ta belgidan iborat bo\'lishi kerak.');
            setLoading(false);
            return;
          }
          if (errLower.includes('rate limit') || errLower.includes('too many')) {
            setErrorMsg('Juda ko\'p urinish. Iltimos, biroz kutib qayta urinib ko\'ring.');
            setLoading(false);
            return;
          }
          throw signUpError;
        }

        // Agar Supabase darhol sessiya qaytargan bo'lsa (email confirmation off)
        if (signUpData?.session && signUpData.user) {
          saveStoredUserSession(signUpData.user);
          await ensureUserProfile(signUpData.user);
          setSuccessMsg('Muvaffaqiyatli ro\'yxatdan o\'tdingiz! Xush kelibsiz.');
          onAuthSuccess(signUpData.user);
          setTimeout(() => {
            onClose();
          }, 600);
          return;
        }

        // Agar email tasdiqlash yoqilgan bo'lsa
        if (signUpData?.user) {
          setSuccessMsg(
            'Emailingizga tasdiqlash havolasi yuborildi. Pochtangizni tekshiring.'
          );
          setShowResendBtn(true);
        }
      } else {
        // Tizimga kirish (Login)
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          const errLower = error.message.toLowerCase();
          if (errLower.includes('email not confirmed')) {
            setErrorMsg(
              '⚠️ Elektron pochtangiz hali tasdiqlanmagan. Iltimos, pochtangizdagi xat orqali havolani bosing yoki quyidagi tugma orqali yangi xat oling.'
            );
            setShowResendBtn(true);
          } else if (
            errLower.includes('invalid login credentials') ||
            errLower.includes('invalid_grant')
          ) {
            setErrorMsg('Email yoki parol noto\'g\'ri kiritildi');
          } else if (errLower.includes('rate limit') || errLower.includes('too many')) {
            setErrorMsg('Juda ko\'p urinish. Iltimos, biroz kutib qayta urinib ko\'ring.');
          } else {
            setErrorMsg(error.message);
          }
        } else if (data?.user) {
          saveStoredUserSession(data.user);
          await ensureUserProfile(data.user);
          setSuccessMsg('Xush kelibsiz! Tizimga muvaffaqiyatli kirdingiz.');
          onAuthSuccess(data.user);
          setTimeout(() => {
            onClose();
          }, 500);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Xatolik yuz berdi. Iltimos qaytadan urinib ko\'ring.');
    } finally {
      setLoading(false);
    }
  };

  // Tasdiqlash xatini qayta yuborish (Resend Confirmation Email)
  const handleResendConfirmation = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setErrorMsg('Iltimos, pochtangizni kiriting');
      return;
    }

    setResending(true);
    try {
      const redirectUrl = getAuthRedirectUrl('/auth/callback');

      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: redirectUrl,
        },
      });

      if (error) {
        setErrorMsg(`Xat yuborishda xatolik: ${error.message}`);
      } else {
        setSuccessMsg(`Tasdiqlash xati ${cleanEmail} manziliga qaytadan yuborildi! Pochtanggizni tekshiring.`);
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Xat yuborishda xatolik yuz berdi');
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    clearStoredUserSession();
    onAuthSuccess(null);
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-navy-950/70 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="bg-white dark:bg-navy-900 rounded-3xl max-w-md w-full max-w-[calc(100vw-1.5rem)] p-4 sm:p-7 shadow-2xl border border-cream-200 dark:border-navy-700 relative my-auto text-navy-900 dark:text-cream-100 transition-colors box-border">
        
        {/* Yopish tugmasi */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 text-gray-400 hover:text-navy-900 dark:hover:text-white rounded-xl hover:bg-cream-100 dark:hover:bg-navy-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Agar foydalanuvchi tizimga kirgan bo'lsa (Profile card) */}
        {currentUser ? (
          <div className="text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-tr from-amber-500 to-amber-400 flex items-center justify-center text-white shadow-lg shadow-amber-500/20">
              <User className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-lg font-black text-navy-950 dark:text-white">
                {currentUser.user_metadata?.full_name || 'Foydalanuvchi'}
              </h2>
              <p className="text-xs text-navy-600 dark:text-cream-300 font-mono mt-0.5">
                {currentUser.email}
              </p>
            </div>

            {/* PRO Status nishoni */}
            <div className="p-3 rounded-2xl bg-cream-50 dark:bg-navy-800 border border-cream-200 dark:border-navy-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className={`w-5 h-5 ${isPro ? 'text-amber-500 fill-amber-500' : 'text-gray-400'}`} />
                <span className="text-xs font-bold text-navy-900 dark:text-white">
                  {isPro ? 'PRO Tarif Faol' : 'Standart Tarif (Tekin)'}
                </span>
              </div>
              {!isPro && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPricing();
                  }}
                  className="px-2.5 py-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-navy-950 rounded-lg flex items-center gap-1 active:scale-95 transition-all"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>PRO ga O'tish</span>
                </button>
              )}
            </div>

            <div className="pt-2 flex gap-2">
              <button
                onClick={handleSignOut}
                disabled={loading}
                className="w-full py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 border border-red-200"
              >
                <LogOut className="w-4 h-4" />
                <span>Akkauntdan Chiqish</span>
              </button>
            </div>
          </div>
        ) : (
          /* Kirish yoki Ro'yxatdan o'tish formasi */
          <div>
            {notice && (
              <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50 rounded-2xl flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <div className="text-center mb-5">
              <h2 className="text-xl font-black text-navy-950 dark:text-white">
                {mode === 'signin' ? 'Tizimga Kirish' : 'Ro\'yxatdan O\'tish'}
              </h2>
              <p className="text-xs text-navy-600 dark:text-cream-300 mt-1">
                {mode === 'signin'
                  ? 'SolarGrid loyihalaringizni boshqarish uchun profilingizga kiring'
                  : 'Yangi hisob yarating va loyihalaringizni xavfsiz saqlang'}
              </p>
            </div>

            {/* Rejimni o'zgartirish (Tab) */}
            <div className="flex bg-cream-100 dark:bg-navy-800 p-1 rounded-2xl mb-4 border border-cream-200 dark:border-navy-700">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setShowResendBtn(false);
                }}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-navy-900 text-navy-950 dark:text-white shadow-xs'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                Kirish
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setShowResendBtn(false);
                }}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-navy-900 text-navy-950 dark:text-white shadow-xs'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                Ro'yxatdan O'tish
              </button>
            </div>

            {/* Xatolik xabari */}
            {errorMsg && (
              <div className="mb-4 p-2.5 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs rounded-xl border border-red-200 dark:border-red-800/50 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Muvaffaqiyat xabari */}
            {successMsg && (
              <div className="mb-4 p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl border border-emerald-300 dark:border-emerald-800/50 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Tasdiqlash xatini qayta yuborish tugmasi */}
            {showResendBtn && (
              <div className="mb-4 p-3 bg-amber-50 dark:bg-navy-800 rounded-xl border border-amber-300 dark:border-amber-700 flex flex-col gap-2">
                <span className="text-xs text-navy-800 dark:text-cream-200">
                  Xat kelmadimi? Spam papkasini tekshiring yoki qayta yuboring:
                </span>
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resending}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-navy-950 font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
                >
                  {resending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Yuborilmoqda...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Tasdiqlash Xatini Qayta Yuborish</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-navy-800 dark:text-cream-200 mb-1">
                    To'liq ismingiz
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Masalan: Sardor Rahimov"
                      required
                      className="w-full pl-9 pr-3 py-2 text-sm sm:text-xs rounded-xl border border-cream-300 dark:border-navy-700 dark:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-white box-border"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-navy-800 dark:text-cream-200 mb-1">
                  Elektron pochta (Email)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ism@kompaniya.uz"
                    required
                    className="w-full pl-9 pr-3 py-2 text-sm sm:text-xs rounded-xl border border-cream-300 dark:border-navy-700 dark:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-white box-border"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-navy-800 dark:text-cream-200 mb-1">
                  Parol (kamida 6 ta belgi)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full pl-9 pr-3 py-2 text-sm sm:text-xs rounded-xl border border-cream-300 dark:border-navy-700 dark:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-white box-border"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-navy-900 hover:bg-navy-800 dark:bg-amber-500 dark:hover:bg-amber-600 dark:text-navy-950 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Kutilmoqda...</span>
                  </>
                ) : mode === 'signin' ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Akkauntga Kirish</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Ro'yxatdan O'tish</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

      </div>
    </div>
  );
};
