import type { User } from '@supabase/supabase-js';
import { getSupabaseClient } from './supabase/client';
import {
  filterMockEvents,
  findMockCalendarBySlug,
  findMockEventBySlug,
  getMockUser,
  MOCK_CALENDARS,
  MOCK_CATEGORIES,
  MOCK_CITIES,
  MOCK_EVENTS,
  MOCK_HOSTS,
} from './seedData';

const isForceMock = () => process.env.NEXT_PUBLIC_FORCE_MOCK === 'true';
const shouldFallbackToMock = () => {
  if (isForceMock()) return true;
  return process.env.NEXT_PUBLIC_ENABLE_MOCK_FALLBACK === 'true';
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_CACHE_TTL_MS = 60_000;
const SHORT_CACHE_TTL_MS = 25_000;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const DATA_CACHE = new Map<string, CacheEntry<unknown>>();
const IN_FLIGHT = new Map<string, Promise<unknown>>();

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function peekCache<T>(key: string): T | null {
  if (!isBrowser()) return null;
  const entry = DATA_CACHE.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    DATA_CACHE.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache<T>(key: string, data: T, ttlMs = DEFAULT_CACHE_TTL_MS): void {
  if (!isBrowser()) return;
  DATA_CACHE.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function withCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_CACHE_TTL_MS
): Promise<T> {
  if (!isBrowser()) return fetcher();

  const cached = peekCache<T>(key);
  if (cached !== null) return Promise.resolve(cached);

  const pending = IN_FLIGHT.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const promise = fetcher()
    .then((data) => {
      setCache(key, data, ttlMs);
      return data;
    })
    .finally(() => {
      IN_FLIGHT.delete(key);
    });

  IN_FLIGHT.set(key, promise);
  return promise;
}

function invalidateCacheByPrefix(...prefixes: string[]): void {
  if (!isBrowser()) return;
  for (const key of Array.from(DATA_CACHE.keys())) {
    if (prefixes.some((p) => key.startsWith(p))) {
      DATA_CACHE.delete(key);
    }
  }
  for (const key of Array.from(IN_FLIGHT.keys())) {
    if (prefixes.some((p) => key.startsWith(p))) {
      IN_FLIGHT.delete(key);
    }
  }
}

export function clearAllApiCache(): void {
  DATA_CACHE.clear();
  IN_FLIGHT.clear();
}

export function clearAuthCaches(): void {
  invalidateCacheByPrefix('me', 'followedCalendars', 'guests:', 'user:');
}

export interface FetchEventsParams {
  timeframe?: string;
  category?: string;
  city?: string;
  calendarSlug?: string;
  search?: string;
  page?: number;
  perPage?: number;
}

export function getEventsCacheKey(params?: FetchEventsParams): string {
  return `events:${JSON.stringify({
    timeframe: params?.timeframe || '',
    category: params?.category || '',
    city: params?.city || '',
    calendarSlug: params?.calendarSlug || '',
    search: params?.search || '',
    page: params?.page || 0,
    perPage: params?.perPage || 0,
  })}`;
}

export function getCachedEvents(params?: FetchEventsParams): EventItem[] | null {
  return peekCache<EventItem[]>(getEventsCacheKey(params));
}

export function getCachedEventBySlug(slug: string): EventItem | null {
  return peekCache<EventItem>(`event:${slug}`);
}

export function getCachedCalendars(): Calendar[] | null {
  return peekCache<Calendar[]>('calendars');
}

export function getCachedCalendarBySlug(
  slug: string
): (Calendar & { events: EventItem[]; owner: Host }) | null {
  return peekCache<Calendar & { events: EventItem[]; owner: Host }>(`calendar:${slug}`);
}

export function getCachedCategories(): CategoryItem[] | null {
  return peekCache<CategoryItem[]>('categories');
}

export function getCachedCities(): CityItem[] | null {
  return peekCache<CityItem[]>('cities');
}

export function getCachedFollowedCalendarSlugs(): string[] | null {
  return peekCache<string[]>('followedCalendars');
}

export function getCachedGuests(eventId: string): Registration[] | null {
  return peekCache<Registration[]>(`guests:${eventId}`);
}

export function getCachedUserByUsername(username: string): UserProfile | null {
  return peekCache<UserProfile>(`user:${username}`);
}

export function prefetchEvents(params?: FetchEventsParams): void {
  if (!isBrowser()) return;
  void fetchEvents(params).catch(() => {});
}

export function prefetchEventBySlug(slug: string): void {
  if (!isBrowser() || !slug) return;
  void fetchEventBySlug(slug).catch(() => {});
}

export function prefetchCalendars(): void {
  if (!isBrowser()) return;
  void fetchCalendars().catch(() => {});
}

export function prefetchCalendarBySlug(slug: string): void {
  if (!isBrowser() || !slug) return;
  void fetchCalendarBySlug(slug).catch(() => {});
}

export function prefetchCategories(): void {
  if (!isBrowser()) return;
  void fetchCategories().catch(() => {});
}

export function prefetchCities(): void {
  if (!isBrowser()) return;
  void fetchCities().catch(() => {});
}

export function prefetchGuests(eventId: string): void {
  if (!isBrowser() || !eventId) return;
  void fetchGuests(eventId).catch(() => {});
}

export function prefetchUserByUsername(username: string): void {
  if (!isBrowser() || !username) return;
  void fetchUserByUsername(username).catch(() => {});
}

export function prefetchDiscoverData(): void {
  if (!isBrowser()) return;
  prefetchCategories();
  prefetchCalendars();
  prefetchCities();
  prefetchEvents({ timeframe: 'all' });
}

export interface Host {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  bio?: string;
  username?: string;
  website?: string;
  twitterHandle?: string;
  instagramHandle?: string;
  isVerified?: boolean;
}

export interface Calendar {
  id: string;
  slug: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  coverUrl?: string;
  tintColor?: string;
  subscriberCount?: number;
  ownerId?: string;
  owner?: Host;
}

export interface Ticket {
  id: string;
  name: string;
  description?: string;
  type: string;
  price: number;
  currency: string;
  capacity?: number;
  requireApproval: boolean;
  saleStartAt?: string;
  saleEndAt?: string;
}

export interface MerchandiseItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  currency?: string;
  imageUrl?: string;
  stock?: number;
}

export interface EventItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  coverUrl: string;
  coverCardUrl?: string;
  startAt: string;
  endAt: string;
  timezone: string;
  locationType: 'offline' | 'online';
  address?: string;
  city?: string;
  region?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  virtualUrl?: string;
  requireApproval: boolean;
  maxCapacity?: number;
  category: string | string[];
  tintColor: string;
  font?: string;
  host: Host;
  calendar?: Calendar;
  tickets: Ticket[];
  merchandises?: MerchandiseItem[];
  registrations?: {
    id: string;
    name: string;
    user?: { avatarUrl?: string | null } | null;
  }[];
  _count?: {
    registrations: number;
    approvedRegistrations?: number;
  };
}

