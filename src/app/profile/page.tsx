'use client';

import { ProfilePageSkeleton } from '@/components/PageSkeletons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/context/AuthContext';
import {
  prefetchCalendarBySlug,
  prefetchEventBySlug,
  prefetchGuests,
  Registration,
  toggleFollowCalendar,
  updateProfile,
} from '@/lib/api';
import { formatEventTime } from '@/lib/utils';
import {
  Calendar as CalIcon,
  Edit3,
  ExternalLink,
  Globe,
  Instagram,
  Linkedin,
  Lock,
  LogOut,
  MoreHorizontal,
  Plus,
  QrCode,
  Sparkles,
  Ticket as TicketIcon,
  Trash2,
  Twitter,
  Upload,
  Youtube
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import React, { Suspense, useEffect, useState } from 'react';

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const usernameParam = searchParams.get('username') || searchParams.get('user');

  useEffect(() => {
    if (usernameParam) {
      router.replace(`/profile/${usernameParam}`);
    }
  }, [usernameParam, router]);

  const {
    user,
    token,
    isLoading,
    logout,
    refreshUser,
    openAuthModal,
    changePassword,
    deleteAccount,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'tickets' | 'hosting' | 'calendars'>('tickets');
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Registration | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editTwitter, setEditTwitter] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (
      !selectedTicket ||
      (selectedTicket.status !== 'APPROVED' && selectedTicket.status !== 'CHECKED_IN')
    ) {
      setQrDataUrl(null);
      return;
    }

    if (selectedTicket.qrCode) {
      setQrDataUrl(selectedTicket.qrCode);
      return;
    }

    QRCode.toDataURL(selectedTicket.ticketKey, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0B0E14',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [selectedTicket]);

  useEffect(() => {
    if (user) {
      setEditName(user.name || '');
      setEditUsername(user.username || '');
      setEditBio(user.bio || '');
      setEditAvatar(user.avatarUrl || '');
      setEditWebsite(user.website || '');
      setEditTwitter(user.twitterHandle || '');
    }
  }, [user]);

  if (isLoading) {
    return <ProfilePageSkeleton />;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-28 px-4 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mx-auto text-2xl font-bold">
          <Sparkles className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-white">Sign In to View Profile</h2>
          <p className="text-xs sm:text-sm text-white/50 mt-1 max-w-sm mx-auto">
            Access your event tickets, manage guest lists, and customize your host profile.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={openAuthModal}
            className="w-full sm:w-auto luma-btn luma-btn-primary px-6 py-2.5 text-sm font-bold"
          >
            Sign In with Account
          </button>
          <Link
            href="/login"
            className="w-full sm:w-auto luma-btn luma-btn-secondary px-6 py-2.5 text-sm"
          >
            Go to Login Page
          </Link>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      await updateProfile(token, {
        name: editName,
        username: editUsername,
        bio: editBio,
        avatarUrl: editAvatar,
        website: editWebsite,
        twitterHandle: editTwitter,
      });
      await refreshUser();
      toast.success('Profile updated successfully!');
      setIsEditOpen(false);
    } catch (err: any) {
      const msg = err.message || 'Failed to update profile';
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsPasswordOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password';
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim() !== 'CONFIRM') {
      setDeleteError('Ketik "CONFIRM" untuk melanjutkan penghapusan akun.');
      return;
    }

    setDeleteError(null);
    setIsDeletingAccount(true);
    try {
      await deleteAccount();
      setIsDeleteOpen(false);
      toast.success('Akun berhasil dihapus');
      router.push('/');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus akun';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const registrations = user.registrations || [];
  const hostingEvents = user.events || [];
  const calendars = user.calendars || [];
  const followedCalendars = user.followedCalendars || [];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-10 pb-24 space-y-8">
      {/* ================= PROFILE HERO HEADER ================= */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-7">
        {/* Large Round Avatar */}
        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-white/[0.06] ring-1 ring-white/10 flex-shrink-0 flex items-center justify-center">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-4xl font-extrabold text-white">
              {user.name.charAt(0)}
            </span>
          )}
        </div>

        {/* Info Right */}
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
              {user.name}
            </h1>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSaveError(null);
                  setIsEditOpen(true);
                }}
                className="text-xs text-white/60 hover:text-white border border-white/10 hover:border-white/20 rounded-full px-3 py-1 transition-colors flex items-center gap-1"
              >
                <Edit3 className="w-3 h-3" />
                <span>Edit</span>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Account actions"
                    className="h-7 w-7 inline-flex items-center justify-center text-white/60 hover:text-white border border-white/10 hover:border-white/20 rounded-full transition-colors"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-44 rounded-xl border-white/[0.1] bg-[#161b22] p-1 text-white shadow-2xl"
                >
                  <DropdownMenuItem
                    onClick={() => {
                      setPasswordError(null);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setIsPasswordOpen(true);
                    }}
                    className="rounded-lg px-2.5 py-2 text-xs text-white/85 focus:bg-white/[0.08] focus:text-white cursor-pointer gap-2"
                  >
                    <Lock className="w-3.5 h-3.5 text-white/50" />
                    <span>Change Password</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={logout}
                    className="rounded-lg px-2.5 py-2 text-xs text-white/85 focus:bg-white/[0.08] focus:text-white cursor-pointer gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5 text-white/50" />
                    <span>Sign Out</span>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator className="my-1 bg-white/[0.08]" />

                  <DropdownMenuItem
                    onClick={() => {
                      setDeleteConfirmText('');
                      setDeleteError(null);
                      setIsDeleteOpen(true);
                    }}
                    className="rounded-lg px-2.5 py-2 text-xs text-red-400 focus:bg-red-500/15 focus:text-red-300 cursor-pointer gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Account</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div className="text-sm text-white/60 font-normal">
            @{user.username || 'user'}
          </div>

          <div className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 pt-0.5">
            <CalIcon className="w-3.5 h-3.5 text-white/40 flex-shrink-0" />
            <span>
              Joined {user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'recently'}
            </span>
          </div>

          {/* Stats: Hosted / Attended / Following */}
          <div className="flex items-center gap-4 pt-1 text-xs sm:text-sm">
            <div>
              <span className="font-bold text-white text-sm sm:text-base mr-1">
                {hostingEvents.length}
              </span>
              <span className="text-white/50">Hosted</span>
            </div>
            <div>
              <span className="font-bold text-white text-sm sm:text-base mr-1">
                {registrations.length}
              </span>
              <span className="text-white/50">Attended</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('calendars')}
              className="hover:opacity-80 transition-opacity text-left"
            >
              <span className="font-bold text-white text-sm sm:text-base mr-1">
                {followedCalendars.length}
              </span>
              <span className="text-white/50">Following</span>
            </button>
          </div>

          {/* Social Icons Row */}
          <div className="flex items-center gap-3.5 pt-2 text-white/50">
            {user.instagramHandle && (
              <a
                href={`https://instagram.com/${user.instagramHandle}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-white transition-colors"
                title={`@${user.instagramHandle} on Instagram`}
              >
                <Instagram className="w-4 h-4" />
              </a>
            )}
            {user.twitterHandle && (
              <a
                href={`https://x.com/${user.twitterHandle}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-white transition-colors"
                title={`@${user.twitterHandle} on X`}
              >
                <Twitter className="w-4 h-4" />
              </a>
            )}
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white transition-colors"
              title="YouTube"
            >
              <Youtube className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white transition-colors"
              title="LinkedIn"
            >
              <Linkedin className="w-4 h-4" />
            </a>
            {user.website && (
              <a
                href={user.website}
                target="_blank"
                rel="noreferrer"
                className="hover:text-white transition-colors"
                title={user.website}
              >
                <Globe className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="border-b border-white/[0.08] my-8 sm:my-10" />

      {/* ================= TABS SWITCHER ================= */}
      <div className="flex items-center border-b border-white/[0.08] gap-8">
        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all ${activeTab === 'tickets'
            ? 'border-blue-500 text-white'
            : 'border-transparent text-white/50 hover:text-white'
            }`}
        >
          <TicketIcon className="w-4 h-4" />
          <span>My Tickets</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-white/[0.06] text-white/70">
            {registrations.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('hosting')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all ${activeTab === 'hosting'
            ? 'border-blue-500 text-white'
            : 'border-transparent text-white/50 hover:text-white'
            }`}
        >
          <CalIcon className="w-4 h-4" />
          <span>Hosting Events</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-white/[0.06] text-white/70">
            {hostingEvents.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('calendars')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all ${activeTab === 'calendars'
            ? 'border-blue-500 text-white'
            : 'border-transparent text-white/50 hover:text-white'
            }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Calendars</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-white/[0.06] text-white/70">
            {calendars.length + followedCalendars.length}
          </span>
        </button>
      </div>

      {/* ================= TAB 1: MY TICKETS ================= */}
      {activeTab === 'tickets' && (
        <div className="space-y-4">
          {registrations.length === 0 ? (
            <div className="text-center py-20 border border-dashed border-white/[0.1] rounded-2xl p-8 space-y-4">
              <TicketIcon className="w-10 h-10 text-white/20 mx-auto" />
              <div>
                <h3 className="text-base font-semibold text-white">No Tickets Yet</h3>
                <p className="text-xs text-white/50 mt-1 max-w-sm mx-auto">
                  You haven’t registered for any events yet. Explore upcoming gatherings in your city!
                </p>
              </div>
              <Link
                href="/discover"
                className="inline-flex items-center gap-2 luma-btn luma-btn-primary px-4 py-2 text-xs font-semibold"
              >
                Discover Events
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {registrations.map((reg) => (
                <div
                  key={reg.id}
                  className="luma-card p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {/* Portrait Cover Flyer */}
                    {reg.event?.coverUrl && (
                      <Link
                        href={`/${reg.event.slug}`}
                        className="w-20 sm:w-24 aspect-[3/4] rounded-xl overflow-hidden bg-white/[0.05] flex-shrink-0"
                      >
                        <img
                          src={reg.event.coverUrl}
                          alt={reg.event.name}
                          className="w-full h-full object-cover hover:scale-105 transition-transform"
                        />
                      </Link>
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-blue-400 uppercase tracking-wide">
                          {reg.event ? formatEventTime(reg.event.startAt, reg.event.endAt) : ''}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${reg.status === 'APPROVED'
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                            : reg.status === 'PENDING'
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                              : 'bg-white/[0.05] text-white/60 border-white/[0.08]'
                            }`}
                        >
                          {reg.status}
                        </span>
                      </div>

                      <Link href={`/${reg.event?.slug}`} className="block">
                        <h3 className="text-base sm:text-lg font-bold text-white hover:text-blue-400 transition-colors line-clamp-1">
                          {reg.event?.name}
                        </h3>
                      </Link>

                      <div className="text-xs text-white/50 flex items-center gap-2 pt-1">
                        <span>Ticket: <strong className="text-white/80">{reg.ticket?.name || 'General Admission'}</strong></span>
                        {/* <span>•</span>
                        <span>Key: <code className="text-white/70 font-mono text-[11px]">{reg.ticketKey}</code></span> */}
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => setSelectedTicket(reg)}
                          className="luma-btn luma-btn-secondary px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <QrCode className="w-4 h-4 text-blue-400" />
                          <span>MyPass</span>
                        </button>
                        <Link
                          href={`/${reg.event?.slug}`}
                          className="p-2 rounded-full hover:bg-white/[0.08] text-white/50 hover:text-white transition-colors"
                          title="View Event Page"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* QR Code Pass CTA */}
                  {/* <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(reg)}
                      className="luma-btn luma-btn-secondary px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <QrCode className="w-4 h-4 text-blue-400" />
                      <span>MyPass</span>
                    </button>
                    <Link
                      href={`/${reg.event?.slug}`}
                      className="p-2 rounded-full hover:bg-white/[0.08] text-white/50 hover:text-white transition-colors"
                      title="View Event Page"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                  </div> */}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: HOSTING EVENTS ================= */}
      {activeTab === 'hosting' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white/40">
              Events You Are Hosting
            </h2>
            <Link
              href="/create"
              className="luma-btn luma-btn-primary px-3.5 py-1.5 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Host New Event</span>
            </Link>
          </div>

          {hostingEvents.length === 0 ? (
            <div className="text-center py-20 border border-dashed border-white/[0.1] rounded-2xl p-8 space-y-4">
              <CalIcon className="w-10 h-10 text-white/20 mx-auto" />
              <div>
                <h3 className="text-base font-semibold text-white">No Hosted Events Yet</h3>
                <p className="text-xs text-white/50 mt-1 max-w-sm mx-auto">
                  Create your first event, set up registration approvals, and generate custom QR passes.
                </p>
              </div>
              <Link
                href="/create"
                className="inline-flex items-center gap-2 luma-btn luma-btn-primary px-4 py-2 text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Create Event Now
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {hostingEvents.map((event) => (
                <div
                  key={event.id}
                  className="flex items-center gap-3.5 sm:gap-4 p-2 sm:p-2.5 -mx-2 sm:-mx-2.5 rounded-2xl hover:bg-white/[0.04] transition-all group justify-between"
                >
                  <Link
                    href={`/${event.slug}`}
                    onMouseEnter={() => prefetchEventBySlug(event.slug)}
                    onFocus={() => prefetchEventBySlug(event.slug)}
                    className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1"
                  >
                    {/* Square Thumbnail */}
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white/[0.05] ring-1 ring-white/[0.08] flex-shrink-0">
                      <img
                        src={event.coverUrl}
                        alt={event.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </div>

                    <div className="space-y-0.5 sm:space-y-1 min-w-0 flex-1">
                      <div className="text-xs text-white/50 font-medium">
                        {formatEventTime(event.startAt, event.endAt)}
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-blue-400 transition-colors line-clamp-1 leading-snug">
                        {event.name}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-white/60">
                        <div className="w-4 h-4 rounded-full overflow-hidden bg-blue-500/20 ring-1 ring-white/10 flex-shrink-0">
                          {user.avatarUrl ? (
                            <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[9px] text-white flex items-center justify-center h-full">
                              {user.name.charAt(0)}
                            </span>
                          )}
                        </div>
                        <span className="truncate">By {user.name}</span>
                      </div>

                      <div className="text-xs text-white/40 truncate">
                        {event.calendar?.name || event.city || event.address || 'Online Event'}
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Link
                      href={`/manage/${event.slug}`}
                      onMouseEnter={() => {
                        prefetchEventBySlug(event.slug);
                        prefetchGuests(event.id);
                      }}
                      onFocus={() => {
                        prefetchEventBySlug(event.slug);
                        prefetchGuests(event.id);
                      }}
                      className="luma-btn luma-btn-primary px-3 py-1.5 text-xs font-semibold"
                    >
                      Manage
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: CALENDARS ================= */}
      {activeTab === 'calendars' && (
        <div className="space-y-8">
          {followedCalendars.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50">
                Following ({followedCalendars.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {followedCalendars.map((cal) => (
                  <div key={cal.id} className="luma-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/10 ring-1 ring-white/20 flex-shrink-0">
                          {cal.avatarUrl && (
                            <img src={cal.avatarUrl} alt={cal.name} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-white truncate">{cal.name}</h4>
                          <p className="text-xs text-white/40">{cal.subscriberCount?.toLocaleString()} followers</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await toggleFollowCalendar(cal.slug);
                            await refreshUser();
                            toast.success(`Unfollowed ${cal.name}`);
                          } catch (err: any) {
                            toast.error(err?.message || 'Failed to unfollow');
                          }
                        }}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full border border-blue-500/40 text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 transition-colors flex-shrink-0"
                      >
                        Following
                      </button>
                    </div>
                    {cal.description && (
                      <p className="text-xs text-white/60 line-clamp-2">{cal.description}</p>
                    )}
                    <Link
                      href={`/calendar/${cal.slug}`}
                      onMouseEnter={() => prefetchCalendarBySlug(cal.slug)}
                      onFocus={() => prefetchCalendarBySlug(cal.slug)}
                      className="inline-block text-xs font-semibold text-blue-400 hover:text-blue-300"
                    >
                      View Calendar →
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            {followedCalendars.length > 0 && calendars.length > 0 && (
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50">
                Your Calendars ({calendars.length})
              </h3>
            )}
            {calendars.length === 0 && followedCalendars.length === 0 ? (
              <div className="text-center py-20 border border-dashed border-white/[0.1] rounded-2xl p-8 space-y-4">
                <Sparkles className="w-10 h-10 text-white/20 mx-auto" />
                <div>
                  <h3 className="text-base font-semibold text-white">No Community Calendars</h3>
                  <p className="text-xs text-white/50 mt-1 max-w-sm mx-auto">
                    You haven’t followed or created any community calendars yet. Explore calendars on Discover!
                  </p>
                </div>
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-2 luma-btn luma-btn-primary px-4 py-2 text-xs font-semibold"
                >
                  Discover Calendars
                </Link>
              </div>
            ) : calendars.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {calendars.map((cal) => (
                  <div key={cal.id} className="luma-card p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/10 ring-1 ring-white/20">
                        {cal.avatarUrl && (
                          <img src={cal.avatarUrl} alt={cal.name} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">{cal.name}</h4>
                        <p className="text-xs text-white/40">{cal.subscriberCount?.toLocaleString()} followers</p>
                      </div>
                    </div>
                    {cal.description && (
                      <p className="text-xs text-white/60 line-clamp-2">{cal.description}</p>
                    )}
                    <Link
                      href={`/calendar/${cal.slug}`}
                      onMouseEnter={() => prefetchCalendarBySlug(cal.slug)}
                      onFocus={() => prefetchCalendarBySlug(cal.slug)}
                      className="inline-block text-xs font-semibold text-blue-400 hover:text-blue-300"
                    >
                      View Calendar →
                    </Link>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* ================= EDIT PROFILE DIALOG ================= */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-md bg-[#161b22] border-white/[0.1] text-white p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-white">Edit Host Profile</DialogTitle>
          </DialogHeader>

          {saveError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              {saveError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Full Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Username</label>
              <div className="relative">
                <span className="text-sm text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2">@</span>
                <input
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) =>
                    setEditUsername(
                      e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '')
                    )
                  }
                  placeholder="username"
                  className="w-full pl-8 pr-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <p className="text-[11px] text-white/40">
                3-30 characters (a-z, 0-9, _, -). Used for your profile URL and login.
              </p>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Bio</label>
              <textarea
                rows={3}
                placeholder="Tell guests about yourself or what you build..."
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/70">Photo Avatar</label>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl overflow-hidden ring-1 ring-white/20 bg-white/[0.05] flex-shrink-0">
                  {editAvatar ? (
                    <img src={editAvatar} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-bold text-white/40">
                      ?
                    </div>
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-xs font-semibold text-blue-400 transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            if (file.size > 2 * 1024 * 1024) {
                              toast.error('Image size exceeds 2 MB. Please select a photo under 2 MB.');
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              if (ev.target?.result) setEditAvatar(ev.target.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                  {/* <input
                    type="url"
                    placeholder="Or enter avatar image URL (https://...)"
                    value={editAvatar}
                    onChange={(e) => setEditAvatar(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
                  /> */}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Website URL</label>
              <input
                type="url"
                placeholder="https://yourwebsite.com"
                value={editWebsite}
                onChange={(e) => setEditWebsite(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Twitter / X Username</label>
              <input
                type="text"
                placeholder="handle (without @)"
                value={editTwitter}
                onChange={(e) => setEditTwitter(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="luma-btn luma-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="luma-btn luma-btn-primary px-5 py-2 text-xs font-bold disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= DELETE ACCOUNT CONFIRM DIALOG ================= */}
      <Dialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open);
          if (!open) {
            setDeleteConfirmText('');
            setDeleteError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-[#161b22] border-white/[0.1] text-white p-6 shadow-2xl">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-lg font-bold text-white">
              Delete Account
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60 leading-relaxed">
              This will permanently delete your account (<strong className="text-white">{user.email}</strong>) and cannot be undone. Type <code className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-red-300">CONFIRM</code> below to proceed.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              {deleteError}
            </div>
          )}

          <form onSubmit={handleDeleteAccount} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/70">
                Type CONFIRM to delete
              </label>
              <input
                type="text"
                required
                autoComplete="off"
                placeholder="CONFIRM"
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  if (deleteError) setDeleteError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] font-mono text-sm text-white placeholder-white/30 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={() => setIsDeleteOpen(false)}
                className="luma-btn luma-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isDeletingAccount || deleteConfirmText.trim() !== 'CONFIRM'}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingAccount ? 'Deleting...' : 'Delete Account'}</span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= CHANGE PASSWORD DIALOG ================= */}
      <Dialog open={isPasswordOpen} onOpenChange={setIsPasswordOpen}>
        <DialogContent className="sm:max-w-md bg-[#161b22] border-white/[0.1] text-white p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-white">Change Password</DialogTitle>
          </DialogHeader>

          {passwordError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              {passwordError}
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4 pt-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Current Password</label>
              <input
                type="password"
                required
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">New Password</label>
              <input
                type="password"
                required
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-white/70">Confirm New Password</label>
              <input
                type="password"
                required
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsPasswordOpen(false)}
                className="luma-btn luma-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="luma-btn luma-btn-primary px-5 py-2 text-xs font-bold disabled:opacity-50"
              >
                {isUpdatingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= DELETE ACCOUNT CONFIRM DIALOG ================= */}
      <Dialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open);
          if (!open) {
            setDeleteConfirmText('');
            setDeleteError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-[#161b22] border-white/[0.1] text-white p-6 shadow-2xl">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-lg font-bold text-white">
              Delete Account
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60 leading-relaxed">
              This will permanently delete your account (<strong className="text-white">{user.email}</strong>) and cannot be undone. Type <code className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-red-300">CONFIRM</code> below to proceed.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              {deleteError}
            </div>
          )}

          <form onSubmit={handleDeleteAccount} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/70">
                Type CONFIRM to delete
              </label>
              <input
                type="text"
                required
                autoComplete="off"
                placeholder="CONFIRM"
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  if (deleteError) setDeleteError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] font-mono text-sm text-white placeholder-white/30 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={() => setIsDeleteOpen(false)}
                className="luma-btn luma-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isDeletingAccount || deleteConfirmText.trim() !== 'CONFIRM'}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingAccount ? 'Deleting...' : 'Delete Account'}</span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= TICKET QR PASS MODAL ================= */}
      {selectedTicket && (
        <Dialog open={!!selectedTicket} onOpenChange={() => setSelectedTicket(null)}>
          <DialogContent className="sm:max-w-sm bg-[#161b22] border-white/[0.1] text-white p-6 shadow-2xl text-center space-y-4">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-white text-center">
                Digital Event Pass
              </DialogTitle>
            </DialogHeader>

            <div>
              <h3 className="text-base font-extrabold text-white">
                {selectedTicket.event?.name}
              </h3>
              <p className="text-xs text-white/60 mt-0.5">
                {selectedTicket.ticket?.name || 'General Admission'}
              </p>
            </div>

            {(selectedTicket.status === 'APPROVED' || selectedTicket.status === 'CHECKED_IN') ? (
              qrDataUrl && (
                <div className="w-48 h-48 bg-white p-2.5 rounded-2xl mx-auto overflow-hidden shadow-xl ring-2 ring-blue-500/30">
                  <img
                    src={qrDataUrl}
                    alt="Ticket QR Code"
                    className="w-full h-full object-contain"
                  />
                </div>
              )
            ) : (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
                {selectedTicket.status === 'PENDING'
                  ? 'Menunggu persetujuan host. QR Code dan Pass ID akan muncul setelah di-approve.'
                  : 'Registrasi tidak disetujui oleh host.'}
              </div>
            )}

            <div className="p-3 bg-white/[0.04] border border-white/[0.08] rounded-xl text-left space-y-1">
              <div className="text-[11px] text-white/40">Ticket Holder</div>
              <div className="text-xs font-semibold text-white">{selectedTicket.name}</div>
              {(selectedTicket.status === 'APPROVED' || selectedTicket.status === 'CHECKED_IN') && (
                <div className="text-[11px] text-white/50 font-mono pt-1">
                  Pass ID: {selectedTicket.ticketKey}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedTicket(null)}
              className="w-full luma-btn luma-btn-primary py-2.5 text-xs font-bold"
            >
              Close Pass
            </button>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfilePageSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
