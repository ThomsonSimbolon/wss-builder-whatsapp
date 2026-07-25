export type Lang = 'id' | 'en';

export interface AiErrorInfo {
  /** Short headline shown in bold, e.g. "Kuota AI bulan ini sudah habis". */
  title: string;
  /** One sentence explaining what happened, in plain language. */
  message: string;
  /** What the user can actually do next. Omitted when there is nothing to do. */
  hint?: string;
  /** Reference shown to the user so an admin can find it in the server log. */
  reference?: string;
}

interface ErrorCopy {
  id: AiErrorInfo;
  en: AiErrorInfo;
}

/**
 * Copy for every error code the AI endpoints can return. Keyed by the stable
 * `error.code` from the backend so wording changes never break the mapping.
 */
const ERROR_COPY: Record<string, ErrorCopy> = {
  QUOTA_EXCEEDED: {
    id: {
      title: 'Kuota AI bulan ini sudah habis',
      message: 'Anda sudah memakai seluruh kuota pembuatan template untuk bulan ini.',
      hint: 'Kuota otomatis pulih di awal bulan depan. Kalau butuh lebih cepat, minta Admin menambah kuota Anda.',
    },
    en: {
      title: 'Monthly AI quota used up',
      message: 'You have used all of your template generation quota for this month.',
      hint: 'Quota resets at the start of next month. Ask an Admin to raise your limit if you need more now.',
    },
  },
  RATE_LIMITED: {
    id: {
      title: 'Terlalu banyak permintaan',
      message: 'Anda membuat template terlalu cepat berturut-turut.',
      hint: 'Tunggu sekitar satu menit, lalu coba lagi.',
    },
    en: {
      title: 'Too many requests',
      message: 'You are generating templates too quickly.',
      hint: 'Please wait about a minute and try again.',
    },
  },
  AI_QUOTA_DISABLED: {
    id: {
      title: 'Akses AI Anda sedang dimatikan',
      message: 'Admin menonaktifkan fitur AI untuk akun Anda.',
      hint: 'Hubungi Admin bila Anda memerlukan akses ini.',
    },
    en: {
      title: 'AI access is disabled',
      message: 'An Admin has turned off AI features for your account.',
      hint: 'Contact an Admin if you need this access.',
    },
  },
  FEATURE_DISABLED: {
    id: {
      title: 'Fitur sedang dinonaktifkan',
      message: 'AI Template Generator sementara dimatikan di sistem.',
      hint: 'Coba lagi nanti atau tanyakan ke Admin.',
    },
    en: {
      title: 'Feature is turned off',
      message: 'The AI Template Generator is temporarily disabled system-wide.',
      hint: 'Try again later or ask an Admin.',
    },
  },
  AI_SERVICE_UNAUTHORIZED: {
    id: {
      title: 'Layanan AI menolak kredensial',
      message: 'API key layanan AI tidak diterima, jadi permintaan tidak bisa diproses.',
      hint: 'Ini masalah konfigurasi server, bukan kesalahan Anda. Mohon laporkan ke Admin untuk memeriksa GEMINI_API_KEY.',
    },
    en: {
      title: 'AI service rejected the credentials',
      message: 'The AI service API key was not accepted, so the request could not be processed.',
      hint: 'This is a server configuration issue, not your fault. Please ask an Admin to check GEMINI_API_KEY.',
    },
  },
  AI_SERVICE_ENDPOINT_NOT_FOUND: {
    id: {
      title: 'Alamat layanan AI tidak ditemukan',
      message: 'Server menghubungi layanan AI di alamat yang tidak tersedia.',
      hint: 'Ini masalah konfigurasi server. Mohon laporkan ke Admin untuk memeriksa GEMINI_BASE_URL dan GEMINI_MODEL.',
    },
    en: {
      title: 'AI service address not found',
      message: 'The server called the AI service at an address that does not exist.',
      hint: 'This is a server configuration issue. Ask an Admin to check GEMINI_BASE_URL and GEMINI_MODEL.',
    },
  },
  AI_SERVICE_MODEL_NOT_FOUND: {
    id: {
      title: 'Model AI tidak tersedia',
      message: 'Penyedia layanan AI tidak mengenali model yang dikonfigurasi di server.',
      hint: 'Ini masalah konfigurasi server. Mohon laporkan ke Admin untuk memeriksa GEMINI_MODEL.',
    },
    en: {
      title: 'AI model unavailable',
      message: 'The AI provider does not recognise the model configured on the server.',
      hint: 'This is a server configuration issue. Ask an Admin to check GEMINI_MODEL.',
    },
  },
  AI_SERVICE_UNAVAILABLE: {
    id: {
      title: 'Layanan AI tidak dapat dihubungi',
      message: 'Server gagal terhubung ke layanan AI.',
      hint: 'Biasanya bersifat sementara. Coba lagi beberapa saat; bila terus terjadi, laporkan ke Admin.',
    },
    en: {
      title: 'AI service unreachable',
      message: 'The server could not connect to the AI service.',
      hint: 'This is usually temporary. Try again shortly; report it to an Admin if it persists.',
    },
  },
  AI_SERVICE_TIMEOUT: {
    id: {
      title: 'Layanan AI terlalu lama merespons',
      message: 'Permintaan dibatalkan karena layanan AI tidak menjawab tepat waktu.',
      hint: 'Coba lagi. Tujuan template yang lebih singkat biasanya lebih cepat diproses.',
    },
    en: {
      title: 'AI service timed out',
      message: 'The request was cancelled because the AI service did not answer in time.',
      hint: 'Please try again. A shorter purpose usually processes faster.',
    },
  },
  AI_SERVICE_QUOTA_EXCEEDED: {
    id: {
      title: 'Kuota layanan AI habis',
      message: 'Kuota pada penyedia layanan AI sudah terpakai habis.',
      hint: 'Kuota Anda tidak terpotong. Mohon laporkan ke Admin.',
    },
    en: {
      title: 'AI provider quota exhausted',
      message: 'The AI provider account has run out of quota.',
      hint: 'Your own quota was not charged. Please report this to an Admin.',
    },
  },
  AI_SERVICE_RATE_LIMITED: {
    id: {
      title: 'Layanan AI sedang sibuk',
      message: 'Penyedia layanan AI membatasi permintaan karena trafik tinggi.',
      hint: 'Kuota Anda tidak terpotong. Tunggu sebentar lalu coba lagi.',
    },
    en: {
      title: 'AI service is busy',
      message: 'The AI provider is throttling requests due to high traffic.',
      hint: 'Your quota was not charged. Wait a moment and try again.',
    },
  },
  AI_SERVICE_ERROR: {
    id: {
      title: 'Layanan AI mengembalikan error',
      message: 'Permintaan sampai ke layanan AI, tetapi jawabannya gagal diproses.',
      hint: 'Kuota Anda tidak terpotong. Coba lagi; bila terus gagal, laporkan ke Admin.',
    },
    en: {
      title: 'AI service returned an error',
      message: 'The request reached the AI service, but its answer could not be processed.',
      hint: 'Your quota was not charged. Try again; report it to an Admin if it keeps failing.',
    },
  },
  INVALID_PURPOSE: {
    id: {
      title: 'Tujuan template belum sesuai',
      message: 'Tujuan template harus terdiri dari 5 sampai 500 karakter.',
      hint: 'Contoh: "Ucapan terima kasih setelah pelanggan menyelesaikan pembayaran".',
    },
    en: {
      title: 'Purpose is not valid',
      message: 'The purpose must be between 5 and 500 characters.',
      hint: 'Example: "Thank you message after a customer completes payment".',
    },
  },
  TOO_MANY_VARIABLES: {
    id: {
      title: 'Variabel terlalu banyak',
      message: 'Maksimal 10 variabel dapat dipilih dalam satu template.',
      hint: 'Kurangi pilihan variabel, lalu coba lagi.',
    },
    en: {
      title: 'Too many variables',
      message: 'A template can use at most 10 variables.',
      hint: 'Deselect a few variables and try again.',
    },
  },
  INVALID_VARIABLE_FORMAT: {
    id: {
      title: 'Format variabel tidak valid',
      message: 'Nama variabel harus HURUF_BESAR_DENGAN_GARIS_BAWAH.',
      hint: 'Gunakan variabel dari daftar yang tersedia agar formatnya pasti benar.',
    },
    en: {
      title: 'Invalid variable format',
      message: 'Variable names must be in UPPERCASE_SNAKE_CASE.',
      hint: 'Pick variables from the provided list to guarantee a valid format.',
    },
  },
  CONTENT_TOO_LONG: {
    id: {
      title: 'Hasil template terlalu panjang',
      message: 'AI menghasilkan teks di atas batas 4096 karakter untuk pesan WhatsApp.',
      hint: 'Kuota Anda tidak terpotong. Pilih panjang "Singkat" atau "Sedang", lalu coba lagi.',
    },
    en: {
      title: 'Generated template is too long',
      message: 'The AI produced text beyond the 4096 character WhatsApp limit.',
      hint: 'Your quota was not charged. Choose "Short" or "Medium" length and try again.',
    },
  },
  INVALID_CONTENT: {
    id: {
      title: 'Hasil AI tidak dapat dibaca',
      message: 'Jawaban dari AI tidak berbentuk template yang valid.',
      hint: 'Kuota Anda tidak terpotong. Coba perjelas tujuan template, lalu ulangi.',
    },
    en: {
      title: 'AI output could not be read',
      message: 'The AI answer was not a valid template.',
      hint: 'Your quota was not charged. Try describing the purpose more clearly.',
    },
  },
  UNAUTHORIZED: {
    id: {
      title: 'Sesi Anda sudah berakhir',
      message: 'Sistem tidak lagi mengenali sesi login Anda.',
      hint: 'Silakan masuk kembali, lalu ulangi pembuatan template.',
    },
    en: {
      title: 'Your session has expired',
      message: 'The system no longer recognises your login session.',
      hint: 'Please sign in again and retry.',
    },
  },
  BAD_REQUEST: {
    id: {
      title: 'Data yang dikirim belum lengkap',
      message: 'Ada isian yang belum benar sehingga permintaan ditolak.',
      hint: 'Periksa kembali tujuan template dan pilihan Anda.',
    },
    en: {
      title: 'The submitted data is incomplete',
      message: 'Some input was not valid, so the request was rejected.',
      hint: 'Please review the purpose and your selections.',
    },
  },
};