export interface Registration {
  id: string;
  eventId: string;
  ticketId?: string;
  name: string;
  email: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'CHECKED_IN';
  ticketKey: string;
  qrCode?: string;
  notes?: string;
  createdAt: string;
  checkedInAt?: string;
  event?: EventItem;
  ticket?: Ticket;
  user?: {
    id?: string;
    name?: string;
    avatarUrl?: string | null;
  } | null;
}

export interface CategoryItem {
  name: string;
  slug?: string;
  icon: string;
  count: string | number;
}

export interface CityItem {
  name: string;
  slug?: string;
  region?: string;
  continent?: string;
  icon: string;
  count: number;
  tint?: string;
}

export interface UserProfile extends Host {
  createdAt?: string;
  updatedAt?: string;
  events?: EventItem[];
  calendars?: Calendar[];
  followedCalendars?: Calendar[];
  registrations?: Registration[];
  _count?: {
    events: number;
    registrations: number;
  };
}

const DEFAULT_HOST: Host = {
  id: 'helio-community',
  name: 'Helio Community',
  avatarUrl: 'https://cdn.lu.ma/avatars-default/avatar_20.png',
};

const EVENT_SELECT =
  '*, host:helio_profiles!host_profile_id(*), calendar:helio_calendars(*), tickets:helio_tickets(*), merchandises:helio_merchandises(*)';

function mapProfileRow(row: any): Host {
  if (!row) return DEFAULT_HOST;
  return {
    id: row.id,
    name: row.name,
    email: row.email ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    bio: row.bio ?? undefined,
    username: row.username ?? undefined,
    website: row.website ?? undefined,
    twitterHandle: row.twitter_handle ?? undefined,
    instagramHandle: row.instagram_handle ?? undefined,
    isVerified: Boolean(row.is_verified),
  };
}

function normalizeFontId(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  return raw.replace(/:(light|dark)$/, '') || 'sans';
}

function mapCalendarRow(row: any): Calendar {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    coverUrl: row.cover_url ?? undefined,
    tintColor: row.tint_color ?? '#4286f5',
    subscriberCount: row.subscriber_count ?? 0,
    ownerId: row.owner_profile_id ?? row.owner_user_id ?? undefined,
    owner: row.owner ? mapProfileRow(row.owner) : undefined,
  };
}

function mapTicketRow(row: any): Ticket {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    type: row.type ?? 'free',
    price: Number(row.price ?? 0),
    currency: row.currency ?? 'USD',
    capacity: row.capacity ?? undefined,
    requireApproval: Boolean(row.require_approval),
    saleStartAt: row.sale_start_at ?? undefined,
    saleEndAt: row.sale_end_at ?? undefined,
  };
}

function mapMerchandiseRow(row: any): MerchandiseItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    price: Number(row.price ?? 0),
    currency: row.currency ?? 'USD',
    imageUrl: row.image_url ?? undefined,
    stock: row.stock ?? undefined,
  };
}

function mapEventRow(row: any): EventItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? '',
    coverUrl:
      row.cover_url ||
      'https://images.lumacdn.com/uploads/ul/347bf4cf-3703-4559-9b27-c3ffc37e1dd7.png',
    coverCardUrl: row.cover_card_url ?? undefined,
    startAt: row.start_at,
    endAt: row.end_at,
    timezone: row.timezone ?? 'UTC',
    locationType: row.location_type === 'online' ? 'online' : 'offline',
    address: row.address ?? undefined,
    city: row.city ?? undefined,
    region: row.region ?? undefined,
    country: row.country ?? undefined,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    virtualUrl: row.virtual_url ?? undefined,
    requireApproval: Boolean(row.require_approval),
    maxCapacity: row.max_capacity ?? undefined,
    category: Array.isArray(row.categories) && row.categories.length > 0 ? row.categories : ['#Tech'],
    tintColor: row.tint_color ?? '#2e72e0',
    font: normalizeFontId(row.font),
    host: row.host ? mapProfileRow(row.host) : DEFAULT_HOST,
    calendar: row.calendar ? mapCalendarRow(row.calendar) : undefined,
    tickets: Array.isArray(row.tickets) ? row.tickets.map(mapTicketRow) : [],
    merchandises: Array.isArray(row.merchandises) ? row.merchandises.map(mapMerchandiseRow) : undefined,
    _count: {
      registrations: row.attendee_count ?? 0,
    },
  };
}

function mapRegistrationRow(row: any): Registration {
  return {
    id: row.id,
    eventId: row.event_id,
    ticketId: row.ticket_id ?? undefined,
    name: row.name,
    email: row.email,
    status: row.status,
    ticketKey: row.ticket_key,
    qrCode: row.qr_code ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    checkedInAt: row.checked_in_at ?? undefined,
    event: row.event ? mapEventRow(row.event) : undefined,
    ticket: row.ticket ? mapTicketRow(row.ticket) : undefined,
    user: row.profile
      ? {
          id: row.profile.id,
          name: row.profile.name,
          avatarUrl: row.profile.avatar_url ?? null,
        }
      : {
          id: row.user_id ?? undefined,
          name: row.name,
          avatarUrl: null,
        },
  };
}

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'item';
}

