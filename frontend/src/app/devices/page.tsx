'use client';

import { Loader2, LogOut, Plus, QrCode, RefreshCw, Smartphone, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { DeviceListItemSkeleton } from '@/components/common/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useCreateDeviceMutation,
  useGetDevicesQuery,
  useGetQrStatusQuery,
  useLogoutDeviceMutation,
  useReloadQrMutation,
} from '@/store/api/deviceApi';
import { useAppSelector } from '@/store/hooks';
import { getFriendlyErrorMessage } from '@/utils/friendlyError';

const statusClass: Record<string, string> = {
  connected:    'bg-accent/10 text-accent border-accent/20 dark:bg-accent/20 dark:text-accent/90 dark:border-accent/40 font-bold',
  connecting:   'bg-sky-50 text-sky-700 border-sky-200 font-bold dark:bg-sky-950/25 dark:text-sky-400 dark:border-sky-900/40',
  logged_out:   'bg-red-50 text-red-700 border-red-200 font-bold dark:bg-red-950/25 dark:text-red-400 dark:border-red-900/40',
  disconnected: 'bg-red-50 text-red-700 border-red-200 font-bold dark:bg-red-950/25 dark:text-red-400 dark:border-red-900/40',
};

// ─── QR Modal: isolated component so polling only runs when modal is open ─────
function QRModal({
  deviceId,
  deviceName,
  isReloading,
  onClose,
  onRefresh,
}: {
  deviceId: number;
  deviceName: string;
  isReloading?: boolean;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const { refetch: refetchDevices } = useGetDevicesQuery();
  const { lang } = useTranslation();

  // Poll /devices/:id/qr-status every 2 seconds while modal is open.
  const { data, isFetching } = useGetQrStatusQuery(deviceId, {
    pollingInterval: 2000,
  });

  const qrStatus = data?.data;
  const isScanned = qrStatus?.status === 'scanned';

  // Use a ref so the effect only fires once when isScanned first becomes true.
  const scannedHandled = useRef(false);
  useEffect(() => {
    if (!isScanned || scannedHandled.current) return;
    scannedHandled.current = true;
    refetchDevices();
    const timer = setTimeout(() => onClose(), 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScanned]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-ink/35 px-4">
      <section className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {lang === 'id' ? 'Tautkan Perangkat' : 'Link Device'}
            </h2>
            <p className="mt-1 text-sm text-ink/60">{deviceName}</p>
          </div>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-md text-ink/40 hover:bg-surface hover:text-ink transition-colors"
            onClick={onClose}
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 flex min-h-64 sm:min-h-72 flex-col items-center justify-center rounded-lg border border-line bg-surface p-4 sm:p-5">
          {qrStatus?.status === 'pending' && qrStatus.qr_code ? (
            <>
              <QRCodeSVG value={qrStatus.qr_code} size={180} className="sm:size-60" />
              <p className="mt-3 text-xs sm:text-sm text-ink/50 text-center">
                {lang === 'id'
                  ? 'Scan dengan WhatsApp → Perangkat Tertaut → Tautkan Perangkat'
                  : 'Scan with WhatsApp → Linked Devices → Link a Device'}
              </p>
            </>
          ) : isScanned ? (
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-700 text-2xl">
                ✓
              </div>
              <p className="font-medium text-ink">
                {lang === 'id' ? 'Berhasil tersambung!' : 'Connected successfully!'}
              </p>
              <p className="mt-1 text-sm text-ink/60">
                {lang === 'id' ? 'Perangkat sudah terhubung ke WhatsApp.' : 'Device is now linked to WhatsApp.'}
              </p>
              <p className="mt-2 text-xs text-ink/40">
                {lang === 'id' ? 'Modal akan tertutup otomatis...' : 'Closing modal automatically...'}
              </p>
            </div>
          ) : qrStatus?.status === 'expired' ? (
            <div className="text-center text-sm text-ink/60">
              <p>{lang === 'id' ? 'QR kode sudah kedaluwarsa.' : 'QR code has expired.'}</p>
              <p className="mt-1">{lang === 'id' ? 'Klik tombol di bawah untuk generate ulang.' : 'Click the button below to reload.'}</p>
            </div>
          ) : (
            <div className="text-center text-sm text-ink/60">
              {isFetching ? (lang === 'id' ? 'Memuat QR code...' : 'Loading QR code...') : (lang === 'id' ? 'Menunggu QR dari backend...' : 'Waiting for QR from backend...')}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isReloading || isFetching}
          className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
        >
          {isReloading || isFetching ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>{lang === 'id' ? 'Memuat QR Code...' : 'Loading QR Code...'}</span>
            </>
          ) : (
            <>
              <RefreshCw size={16} />
              <span>{lang === 'id' ? 'Generate Ulang QR' : 'Reload QR Code'}</span>
            </>
          )}
        </button>
      </section>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DevicesPage() {
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.role === 'admin';
  const { data, isLoading } = useGetDevicesQuery();
  const [createDevice, { isLoading: creating }] = useCreateDeviceMutation();
  const [reloadQr, { isLoading: reloadingQr }] = useReloadQrMutation();
  const [logoutDevice, { isLoading: loggingOut }] = useLogoutDeviceMutation();
  const [loadingDeviceId, setLoadingDeviceId] = useState<number | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { lang, t: trans } = useTranslation();

  const devices = data?.data ?? [];
  const selectedDevice = useMemo(
    () => devices.find((d) => d.ID === selectedDeviceId),
    [devices, selectedDeviceId]
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (!name) return;
    try {
      const result = await createDevice({ name }).unwrap();
      setSelectedDeviceId(result.data.ID);
      form.reset();
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal mendaftarkan perangkat. Periksa koneksi atau gunakan nama lain.' : 'Failed to register device. Please try again.', lang));
    }
  }

  async function handleOpenQr(deviceId: number) {
    setSelectedDeviceId(deviceId);
    setLoadingDeviceId(deviceId);
    setFormError(null);
    try {
      await reloadQr(deviceId).unwrap();
    } catch (err: any) {
      const status = err?.status;
      if (status !== 409) {
        setFormError(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal memuat kode QR perangkat. Coba beberapa saat lagi.' : 'Failed to load QR code.', lang));
      }
    } finally {
      setLoadingDeviceId(null);
    }
  }

  async function handleLogout(deviceId: number) {
    const confirmMsg = lang === 'id'
      ? 'Apakah Anda yakin ingin memutuskan (logout) perangkat ini dari WhatsApp?'
      : 'Are you sure you want to log out this device from WhatsApp?';
    if (!window.confirm(confirmMsg)) return;

    setLoadingDeviceId(deviceId);
    setFormError(null);
    try {
      await logoutDevice(deviceId).unwrap();
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err, lang === 'id' ? 'Gagal logout perangkat.' : 'Failed to log out device.', lang));
    } finally {
      setLoadingDeviceId(null);
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={isAdmin ? 'Admin' : 'Customer Service'}
            title={trans('devTitle')}
            description={trans('devDesc')}
          />

          {isAdmin && (
            <section className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
              {formError && (
                <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {formError}
                </div>
              )}
              <form className="grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={handleCreate}>
                <label className="flex flex-col gap-2 text-sm font-medium text-ink">
                  {trans('devFormName')}
                  <input
                    name="name"
                    required
                    maxLength={30}
                    className="h-10 rounded-md border border-line px-3 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                    placeholder="CS 1 / Marketing 1"
                  />
                </label>
                <button
                  type="submit"
                  disabled={creating}
                  className="mt-auto flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{lang === 'id' ? 'Membuat...' : 'Creating...'}</span>
                    </>
                  ) : (
                    <>
                      <Plus size={16} />
                      <span>{trans('devAddBtn')}</span>
                    </>
                  )}
                </button>
              </form>
            </section>
          )}

          <section className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
            <div className="border-b border-line px-5 py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
              <h2 className="text-base font-bold text-ink">{trans('devListHeader')}</h2>
            </div>
            <div className="divide-y divide-line/60">
              {isLoading && (
                <div className="divide-y divide-line">
                  <DeviceListItemSkeleton />
                  <DeviceListItemSkeleton />
                  <DeviceListItemSkeleton />
                </div>
              )}
              {!isLoading && devices.length === 0 && (
                <div className="px-5 py-6 text-sm text-ink/60">{lang === 'id' ? 'Belum ada device.' : 'No devices registered.'}</div>
              )}
              {devices.map((device, index) => (
                <div
                  key={device.ID ?? index}
                  className="flex flex-col gap-3 px-4 py-4 sm:grid sm:gap-4 sm:px-5 sm:py-4 lg:grid lg:grid-cols-[1fr_auto] lg:items-center"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent/80 to-accent text-white shadow-md shadow-accent/15 transition-all duration-300 group-hover:scale-105">
                      <Smartphone size={22} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-ink">{device.name}</p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs ${
                            statusClass[device.status] ?? 'border-line bg-surface text-ink/65'
                          }`}
                        >
                          {device.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-ink/60">
                        {device.phone ?? device.jid ?? (lang === 'id' ? 'Belum tersambung' : 'Not connected')}
                      </p>
                    </div>
                  </div>

                  {isAdmin ? (
                    <div className="flex flex-wrap gap-2 sm:gap-2.5">
                      <button
                        type="button"
                        disabled={loadingDeviceId === device.ID}
                        onClick={() => handleOpenQr(device.ID)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-4 text-xs font-bold text-ink/70 hover:bg-slate-50 disabled:opacity-50 transition-colors shadow-sm"
                      >
                        {loadingDeviceId === device.ID && reloadingQr ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <QrCode size={14} />
                        )}
                        <span>QR</span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingDeviceId === device.ID}
                        onClick={() => handleOpenQr(device.ID)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-4 text-xs font-bold text-ink/70 hover:bg-slate-50 disabled:opacity-50 transition-colors shadow-sm"
                      >
                        {loadingDeviceId === device.ID && reloadingQr ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <RefreshCw size={14} />
                        )}
                        <span>{lang === 'id' ? 'Reload' : 'Reload'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingDeviceId === device.ID}
                        onClick={() => handleLogout(device.ID)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 text-xs font-bold text-red-700 hover:bg-red-50 hover:text-red-800 disabled:opacity-50 transition-colors shadow-sm"
                      >
                        {loadingDeviceId === device.ID && loggingOut ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <LogOut size={14} />
                        )}
                        <span>Logout</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-ink/40">{lang === 'id' ? 'Hanya baca' : 'Read only'}</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* QR Modal — polling only runs while this is mounted */}
        {selectedDeviceId !== null && (
          <QRModal
            deviceId={selectedDeviceId}
            deviceName={selectedDevice?.name ?? `Device #${selectedDeviceId}`}
            isReloading={reloadingQr}
            onClose={() => setSelectedDeviceId(null)}
            onRefresh={() => handleOpenQr(selectedDeviceId)}
          />
        )}
      </RoleGate>
    </DashboardShell>
  );
}
