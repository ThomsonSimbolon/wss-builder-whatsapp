import { baseApi } from './baseApi';

// ─── Type Definitions ──────────────────────────────────────────────────────────

// Device Analytics
export type DeviceAnalytics = {
  totalDevices: number;
  connectedCount: number;
  disconnectedCount: number;
  uptimePercentage: number;
  disconnectEvents: number;
};

// CS Agent Stats
export type CSAgentStats = {
  agentId: number;
  agentName: string;
  totalConversations: number;
  resolvedCount: number;
  openCount: number;
  avgResponseTimeSeconds: number;
  resolutionRate: number;
};

// Daily Trend
export type DailyTrend = {
  date: string;
  avgSeconds: number;
  count: number;
};

// Response Time Analytics
export type ResponseTimeAnalytics = {
  avgSeconds: number;
  medianSeconds: number;
  p90Seconds: number;
  p95Seconds: number;
  totalMessages: number;
  dailyTrend: DailyTrend[];
};

// Campaign Analytics
export type CampaignAnalytics = {
  totalCampaigns: number;
  activeCampaigns: number;
  totalSent: number;
  totalFailed: number;
  deliveryRate: number;
};

type ApiResponse<T> = { success: true; data: T };

// ─── API Endpoints ────────────────────────────────────────────────────────────

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDeviceAnalytics: builder.query<ApiResponse<DeviceAnalytics>, void>({
      query: () => '/api/analytics/devices',
      providesTags: ['Analytics'],
    }),
    getCSAnalytics: builder.query<ApiResponse<CSAgentStats[]>, void>({
      query: () => '/api/analytics/cs',
      providesTags: ['Analytics'],
    }),
    getResponseTimeAnalytics: builder.query<ApiResponse<ResponseTimeAnalytics>, void>({
      query: () => '/api/analytics/response-time',
      providesTags: ['Analytics'],
    }),
    getCampaignAnalytics: builder.query<ApiResponse<CampaignAnalytics>, void>({
      query: () => '/api/analytics/campaigns',
      providesTags: ['Analytics'],
    }),
  }),
});

export const {
  useGetDeviceAnalyticsQuery,
  useGetCSAnalyticsQuery,
  useGetResponseTimeAnalyticsQuery,
  useGetCampaignAnalyticsQuery,
} = analyticsApi;