async function ensureProfileForUser(user: User, preferredName?: string): Promise<any> {
  const supabase = getSupabaseClient();
  const { data: existing, error: fetchErr } = await supabase
    .from('helio_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (existing) return existing;

  const fallbackName =
    preferredName ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'Helio User';

  const baseUsername = slugify(fallbackName);
  const username = `${baseUsername}-${user.id.slice(0, 6)}`;

  const { data: created, error: insertErr } = await supabase
    .from('helio_profiles')
    .insert({
      user_id: user.id,
      name: fallbackName,
      email: user.email ?? null,
      username,
      avatar_url: user.user_metadata?.avatar_url ?? 'https://cdn.lu.ma/avatars-default/avatar_20.png',
    })
    .select('*')
    .single();

  if (insertErr) throw new Error(insertErr.message);
  return created;
}

export async function fetchEvents(params?: FetchEventsParams): Promise<EventItem[]> {
  return withCache(getEventsCacheKey(params), async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        let query = supabase.from('helio_events').select(EVENT_SELECT);

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayIso = today.toISOString();

        if (params?.timeframe === 'past') {
          query = query.lt('start_at', todayIso).order('start_at', { ascending: false });
        } else if (params?.timeframe === 'upcoming') {
          query = query.gte('start_at', todayIso).order('start_at', { ascending: true });
        } else {
          query = query.order('start_at', { ascending: true });
        }

        if (params?.city) {
          query = query.ilike('city', params.city);
        }

        if (params?.calendarSlug) {
          const { data: cal } = await supabase
            .from('helio_calendars')
            .select('id')
            .eq('slug', params.calendarSlug)
            .maybeSingle();
          if (!cal) return [];
          query = query.eq('calendar_id', cal.id);
        }

        if (params?.search) {
          const q = params.search.replace(/[,%()]/g, ' ').trim();
          if (q) {
            query = query.or(`name.ilike.%${q}%,description.ilike.%${q}%,city.ilike.%${q}%`);
          }
        }

        if (params?.page && params?.perPage) {
          const from = (params.page - 1) * params.perPage;
          const to = from + params.perPage - 1;
          query = query.range(from, to);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);

        let events = (data || []).map(mapEventRow);

        if (params?.category) {
          const cat = params.category.toLowerCase().replace('#', '');
          events = events.filter((e) => {
            const cats = Array.isArray(e.category) ? e.category : [e.category];
            return cats.some((c) => c.toLowerCase().replace('#', '').includes(cat));
          });
        }

        for (const evt of events) {
          setCache(`event:${evt.slug}`, evt);
          setCache(`event:${evt.id}`, evt);
        }

        return events;
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn('[Helio Supabase] Falling back to mock events:', err);
      }
    }

    return filterMockEvents(params);
  });
}

export async function fetchEventBySlug(slug: string): Promise<EventItem> {
  return withCache(`event:${slug}`, async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        const filterCol = UUID_REGEX.test(slug) ? 'id' : 'slug';
        const { data, error } = await supabase
          .from('helio_events')
          .select(EVENT_SELECT)
          .eq(filterCol, slug)
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (data) {
          const mapped = mapEventRow(data);
          try {
            const { data: regRows, error: regErr } = await supabase
              .from('helio_registrations')
              .select('status')
              .eq('event_id', data.id);

            if (!regErr && Array.isArray(regRows) && (regRows.length > 0 || (data.attendee_count ?? 0) === 0)) {
              const approvedCount = regRows.filter(
                (r) => r.status === 'APPROVED' || r.status === 'CHECKED_IN'
              ).length;
              mapped._count = {
                registrations: mapped._count?.registrations ?? 0,
                approvedRegistrations: approvedCount,
              };
            }
          } catch {
            // Fall back to attendee_count on helio_events if registrations query is unavailable
          }
          setCache(`event:${mapped.slug}`, mapped);
          setCache(`event:${mapped.id}`, mapped);
          return mapped;
        }
        throw new Error('Event not found');
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn(`[Helio Supabase] Falling back to mock event for slug: ${slug}`);
      }
    }

    const mock = findMockEventBySlug(slug);
    if (mock) return mock;
    throw new Error('Event not found in seed data');
  });
}

async function resolveCalendarId(data: any): Promise<string | null> {
  if (data?.calendarId && UUID_REGEX.test(String(data.calendarId))) {
    return String(data.calendarId);
  }
  if (data?.calendarSlug && typeof data.calendarSlug === 'string' && data.calendarSlug.trim()) {
    const supabase = getSupabaseClient();
    const { data: cal } = await supabase
      .from('helio_calendars')
      .select('id')
      .eq('slug', data.calendarSlug.trim())
      .maybeSingle();
    return cal?.id ?? null;
  }
  return null;
}

export async function createEvent(data: any): Promise<EventItem> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr || !user) {
        throw new Error('Silakan login terlebih dahulu untuk membuat event.');
      }

      const profile = await ensureProfileForUser(user);
      const calendarId = await resolveCalendarId(data);
      const slug = data.slug || `${slugify(data.name || 'event')}-${Date.now().toString(36)}`;
      const categories = Array.isArray(data.category)
        ? data.category
        : data.category
          ? [data.category]
          : ['#Tech'];

      const { data: inserted, error: insertErr } = await supabase
        .from('helio_events')
        .insert({
          slug,
          name: data.name || 'New Community Event',
          description: data.description || '',
          cover_url:
            data.coverUrl ||
            'https://images.lumacdn.com/uploads/ul/347bf4cf-3703-4559-9b27-c3ffc37e1dd7.png',
          cover_card_url: data.coverCardUrl ?? null,
          start_at: data.startAt || new Date().toISOString(),
          end_at: data.endAt || new Date().toISOString(),
          timezone: data.timezone || 'UTC',
          location_type: data.locationType === 'online' ? 'online' : 'offline',
          address: data.address ?? null,
          city: data.city ?? null,
          region: data.region ?? null,
          country: data.country ?? null,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          virtual_url: data.virtualUrl ?? null,
          require_approval: Boolean(data.requireApproval),
          max_capacity: data.maxCapacity ? Number(data.maxCapacity) : null,
          categories,
          tint_color: data.tintColor || '#2e72e0',
          font: normalizeFontId(data.font) ?? null,
          host_profile_id: profile.id,
          host_user_id: user.id,
          calendar_id: calendarId,
        })
        .select('id, slug')
        .single();

      if (insertErr) throw new Error(insertErr.message);

      if (Array.isArray(data.tickets) && data.tickets.length > 0) {
        const ticketRows = data.tickets.map((t: any) => ({
          event_id: inserted.id,
          name: t.name || 'General Admission',
          description: t.description ?? null,
          type: t.type || 'free',
          price: Number(t.price ?? 0),
          currency: t.currency || 'USD',
          capacity: t.capacity ? Number(t.capacity) : null,
          require_approval: Boolean(t.requireApproval),
        }));
        const { error: ticketErr } = await supabase.from('helio_tickets').insert(ticketRows);
        if (ticketErr) throw new Error(ticketErr.message);
      }

      if (Array.isArray(data.merchandises) && data.merchandises.length > 0) {
        const merchRows = data.merchandises.map((m: any) => ({
          event_id: inserted.id,
          name: m.name,
          description: m.description ?? null,
          price: Number(m.price ?? 0),
          currency: m.currency || 'USD',
          image_url: m.imageUrl ?? null,
          stock: m.stock ? Number(m.stock) : null,
        }));
        const { error: merchErr } = await supabase.from('helio_merchandises').insert(merchRows);
        if (merchErr) throw new Error(merchErr.message);
      }

      invalidateCacheByPrefix('events:', 'event:', 'calendar:', 'categories', 'cities', 'me', 'user:');
      return await fetchEventBySlug(inserted.slug);
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const newEvt: EventItem = {
    id: `evt-${Date.now()}`,
    slug: data.slug || `event-${Date.now()}`,
    name: data.name || 'New Community Event',
    description: data.description || '',
    coverUrl: data.coverUrl || 'https://images.lumacdn.com/uploads/ul/347bf4cf-3703-4559-9b27-c3ffc37e1dd7.png',
    startAt: data.startAt || new Date().toISOString(),
    endAt: data.endAt || new Date().toISOString(),
    timezone: data.timezone || 'UTC',
    locationType: data.locationType || 'offline',
    address: data.address,
    city: data.city || 'San Francisco',
    requireApproval: Boolean(data.requireApproval),
    category: data.category || ['#Tech'],
    tintColor: data.tintColor || '#2e72e0',
    host: MOCK_HOSTS.alexa,
    tickets: data.tickets || [],
  };
  MOCK_EVENTS.unshift(newEvt);
  return newEvt;
}

