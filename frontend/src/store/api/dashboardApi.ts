import { baseApi } from './baseApi';

export type AdminCSSStats = {
  activeDevices: number;
  totalContacts: number;
  todayMessages: number;
  runningCampaigns: number;
};

export type MarketingStats = {
  totalContacts: number;
  totalTemplates: number;
  totalManualMessagesSent: number;
};

export type HRDStats = {
  dailyMessageActivity: { date: string; inbound: number; outbound: number }[];
  csResponseTimes: { csName: string; avgResponseTimeSeconds: number }[];
  marketingActivities: { marketingName: string; contactsCreated: number; messagesSent: number }[];
  deviceStatuses: { deviceName: string; isConnected: boolean; phone: string }[];
};

type ApiResponse<T> = { success: true; data: T };

export const dashboardApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDashboardStats: builder.query<ApiResponse<AdminCSSStats & MarketingStats & HRDStats>, void>({
      query: () => '/api/dashboard/stats',
      providesTags: ['Device', 'Contact', 'Campaign', 'Conversation'] as any,
    }),
  }),
});

export const { useGetDashboardStatsQuery } = dashboardApi;
