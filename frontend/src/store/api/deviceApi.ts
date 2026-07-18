import { baseApi } from './baseApi';

export type Device = {
  ID: number;           // GORM serialises the primary key as uppercase "ID"
  name: string;
  phone: string | null; // matches json:"phone" tag in Go model
  jid: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type ApiResponse<T> = { success: true; data: T };

export const deviceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDevices: builder.query<ApiResponse<Device[]>, void>({
      query: () => '/api/devices',
      providesTags: ['Device'],
    }),
    createDevice: builder.mutation<ApiResponse<Device>, { name: string }>({
      query: (body) => ({ url: '/api/devices', method: 'POST', body }),
      invalidatesTags: ['Device'],
    }),
    getQrStatus: builder.query<ApiResponse<{ status: string; qr_code?: string }>, number>({
      query: (id) => `/api/devices/${id}/qr-status`,
    }),
    reloadQr: builder.mutation<ApiResponse<{ status: string }>, number>({
      query: (id) => ({ url: `/api/devices/${id}/qr`, method: 'POST' }),
    }),
    logoutDevice: builder.mutation<ApiResponse<{ deviceId: number; status: string }>, number>({
      query: (id) => ({ url: `/api/devices/${id}/logout`, method: 'POST' }),
      invalidatesTags: ['Device'],
    }),
  }),
});

export const { useGetDevicesQuery, useGetQrStatusQuery, useCreateDeviceMutation, useReloadQrMutation, useLogoutDeviceMutation } = deviceApi;