export async function updateEvent(slugOrId: string, data: any): Promise<EventItem> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const filterCol = UUID_REGEX.test(slugOrId) ? 'id' : 'slug';
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };

      if (data.name !== undefined) patch.name = data.name;
      if (data.description !== undefined) patch.description = data.description;
      if (data.coverUrl !== undefined) patch.cover_url = data.coverUrl;
      if (data.startAt !== undefined) patch.start_at = data.startAt;
      if (data.endAt !== undefined) patch.end_at = data.endAt;
      if (data.timezone !== undefined) patch.timezone = data.timezone;
      if (data.locationType !== undefined) patch.location_type = data.locationType;
      if (data.address !== undefined) patch.address = data.address;
      if (data.city !== undefined) patch.city = data.city;
      if (data.virtualUrl !== undefined) patch.virtual_url = data.virtualUrl;
      if (data.requireApproval !== undefined) patch.require_approval = Boolean(data.requireApproval);
      if ('maxCapacity' in data) patch.max_capacity = data.maxCapacity ?? null;
      if (data.tintColor !== undefined) patch.tint_color = data.tintColor;
      if (data.font !== undefined) {
        patch.font = normalizeFontId(data.font) ?? null;
      }
      if (data.category !== undefined) {
        patch.categories = Array.isArray(data.category) ? data.category : [data.category];
      }
      if ('calendarId' in data || 'calendarSlug' in data) {
        patch.calendar_id = await resolveCalendarId(data);
      }

      const { error } = await supabase.from('helio_events').update(patch).eq(filterCol, slugOrId);
      if (error) throw new Error(error.message);

      invalidateCacheByPrefix('events:', 'event:', 'calendar:', 'categories', 'cities', 'me', 'user:');
      return await fetchEventBySlug(slugOrId);
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const existing = findMockEventBySlug(slugOrId);
  if (existing) {
    Object.assign(existing, data);
    return existing;
  }
  throw new Error('Event not found');
}

export async function fetchEventRegistrationCount(slugOrId: string): Promise<number> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      let resolvedEventId = slugOrId;
      if (!UUID_REGEX.test(slugOrId)) {
        const { data: eventRow, error: lookupErr } = await supabase
          .from('helio_events')
          .select('id')
          .eq('slug', slugOrId)
          .maybeSingle();
        if (lookupErr) throw new Error(lookupErr.message);
        if (!eventRow) throw new Error('Event not found');
        resolvedEventId = eventRow.id;
      }

      const { count, error } = await supabase
        .from('helio_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', resolvedEventId);

      if (error) throw new Error(error.message);
      return count ?? 0;
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const mock = findMockEventBySlug(slugOrId);
  return Math.max(mock?._count?.registrations ?? 0, mock?.registrations?.length ?? 0);
}

export async function deleteEvent(slugOrId: string): Promise<void> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr || !user) {
        throw new Error('Please sign in to delete this event.');
      }

      const filterCol = UUID_REGEX.test(slugOrId) ? 'id' : 'slug';
      const { data: eventRow, error: fetchErr } = await supabase
        .from('helio_events')
        .select('id, slug, host_user_id')
        .eq(filterCol, slugOrId)
        .maybeSingle();

      if (fetchErr) throw new Error(fetchErr.message);
      if (!eventRow) throw new Error('Event not found');

      if (eventRow.host_user_id && eventRow.host_user_id !== user.id) {
        throw new Error('Only the event host can delete this event.');
      }

      const { count, error: countErr } = await supabase
        .from('helio_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', eventRow.id);

      if (countErr) throw new Error(countErr.message);

      if ((count ?? 0) > 0) {
        throw new Error('Cannot delete an event that already has registrations.');
      }

      const { error: deleteErr } = await supabase
        .from('helio_events')
        .delete()
        .eq('id', eventRow.id);

      if (deleteErr) throw new Error(deleteErr.message);

      invalidateCacheByPrefix(
        'events:',
        'event:',
        'calendar:',
        'categories',
        'cities',
        'me',
        'user:',
        'guests:'
      );
      return;
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const idx = MOCK_EVENTS.findIndex((e) => e.slug === slugOrId || e.id === slugOrId);
  if (idx === -1) throw new Error('Event not found');
  const existing = MOCK_EVENTS[idx];
  const regCount = Math.max(existing._count?.registrations ?? 0, existing.registrations?.length ?? 0);
  if (regCount > 0) {
    throw new Error('Cannot delete an event that already has registrations.');
  }
  MOCK_EVENTS.splice(idx, 1);
}

async function notifyTicketEmail(
  registration: Registration,
  isStatusUpdate = false
): Promise<void> {
  if (typeof window === 'undefined' || !registration.event) return;
  try {
    const evt = registration.event;
    const location =
      evt.locationType === 'online'
        ? 'Online Event'
        : [evt.address, evt.city, evt.country].filter(Boolean).join(', ') || 'TBA';

    const res = await fetch('/api/send-ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: registration.email,
        name: registration.name,
        eventId: evt.id,
        eventSlug: evt.slug,
        eventName: evt.name,
        startAt: evt.startAt,
        endAt: evt.endAt,
        timezone: evt.timezone,
        location,
        virtualUrl: evt.virtualUrl,
        ticketName: registration.ticket?.name,
        ticketKey: registration.ticketKey,
        status: registration.status,
        notes: registration.notes,
        isStatusUpdate,
      }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      console.warn('[Helio Mailer] Email delivery failed:', errBody.error || res.statusText);
    }
  } catch (err) {
    console.warn('[Helio Mailer] Could not reach /api/send-ticket:', err);
  }
}

