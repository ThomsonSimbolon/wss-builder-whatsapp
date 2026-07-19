import { baseApi } from './baseApi';

// Anti-ban types
export type DeviceAntiBanStatus = {
  device_id: number;
  device_name: string;
  status: string;
  daily_sent: number;
  daily_limit: number;
  available: number;
  usage_percent: number;
  warmup_level: number;
  days_connected: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
};

export type AntiBanOverview = {
  devices: DeviceAntiBanStatus[];
  total_devices: number;
  safe_devices: number;
  warning_devices: number;
  critical_devices: number;
};

type ApiResponse<T> = { success: true; data: T };

export const antibanApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Get anti-ban overview for all devices
    getAntiBanOverview: builder.query<ApiResponse<AntiBanOverview>, void>({
      query: () => '/api/antiban/overview',
      providesTags: ['AntiBan'],
    }),

    // Get anti-ban status for a specific device
    getDeviceAntiBanStatus: builder.query<ApiResponse<DeviceAntiBanStatus>, number>({
      query: (deviceId) => `/api/antiban/devices/${deviceId}`,
      providesTags: (result, error, deviceId) => [
        { type: 'AntiBan', id: deviceId },
        'AntiBan',
      ],
    }),
  }),
});

export const { useGetAntiBanOverviewQuery, useGetDeviceAntiBanStatusQuery } = antibanApi;
