import { baseApi } from './baseApi';
import type { AppUser } from '../slices/authSlice';

type RawAuthResponse = {
  success: boolean;
  data: {
    access_token: string;
    refresh_token: string;
    expires_at: string;
    user: AppUser;
  };
};

type AuthResponse = {
  success: true;
  data: {
    accessToken: string;
    refreshToken: string;
    user: AppUser;
  };
};

export type LoginStepResponse = {
  success: boolean;
  message?: string;
  data: {
    mfa_required?: boolean;
    email?: string;
    expires_in?: number;
    access_token?: string;
    refresh_token?: string;
    expires_at?: string;
    user?: AppUser;
  };
};

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<LoginStepResponse, { email: string; password: string }>({
      query: (body) => ({ url: '/api/auth/login', method: 'POST', body }),
    }),
    register: builder.mutation<AuthResponse, { tenantName: string; fullName: string; email: string; password: string }>({
      query: (body) => ({ url: '/api/auth/register', method: 'POST', body }),
      transformResponse: (response: RawAuthResponse) => ({
        success: true as const,
        data: {
          accessToken: response.data.access_token,
          refreshToken: response.data.refresh_token,
          user: response.data.user,
        },
      }),
    }),
    refresh: builder.mutation<AuthResponse, void>({
      query: () => {
        // Read the stored refresh token from localStorage
        const token =
          typeof window !== 'undefined' ? localStorage.getItem('wss_refresh_token') : null;
        return { url: '/api/auth/refresh', method: 'POST', body: { refresh_token: token } };
      },
      transformResponse: (response: RawAuthResponse) => ({
        success: true as const,
        data: {
          accessToken: response.data.access_token,
          refreshToken: response.data.refresh_token,
          user: response.data.user,
        },
      }),
    }),
    me: builder.query<{ success: true; data: AppUser }, void>({
      query: () => '/api/auth/me',
    }),
    sendOtp: builder.mutation<{ success: boolean; message: string; data?: { email: string; expires_in: number } }, { email: string }>({
      query: (body) => ({ url: '/api/auth/otp/send', method: 'POST', body }),
    }),
    verifyOtp: builder.mutation<AuthResponse, { email: string; code: string }>({
      query: (body) => ({ url: '/api/auth/otp/verify', method: 'POST', body }),
      transformResponse: (response: RawAuthResponse) => ({
        success: true as const,
        data: {
          accessToken: response.data.access_token,
          refreshToken: response.data.refresh_token,
          user: response.data.user,
        },
      }),
    }),
    logout: builder.mutation<{ success: true; data: { loggedOut: boolean } }, void>({
      query: () => {
        const token =
          typeof window !== 'undefined' ? localStorage.getItem('wss_refresh_token') : null;
        return { url: '/api/auth/logout', method: 'POST', body: { refresh_token: token } };
      },
      transformResponse: (response: { success: boolean }) => ({
        success: true as const,
        data: {
          loggedOut: response.success,
        },
      }),
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useRefreshMutation,
  useMeQuery,
  useLogoutMutation,
  useSendOtpMutation,
  useVerifyOtpMutation,
} = authApi;