const CATEGORY_FALLBACK: Record<string, string> = {
  INVALID_CATEGORY: 'Kategori',
  INVALID_TONE: 'Nuansa pesan',
  INVALID_LENGTH: 'Panjang pesan',
};

const GENERIC: ErrorCopy = {
  id: {
    title: 'Gagal membuat template',
    message: 'Terjadi kendala tak terduga di server saat memproses permintaan Anda.',
    hint: 'Kuota Anda tidak terpotong. Coba lagi; bila tetap gagal, laporkan kode referensi di bawah ke Admin.',
  },
  en: {
    title: 'Failed to generate template',
    message: 'An unexpected server problem occurred while processing your request.',
    hint: 'Your quota was not charged. Try again; if it keeps failing, give the reference below to an Admin.',
  },
};

const NETWORK: ErrorCopy = {
  id: {
    title: 'Tidak dapat menghubungi server',
    message: 'Permintaan tidak sampai ke server aplikasi.',
    hint: 'Periksa koneksi internet Anda dan pastikan server aplikasi sedang berjalan.',
  },
  en: {
    title: 'Cannot reach the server',
    message: 'The request never arrived at the application server.',
    hint: 'Check your internet connection and make sure the application server is running.',
  },
};

interface ApiErrorShape {
  status?: number | string;
  data?: {
    error?: {
      code?: string;
      message?: string;
      details?: Record<string, unknown> | null;
    };
  };
}

