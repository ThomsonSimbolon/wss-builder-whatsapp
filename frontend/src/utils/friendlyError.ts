export type Lang = 'id' | 'en';

export interface FriendlyErrorInfo {
  title: string;
  message: string;
  hint?: string;
}

interface RawApiError {
  status?: number | string;
  data?: {
    success?: boolean;
    error?: {
      code?: string;
      message?: string;
      details?: unknown;
    };
    message?: string;
  };
  error?: string;
  message?: string;
}

/**
 * Extracts and translates any backend or network error into a human-friendly,
 * empathetic Indonesian message suitable for non-technical users.
 */
export function getFriendlyErrorMessage(
  error: unknown,
  fallback = 'Terjadi kendala saat memproses permintaan. Silakan coba beberapa saat lagi.',
  lang: Lang = 'id'
): string {
  const info = getFriendlyErrorInfo(error, fallback, lang);
  return info.message;
}

/**
 * Returns structured error info (title, message, and optional hint)
 * tailored for user-friendly UI display in modals, banners, or toast alerts.
 */
export function getFriendlyErrorInfo(
  error: unknown,
  fallback = 'Terjadi kendala saat memproses permintaan. Silakan coba beberapa saat lagi.',
  lang: Lang = 'id'
): FriendlyErrorInfo {
  if (!error) {
    return {
      title: lang === 'id' ? 'Terjadi Kesalahan' : 'An error occurred',
      message: fallback,
    };
  }

  const raw = error as RawApiError;
  const status = typeof raw.status === 'number' ? raw.status : 0;
  const rawStatusStr = typeof raw.status === 'string' ? raw.status.toUpperCase() : '';
  const code = (raw.data?.error?.code ?? '').toUpperCase();
  const rawMessage = (
    raw.data?.error?.message ??
    raw.data?.message ??
    raw.error ??
    raw.message ??
    ''
  ).toLowerCase();

  // 1. Network / Connection errors (server down, offline, fetch failure)
  if (
    rawStatusStr === 'FETCH_ERROR' ||
    rawStatusStr === 'TIMEOUT_ERROR' ||
    rawMessage.includes('failed to fetch') ||
    rawMessage.includes('network error') ||
    rawMessage.includes('econnrefused') ||
    rawMessage.includes('connection refused')
  ) {
    return {
      title: lang === 'id' ? 'Tidak Dapat Terhubung ke Server' : 'Connection Failed',
      message:
        lang === 'id'
          ? 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda atau coba beberapa saat lagi.'
          : 'Unable to connect to the server. Please check your internet connection or try again later.',
      hint: lang === 'id' ? 'Pastikan jaringan stabil dan server aktif.' : 'Ensure your network is stable.',
    };
  }

  // 2. Authentication & Authorization
  if (status === 401 || code === 'UNAUTHORIZED' || rawMessage.includes('token')) {
    return {
      title: lang === 'id' ? 'Sesi Telah Berakhir' : 'Session Expired',
      message:
        lang === 'id'
          ? 'Sesi masuk Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.'
          : 'Your session has expired. Please sign in again to continue.',
    };
  }

  if (status === 403 || code === 'FORBIDDEN' || rawMessage.includes('insufficient role')) {
    return {
      title: lang === 'id' ? 'Akses Dibatasi' : 'Access Restricted',
      message:
        lang === 'id'
          ? 'Anda tidak memiliki izin untuk melakukan tindakan ini. Hubungi administrator bila memerlukan akses.'
          : 'You do not have permission to perform this action. Contact an admin if you need access.',
    };
  }

  // 3. WhatsApp Device & Socket status
  if (
    rawMessage.includes('not connected') ||
    rawMessage.includes('device disconnected') ||
    rawMessage.includes('device is not connected') ||
    code === 'DEVICE_NOT_CONNECTED'
  ) {
    return {
      title: lang === 'id' ? 'WhatsApp Belum Tersambung' : 'WhatsApp Disconnected',
      message:
        lang === 'id'
          ? 'Perangkat WhatsApp pada sistem sedang terputus. Silakan buka menu Perangkat dan hubungkan kembali.'
          : 'The WhatsApp device is currently disconnected. Please open the Devices menu and reconnect.',
      hint: lang === 'id' ? 'Buka menu Perangkat lalu scan ulang kode QR.' : 'Scan QR in Devices page.',
    };
  }

  // 4. Anti-Ban protection, cooldowns, & limits
  if (rawMessage.includes('cooldown') || rawMessage.includes('jeda aman')) {
    return {
      title: lang === 'id' ? 'Jeda Perlindungan Anti-Ban Aktif' : 'Cooldown Active',
      message:
        lang === 'id'
          ? 'Sistem sedang memberikan jeda aman agar nomor WhatsApp tidak terblokir. Silakan coba kembali dalam beberapa menit.'
          : 'A safety cooldown is active to protect your WhatsApp number from bans. Please try again in a few minutes.',
    };
  }

  if (rawMessage.includes('daily limit') || rawMessage.includes('batas harian')) {
    return {
      title: lang === 'id' ? 'Batas Harian Tercapai' : 'Daily Limit Reached',
      message:
        lang === 'id'
          ? 'Batas harian pengiriman pesan untuk nomor ini sudah tercapai demi keamanan. Pengiriman akan dapat dilanjutkan besok.'
          : 'Daily message limit reached to protect your number. You can continue sending tomorrow.',
    };
  }

  if (rawMessage.includes('ban signal') || rawMessage.includes('banned')) {
    return {
      title: lang === 'id' ? 'Pengiriman Dihentikan Demi Keamanan' : 'Paused for Safety',
      message:
        lang === 'id'
          ? 'Pengiriman otomatis dijeda karena terdeteksi pembatasan dari WhatsApp. Periksa status nomor di aplikasi ponsel.'
          : 'Sending paused due to WhatsApp restrictions. Check your number on your mobile app.',
    };
  }

  // 5. Duplicate Data (SQL 1062, email taken, phone taken)
  if (
    rawMessage.includes('duplicate entry') ||
    rawMessage.includes('1062') ||
    rawMessage.includes('already in use') ||
    code === 'EMAIL_TAKEN' ||
    code === 'PHONE_TAKEN'
  ) {
    return {
      title: lang === 'id' ? 'Data Sudah Terdaftar' : 'Duplicate Data',
      message:
        lang === 'id'
          ? 'Nomor telepon atau email ini sudah terdaftar di sistem. Silakan periksa kembali atau gunakan data lain.'
          : 'This phone number or email is already registered in the system.',
    };
  }

  // 6. Invalid JID / WhatsApp recipient format
  if (
    rawMessage.includes('invalid jid') ||
    rawMessage.includes('parse recipient jid') ||
    rawMessage.includes('unsendable') ||
    rawMessage.includes('format nomor')
  ) {
    return {
      title: lang === 'id' ? 'Format Nomor Tidak Sesuai' : 'Invalid Number Format',
      message:
        lang === 'id'
          ? 'Format nomor WhatsApp tidak valid. Pastikan nomor diawali kode negara yang benar (contoh: 0812... atau 62812...).'
          : 'The WhatsApp number format is invalid. Ensure it includes the proper country code.',
    };
  }

  // 7. Webhook & API Key specific errors
  if (rawMessage.includes('test dispatch failed') || rawMessage.includes('webhook')) {
    return {
      title: lang === 'id' ? 'Uji Koneksi Webhook Gagal' : 'Webhook Test Failed',
      message:
        lang === 'id'
          ? 'Gagal menghubungi server webhook. Pastikan URL diawali https:// dan server tujuan Anda sedang aktif.'
          : 'Failed to reach the webhook server. Check the URL and ensure the target server is running.',
    };
  }

  // 8. Resource Not Found
  if (status === 404 || code === 'NOT_FOUND' || rawMessage.includes('not found')) {
    return {
      title: lang === 'id' ? 'Data Tidak Ditemukan' : 'Not Found',
      message:
        lang === 'id'
          ? 'Data yang Anda cari tidak ditemukan atau telah dihapus.'
          : 'The requested item was not found or has already been deleted.',
    };
  }

  // 9. Generic Internal Server Error (500)
  if (status >= 500 || code === 'INTERNAL_ERROR' || rawMessage.includes('unexpected error')) {
    return {
      title: lang === 'id' ? 'Layanan Sedang Sibuk' : 'Server Busy',
      message:
        lang === 'id'
          ? 'Layanan sedang sibuk memproses antrean. Mohon tunggu 1-2 menit lalu coba kembali.'
          : 'The server is temporarily busy. Please wait a moment and try again.',
    };
  }

  // 10. Default clean fallback (avoid leaking Go stack traces or raw database strings)
  const isRawCodeDump =
    rawMessage.includes('internal error') ||
    rawMessage.includes('errordomain') ||
    rawMessage.includes('.go:') ||
    rawMessage.includes('sql') ||
    rawMessage.includes('gorm');

  return {
    title: lang === 'id' ? 'Perhatian' : 'Notice',
    message: isRawCodeDump ? fallback : (raw.data?.error?.message ?? raw.data?.message ?? fallback),
  };
}
