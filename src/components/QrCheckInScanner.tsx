'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, Check, QrCode, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Registration } from '@/lib/api';

interface QrCheckInScannerProps {
  guests: Registration[];
  onCheckIn: (registrationId: string) => Promise<void>;
}

interface ScanOutcome {
  kind: 'success' | 'already' | 'warning' | 'error';
  title: string;
  detail: string;
  ticketKey: string;
  at: string;
}

function formatScanTime(iso?: string): string {
  if (!iso) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function QrCheckInScanner({
  guests,
  onCheckIn,
}: QrCheckInScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodeAtRef = useRef<number>(0);
  const lastScannedRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const processingRef = useRef<boolean>(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [streamVersion, setStreamVersion] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<{ deviceId: string; label: string }[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [manualKey, setManualKey] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<ScanOutcome | null>(null);

  const guestsRef = useRef<Registration[]>(guests);
  useEffect(() => {
    guestsRef.current = guests;
  }, [guests]);

  const refreshCameras = useCallback(async (activeStream?: MediaStream | null) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices
        .filter((d) => d.kind === 'videoinput' && d.deviceId)
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${index + 1}`,
        }));
      setCameras(videoInputs);

      const activeId = activeStream?.getVideoTracks()[0]?.getSettings()?.deviceId;
      if (activeId && videoInputs.some((c) => c.deviceId === activeId)) {
        setSelectedDeviceId(activeId);
      } else if (videoInputs.length > 0) {
        setSelectedDeviceId((prev) =>
          prev && videoInputs.some((c) => c.deviceId === prev)
            ? prev
            : videoInputs[0].deviceId
        );
      }
    } catch {
      // Ignore enumerateDevices failures when permissions are not granted yet.
    }
  }, []);

  useEffect(() => {
    void refreshCameras();
    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!mediaDevices?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshCameras(streamRef.current);
    };
    mediaDevices.addEventListener('devicechange', onDeviceChange);
    return () => {
      mediaDevices.removeEventListener('devicechange', onDeviceChange);
    };
  }, [refreshCameras]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handlePassCode = useCallback(
    async (rawCode: string) => {
      const normalized = rawCode.trim();
      if (!normalized || processingRef.current) return;

      const now = Date.now();
      if (
        lastScannedRef.current.key.toLowerCase() === normalized.toLowerCase() &&
        now - lastScannedRef.current.at < 2500
      ) {
        return;
      }
      lastScannedRef.current = { key: normalized, at: now };

      const match = guestsRef.current.find(
        (g) => g.ticketKey.toLowerCase() === normalized.toLowerCase()
      );

      if (!match) {
        const outcome: ScanOutcome = {
          kind: 'error',
          title: 'Pass not found',
          detail: 'This QR code does not belong to a guest on this event',
          ticketKey: normalized,
          at: new Date().toISOString(),
        };
        setLastOutcome(outcome);
        toast.error(`Pass not found: ${normalized}`);
        return;
      }

      if (match.status === 'CHECKED_IN') {
        const outcome: ScanOutcome = {
          kind: 'already',
          title: match.name,
          detail: `Already checked in (${match.ticket?.name || 'General Admission'})`,
          ticketKey: match.ticketKey,
          at: match.checkedInAt || new Date().toISOString(),
        };
        setLastOutcome(outcome);
        toast.info(`${match.name} is already checked in`);
        return;
      }

      if (match.status !== 'APPROVED') {
        const outcome: ScanOutcome = {
          kind: 'warning',
          title: match.name,
          detail:
            match.status === 'PENDING'
              ? 'Registration is still pending host approval'
              : 'Registration was declined and cannot check in',
          ticketKey: match.ticketKey,
          at: new Date().toISOString(),
        };
        setLastOutcome(outcome);
        toast.error(`${match.name} is ${match.status.toLowerCase()}`);
        return;
      }

      processingRef.current = true;
      try {
        await onCheckIn(match.id);
        const outcome: ScanOutcome = {
          kind: 'success',
          title: match.name,
          detail: `${match.ticket?.name || 'General Admission'} verified`,
          ticketKey: match.ticketKey,
          at: new Date().toISOString(),
        };
        setLastOutcome(outcome);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Check-in failed';
        setLastOutcome({
          kind: 'error',
          title: match.name,
          detail: message,
          ticketKey: match.ticketKey,
          at: new Date().toISOString(),
        });
      } finally {
        processingRef.current = false;
      }
    },
    [onCheckIn]
  );

  const scanLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    const now = performance.now();
    if (
      video.readyState === video.HAVE_ENOUGH_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      now - lastDecodeAtRef.current >= 160
    ) {
      lastDecodeAtRef.current = now;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        if (code?.data) {
          void handlePassCode(code.data);
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanLoop);
  }, [handlePassCode]);

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported in this browser');
        return;
      }

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      const targetDeviceId =
        deviceIdOverride !== undefined ? deviceIdOverride : selectedDeviceId;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: targetDeviceId
            ? { deviceId: { exact: targetDeviceId } }
            : { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        streamRef.current = stream;
        await refreshCameras(stream);
        setCameraActive(true);
        setStreamVersion((v) => v + 1);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to access camera. Check browser permissions';
        setCameraError(message);
        setCameraActive(false);
      }
    },
    [refreshCameras, selectedDeviceId]
  );

  const handleCameraChange = (nextDeviceId: string) => {
    setSelectedDeviceId(nextDeviceId);
    if (cameraActive) {
      void startCamera(nextDeviceId);
    }
  };

  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    video
      .play()
      .then(() => {
        rafRef.current = requestAnimationFrame(scanLoop);
      })
      .catch((err) => {
        console.error('Failed to play camera stream:', err);
        setCameraError('Could not start video preview');
        stopCamera();
      });

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive, streamVersion, scanLoop, stopCamera]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualKey.trim()) return;
    setIsSubmittingManual(true);
    try {
      await handlePassCode(manualKey);
      setManualKey('');
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const scannedGuests = useMemo(() => {
    return guests
      .filter((g) => g.status === 'CHECKED_IN')
      .sort((a, b) => {
        const ta = new Date(a.checkedInAt || a.createdAt).getTime();
        const tb = new Date(b.checkedInAt || b.createdAt).getTime();
        return tb - ta;
      });
  }, [guests]);

  const confirmedCount = useMemo(
    () => guests.filter((g) => g.status === 'APPROVED' || g.status === 'CHECKED_IN').length,
    [guests]
  );

  const outcomeDotClass =
    lastOutcome?.kind === 'success'
      ? 'bg-[#4cc38a]'
      : lastOutcome?.kind === 'already'
        ? 'bg-[#3b82f6]'
        : lastOutcome?.kind === 'warning'
          ? 'bg-[#e5a93c]'
          : 'bg-[#e5484d]';

  return (
    <Card className="rounded-2xl border-white/[0.08] bg-[#11141c] shadow-none hover:border-white/[0.08] hover:shadow-none">
      <CardHeader className="p-6 pb-4 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-base font-medium text-[#eef0f5] flex items-center gap-2">
              <QrCode className="w-4 h-4 stroke-[1.5] text-[#7a8296]" />
              <span>Door check-in scanner</span>
            </CardTitle>
            <p className="text-xs text-[#7a8296]">
              Scan a guest QR pass with your camera or enter a pass key to check them in
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cameras.length > 0 && (
              <Select value={selectedDeviceId} onValueChange={handleCameraChange}>
                <SelectTrigger
                  aria-label="Camera source"
                  className="h-9 w-full sm:w-52 rounded-lg border-white/[0.08] bg-[#1a1e28] text-xs font-medium text-[#eef0f5] focus:border-[#3b82f6]"
                >
                  <SelectValue placeholder="Select camera" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-white/[0.08] bg-[#11141c] text-[#eef0f5]">
                  {cameras.map((cam) => (
                    <SelectItem
                      key={cam.deviceId}
                      value={cam.deviceId}
                      className="rounded-lg text-xs text-[#eef0f5] focus:bg-[#1a1e28] focus:text-[#eef0f5]"
                    >
                      {cam.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Button
              type="button"
              size="sm"
              onClick={cameraActive ? stopCamera : () => void startCamera()}
              variant={cameraActive ? 'outline' : 'default'}
              className={
                cameraActive
                  ? 'h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#eef0f5] hover:bg-[#222734] text-xs font-medium gap-2 transition-colors duration-150 active:scale-[0.98]'
                  : 'h-9 rounded-lg bg-[#eef0f5] text-[#0b0d14] hover:bg-[#eef0f5]/90 text-xs font-medium gap-2 shadow-none transition-colors duration-150 active:scale-[0.98]'
              }
            >
              {cameraActive ? (
                <>
                  <CameraOff className="w-4 h-4 stroke-[1.5]" />
                  <span>Stop camera</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4 stroke-[1.5]" />
                  <span>Open camera</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Camera Viewfinder + Manual Lookup + Last Scan */}
          <div className="lg:col-span-5 space-y-4">
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-white/[0.08] bg-[#0b0d14] flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Quiet viewfinder corner reticle */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-44 h-44 relative">
                      <span className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-[#eef0f5]/70 rounded-tl-sm" />
                      <span className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-[#eef0f5]/70 rounded-tr-sm" />
                      <span className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-[#eef0f5]/70 rounded-bl-sm" />
                      <span className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-[#eef0f5]/70 rounded-br-sm" />
                    </div>
                  </div>
                  <div className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#0b0d14]/85 px-2.5 py-1 text-xs text-[#eef0f5]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" />
                    <span>Scanning</span>
                  </div>
                </>
              ) : (
                <div className="p-6 text-center space-y-3 max-w-xs">
                  <div className="w-10 h-10 rounded-lg border border-white/[0.08] bg-[#11141c] flex items-center justify-center mx-auto">
                    <Camera className="w-4 h-4 stroke-[1.5] text-[#7a8296]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#eef0f5]">Camera inactive</p>
                    <p className="text-xs text-[#7a8296]">
                      {cameraError || 'Open the camera to scan guest QR passes at the door'}
                    </p>
                  </div>
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {/* Manual pass key entry */}
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 stroke-[1.5] text-[#7a8296] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="text"
                  placeholder="Enter pass key"
                  value={manualKey}
                  onChange={(e) => setManualKey(e.target.value)}
                  className="h-9 pl-9 pr-3 rounded-lg bg-[#0b0d14] border-white/[0.08] font-mono text-xs text-[#eef0f5] placeholder:font-sans placeholder:text-[#7a8296] focus-visible:border-[#3b82f6]"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={isSubmittingManual || !manualKey.trim()}
                className="h-9 rounded-lg border-white/[0.08] bg-[#1a1e28] text-[#eef0f5] hover:bg-[#222734] text-xs font-medium px-3 transition-colors duration-150 active:scale-[0.98]"
              >
                Verify
              </Button>
            </form>

            {/* Last scan result */}
            {lastOutcome && (
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-[#eef0f5]">
                    <span className={`w-1.5 h-1.5 rounded-full ${outcomeDotClass}`} />
                    <span>{lastOutcome.title}</span>
                  </div>
                  <span className="text-[11px] text-[#7a8296] tabular-nums">
                    {formatScanTime(lastOutcome.at)}
                  </span>
                </div>
                <p className="text-xs text-[#a3a9b8]">{lastOutcome.detail}</p>
                <code className="inline-block rounded-md border border-white/[0.08] bg-[#1a1e28] px-2 py-0.5 font-mono text-[11px] text-[#7a8296]">
                  {lastOutcome.ticketKey}
                </code>
              </div>
            )}
          </div>

          {/* Right: Scanned Attendees List */}
          <div className="lg:col-span-7 flex flex-col rounded-xl border border-white/[0.08] bg-[#0b0d14] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
              <div className="text-sm font-medium text-[#eef0f5]">Scanned attendees</div>
              <div className="text-xs text-[#7a8296] tabular-nums">
                {scannedGuests.length} of {confirmedCount} confirmed
              </div>
            </div>

            {scannedGuests.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2 min-h-[240px]">
                <Check className="w-5 h-5 stroke-[1.5] text-[#7a8296]" />
                <p className="text-sm font-medium text-[#eef0f5]">No guests scanned yet</p>
                <p className="text-xs text-[#7a8296] max-w-xs">
                  Scanned guests will appear here in real time as their QR passes are verified
                </p>
              </div>
            ) : (
              <div className="max-h-[340px] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-[#11141c]/80">
                    <TableRow className="border-white/[0.08] hover:bg-transparent">
                      <TableHead className="h-10 px-4 text-xs font-medium text-[#7a8296]">
                        Guest
                      </TableHead>
                      {/* <TableHead className="h-10 px-4 text-xs font-medium text-[#7a8296]">
                        Ticket
                      </TableHead>
                      <TableHead className="h-10 px-4 text-xs font-medium text-[#7a8296]">
                        Pass key
                      </TableHead> */}
                      <TableHead className="h-10 px-4 text-right text-xs font-medium text-[#7a8296]">
                        Scanned
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scannedGuests.map((guest) => (
                      <TableRow
                        key={guest.id}
                        className="border-white/[0.06] hover:bg-[#1a1e28]/50 transition-colors duration-150"
                      >
                        <TableCell className="py-3 px-4">
                          <div className="text-sm font-medium text-[#eef0f5]">{guest.name}</div>
                          <div className="text-xs text-[#7a8296]">{guest.email}</div>
                        </TableCell>
                        {/* <TableCell className="py-3 px-4 text-xs text-[#a3a9b8]">
                          {guest.ticket?.name || 'General Admission'}
                        </TableCell>
                        <TableCell className="py-3 px-4">
                          <code className="inline-block rounded-md border border-white/[0.08] bg-[#1a1e28] px-2 py-0.5 font-mono text-[11px] text-[#a3a9b8]">
                            {guest.ticketKey}
                          </code>
                        </TableCell> */}
                        <TableCell className="py-3 px-4 text-right">
                          <Badge
                            variant="outline"
                            className="rounded-md border-[#3b82f6]/20 bg-[#3b82f6]/10 text-[#60a5fa] text-xs font-medium tabular-nums gap-1.5"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#3b82f6]" />
                            <span>
                              {guest.checkedInAt
                                ? formatScanTime(guest.checkedInAt)
                                : 'Checked in'}
                            </span>
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
