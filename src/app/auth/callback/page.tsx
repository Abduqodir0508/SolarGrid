'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EmailOtpType } from '@supabase/supabase-js';
import { supabase, saveStoredUserSession, ensureUserProfile } from '@/lib/supabase';
import { Loader2, CheckCircle2, AlertCircle, Sun } from 'lucide-react';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState<string>('Email tasdiqlanmoqda, iltimos kuting...');

  useEffect(() => {
    let active = true;

    async function handleAuthCallback() {
      try {
        const url = new URL(window.location.href);
        const searchParams = url.searchParams;
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));

        const errorDesc =
          searchParams.get('error_description') || hashParams.get('error_description');
        if (errorDesc) {
          throw new Error(errorDesc);
        }

        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type') as EmailOtpType | null;
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');

        let sessionUser: any = null;

        // 1. PKCE oqimi (?code=...)
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          sessionUser = data?.session?.user || data?.user || null;
        }
        // 2. Token Hash oqimi (?token_hash=...&type=signup)
        else if (tokenHash && type) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) throw error;
          sessionUser = data?.session?.user || data?.user || null;
        }
        // 3. Implicit Hash oqimi (#access_token=...&refresh_token=...)
        else if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
          sessionUser = data?.session?.user || data?.user || null;
        }
        // 4. Fallback: mavjud sessiyani tekshirish
        else {
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          sessionUser = data?.session?.user || null;
        }

        if (sessionUser) {
          saveStoredUserSession(sessionUser);
          await ensureUserProfile(sessionUser);
          if (!active) return;
          setStatus('success');
          setMessage('Email muvaffaqiyatli tasdiqlandi! Akkauntingizga kirilmoqda...');
          setTimeout(() => {
            if (active) router.replace('/');
          }, 800);
        } else {
          throw new Error('Sessiya yaratilmadi. Iltimos, bosh sahifadan qayta kiring.');
        }
      } catch (err: any) {
        if (!active) return;
        setStatus('error');
        setMessage(
          err?.message ||
            'Tasdiqlash havolasi eskirgan yoki noto‘g‘ri. Iltimos, qayta urinib ko‘ring.'
        );
      }
    }

    handleAuthCallback();

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100 dark:bg-navy-950 p-4 text-navy-900 dark:text-cream-100">
      <div className="bg-white dark:bg-navy-900 rounded-3xl max-w-md w-full p-7 shadow-2xl border border-cream-200 dark:border-navy-700 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-400 text-white flex items-center justify-center shadow-md">
          <Sun className="w-6 h-6" />
        </div>

        <h1 className="text-lg font-black text-navy-950 dark:text-white">
          SolarGrid Avtorizatsiya
        </h1>

        {status === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-2">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
            <p className="text-xs sm:text-sm text-navy-700 dark:text-cream-300">{message}</p>
          </div>
        )}

        {status === 'success' && (
          <div className="flex flex-col items-center gap-3 py-2">
            <CheckCircle2 className="w-9 h-9 text-emerald-500" />
            <p className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {message}
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center gap-4 py-2">
            <AlertCircle className="w-9 h-9 text-red-500" />
            <p className="text-xs sm:text-sm text-red-600 dark:text-red-300">{message}</p>
            <button
              type="button"
              onClick={() => router.replace('/')}
              className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 dark:bg-amber-500 dark:hover:bg-amber-600 dark:text-navy-950 text-white font-bold rounded-xl text-xs transition-all"
            >
              Bosh sahifaga qaytish
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
