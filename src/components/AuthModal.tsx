'use client';

import AuthForm from '@/components/AuthForm';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import React from 'react';

export default function AuthModal() {
  const { isAuthModalOpen, closeAuthModal } = useAuth();

  return (
    <Dialog open={isAuthModalOpen} onOpenChange={(open) => !open && closeAuthModal()}>
      <DialogContent className="sm:max-w-md bg-[#161b22] border-white/[0.1] text-white p-6 shadow-2xl">
        <div className="text-center space-y-2 mb-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs text-blue-400 font-semibold mb-1">
            <span>helio ✦ events</span>
          </div>

          <DialogTitle className="text-2xl font-extrabold tracking-tight text-white text-center">
            Welcome to Helio
          </DialogTitle>
          <p className="text-xs text-white/50 max-w-xs mx-auto">
            Sign in, verify with OTP, or recover your password to manage your tickets and events.
          </p>
        </div>

        <AuthForm onSuccess={closeAuthModal} />
      </DialogContent>
    </Dialog>
  );
}
