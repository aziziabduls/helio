'use client';

import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/context/AuthContext';
import { ArrowLeft, ArrowRight, KeyRound, Lock, Mail, User as UserIcon } from 'lucide-react';
import React, { useEffect, useState } from 'react';

type AuthStep =
  | 'signin'
  | 'signup'
  | 'signup_otp'
  | 'forgot_email'
  | 'forgot_otp'
  | 'forgot_reset';

interface AuthFormProps {
  onSuccess?: () => void;
  onRecoveryFlowChange?: (active: boolean) => void;
}

export default function AuthForm({ onSuccess, onRecoveryFlowChange }: AuthFormProps) {
  const {
    login,
    signup,
    verifySignupOtp,
    resendSignupOtp,
    sendForgotPasswordOtp,
    verifyForgotPasswordOtp,
    completePasswordReset,
  } = useAuth();

  const [step, setStep] = useState<AuthStep>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const switchStep = (next: AuthStep) => {
    setError(null);
    setStep(next);
    if (onRecoveryFlowChange) {
      onRecoveryFlowChange(next === 'forgot_otp' || next === 'forgot_reset');
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      toast.success('Signed in successfully');
      onSuccess?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign in failed';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await signup(name, email, password);
      if (res.requiresOtp) {
        setOtp('');
        setCooldown(30);
        switchStep('signup_otp');
        toast.success(`Kode OTP dikirim ke ${email}`);
      } else {
        toast.success('Account created and signed in');
        onSuccess?.();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign up failed';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim().length < 6) {
      setError('Masukkan 6 digit kode OTP dari email Anda.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await verifySignupOtp(email, otp, name, password);
      toast.success('Akun berhasil diverifikasi');
      onSuccess?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verifikasi OTP gagal';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      if (step === 'signup_otp') {
        await resendSignupOtp(email);
      } else {
        await sendForgotPasswordOtp(email);
      }
      setCooldown(30);
      toast.success(`Kode OTP baru dikirim ke ${email}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim ulang OTP';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSendForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await sendForgotPasswordOtp(email);
      setOtp('');
      setCooldown(30);
      switchStep('forgot_otp');
      toast.success(`Kode OTP reset password dikirim ke ${email}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim kode reset password';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim().length < 6) {
      setError('Masukkan 6 digit kode OTP dari email Anda.');
      return;
    }
    setError(null);
    setLoading(true);
    onRecoveryFlowChange?.(true);
    try {
      await verifyForgotPasswordOtp(email, otp);
      setNewPassword('');
      setConfirmPassword('');
      switchStep('forgot_reset');
      toast.success('OTP terverifikasi. Silakan buat password baru.');
    } catch (err: unknown) {
      onRecoveryFlowChange?.(false);
      const msg = err instanceof Error ? err.message : 'Verifikasi OTP gagal';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await completePasswordReset(newPassword);
      onRecoveryFlowChange?.(false);
      toast.success('Password berhasil diubah');
      onSuccess?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah password';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const showModeSwitcher = step === 'signin' || step === 'signup';

  return (
    <div className="space-y-4">
      {showModeSwitcher && (
        <div className="flex items-center p-1 bg-white/[0.04] border border-white/[0.08] rounded-xl">
          <button
            type="button"
            onClick={() => switchStep('signin')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
              step === 'signin'
                ? 'bg-white text-black shadow-sm'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchStep('signup')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
              step === 'signup'
                ? 'bg-white text-black shadow-sm'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          {error}
        </div>
      )}

      {(step === 'signin' || step === 'signup') && (
        <form onSubmit={step === 'signin' ? handleSignIn : handleSignUp} className="space-y-4">
          {step === 'signup' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/70">Full Name</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Alexa Orent"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-white/70">
              {step === 'signin' ? 'Email or Username' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={step === 'signin' ? 'text' : 'email'}
                required
                autoComplete={step === 'signin' ? 'username' : 'email'}
                placeholder={step === 'signin' ? 'you@domain.com or username' : 'you@domain.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-white/70">Password</label>
              {step === 'signin' && (
                <button
                  type="button"
                  onClick={() => switchStep('forgot_email')}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 luma-btn luma-btn-primary py-3 text-sm font-bold flex items-center justify-center gap-2 group shadow-md disabled:opacity-50"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{step === 'signin' ? 'Sign In' : 'Send Verification OTP'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </button>
        </form>
      )}

      {(step === 'signup_otp' || step === 'forgot_otp') && (
        <form
          onSubmit={step === 'signup_otp' ? handleVerifySignupOtp : handleVerifyForgotOtp}
          className="space-y-4"
        >
          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] space-y-1 text-xs">
            <div className="font-semibold text-white">
              {step === 'signup_otp' ? 'Verify your email' : 'Reset password verification'}
            </div>
            <p className="text-white/60">
              Masukkan 6 digit kode OTP yang dikirim ke <strong className="text-white">{email}</strong>.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-white/70">6-Digit OTP Code</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm font-mono tracking-[0.25em] text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full luma-btn luma-btn-primary py-3 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>
                {step === 'signup_otp' ? 'Verify & Create Account' : 'Verify OTP'}
              </span>
            )}
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() =>
                switchStep(step === 'signup_otp' ? 'signup' : 'forgot_email')
              }
              className="inline-flex items-center gap-1 text-white/60 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={handleResendOtp}
              className="text-blue-400 hover:text-blue-300 disabled:text-white/40 transition-colors"
            >
              {cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      {step === 'forgot_email' && (
        <form onSubmit={handleSendForgotOtp} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] space-y-1 text-xs">
            <div className="font-semibold text-white">Forgot Password</div>
            <p className="text-white/60">
              Masukkan email akun Anda untuk menerima kode OTP reset password.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-white/70">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full luma-btn luma-btn-primary py-3 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>Send Reset OTP</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => switchStep('signin')}
            className="inline-flex items-center gap-1 text-xs text-white/60 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </button>
        </form>
      )}

      {step === 'forgot_reset' && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] space-y-1 text-xs">
            <div className="font-semibold text-white">Set New Password</div>
            <p className="text-white/60">
              Buat password baru untuk akun <strong className="text-white">{email}</strong>.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-white/70">New Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-white/70">Confirm New Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full luma-btn luma-btn-primary py-3 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>Save New Password</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
