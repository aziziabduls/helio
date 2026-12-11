'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  Check,
  Download,
  ExternalLink,
  Eye,
  MapPin,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ManageEventSkeleton } from '@/components/PageSkeletons';
import QrCheckInScanner from '@/components/QrCheckInScanner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  EventItem,
  Registration,
  deleteRegistration,
  fetchEventBySlug,
  fetchGuests,
  getCachedEventBySlug,
  getCachedGuests,
  updateRegistrationStatus,
} from '@/lib/api';
import { formatEventDate } from '@/lib/utils';

type StatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'CHECKED_IN' | 'REJECTED';

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'CHECKED_IN', label: 'Checked in' },
  { value: 'REJECTED', label: 'Declined' },
];

const STATUS_META: Record<
  Registration['status'],
  { label: string; dotClass: string; badgeClass: string }
> = {
  APPROVED: {
    label: 'Approved',
    dotClass: 'bg-[#4cc38a]',
    badgeClass: 'bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/20',
  },
  PENDING: {
    label: 'Pending',
    dotClass: 'bg-[#e5a93c]',
    badgeClass: 'bg-[#e5a93c]/10 text-[#e5a93c] border-[#e5a93c]/20',
  },
  CHECKED_IN: {
    label: 'Checked in',
    dotClass: 'bg-[#3b82f6]',
    badgeClass: 'bg-[#3b82f6]/10 text-[#60a5fa] border-[#3b82f6]/20',
  },
  REJECTED: {
    label: 'Declined',
    dotClass: 'bg-[#e5484d]',
    badgeClass: 'bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/20',
  },
};

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ManageEventPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [event, setEvent] = useState<EventItem | null>(() =>
    slug ? getCachedEventBySlug(slug) : null
  );
  const [guests, setGuests] = useState<Registration[]>(() => {
    const cachedEvt = slug ? getCachedEventBySlug(slug) : null;
    if (!cachedEvt) return [];
    return getCachedGuests(cachedEvt.id) ?? getCachedGuests(slug) ?? [];
  });
  const [loading, setLoading] = useState(() => {
    const cachedEvt = slug ? getCachedEventBySlug(slug) : null;
    if (!cachedEvt) return true;
    return !(getCachedGuests(cachedEvt.id) || getCachedGuests(slug));
  });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [workspaceTab, setWorkspaceTab] = useState<'guests' | 'tickets'>('guests');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedGuest, setSelectedGuest] = useState<Registration | null>(null);
  const [guestToRemove, setGuestToRemove] = useState<Registration | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const evt = await fetchEventBySlug(slug);
      setEvent(evt);
      const guestList = await fetchGuests(evt.id);
      setGuests(guestList);
      setSelectedGuest((prev) =>
        prev ? guestList.find((g) => g.id === prev.id) || null : null
      );
    } catch (err) {
      console.error('Failed to load manage data:', err);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (slug) loadData();
  }, [slug, loadData]);

  const handleStatusChange = async (
    registrationId: string,
    newStatus: Registration['status']
  ) => {
    setUpdatingId(registrationId);
    try {
      await updateRegistrationStatus(registrationId, newStatus);
      await loadData();
      const label = STATUS_META[newStatus].label;
      toast.success(`Guest marked as ${label}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update status';
      toast.error(message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveGuest = async () => {
    if (!guestToRemove) return;
    setIsRemoving(true);
    try {
      await deleteRegistration(guestToRemove.id);
      if (selectedGuest?.id === guestToRemove.id) {
        setSelectedGuest(null);
      }
      const removedName = guestToRemove.name;
      setGuestToRemove(null);
      await loadData();
      toast.success(`Removed ${removedName} from attendee list`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to remove attendee';
      toast.error(message);
    } finally {
      setIsRemoving(false);
    }
  };

  const exportCSV = () => {
    if (!guests.length) {
      toast.info('No guests to export');
      return;
    }
    const headers = ['Name', 'Email', 'Ticket', 'Status', 'Date', 'TicketKey'];
    const rows = guests.map((g) => [
      `"${g.name.replace(/"/g, '""')}"`,
      `"${g.email.replace(/"/g, '""')}"`,
      `"${(g.ticket?.name || 'General Admission').replace(/"/g, '""')}"`,
      `"${g.status}"`,
      `"${formatShortDate(g.createdAt)}"`,
      `"${g.ticketKey}"`,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${slug}-attendees.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Attendee CSV downloaded');
  };

  const counts = useMemo(() => {
    const approved = guests.filter((g) => g.status === 'APPROVED').length;
    const pending = guests.filter((g) => g.status === 'PENDING').length;
    const checkedIn = guests.filter((g) => g.status === 'CHECKED_IN').length;
    const rejected = guests.filter((g) => g.status === 'REJECTED').length;
    return {
      ALL: guests.length,
      APPROVED: approved,
      PENDING: pending,
      CHECKED_IN: checkedIn,
      REJECTED: rejected,
      confirmed: approved + checkedIn,
    };
  }, [guests]);

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      const matchesSearch =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.email.toLowerCase().includes(q) ||
        g.ticketKey.toLowerCase().includes(q);
      const matchesFilter = statusFilter === 'ALL' || g.status === statusFilter;
      return matchesSearch && matchesFilter;
    });
  }, [guests, search, statusFilter]);

  const ticketBreakdown = useMemo(() => {
    if (!event) return [];
    const tally = new Map<string, number>();
    for (const g of guests) {
      if (g.status === 'REJECTED') continue;
      const key = g.ticketId || g.ticket?.name || 'default';
      tally.set(key, (tally.get(key) || 0) + 1);
    }
    return event.tickets.map((t) => ({
      ...t,
      soldCount: tally.get(t.id) ?? tally.get(t.name) ?? 0,
    }));
  }, [event, guests]);

  if (loading) {
    return <ManageEventSkeleton />;
  }

  if (!event) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="text-xl font-medium text-[#eef0f5]">Event not found</h1>
        <p className="text-sm text-[#a3a9b8]">
          The event you are trying to manage does not exist or could not be loaded.
        </p>
        <Button asChild className="rounded-lg bg-[#eef0f5] text-[#0b0d14] hover:bg-[#eef0f5]/90">
          <Link href="/">Return home</Link>
        </Button>
      </div>
    );
  }

  const capacityTarget = event.maxCapacity || null;
  const capacityPct = capacityTarget
    ? Math.min(100, Math.round((counts.confirmed / capacityTarget) * 100))
    : null;
  const checkInPct =
    counts.confirmed > 0 ? Math.round((counts.CHECKED_IN / counts.confirmed) * 100) : 0;

  const locationSummary =
    event.locationType === 'online'
      ? 'Online'
      : [event.city, event.country].filter(Boolean).join(', ') || event.address || 'Location TBA';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-20 space-y-8">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href={`/${event.slug}`}
          className="inline-flex items-center gap-2 text-sm text-[#a3a9b8] hover:text-[#eef0f5] transition-colors duration-150"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5] text-[#7a8296]" />
          <span>Back to event</span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#eef0f5] hover:bg-[#222734] text-xs font-medium gap-2 transition-colors duration-150 active:scale-[0.98]"
          >
            <Link href={`/create?edit=${event.slug}`}>
              <Pencil className="w-4 h-4 stroke-[1.5] text-[#a3a9b8]" />
              <span>Edit event</span>
            </Link>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportCSV}
            className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#eef0f5] hover:bg-[#222734] text-xs font-medium gap-2 transition-colors duration-150 active:scale-[0.98]"
          >
            <Download className="w-4 h-4 stroke-[1.5] text-[#a3a9b8]" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Event Context Header + Capacity Moment */}
      <Card className="rounded-2xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none">
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#1a1e28] border border-white/[0.08] flex-shrink-0">
                <img
                  src={event.coverUrl}
                  alt={event.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#7a8296]">
                  <span>Host desk</span>
                  <span aria-hidden="true">/</span>
                  <span className="font-mono text-[#a3a9b8]">{event.slug}</span>
                </div>

                <h1 className="text-2xl sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#eef0f5]">
                  {event.name}
                </h1>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#a3a9b8]">
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="w-4 h-4 stroke-[1.5] text-[#7a8296]" />
                    <span>{formatEventDate(event.startAt)}</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="w-4 h-4 stroke-[1.5] text-[#7a8296]" />
                    <span>{locationSummary}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Capacity / Door check-in meter */}
            <div className="w-full lg:w-80 rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 space-y-3 flex-shrink-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs text-[#a3a9b8]">
                  {capacityTarget ? 'Room capacity' : 'Confirmed passes'}
                </span>
                <span className="text-sm font-medium tabular-nums text-[#eef0f5]">
                  {counts.confirmed}
                  {capacityTarget ? ` / ${capacityTarget}` : ''}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-sm bg-[#1a1e28] overflow-hidden">
                <div
                  className="h-full bg-[#3b82f6] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${
                      capacityPct !== null
                        ? capacityPct
                        : counts.ALL > 0
                          ? Math.round((counts.confirmed / counts.ALL) * 100)
                          : 0
                    }%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[#7a8296] tabular-nums">
                <span>
                  {capacityPct !== null ? `${capacityPct}% filled` : `${counts.ALL} total requests`}
                </span>
                <span>{checkInPct}% checked in</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Compact Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none">
          <CardHeader className="p-5 pb-2 space-y-0">
            <CardTitle className="text-xs font-normal text-[#7a8296]">
              Total registered
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-1">
            <div className="text-[28px] font-medium leading-none tabular-nums text-[#eef0f5]">
              {counts.ALL}
            </div>
            <p className="text-xs text-[#7a8296] tabular-nums">
              {counts.REJECTED} declined
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none">
          <CardHeader className="p-5 pb-2 space-y-0">
            <CardTitle className="text-xs font-normal text-[#7a8296]">
              Approved
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-1">
            <div className="text-[28px] font-medium leading-none tabular-nums text-[#eef0f5]">
              {counts.APPROVED}
            </div>
            <p className="text-xs text-[#4cc38a] tabular-nums">
              Ready for check-in
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none">
          <CardHeader className="p-5 pb-2 space-y-0">
            <CardTitle className="text-xs font-normal text-[#7a8296]">
              Pending review
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-1">
            <div className="text-[28px] font-medium leading-none tabular-nums text-[#eef0f5]">
              {counts.PENDING}
            </div>
            <p className="text-xs text-[#e5a93c] tabular-nums">
              {counts.PENDING > 0 ? 'Needs host decision' : 'Queue clear'}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none">
          <CardHeader className="p-5 pb-2 space-y-0">
            <CardTitle className="text-xs font-normal text-[#7a8296]">
              Checked in
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-1">
            <div className="text-[28px] font-medium leading-none tabular-nums text-[#eef0f5]">
              {counts.CHECKED_IN}
            </div>
            <p className="text-xs text-[#a3a9b8] tabular-nums">
              {checkInPct}% of confirmed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Door Check-in QR Scanner & Scanned Attendees */}
      <QrCheckInScanner
        guests={guests}
        onCheckIn={(id) => handleStatusChange(id, 'CHECKED_IN')}
      />

      {/* Main Workspace Tabs (Guests / Ticket Tiers) */}
      <Tabs
        value={workspaceTab}
        onValueChange={(v) => setWorkspaceTab(v as 'guests' | 'tickets')}
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <TabsList className="h-10 rounded-xl bg-[#11141c] border border-white/[0.08] p-1 w-fit">
            <TabsTrigger
              value="guests"
              className="rounded-lg px-4 py-1.5 text-xs font-medium text-[#a3a9b8] data-[state=active]:bg-[#1a1e28] data-[state=active]:text-[#eef0f5] data-[state=active]:shadow-none transition-colors duration-150"
            >
              Guest manifest
              <span className="ml-2 font-mono text-[11px] text-[#7a8296] tabular-nums">
                {counts.ALL}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="tickets"
              className="rounded-lg px-4 py-1.5 text-xs font-medium text-[#a3a9b8] data-[state=active]:bg-[#1a1e28] data-[state=active]:text-[#eef0f5] data-[state=active]:shadow-none transition-colors duration-150"
            >
              Ticket tiers
              <span className="ml-2 font-mono text-[11px] text-[#7a8296] tabular-nums">
                {event.tickets.length}
              </span>
            </TabsTrigger>
          </TabsList>

          {workspaceTab === 'guests' && (
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 stroke-[1.5] text-[#7a8296] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                placeholder="Search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 pr-3 rounded-lg bg-[#11141c] border-white/[0.08] text-sm text-[#eef0f5] placeholder:text-[#7a8296] focus-visible:border-[#3b82f6]"
              />
            </div>
          )}
        </div>

        {/* GUEST MANIFEST TAB */}
        <TabsContent value="guests" className="mt-0 space-y-4">
          {/* Status filter tabs */}
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as StatusFilter)}
          >
            <TabsList className="h-9 rounded-lg bg-[#11141c] border border-white/[0.08] p-1 w-full sm:w-fit overflow-x-auto justify-start">
              {STATUS_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="rounded-md px-3 py-1 text-xs font-medium text-[#a3a9b8] data-[state=active]:bg-[#eef0f5] data-[state=active]:text-[#0b0d14] data-[state=active]:shadow-none transition-colors duration-150"
                >
                  <span>{tab.label}</span>
                  <span className="ml-1.5 font-mono text-[11px] opacity-70 tabular-nums">
                    {counts[tab.value]}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {/* Shadcn Table inside Card */}
          <Card className="rounded-2xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none overflow-hidden">
            {filteredGuests.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Users className="w-5 h-5 stroke-[1.5] mx-auto text-[#7a8296]" />
                <p className="text-sm font-medium text-[#eef0f5]">
                  No guests match this view
                </p>
                <p className="text-xs text-[#7a8296]">
                  Try clearing the search term or switching the status filter
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-[#0b0d14]/60">
                  <TableRow className="border-white/[0.08] hover:bg-transparent">
                    <TableHead className="h-11 px-5 text-xs font-medium text-[#7a8296]">
                      Attendee
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-[#7a8296]">
                      Ticket
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-[#7a8296]">
                      Pass key
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-[#7a8296]">
                      Status
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-[#7a8296]">
                      Registered
                    </TableHead>
                    <TableHead className="h-11 px-5 text-right text-xs font-medium text-[#7a8296]">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {filteredGuests.map((guest) => {
                    const meta = STATUS_META[guest.status];
                    const isBusy = updatingId === guest.id;
                    return (
                      <TableRow
                        key={guest.id}
                        onClick={() => setSelectedGuest(guest)}
                        className="border-white/[0.06] hover:bg-[#1a1e28]/60 cursor-pointer transition-colors duration-150"
                      >
                        <TableCell className="py-3.5 px-5">
                          <div className="font-medium text-sm text-[#eef0f5]">
                            {guest.name}
                          </div>
                          <div className="text-xs text-[#7a8296]">{guest.email}</div>
                        </TableCell>

                        <TableCell className="py-3.5 px-4 text-sm text-[#a3a9b8]">
                          {guest.ticket?.name || 'General Admission'}
                        </TableCell>

                        <TableCell className="py-3.5 px-4">
                          <code className="inline-block rounded-md border border-white/[0.08] bg-[#1a1e28] px-2 py-0.5 font-mono text-xs text-[#a3a9b8]">
                            {guest.ticketKey}
                          </code>
                        </TableCell>

                        <TableCell className="py-3.5 px-4">
                          <Badge
                            variant="outline"
                            className={`rounded-md px-2 py-0.5 text-xs font-medium gap-1.5 ${meta.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`}
                            />
                            <span>{meta.label}</span>
                          </Badge>
                        </TableCell>

                        <TableCell className="py-3.5 px-4 text-xs text-[#7a8296] tabular-nums">
                          {formatShortDate(guest.createdAt)}
                        </TableCell>

                        <TableCell
                          className="py-3.5 px-5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                disabled={isBusy}
                                aria-label={`Actions for ${guest.name}`}
                                className="h-8 w-8 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#a3a9b8] hover:text-[#eef0f5] hover:bg-[#222734] transition-colors duration-150"
                              >
                                <MoreHorizontal className="w-4 h-4 stroke-[1.5]" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="w-44 rounded-xl border-white/[0.08] bg-[#11141c] p-1 text-[#eef0f5] shadow-xl"
                            >
                              <DropdownMenuItem
                                onClick={() => setSelectedGuest(guest)}
                                className="rounded-lg px-2.5 py-2 text-xs text-[#eef0f5] focus:bg-[#1a1e28] focus:text-[#eef0f5] cursor-pointer gap-2"
                              >
                                <Eye className="w-4 h-4 stroke-[1.5] text-[#7a8296]" />
                                <span>View details</span>
                              </DropdownMenuItem>

                              {guest.status === 'PENDING' && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() => handleStatusChange(guest.id, 'APPROVED')}
                                    className="rounded-lg px-2.5 py-2 text-xs text-[#4cc38a] focus:bg-[#1a1e28] focus:text-[#4cc38a] cursor-pointer gap-2"
                                  >
                                    <Check className="w-4 h-4 stroke-[1.5]" />
                                    <span>Approve</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => handleStatusChange(guest.id, 'REJECTED')}
                                    className="rounded-lg px-2.5 py-2 text-xs text-[#a3a9b8] focus:bg-[#1a1e28] focus:text-[#eef0f5] cursor-pointer gap-2"
                                  >
                                    <X className="w-4 h-4 stroke-[1.5]" />
                                    <span>Decline</span>
                                  </DropdownMenuItem>
                                </>
                              )}

                              {guest.status === 'APPROVED' && (
                                <DropdownMenuItem
                                  onClick={() => handleStatusChange(guest.id, 'CHECKED_IN')}
                                  className="rounded-lg px-2.5 py-2 text-xs text-[#60a5fa] focus:bg-[#1a1e28] focus:text-[#60a5fa] cursor-pointer gap-2"
                                >
                                  <Check className="w-4 h-4 stroke-[1.5]" />
                                  <span>Check in</span>
                                </DropdownMenuItem>
                              )}

                              {guest.status === 'REJECTED' && (
                                <DropdownMenuItem
                                  onClick={() => handleStatusChange(guest.id, 'APPROVED')}
                                  className="rounded-lg px-2.5 py-2 text-xs text-[#eef0f5] focus:bg-[#1a1e28] focus:text-[#eef0f5] cursor-pointer gap-2"
                                >
                                  <Check className="w-4 h-4 stroke-[1.5] text-[#4cc38a]" />
                                  <span>Re-approve</span>
                                </DropdownMenuItem>
                              )}

                              <DropdownMenuSeparator className="my-1 bg-white/[0.08]" />

                              <DropdownMenuItem
                                onClick={() => setGuestToRemove(guest)}
                                className="rounded-lg px-2.5 py-2 text-xs text-[#e5484d] focus:bg-[#e5484d]/10 focus:text-[#e5484d] cursor-pointer gap-2"
                              >
                                <Trash2 className="w-4 h-4 stroke-[1.5]" />
                                <span>Remove</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        {/* TICKET TIERS TAB */}
        <TabsContent value="tickets" className="mt-0">
          <Card className="rounded-2xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none overflow-hidden">
            {ticketBreakdown.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <p className="text-sm font-medium text-[#eef0f5]">
                  No ticket tiers configured
                </p>
                <p className="text-xs text-[#7a8296]">
                  Edit this event to configure ticket tiers and capacities
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-[#0b0d14]/60">
                  <TableRow className="border-white/[0.08] hover:bg-transparent">
                    <TableHead className="h-11 px-5 text-xs font-medium text-[#7a8296]">
                      Tier name
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-[#7a8296]">
                      Price
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-[#7a8296]">
                      Approval
                    </TableHead>
                    <TableHead className="h-11 px-5 text-right text-xs font-medium text-[#7a8296]">
                      Registrations
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ticketBreakdown.map((tier) => (
                    <TableRow
                      key={tier.id}
                      className="border-white/[0.06] hover:bg-[#1a1e28]/40 transition-colors duration-150"
                    >
                      <TableCell className="py-4 px-5">
                        <div className="font-medium text-sm text-[#eef0f5]">{tier.name}</div>
                        {tier.description && (
                          <div className="text-xs text-[#7a8296] mt-0.5">
                            {tier.description}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-4 px-4 text-sm tabular-nums text-[#a3a9b8]">
                        {tier.price === 0
                          ? 'Free'
                          : `${tier.currency} ${tier.price.toLocaleString()}`}
                      </TableCell>
                      <TableCell className="py-4 px-4">
                        <Badge
                          variant="outline"
                          className="rounded-md border-white/[0.08] bg-[#1a1e28] text-xs font-medium text-[#a3a9b8]"
                        >
                          {tier.requireApproval ? 'Host approval' : 'Instant'}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-4 px-5 text-right text-sm font-medium tabular-nums text-[#eef0f5]">
                        {tier.soldCount}
                        {tier.capacity ? (
                          <span className="text-[#7a8296] font-normal"> / {tier.capacity}</span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Guest Inspector Dialog */}
      <Dialog open={!!selectedGuest} onOpenChange={(open) => !open && setSelectedGuest(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl border-white/[0.08] bg-[#11141c] text-[#eef0f5] p-6 shadow-2xl">
          {selectedGuest && (
            <>
              <DialogHeader className="space-y-1.5 text-left">
                <div className="flex items-center justify-between gap-2 pr-6">
                  <DialogTitle className="text-lg font-medium text-[#eef0f5]">
                    {selectedGuest.name}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={`rounded-md px-2 py-0.5 text-xs font-medium gap-1.5 ${STATUS_META[selectedGuest.status].badgeClass}`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${STATUS_META[selectedGuest.status].dotClass}`}
                    />
                    <span>{STATUS_META[selectedGuest.status].label}</span>
                  </Badge>
                </div>
                <DialogDescription className="text-xs text-[#a3a9b8]">
                  {selectedGuest.email}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 pt-2">
                <div className="rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7a8296]">Ticket tier</span>
                    <span className="font-medium text-[#eef0f5]">
                      {selectedGuest.ticket?.name || 'General Admission'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7a8296]">Pass key</span>
                    <code className="font-mono text-[#eef0f5] bg-[#1a1e28] border border-white/[0.08] px-2 py-0.5 rounded-md">
                      {selectedGuest.ticketKey}
                    </code>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7a8296]">Registered</span>
                    <span className="text-[#a3a9b8] tabular-nums">
                      {formatShortDate(selectedGuest.createdAt)}
                    </span>
                  </div>
                </div>

                {selectedGuest.notes && (
                  <div className="rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 space-y-1">
                    <div className="text-xs text-[#7a8296]">Notes</div>
                    <p className="text-xs text-[#eef0f5] leading-relaxed">
                      {selectedGuest.notes}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  {selectedGuest.status === 'PENDING' && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingId === selectedGuest.id}
                        onClick={() => handleStatusChange(selectedGuest.id, 'REJECTED')}
                        className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#e5484d] hover:bg-[#e5484d]/10 gap-1.5"
                      >
                        <X className="w-4 h-4 stroke-[1.5]" />
                        <span>Decline</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={updatingId === selectedGuest.id}
                        onClick={() => handleStatusChange(selectedGuest.id, 'APPROVED')}
                        className="h-9 rounded-lg bg-[#eef0f5] text-[#0b0d14] hover:bg-[#eef0f5]/90 gap-1.5"
                      >
                        <Check className="w-4 h-4 stroke-[1.5]" />
                        <span>Approve & send pass</span>
                      </Button>
                    </>
                  )}

                  {selectedGuest.status === 'APPROVED' && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={updatingId === selectedGuest.id}
                      onClick={() => handleStatusChange(selectedGuest.id, 'CHECKED_IN')}
                      className="h-9 rounded-lg bg-[#3b82f6] text-white hover:bg-[#3b82f6]/90 gap-1.5"
                    >
                      <Check className="w-4 h-4 stroke-[1.5]" />
                      <span>Check in guest</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setGuestToRemove(selectedGuest)}
                    className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#e5484d] hover:bg-[#e5484d]/10 gap-1.5"
                  >
                    <Trash2 className="w-4 h-4 stroke-[1.5]" />
                    <span>Remove</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    asChild
                    className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#eef0f5]"
                  >
                    <Link href={`/${event.slug}`}>
                      <ExternalLink className="w-4 h-4 stroke-[1.5] mr-1.5 text-[#a3a9b8]" />
                      <span>Event page</span>
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Remove Attendee Confirmation Dialog */}
      <Dialog open={!!guestToRemove} onOpenChange={(open) => !open && setGuestToRemove(null)}>
        <DialogContent className="sm:max-w-sm rounded-2xl border-white/[0.08] bg-[#11141c] text-[#eef0f5] p-6 shadow-2xl">
          {guestToRemove && (
            <div className="space-y-4">
              <DialogHeader className="space-y-1.5 text-left">
                <DialogTitle className="text-base font-medium text-[#eef0f5]">
                  Remove attendee
                </DialogTitle>
                <DialogDescription className="text-xs text-[#a3a9b8] leading-relaxed">
                  Remove {guestToRemove.name} ({guestToRemove.email}) from {event.name}? This deletes their registration and pass key.
                </DialogDescription>
              </DialogHeader>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRemoving}
                  onClick={() => setGuestToRemove(null)}
                  className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#eef0f5]"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isRemoving}
                  onClick={handleRemoveGuest}
                  className="h-9 rounded-lg bg-[#e5484d] text-white hover:bg-[#e5484d]/90 gap-1.5 shadow-none"
                >
                  <Trash2 className="w-4 h-4 stroke-[1.5]" />
                  <span>{isRemoving ? 'Removing' : 'Remove'}</span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
