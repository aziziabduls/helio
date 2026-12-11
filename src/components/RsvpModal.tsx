'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/context/AuthContext';
import { useMediaQuery } from '@/hooks/use-media-query';
import { EventItem, registerForEvent, Registration, Ticket } from '@/lib/api';
import { formatEventDate, formatEventTime } from '@/lib/utils';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useId, useRef, useState } from 'react';

export interface SelectedMerchItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  currency: string;
  imageUrl?: string;
}

interface RsvpModalProps {
  event: EventItem;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialTicketId?: string;
  selectedMerchandise?: SelectedMerchItem[];
}

interface SaleStatus {
  status: 'ended' | 'upcoming' | 'presale' | 'open';
  badgeText: string | null;
  badgeClass: string;
  canPurchase: boolean;
}

function getTicketSaleStatus(ticket: Ticket, isEventPast: boolean): SaleStatus {
  if (isEventPast) {
    return {
      status: 'ended',
      badgeText: 'Event ended',
      badgeClass: 'border-white/[0.08] bg-[#1a1e28] text-[#7a8296]',
      canPurchase: false,
    };
  }

  const now = new Date();
  const saleStart = ticket.saleStartAt ? new Date(ticket.saleStartAt) : null;
  const saleEnd = ticket.saleEndAt ? new Date(ticket.saleEndAt) : null;

  if (saleStart && !isNaN(saleStart.getTime()) && now < saleStart) {
    const formatted = saleStart.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    return {
      status: 'upcoming',
      badgeText: `Opens ${formatted}`,
      badgeClass: 'border-[#e5a93c]/25 bg-[#e5a93c]/10 text-[#e5a93c]',
      canPurchase: false,
    };
  }

  if (saleEnd && !isNaN(saleEnd.getTime()) && now > saleEnd) {
    return {
      status: 'ended',
      badgeText: 'Sale ended',
      badgeClass: 'border-[#e5484d]/25 bg-[#e5484d]/10 text-[#e5484d]',
      canPurchase: false,
    };
  }

  if (saleEnd && !isNaN(saleEnd.getTime())) {
    const formatted = saleEnd.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    return {
      status: 'presale',
      badgeText: `Ends ${formatted}`,
      badgeClass: 'border-[#3b82f6]/25 bg-[#3b82f6]/10 text-[#60a5fa]',
      canPurchase: true,
    };
  }

  return {
    status: 'open',
    badgeText: null,
    badgeClass: '',
    canPurchase: true,
  };
}

function formatPrice(amount: number, currency: string) {
  return amount === 0 ? 'Free' : `${currency} ${Number(amount).toLocaleString()}`;
}

