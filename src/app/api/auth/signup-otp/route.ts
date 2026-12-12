import { sendSignupOtpEmail } from '@/lib/mailer';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;

function getOtpSecret(): string {
  const secret = process.env.OTP_SECRET || process.env.GMAIL_APP_PASSWORD;
  if (!secret) {
    throw new Error('OTP_SECRET or GMAIL_APP_PASSWORD is not configured on the server.');
  }
  return secret;
}

function hashOtp(otp: string): string {
  return createHash('sha256').update(otp).digest('hex');
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

function createChallengeToken(email: string, otp: string): string {
  const payload = {
    email: email.trim().toLowerCase(),
    otpHash: hashOtp(otp),
    exp: Date.now() + OTP_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded, getOtpSecret());
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(
  challengeToken: string,
  email: string,
  otp: string
): { valid: boolean; reason?: string } {
  const parts = challengeToken.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Token verifikasi tidak valid.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = signPayload(encoded, getOtpSecret());

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Token verifikasi tidak valid.' };
  }

  let parsed: { email: string; otpHash: string; exp: number };
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'Token verifikasi rusak.' };
  }

  if (!parsed.exp || Date.now() > parsed.exp) {
    return { valid: false, reason: 'Kode OTP sudah kedaluwarsa. Silakan kirim ulang.' };
  }

  if (parsed.email !== email.trim().toLowerCase()) {
    return { valid: false, reason: 'Email tidak sesuai dengan kode OTP.' };
  }

  const providedHash = Buffer.from(hashOtp(otp.trim()), 'utf8');
  const expectedHash = Buffer.from(parsed.otpHash, 'utf8');
  if (providedHash.length !== expectedHash.length || !timingSafeEqual(providedHash, expectedHash)) {
    return { valid: false, reason: 'Kode OTP salah.' };
  }

  return { valid: true };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: 'send' | 'verify';
      email?: string;
      name?: string;
      otp?: string;
      challengeToken?: string;
    };

    const email = body.email?.trim() || '';
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json({ error: 'Masukkan alamat email yang valid.' }, { status: 400 });
    }

    if (body.action === 'verify') {
      const otp = body.otp?.trim() || '';
      const challengeToken = body.challengeToken?.trim() || '';
      if (!otp || otp.length < 6 || !challengeToken) {
        return NextResponse.json(
          { error: 'Kode OTP atau sesi verifikasi tidak ditemukan.' },
          { status: 400 }
        );
      }

      const check = verifyChallengeToken(challengeToken, email, otp);
      if (!check.valid) {
        return NextResponse.json({ error: check.reason || 'Kode OTP tidak valid.' }, { status: 400 });
      }

      return NextResponse.json({ ok: true });
    }

    // Default action: 'send'
    const otp = String(randomInt(100000, 1000000));
    const challengeToken = createChallengeToken(email, otp);

    await sendSignupOtpEmail({
      to: email,
      name: body.name?.trim(),
      otp,
    });

    return NextResponse.json({ ok: true, challengeToken });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memproses OTP.';
    console.error('[Helio Signup OTP] Error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