export async function registerForEvent(
  eventId: string,
  payload: { name: string; email: string; ticketId?: string; notes?: string; answers?: any }
): Promise<Registration> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      let profileId: string | null = null;
      if (user) {
        const profile = await ensureProfileForUser(user, payload.name);
        profileId = profile.id;
      }

      const event = await fetchEventBySlug(eventId);
      const selectedTicket = payload.ticketId
        ? event.tickets.find((t) => t.id === payload.ticketId)
        : undefined;
      const requireApproval = selectedTicket?.requireApproval ?? event.requireApproval;
      const status: Registration['status'] = requireApproval ? 'PENDING' : 'APPROVED';
      const registrationId = crypto.randomUUID();
      const ticketKey = `helio-${registrationId.replace(/-/g, '').slice(0, 16)}`;

      const { error } = await supabase.from('helio_registrations').insert({
        id: registrationId,
        event_id: event.id,
        ticket_id: payload.ticketId && UUID_REGEX.test(payload.ticketId) ? payload.ticketId : null,
        user_id: user?.id ?? null,
        profile_id: profileId,
        name: payload.name,
        email: payload.email,
        status,
        ticket_key: ticketKey,
        notes: payload.notes ?? null,
        answers: payload.answers ?? null,
      });

      if (error) throw new Error(error.message);

      const registration: Registration = {
        id: registrationId,
        eventId: event.id,
        ticketId: payload.ticketId,
        name: payload.name,
        email: payload.email,
        status,
        ticketKey,
        notes: payload.notes,
        createdAt: new Date().toISOString(),
        event,
        ticket: selectedTicket,
      };

      await notifyTicketEmail(registration, false);
      invalidateCacheByPrefix('events:', 'event:', 'guests:', 'me');

      return registration;
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  return {
    id: `reg-mock-${Date.now()}`,
    eventId,
    ticketId: payload.ticketId,
    name: payload.name,
    email: payload.email,
    status: 'APPROVED',
    ticketKey: `helio-mock-pass-${Date.now()}`,
    qrCode: '',
    notes: payload.notes,
    createdAt: new Date().toISOString(),
  };
}

export async function fetchCalendars(): Promise<Calendar[]> {
  return withCache('calendars', async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase
          .from('helio_calendars')
          .select('*, owner:helio_profiles!owner_profile_id(*)')
          .order('subscriber_count', { ascending: false });

        if (error) throw new Error(error.message);
        return (data || []).map(mapCalendarRow);
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn('[Helio Supabase] Falling back to mock calendars:', err);
      }
    }
    return MOCK_CALENDARS;
  });
}

export async function fetchCalendarBySlug(
  slug: string
): Promise<Calendar & { events: EventItem[]; owner: Host }> {
  return withCache(`calendar:${slug}`, async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        const filterCol = UUID_REGEX.test(slug) ? 'id' : 'slug';
        const { data: calRow, error } = await supabase
          .from('helio_calendars')
          .select('*, owner:helio_profiles!owner_profile_id(*)')
          .eq(filterCol, slug)
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (!calRow) throw new Error('Calendar not found');

        const { data: eventRows, error: evtErr } = await supabase
          .from('helio_events')
          .select(EVENT_SELECT)
          .eq('calendar_id', calRow.id)
          .order('start_at', { ascending: true });

        if (evtErr) throw new Error(evtErr.message);

        const mapped = mapCalendarRow(calRow);
        const events = (eventRows || []).map(mapEventRow);
        for (const evt of events) {
          setCache(`event:${evt.slug}`, evt);
          setCache(`event:${evt.id}`, evt);
        }
        return {
          ...mapped,
          owner: mapped.owner || DEFAULT_HOST,
          events,
        };
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn(`[Helio Supabase] Falling back to mock calendar: ${slug}`);
      }
    }

    const mock = findMockCalendarBySlug(slug);
    if (mock) return mock;
    throw new Error('Calendar not found in seed data');
  });
}

export async function createCalendar(payload: {
  name: string;
  slug?: string;
  description?: string;
  avatarUrl?: string;
  coverUrl?: string;
  tintColor?: string;
}): Promise<Calendar> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr || !user) {
        throw new Error('Silakan login terlebih dahulu untuk membuat calendar.');
      }

      const profile = await ensureProfileForUser(user);
      const slug = payload.slug || `${slugify(payload.name)}-${Date.now().toString(36)}`;

      const { data, error } = await supabase
        .from('helio_calendars')
        .insert({
          slug,
          name: payload.name,
          description: payload.description ?? null,
          avatar_url: payload.avatarUrl ?? null,
          cover_url: payload.coverUrl ?? null,
          tint_color: payload.tintColor || '#4286f5',
          subscriber_count: 1,
          owner_profile_id: profile.id,
          owner_user_id: user.id,
        })
        .select('*, owner:helio_profiles!owner_profile_id(*)')
        .single();

      if (error) throw new Error(error.message);
      invalidateCacheByPrefix('calendars', 'me', 'user:');
      return mapCalendarRow(data);
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const newCal: Calendar = {
    id: `cal-${Date.now()}`,
    slug: payload.slug || `cal-${Date.now()}`,
    name: payload.name,
    description: payload.description,
    avatarUrl: payload.avatarUrl,
    coverUrl: payload.coverUrl,
    tintColor: payload.tintColor || '#4286f5',
    subscriberCount: 1,
    owner: MOCK_HOSTS.alexa,
  };
  MOCK_CALENDARS.unshift(newCal);
  return newCal;
}

export async function fetchFollowedCalendarSlugs(): Promise<string[]> {
  return withCache(
    'followedCalendars',
    async () => {
      if (isForceMock()) return [];
      try {
        const supabase = getSupabaseClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return [];

        const { data, error } = await supabase
          .from('helio_calendar_follows')
          .select('calendar:helio_calendars(slug)')
          .eq('user_id', user.id);

        if (error) throw new Error(error.message);
        return (data || [])
          .map((row: any) => row.calendar?.slug)
          .filter((s: unknown): s is string => typeof s === 'string');
      } catch (err) {
        console.warn('[Helio Supabase] Failed to load followed calendars:', err);
        return [];
      }
    },
    SHORT_CACHE_TTL_MS
  );
}

