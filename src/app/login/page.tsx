'use client';

import AuthForm from '@/components/AuthForm';
import { useAuth } from '@/context/AuthContext';
import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';

export default function LoginPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [inRecoveryFlow, setInRecoveryFlow] = useState(false);

  useEffect(() => {
    if (user && !inRecoveryFlow) {
      router.push('/profile');
    }
  }, [user, inRecoveryFlow, router]);

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md luma-card p-6 sm:p-8 space-y-6 relative border border-white/[0.1] bg-[#161b22]/90 shadow-2xl">
        <div className="absolute inset-0 bg-blue-500/5 filter blur-3xl pointer-events-none rounded-3xl" />

        <div className="text-center space-y-2 relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs text-blue-400 font-semibold mb-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>helio ✦ events</span>
          </Link>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome to Helio
          </h1>
          <p className="text-xs sm:text-sm text-white/50 max-w-xs mx-auto">
            Sign in to your account, create a new one with OTP verification, or reset your password.
          </p>
        </div>

        <div className="relative z-10">
          <AuthForm
            onSuccess={() => router.push('/profile')}
            onRecoveryFlowChange={setInRecoveryFlow}
          />
        </div>
      </div>
    </div>
  );
}