/** Formats a "reset at" timestamp from quota details into a readable date. */
function formatResetAt(details: Record<string, unknown> | null | undefined, lang: Lang): string | undefined {
  const resetAt = details?.reset_at;
  if (typeof resetAt !== 'string') return undefined;
  const date = new Date(resetAt);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Translates any failure from the AI endpoints into copy a non-technical user
 * can act on. Falls back to a generic message plus a reference code that the
 * Admin can match against the server log.
 */
export const resolveAiError = (err: unknown, lang: Lang): AiErrorInfo => {
  const apiError = err as ApiErrorShape | undefined;

  // RTK Query reports transport failures without an HTTP status payload
  if (apiError?.status === 'FETCH_ERROR' || apiError?.status === 'TIMEOUT_ERROR') {
    return NETWORK[lang];
  }

  const code = apiError?.data?.error?.code;
  const details = apiError?.data?.error?.details as Record<string, unknown> | undefined;

  if (code && ERROR_COPY[code]) {
    const copy = { ...ERROR_COPY[code][lang] };

    if (code === 'QUOTA_EXCEEDED') {
      const resetDate = formatResetAt(details, lang);
      const limit = details?.quota_limit;
      if (typeof limit === 'number') {
        copy.message =
          lang === 'id'
            ? `Anda sudah memakai seluruh ${limit} kuota pembuatan template untuk bulan ini.`
            : `You have used all ${limit} template generations for this month.`;
      }
      if (resetDate) {
        copy.hint =
          lang === 'id'
            ? `Kuota pulih otomatis pada ${resetDate}. Kalau butuh lebih cepat, minta Admin menambah kuota Anda.`
            : `Quota resets on ${resetDate}. Ask an Admin to raise your limit if you need more now.`;
      }
    }

    if (code === 'RATE_LIMITED') {
      const resetsIn = details?.resets_in;
      if (typeof resetsIn === 'number' && resetsIn > 0) {
        copy.hint =
          lang === 'id'
            ? `Coba lagi dalam ${resetsIn} detik.`
            : `Please try again in ${resetsIn} seconds.`;
      }
    }

    return copy;
  }

  // Category/tone/length rejections share one wording shape
  if (code && CATEGORY_FALLBACK[code]) {
    const field = CATEGORY_FALLBACK[code];
    return lang === 'id'
      ? {
          title: `${field} tidak valid`,
          message: `Pilihan ${field.toLowerCase()} tidak dikenali oleh sistem.`,
          hint: 'Pilih salah satu opsi yang tersedia di formulir.',
        }
      : {
          title: 'Invalid selection',
          message: 'One of your selections is not recognised by the system.',
          hint: 'Choose one of the options offered in the form.',
        };
  }

  const generic = { ...GENERIC[lang] };
  const requestId = details?.request_id;
  if (typeof requestId === 'string') {
    generic.reference = requestId;
  } else {
    delete generic.hint;
    const rawMessage = apiError?.data?.error?.message;
    if (typeof rawMessage === 'string' && rawMessage) {
      generic.message = rawMessage;
    }
  }

  return generic;
};