export async function toggleFollowCalendar(
  calendarIdOrSlug: string
): Promise<{ following: boolean; subscriberCount: number }> {
  if (isForceMock()) {
    return { following: true, subscriberCount: 1 };
  }

  const supabase = getSupabaseClient();
  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();

  if (userErr || !user) {
    throw new Error('AUTH_REQUIRED');
  }

  const filterCol = UUID_REGEX.test(calendarIdOrSlug) ? 'id' : 'slug';
  const { data: cal, error: calErr } = await supabase
    .from('helio_calendars')
    .select('id, subscriber_count')
    .eq(filterCol, calendarIdOrSlug)
    .single();

  if (calErr || !cal) {
    throw new Error('Calendar not found');
  }

  const { data: existing, error: checkErr } = await supabase
    .from('helio_calendar_follows')
    .select('id')
    .eq('calendar_id', cal.id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (checkErr) throw new Error(checkErr.message);

  if (existing) {
    const { error: delErr } = await supabase
      .from('helio_calendar_follows')
      .delete()
      .eq('id', existing.id);
    if (delErr) throw new Error(delErr.message);
    invalidateCacheByPrefix('calendars', 'calendar:', 'followedCalendars', 'me');
    return {
      following: false,
      subscriberCount: Math.max(0, (cal.subscriber_count ?? 1) - 1),
    };
  }

  const { error: insErr } = await supabase.from('helio_calendar_follows').insert({
    calendar_id: cal.id,
    user_id: user.id,
  });
  if (insErr) throw new Error(insErr.message);
  invalidateCacheByPrefix('calendars', 'calendar:', 'followedCalendars', 'me');

  return {
    following: true,
    subscriberCount: (cal.subscriber_count ?? 0) + 1,
  };
}

export async function updateCalendar(
  slug: string,
  payload: {
    name?: string;
    slug?: string;
    description?: string;
    avatarUrl?: string;
    coverUrl?: string;
    tintColor?: string;
  }
): Promise<Calendar & { owner?: Host }> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (payload.name !== undefined) patch.name = payload.name;
      if (payload.slug !== undefined) patch.slug = payload.slug;
      if (payload.description !== undefined) patch.description = payload.description;
      if (payload.avatarUrl !== undefined) patch.avatar_url = payload.avatarUrl;
      if (payload.coverUrl !== undefined) patch.cover_url = payload.coverUrl;
      if (payload.tintColor !== undefined) patch.tint_color = payload.tintColor;

      const { data, error } = await supabase
        .from('helio_calendars')
        .update(patch)
        .eq('slug', slug)
        .select('*, owner:helio_profiles!owner_profile_id(*)')
        .single();

      if (error) throw new Error(error.message);
      invalidateCacheByPrefix('calendars', 'calendar:', 'events:', 'event:', 'me', 'user:');
      return mapCalendarRow(data);
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const cal = MOCK_CALENDARS.find((c) => c.slug === slug);
  if (cal) {
    Object.assign(cal, payload);
    return { ...cal, owner: MOCK_HOSTS.alexa };
  }
  throw new Error('Calendar not found');
}

export async function fetchCategories(): Promise<CategoryItem[]> {
  return withCache('categories', async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.from('helio_events').select('categories');
        if (error) throw new Error(error.message);

        const counts = new Map<string, number>();
        for (const row of data || []) {
          const cats: string[] = Array.isArray(row.categories) ? row.categories : [];
          for (const c of cats) {
            const normalized = c.toLowerCase().replace('#', '').trim();
            counts.set(normalized, (counts.get(normalized) || 0) + 1);
          }
        }

        return MOCK_CATEGORIES.map((cat) => {
          const key = (cat.slug || cat.name).toLowerCase();
          const liveCount = counts.get(cat.name.toLowerCase()) ?? counts.get(key);
          return {
            ...cat,
            count: liveCount !== undefined ? liveCount : cat.count,
          };
        });
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn('[Helio Supabase] Falling back to mock categories:', err);
      }
    }
    return MOCK_CATEGORIES;
  });
}

export async function fetchCities(): Promise<CityItem[]> {
  return withCache('cities', async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.from('helio_events').select('city');
        if (error) throw new Error(error.message);

        const counts = new Map<string, number>();
        for (const row of data || []) {
          if (row.city) {
            const key = row.city.toLowerCase().trim();
            counts.set(key, (counts.get(key) || 0) + 1);
          }
        }

        return MOCK_CITIES.map((city) => ({
          ...city,
          count: counts.get(city.name.toLowerCase()) ?? city.count,
        }));
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn('[Helio Supabase] Falling back to mock cities:', err);
      }
    }
    return MOCK_CITIES;
  });
}

