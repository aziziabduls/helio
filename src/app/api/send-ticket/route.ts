import { sendTicketEmail, type TicketEmailPayload } from '@/lib/mailer';
import { getSupabaseClient } from '@/lib/supabase/client';
import { NextResponse } from 'next/server';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<TicketEmailPayload>;

    if (!body.to || !EMAIL_REGEX.test(body.to.trim())) {
      return NextResponse.json({ error: 'Valid recipient email is required.' }, { status: 400 });
    }
    if (!body.name?.trim() || !body.eventId?.trim() || !body.eventName?.trim() || !body.ticketKey?.trim()) {
      return NextResponse.json(
        { error: 'Missing required ticket email fields.' },
        { status: 400 }
      );
    }

    // Verify the referenced event exists in Supabase before sending email
    const supabase = getSupabaseClient();
    const { data: eventRow, error: eventErr } = await supabase
      .from('helio_events')
      .select('id')
      .eq('id', body.eventId)
      .maybeSingle();

    if (eventErr || !eventRow) {
      return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
    }

    const result = await sendTicketEmail({
      to: body.to.trim(),
      name: body.name.trim(),
      eventId: body.eventId,
      eventSlug: body.eventSlug,
      eventName: body.eventName,
      startAt: body.startAt || new Date().toISOString(),
      endAt: body.endAt,
      timezone: body.timezone,
      location: body.location,
      virtualUrl: body.virtualUrl,
      ticketName: body.ticketName,
      ticketKey: body.ticketKey,
      status: body.status || 'APPROVED',
      notes: body.notes,
      isStatusUpdate: Boolean(body.isStatusUpdate),
    });

    return NextResponse.json({ success: true, messageId: result.messageId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to send ticket email.';
    console.error('[Helio Mailer] Failed to send email:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