export default function RsvpModal({
  event,
  isOpen,
  onClose,
  onSuccess,
  initialTicketId,
  selectedMerchandise = [],
}: RsvpModalProps) {
  const { user } = useAuth();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [mounted, setMounted] = useState(false);

  const formId = useId();
  const nameInputId = `${formId}-name`;
  const emailInputId = `${formId}-email`;
  const notesInputId = `${formId}-notes`;
  const tierGroupLabelId = `${formId}-tier-label`;

  const [name, setName] = useState(() => user?.name || '');
  const [email, setEmail] = useState(() => user?.email || '');
  const lastAutofilledUserIdRef = useRef<string | null>(user?.id ?? null);
  const [projectIdea, setProjectIdea] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedRegistration, setConfirmedRegistration] = useState<Registration | null>(null);
  const [passQrUrl, setPassQrUrl] = useState<string | null>(null);

  const isPast = event.endAt ? new Date() > new Date(event.endAt) : false;
  const tickets = event.tickets ?? [];
  const firstPurchasable =
    tickets.find((t) => getTicketSaleStatus(t, isPast).canPurchase) || tickets[0];

  const [selectedTicketId, setSelectedTicketId] = useState<string>(
    initialTicketId || firstPurchasable?.id || ''
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const currentUserId = user?.id ?? null;
    if (currentUserId !== lastAutofilledUserIdRef.current) {
      lastAutofilledUserIdRef.current = currentUserId;
      if (user) {
        setName(user.name || '');
        setEmail(user.email || '');
      } else {
        setName('');
        setEmail('');
      }
      return;
    }

    if (user && isOpen) {
      setName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [user, isOpen]);

  useEffect(() => {
    if (initialTicketId) {
      setSelectedTicketId(initialTicketId);
    } else if (firstPurchasable?.id) {
      setSelectedTicketId(firstPurchasable.id);
    }
  }, [initialTicketId, firstPurchasable?.id]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setFieldErrors({});
    }
  }, [isOpen, event.id]);

  useEffect(() => {
    let active = true;
    if (
      !confirmedRegistration ||
      (confirmedRegistration.status !== 'APPROVED' &&
        confirmedRegistration.status !== 'CHECKED_IN')
    ) {
      setPassQrUrl(null);
      return;
    }

    if (confirmedRegistration.qrCode) {
      setPassQrUrl(confirmedRegistration.qrCode);
      return;
    }

    QRCode.toDataURL(confirmedRegistration.ticketKey, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0b0d14',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setPassQrUrl(url);
      })
      .catch(() => {
        if (active) setPassQrUrl(null);
      });

    return () => {
      active = false;
    };
  }, [confirmedRegistration]);

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) || firstPurchasable;
  const activeTicketSaleStatus = activeTicket ? getTicketSaleStatus(activeTicket, isPast) : null;

  const merchTotal = selectedMerchandise.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const ticketPrice = activeTicket?.price || 0;
  const grandTotal = ticketPrice + merchTotal;
  const currency = activeTicket?.currency || selectedMerchandise[0]?.currency || 'IDR';

  const timeFormatted = formatEventTime(event.startAt, event.endAt);
  const dateFormatted = formatEventDate(event.startAt);
  const needsApproval = Boolean(activeTicket?.requireApproval || event.requireApproval);

  const validateForm = () => {
    const nextErrors: { name?: string; email?: string } = {};
    if (!name.trim()) {
      nextErrors.name = 'Enter your full name to issue your pass';
    }
    if (!email.trim()) {
      nextErrors.email = 'Enter an email address for pass delivery';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address';
    }
    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPast) {
      const msg = 'This event has ended and registrations are closed';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!activeTicket) {
      const msg = 'No ticket tier is available for this event';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (activeTicketSaleStatus && !activeTicketSaleStatus.canPurchase) {
      const msg = activeTicketSaleStatus.badgeText || 'This ticket is currently unavailable';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!validateForm()) {
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const reg = await registerForEvent(event.id, {
        name: name.trim(),
        email: email.trim(),
        ticketId: activeTicket.id,
        answers: {
          ...(projectIdea.trim() ? { projectIdea: projectIdea.trim() } : {}),
          ...(selectedMerchandise.length > 0 ? { merchandise: selectedMerchandise } : {}),
        },
        notes:
          selectedMerchandise.length > 0
            ? `Add-ons: ${selectedMerchandise.map((m) => `${m.name} (x${m.quantity})`).join(', ')}`
            : undefined,
      });
      setConfirmedRegistration(reg);
      toast.success(
        reg.status === 'APPROVED'
          ? 'Registration confirmed'
          : 'Request submitted for host approval'
      );
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Failed to submit registration';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getGoogleCalendarUrl = () => {
    const startIso = new Date(event.startAt).toISOString().replace(/-|:|\.\d\d\d/g, '');
    const endIso = new Date(event.endAt).toISOString().replace(/-|:|\.\d\d\d/g, '');
    const title = encodeURIComponent(event.name);
    const details = encodeURIComponent(event.description);
    const location = encodeURIComponent(event.address || event.city || '');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startIso}/${endIso}&details=${details}&location=${location}`;
  };

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#11141c]';

  const renderMobileCloseButton = () => {
    if (isDesktop) return null;
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={onClose}
        aria-label="Close registration drawer"
        className={`h-10 w-10 flex-shrink-0 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#a3a9b8] hover:bg-[#222734] hover:text-[#eef0f5] transition-colors duration-150 ${focusRingClass}`}
      >
        <X className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
      </Button>
    );
  };

  const renderConfirmationView = () => {
    if (!confirmedRegistration) return null;
    const isApproved = confirmedRegistration.status === 'APPROVED';

    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#11141c]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-5">
          <div className={`min-w-0 space-y-1.5 ${isDesktop ? 'pr-10' : ''}`}>
            <div className="inline-flex items-center gap-2 text-xs text-[#a3a9b8]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${isApproved ? 'bg-[#4cc38a]' : 'bg-[#e5a93c]'}`}
              />
              <span>{isApproved ? 'Pass issued' : 'Request received'}</span>
            </div>
            <h2 className="text-xl font-medium tracking-[-0.01em] leading-snug text-[#eef0f5] break-words">
              {isApproved ? 'You are on the guest list' : 'Awaiting host approval'}
            </h2>
          </div>
          {renderMobileCloseButton()}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4">
              {isApproved ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 stroke-[1.5] flex-shrink-0 text-[#4cc38a]"
                  aria-hidden="true"
                />
              ) : (
                <Clock
                  className="mt-0.5 h-4 w-4 stroke-[1.5] flex-shrink-0 text-[#e5a93c]"
                  aria-hidden="true"
                />
              )}
              <p className="text-sm leading-relaxed text-[#a3a9b8]">
                {isApproved
                  ? `Your pass for ${event.name} has been emailed to ${confirmedRegistration.email || email}.`
                  : `Your request for ${event.name} is with the host. Once approved, your QR pass will be sent to ${confirmedRegistration.email || email}.`}
              </p>
            </div>

            {/* Perforated digital pass stub */}
            <div className="relative rounded-2xl border border-white/[0.08] bg-[#0b0d14] text-left">
              <div className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-[#7a8296] tabular-nums">
                      {dateFormatted} · {timeFormatted}
                    </p>
                    <h3 className="text-base font-medium text-[#eef0f5] break-words">
                      {event.name}
                    </h3>
                  </div>
                  <Badge
                    variant="outline"
                    className="flex-shrink-0 rounded-md border-white/[0.08] bg-[#1a1e28] px-2.5 py-1 text-xs font-medium text-[#eef0f5]"
                  >
                    {confirmedRegistration.ticket?.name || activeTicket?.name || 'General Admission'}
                  </Badge>
                </div>

                {(event.address || event.city) && (
                  <p className="flex items-center gap-2 text-xs text-[#a3a9b8]">
                    <MapPin className="h-4 w-4 stroke-[1.5] flex-shrink-0 text-[#7a8296]" aria-hidden="true" />
                    <span className="truncate">{event.address || event.city}</span>
                  </p>
                )}

                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
                  <span className="text-[#7a8296]">Attendee</span>
                  <span className="font-medium text-[#eef0f5]">
                    {confirmedRegistration.name || name}
                  </span>
                </div>
              </div>

              {/* Perforated stub divider */}
              <div className="relative flex items-center px-4" aria-hidden="true">
                <div className="-ml-6 h-4 w-4 rounded-full border-r border-white/[0.08] bg-[#11141c]" />
                <div className="mx-2 flex-1 border-t border-dashed border-white/[0.12]" />
                <div className="-mr-6 h-4 w-4 rounded-full border-l border-white/[0.08] bg-[#11141c]" />
              </div>

              <div className="flex flex-col items-center p-5 text-center space-y-3">
                {isApproved && passQrUrl ? (
                  <>
                    <div className="rounded-xl bg-white p-2.5">
                      <img
                        src={passQrUrl}
                        alt={`Entry QR code for ${event.name}`}
                        width={176}
                        height={176}
                        className="h-44 w-44 object-contain block"
                      />
                    </div>
                    {confirmedRegistration.ticketKey && (
                      <code className="rounded-md border border-white/[0.08] bg-[#1a1e28] px-2.5 py-1 font-mono text-xs text-[#a3a9b8]">
                        {confirmedRegistration.ticketKey}
                      </code>
                    )}
                  </>
                ) : (
                  <p className="rounded-lg border border-white/[0.08] bg-[#11141c] px-4 py-3 text-xs text-[#a3a9b8]">
                    {isApproved
                      ? 'Preparing your check-in pass'
                      : 'QR pass and ticket key will be issued after host approval'}
                  </p>
                )}
              </div>
            </div>

            {selectedMerchandise.length > 0 && (
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 space-y-2.5">
                <div className="text-xs font-medium text-[#a3a9b8]">Included add-ons</div>
                <div className="space-y-1.5">
                  {selectedMerchandise.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate text-[#a3a9b8]">
                        {m.name} × {m.quantity}
                      </span>
                      <span className="flex-shrink-0 font-medium tabular-nums text-[#eef0f5]">
                        {m.price === 0 ? 'Free' : `${currency} ${(m.price * m.quantity).toLocaleString()}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-2 border-t border-white/[0.08] bg-[#11141c] px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:flex-row">
          <Button
            asChild
            variant="default"
            className={`h-11 flex-1 gap-2 rounded-lg bg-[#eef0f5] font-medium text-[#0b0d14] hover:bg-[#eef0f5]/90 shadow-none transition-colors duration-150 active:scale-[0.98] ${focusRingClass}`}
          >
            <a href={getGoogleCalendarUrl()} target="_blank" rel="noopener noreferrer">
              <CalendarIcon className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
              <span>Add to calendar</span>
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className={`h-11 rounded-lg border-white/[0.08] bg-[#1a1e28] px-6 font-medium text-[#eef0f5] hover:bg-[#222734] transition-colors duration-150 active:scale-[0.98] ${focusRingClass}`}
          >
            Done
          </Button>
        </div>
      </div>
    );
  };

  const renderFormView = () => {
    const submitDisabled =
      isSubmitting ||
      isPast ||
      !activeTicket ||
      (activeTicketSaleStatus ? !activeTicketSaleStatus.canPurchase : false);

    return (
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-busy={isSubmitting}
        className="flex h-full min-h-0 flex-col overflow-hidden bg-[#11141c]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-5">
          <div className={`min-w-0 space-y-1.5 ${isDesktop ? 'pr-10' : ''}`}>
            <p className="text-xs text-[#a3a9b8] tabular-nums">
              {dateFormatted} · {timeFormatted}
            </p>
            <h2 className="text-xl font-medium leading-snug tracking-[-0.01em] text-[#eef0f5] break-words">
              {event.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7a8296]">
              <span>
                Hosted by <span className="text-[#a3a9b8]">{event.host?.name || 'Community Host'}</span>
              </span>
              {event.city && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 stroke-[1.5] text-[#7a8296]" aria-hidden="true" />
                  <span>{event.city}</span>
                </span>
              )}
            </div>
          </div>
          {renderMobileCloseButton()}
        </div>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="mx-6 mt-4 flex items-start gap-2.5 rounded-lg border border-[#e5484d]/25 bg-[#e5484d]/10 px-3.5 py-2.5 text-xs text-[#e5484d]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 stroke-[1.5] flex-shrink-0" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-5 space-y-6">
          {/* Ticket Selection */}
          <fieldset className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <legend
                id={tierGroupLabelId}
                className="text-xs font-medium text-[#a3a9b8]"
              >
                Select ticket
              </legend>
              {tickets.length > 0 && (
                <span className="text-xs text-[#7a8296] tabular-nums">
                  {tickets.length} {tickets.length === 1 ? 'tier' : 'tiers'}
                </span>
              )}
            </div>

            {tickets.length > 0 ? (
              <div
                role="radiogroup"
                aria-labelledby={tierGroupLabelId}
                className="space-y-2"
              >
                {tickets.map((t) => {
                  const saleStatus = getTicketSaleStatus(t, isPast);
                  const isSelected = selectedTicketId === t.id;
                  const isFree = t.price === 0 || t.type === 'free';
                  const remaining = t.capacity
                    ? Math.max(0, t.capacity - (event._count?.registrations || 0))
                    : null;

                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-disabled={!saleStatus.canPurchase}
                      onClick={() => {
                        if (saleStatus.canPurchase) {
                          setSelectedTicketId(t.id);
                          setError(null);
                        } else {
                          toast.info(saleStatus.badgeText || 'This ticket is currently unavailable');
                        }
                      }}
                      className={`w-full rounded-xl border p-4 text-left transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRingClass} ${
                        !saleStatus.canPurchase
                          ? 'cursor-not-allowed border-white/[0.06] bg-[#0b0d14]/60 opacity-55'
                          : isSelected
                            ? 'cursor-pointer border-[#3b82f6] bg-[#1a1e28]'
                            : 'cursor-pointer border-white/[0.08] bg-[#0b0d14] hover:border-white/[0.16] hover:bg-[#1a1e28]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                              isSelected && saleStatus.canPurchase
                                ? 'border-[#3b82f6] bg-[#3b82f6]'
                                : 'border-white/30 bg-transparent'
                            }`}
                          >
                            {isSelected && saleStatus.canPurchase && (
                              <span className="h-1.5 w-1.5 rounded-full bg-[#eef0f5]" />
                            )}
                          </span>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-[#eef0f5]">
                                {t.name}
                              </span>

                              {saleStatus.badgeText && (
                                <Badge
                                  variant="outline"
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${saleStatus.badgeClass}`}
                                >
                                  {saleStatus.badgeText}
                                </Badge>
                              )}

                              {(t.requireApproval || event.requireApproval) && (
                                <Badge
                                  variant="outline"
                                  className="rounded-md border-[#e5a93c]/25 bg-[#e5a93c]/10 px-2 py-0.5 text-[11px] font-medium text-[#e5a93c] gap-1"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                                  <span>Approval required</span>
                                </Badge>
                              )}
                            </div>

                            {remaining !== null && (
                              <p className="text-xs text-[#7a8296] tabular-nums">
                                {remaining === 0
                                  ? 'No spots left'
                                  : `${remaining} ${remaining === 1 ? 'spot' : 'spots'} left`}
                              </p>
                            )}
                          </div>
                        </div>

                        <span className="flex-shrink-0 text-sm font-medium tabular-nums text-[#eef0f5]">
                          {isFree ? 'Free' : formatPrice(t.price, t.currency || 'IDR')}
                        </span>
                      </div>

                      {t.description && (
                        <p className="mt-3 border-t border-white/[0.06] pt-2.5 text-xs leading-relaxed whitespace-pre-line text-[#a3a9b8]">
                          {t.description}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 text-xs leading-relaxed text-[#a3a9b8]">
                No ticket tiers are configured for this event yet
              </div>
            )}
          </fieldset>

          {/* Order Summary */}
          {activeTicket && (
            <section
              aria-label="Order summary"
              className="rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 text-xs space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[#a3a9b8]">
                  <span className="truncate">{activeTicket.name}</span>
                  <span className="flex-shrink-0 font-medium tabular-nums text-[#eef0f5]">
                    {formatPrice(ticketPrice, currency)}
                  </span>
                </div>

                {selectedMerchandise.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-[#a3a9b8]">
                    <span className="truncate">
                      {m.name} × {m.quantity}
                    </span>
                    <span className="flex-shrink-0 font-medium tabular-nums text-[#eef0f5]">
                      {m.price === 0 ? 'Free' : `${currency} ${(m.price * m.quantity).toLocaleString()}`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-dashed border-white/[0.1] pt-3">
                <span className="text-xs font-medium text-[#a3a9b8]">Total</span>
                <span className="font-mono text-sm font-medium tabular-nums text-[#eef0f5]">
                  {formatPrice(grandTotal, currency)}
                </span>
              </div>
            </section>
          )}

          {/* Registrant Details */}
          <section aria-label="Registrant details" className="space-y-4 border-t border-white/[0.08] pt-5">
            <h3 className="text-xs font-medium text-[#a3a9b8]">Your details</h3>

            <div className="space-y-1.5">
              <label htmlFor={nameInputId} className="block text-xs font-medium text-[#a3a9b8]">
                Full name
              </label>
              <Input
                id={nameInputId}
                type="text"
                required
                autoComplete="name"
                placeholder="Full name"
                value={name}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? `${nameInputId}-error` : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }}
                className={`h-10 rounded-lg border-white/[0.08] bg-[#0b0d14] text-sm text-[#eef0f5] placeholder:text-[#7a8296] focus-visible:border-[#3b82f6] ${focusRingClass}`}
              />
              {fieldErrors.name && (
                <p id={`${nameInputId}-error`} role="alert" className="flex items-center gap-1.5 text-xs text-[#e5484d]">
                  <AlertCircle className="h-4 w-4 stroke-[1.5] flex-shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.name}</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={emailInputId} className="block text-xs font-medium text-[#a3a9b8]">
                Email address
              </label>
              <Input
                id={emailInputId}
                type="email"
                required
                autoComplete="email"
                placeholder="you@domain.com"
                value={email}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={`${emailInputId}-hint${fieldErrors.email ? ` ${emailInputId}-error` : ''}`}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                className={`h-10 rounded-lg border-white/[0.08] bg-[#0b0d14] text-sm text-[#eef0f5] placeholder:text-[#7a8296] focus-visible:border-[#3b82f6] ${focusRingClass}`}
              />
              {fieldErrors.email && (
                <p id={`${emailInputId}-error`} role="alert" className="flex items-center gap-1.5 text-xs text-[#e5484d]">
                  <AlertCircle className="h-4 w-4 stroke-[1.5] flex-shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.email}</span>
                </p>
              )}
              <p id={`${emailInputId}-hint`} className="text-xs text-[#7a8296]">
                Pass and event updates will be sent to this address
              </p>
            </div>

            {needsApproval && (
              <div className="space-y-1.5">
                <label htmlFor={notesInputId} className="block text-xs font-medium text-[#a3a9b8]">
                  Note for the host (optional)
                </label>
                <textarea
                  id={notesInputId}
                  rows={3}
                  placeholder="Share what you are working on or why you want to join"
                  value={projectIdea}
                  onChange={(e) => setProjectIdea(e.target.value)}
                  className={`w-full resize-none rounded-lg border border-white/[0.08] bg-[#0b0d14] px-3.5 py-2.5 text-sm leading-relaxed text-[#eef0f5] placeholder:text-[#7a8296] focus:border-[#3b82f6] ${focusRingClass}`}
                />
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="flex-shrink-0 border-t border-white/[0.08] bg-[#11141c] px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <Button
            type="submit"
            disabled={submitDisabled}
            className={`h-11 w-full rounded-lg bg-[#eef0f5] px-4 text-sm font-medium text-[#0b0d14] hover:bg-[#eef0f5]/90 shadow-none disabled:cursor-not-allowed disabled:opacity-50 transition-colors duration-150 active:scale-[0.98] ${focusRingClass}`}
          >
            {isSubmitting ? (
              <span className="inline-flex items-center gap-2" role="status">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full border-2 border-[#0b0d14] border-t-transparent animate-spin"
                />
                <span>Submitting registration</span>
              </span>
            ) : isPast ? (
              'Event ended'
            ) : !activeTicket ? (
              'Registration unavailable'
            ) : activeTicketSaleStatus && !activeTicketSaleStatus.canPurchase ? (
              activeTicketSaleStatus.badgeText || 'Ticket unavailable'
            ) : needsApproval ? (
              'Request to join'
            ) : grandTotal > 0 ? (
              `Register & pay ${currency} ${grandTotal.toLocaleString()}`
            ) : (
              'Complete registration'
            )}
          </Button>

          <p className="mt-2 text-center text-xs text-[#7a8296]">
            Event updates are sent by the host to the email above
          </p>
        </div>
      </form>
    );
  };

  if (!mounted) return null;

  if (isDesktop) {
    return (
      <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side="right"
          aria-label={`Register for ${event.name}`}
          className="flex h-full w-full flex-col overflow-hidden border-l border-white/[0.08] bg-[#11141c] p-0 text-[#eef0f5] shadow-2xl sm:max-w-lg md:max-w-xl"
        >
          {confirmedRegistration ? renderConfirmationView() : renderFormView()}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent
        aria-label={`Register for ${event.name}`}
        className="flex h-[88dvh] max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.08] bg-[#11141c] p-0 text-[#eef0f5]"
      >
        {confirmedRegistration ? renderConfirmationView() : renderFormView()}
      </DrawerContent>
    </Drawer>
  );
}