export async function fetchGuests(eventId: string): Promise<Registration[]> {
  return withCache(
    `guests:${eventId}`,
    async () => {
      if (!isForceMock()) {
        try {
          const supabase = getSupabaseClient();
          let resolvedEventId = eventId;
          if (!UUID_REGEX.test(eventId)) {
            const event = await fetchEventBySlug(eventId);
            resolvedEventId = event.id;
          }

          const { data, error } = await supabase
            .from('helio_registrations')
            .select('*, ticket:helio_tickets(*), profile:helio_profiles!profile_id(*)')
            .eq('event_id', resolvedEventId)
            .order('created_at', { ascending: false });

          if (error) throw new Error(error.message);
          return (data || []).map(mapRegistrationRow);
        } catch (err) {
          if (!shouldFallbackToMock()) throw err;
        }
      }

      const event = findMockEventBySlug(eventId);
      return (
        event?.registrations?.map((r, i) => ({
          id: r.id,
          eventId: event.id,
          name: r.name,
          email: `${r.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
          status: 'APPROVED' as const,
          ticketKey: `seed-ticket-${i}`,
          createdAt: new Date().toISOString(),
          user: r.user,
        })) || []
      );
    },
    SHORT_CACHE_TTL_MS
  );
}

export async function updateRegistrationStatus(id: string, status: string): Promise<Registration> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const patch: Record<string, any> = { status };
      if (status === 'CHECKED_IN') {
        patch.checked_in_at = new Date().toISOString();
      } else {
        patch.checked_in_at = null;
      }

      const { data, error } = await supabase
        .from('helio_registrations')
        .update(patch)
        .eq('id', id)
        .select(`*, ticket:helio_tickets(*), profile:helio_profiles!profile_id(*), event:helio_events(${EVENT_SELECT})`)
        .single();

      if (error) throw new Error(error.message);
      const updated = mapRegistrationRow(data);
      if (updated.status === 'APPROVED' || updated.status === 'REJECTED') {
        await notifyTicketEmail(updated, true);
      }
      invalidateCacheByPrefix('guests:', 'events:', 'event:', 'me');
      return updated;
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  return {
    id,
    eventId: '',
    name: 'Guest',
    email: 'guest@example.com',
    status: status as Registration['status'],
    ticketKey: `seed-ticket-${id}`,
    createdAt: new Date().toISOString(),
  };
}

export async function deleteRegistration(id: string): Promise<void> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('helio_registrations')
        .delete()
        .eq('id', id);

      if (error) throw new Error(error.message);
      invalidateCacheByPrefix('guests:', 'events:', 'event:', 'me');
      return;
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }
}

async function buildUserProfile(profileRow: any, authUserId?: string | null): Promise<UserProfile> {
  const supabase = getSupabaseClient();

  const { data: eventRows } = await supabase
    .from('helio_events')
    .select(EVENT_SELECT)
    .eq('host_profile_id', profileRow.id)
    .order('start_at', { ascending: false });

  const { data: calendarRows } = await supabase
    .from('helio_calendars')
    .select('*')
    .eq('owner_profile_id', profileRow.id);

  let registrationRows: any[] = [];
  let followedCalendars: Calendar[] = [];
  if (authUserId) {
    const { data: regs } = await supabase
      .from('helio_registrations')
      .select(`*, ticket:helio_tickets(*), event:helio_events(${EVENT_SELECT})`)
      .eq('user_id', authUserId)
      .order('created_at', { ascending: false });
    registrationRows = regs || [];

    const { data: followRows } = await supabase
      .from('helio_calendar_follows')
      .select('calendar:helio_calendars(*, owner:helio_profiles!owner_profile_id(*))')
      .eq('user_id', authUserId)
      .order('created_at', { ascending: false });

    followedCalendars = (followRows || [])
      .map((row: any) => row.calendar)
      .filter(Boolean)
      .map(mapCalendarRow);
  }

  const events = (eventRows || []).map(mapEventRow);
  const calendars = (calendarRows || []).map(mapCalendarRow);
  const registrations = registrationRows.map(mapRegistrationRow);

  return {
    ...mapProfileRow(profileRow),
    createdAt: profileRow.created_at,
    updatedAt: profileRow.updated_at,
    events,
    calendars,
    followedCalendars,
    registrations,
    _count: {
      events: events.length,
      registrations: registrations.length,
    },
  };
}

export async function loginUser(payload: {
  email: string;
  password?: string;
}): Promise<{ user: UserProfile; token: string }> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const identifier = payload.email.trim();
      let loginEmail = identifier;

      if (!identifier.includes('@')) {
        const cleanUsername = identifier.replace(/^@+/, '').toLowerCase();
        if (!cleanUsername) {
          throw new Error('Masukkan email atau username Anda.');
        }

        const { data: matchedProfile, error: lookupErr } = await supabase
          .from('helio_profiles')
          .select('email, user_id')
          .ilike('username', cleanUsername)
          .maybeSingle();

        if (lookupErr) throw new Error(lookupErr.message);
        if (!matchedProfile?.email || !matchedProfile?.user_id) {
          throw new Error('Username atau password salah.');
        }
        loginEmail = matchedProfile.email;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: payload.password || '',
      });

      if (error) throw new Error(error.message);
      if (!data.user || !data.session) {
        throw new Error('Gagal login. Pastikan email/username dan password benar.');
      }

      const profileRow = await ensureProfileForUser(data.user);
      const user = await buildUserProfile(profileRow, data.user.id);
      return { user, token: data.session.access_token };
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
      console.warn('[Helio Supabase] Falling back to mock login:', err);
    }
  }

  const mockUser = getMockUser();
  mockUser.email = payload.email;
  return { user: mockUser, token: 'helio-mock-token-offline' };
}

export interface SignupResult {
  user: UserProfile | null;
  token: string | null;
  requiresOtp: boolean;
}

interface PendingSignupState {
  challengeToken: string;
  name?: string;
  password?: string;
}

const pendingSignupMemory = new Map<string, PendingSignupState>();

function getPendingSignupKey(email: string): string {
  return `helio_pending_signup:${email.trim().toLowerCase()}`;
}

function savePendingSignup(email: string, state: PendingSignupState): void {
  const key = getPendingSignupKey(email);
  pendingSignupMemory.set(key, state);
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function loadPendingSignup(email: string): PendingSignupState | null {
  const key = getPendingSignupKey(email);
  const mem = pendingSignupMemory.get(key);
  if (mem) return mem;
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingSignupState;
        pendingSignupMemory.set(key, parsed);
        return parsed;
      }
    } catch {
      // Ignore parse errors
    }
  }
  return null;
}

function clearPendingSignup(email: string): void {
  const key = getPendingSignupKey(email);
  pendingSignupMemory.delete(key);
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

export async function signupUser(payload: {
  name: string;
  email: string;
  password?: string;
}): Promise<SignupResult> {
  if (!isForceMock()) {
    try {
      const email = payload.email.trim();
      const res = await fetch('/api/auth/signup-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          email,
          name: payload.name.trim(),
        }),
      });

      const json = (await res.json()) as { ok?: boolean; challengeToken?: string; error?: string };
      if (!res.ok || !json.challengeToken) {
        throw new Error(json.error || 'Gagal mengirim kode OTP ke email Anda.');
      }

      savePendingSignup(email, {
        challengeToken: json.challengeToken,
        name: payload.name.trim(),
        password: payload.password || '',
      });

      return { user: null, token: null, requiresOtp: true };
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
      console.warn('[Helio Auth] Falling back to mock signup:', err);
    }
  }

  const mockUser = getMockUser();
  mockUser.name = payload.name;
  mockUser.email = payload.email;
  return { user: mockUser, token: 'helio-mock-token-offline', requiresOtp: false };
}

export async function verifySignupOtp(payload: {
  email: string;
  token: string;
  name?: string;
  password?: string;
}): Promise<{ user: UserProfile; token: string }> {
  const email = payload.email.trim();
  const pending = loadPendingSignup(email);

  if (!pending?.challengeToken) {
    throw new Error('Sesi OTP tidak ditemukan atau sudah kedaluwarsa. Silakan kirim ulang OTP.');
  }

  const verifyRes = await fetch('/api/auth/signup-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'verify',
      email,
      otp: payload.token.trim(),
      challengeToken: pending.challengeToken,
    }),
  });

  const verifyJson = (await verifyRes.json()) as { ok?: boolean; error?: string };
  if (!verifyRes.ok || !verifyJson.ok) {
    throw new Error(verifyJson.error || 'Kode OTP tidak valid atau sudah kedaluwarsa.');
  }

  const finalName = (payload.name || pending.name || '').trim();
  const finalPassword = payload.password || pending.password || '';
  if (!finalPassword) {
    throw new Error('Password tidak ditemukan. Silakan daftar ulang.');
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: finalPassword,
    options: {
      data: {
        full_name: finalName,
      },
    },
  });

  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Gagal mendaftarkan akun.');

  if (data.user.identities && data.user.identities.length === 0) {
    clearPendingSignup(email);
    throw new Error('Email ini sudah terdaftar. Silakan Sign In atau gunakan Forgot Password.');
  }

  if (!data.session) {
    throw new Error(
      'OTP Gmail terverifikasi, tetapi Supabase Auth "Confirm email" masih aktif. Nonaktifkan "Confirm email" di Supabase Dashboard -> Authentication -> Providers -> Email.'
    );
  }

  clearPendingSignup(email);
  const profileRow = await ensureProfileForUser(data.user, finalName);
  const user = await buildUserProfile(profileRow, data.user.id);
  return { user, token: data.session.access_token };
}

export async function resendSignupOtp(email: string): Promise<void> {
  const trimmedEmail = email.trim();
  const existing = loadPendingSignup(trimmedEmail);

  const res = await fetch('/api/auth/signup-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'send',
      email: trimmedEmail,
      name: existing?.name,
    }),
  });

  const json = (await res.json()) as { ok?: boolean; challengeToken?: string; error?: string };
  if (!res.ok || !json.challengeToken) {
    throw new Error(json.error || 'Gagal mengirim ulang kode OTP.');
  }

  savePendingSignup(trimmedEmail, {
    challengeToken: json.challengeToken,
    name: existing?.name,
    password: existing?.password,
  });
}

export async function sendForgotPasswordOtp(email: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) throw new Error(error.message);
}

export async function verifyForgotPasswordOtp(payload: {
  email: string;
  token: string;
}): Promise<{ user: UserProfile; token: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: payload.email.trim(),
    token: payload.token.trim(),
    type: 'recovery',
  });

  if (error) throw new Error(error.message);
  if (!data.user || !data.session) {
    throw new Error('Kode OTP reset password tidak valid atau sudah kedaluwarsa.');
  }

  const profileRow = await ensureProfileForUser(data.user);
  const user = await buildUserProfile(profileRow, data.user.id);
  return { user, token: data.session.access_token };
}

export async function updateUserPassword(newPassword: string): Promise<void> {
  if (newPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

export async function changeUserPassword(payload: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  if (payload.newPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }
  const supabase = getSupabaseClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: payload.email.trim(),
    password: payload.currentPassword,
  });
  if (signInErr) {
    throw new Error('Password saat ini salah.');
  }
  await updateUserPassword(payload.newPassword);
}

export async function deleteOwnAccount(): Promise<void> {
  if (isForceMock()) return;
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('helio_delete_own_account');
  if (error) throw new Error(error.message);
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Session was already removed server-side.
  }
  clearAllApiCache();
}

export async function fetchMe(_token?: string): Promise<UserProfile> {
  return withCache(
    'me',
    async () => {
      if (!isForceMock()) {
        try {
          const supabase = getSupabaseClient();
          const {
            data: { user },
            error,
          } = await supabase.auth.getUser();

          if (error || !user) {
            throw new Error('Not authenticated');
          }

          const profileRow = await ensureProfileForUser(user);
          const profile = await buildUserProfile(profileRow, user.id);
          return {
            ...profile,
            email: profile.email || user.email || undefined,
          };
        } catch (err) {
          if (!shouldFallbackToMock()) throw err;
        }
      }

      return getMockUser();
    },
    SHORT_CACHE_TTL_MS
  );
}

export async function updateProfile(
  _token: string,
  payload: Partial<UserProfile>
): Promise<UserProfile> {
  if (!isForceMock()) {
    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();

      if (userErr || !user) {
        throw new Error('Not authenticated');
      }

      await ensureProfileForUser(user);

      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (payload.name !== undefined) patch.name = payload.name;
      if (payload.bio !== undefined) patch.bio = payload.bio;
      if (payload.username !== undefined) {
        const cleanUsername = payload.username.trim().replace(/^@+/, '').toLowerCase();
        if (!/^[a-z0-9_-]{3,30}$/.test(cleanUsername)) {
          throw new Error(
            'Username harus 3-30 karakter (huruf kecil, angka, underscore, atau tanda hubung).'
          );
        }

        const { data: existingProfile, error: checkErr } = await supabase
          .from('helio_profiles')
          .select('id, user_id')
          .ilike('username', cleanUsername)
          .maybeSingle();

        if (checkErr) throw new Error(checkErr.message);
        if (existingProfile && existingProfile.user_id !== user.id) {
          throw new Error('Username sudah dipakai orang lain. Pilih username lain.');
        }

        patch.username = cleanUsername;
      }
      if (payload.avatarUrl !== undefined) patch.avatar_url = payload.avatarUrl;
      if (payload.website !== undefined) patch.website = payload.website;
      if (payload.twitterHandle !== undefined) patch.twitter_handle = payload.twitterHandle;
      if (payload.instagramHandle !== undefined) patch.instagram_handle = payload.instagramHandle;

      const { data: updated, error } = await supabase
        .from('helio_profiles')
        .update(patch)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Username sudah dipakai orang lain. Pilih username lain.');
        }
        throw new Error(error.message);
      }
      invalidateCacheByPrefix('me', 'user:', 'events:', 'event:', 'calendars', 'calendar:');
      return await buildUserProfile(updated, user.id);
    } catch (err) {
      if (!shouldFallbackToMock()) throw err;
    }
  }

  const user = getMockUser();
  Object.assign(user, payload);
  return user;
}

export async function fetchUserByUsername(username: string): Promise<UserProfile> {
  return withCache(`user:${username}`, async () => {
    if (!isForceMock()) {
      try {
        const supabase = getSupabaseClient();
        const filterCol = UUID_REGEX.test(username) ? 'id' : 'username';
        const { data: profileRow, error } = await supabase
          .from('helio_profiles')
          .select('*')
          .eq(filterCol, username)
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (!profileRow) throw new Error('User not found');

        return await buildUserProfile(profileRow, null);
      } catch (err) {
        if (!shouldFallbackToMock()) throw err;
        console.warn(`[Helio Supabase] Falling back to mock user: ${username}`);
      }
    }

    return getMockUser(username);
  });
}
