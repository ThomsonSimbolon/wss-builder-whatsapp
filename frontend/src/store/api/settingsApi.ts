import { baseApi } from './baseApi';

export type APIKey = {
  ID: number;
  CreatedAt: string;
  UpdatedAt: string;
  DeletedAt: string | null;
  name: string;
  prefix: string;
  is_active: boolean;
  last_used_at?: string;
};

export type WebhookConfig = {
  url: string;
  secret: string;
  is_active: boolean;
  events: string[];
};

export type AuditLog = {
  ID: number;
  CreatedAt: string;
  user_id: number;
  user_email: string;
  action: string;
  target: string;
  ip_address: string;
  user_agent: string;
};

export type BusinessHourSetting = {
  ID?: number;
  timezone: string;
  monday_enabled: boolean;
  monday_start: string;
  monday_end: string;
  tuesday_enabled: boolean;
  tuesday_start: string;
  tuesday_end: string;
  wednesday_enabled: boolean;
  wednesday_start: string;
  wednesday_end: string;
  thursday_enabled: boolean;
  thursday_start: string;
  thursday_end: string;
  friday_enabled: boolean;
  friday_start: string;
  friday_end: string;
  saturday_enabled: boolean;
  saturday_start: string;
  saturday_end: string;
  sunday_enabled: boolean;
  sunday_start: string;
  sunday_end: string;
  is_auto_reply_active: boolean;
  out_of_office_message: string;
  cooldown_minutes: number;
};

export type AutoAssignmentSetting = {
  ID?: number;
  is_enabled: boolean;
  strategy: string;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; per_page: number; total: number } };

export const settingsApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getAPIKeys: builder.query<ApiResponse<APIKey[]>, void>({
      query: () => '/api/settings/api-keys',
      providesTags: (result) =>
        result
          ? [...result.data.map(({ ID }) => ({ type: 'APIKey' as const, id: ID })), { type: 'APIKey', id: 'LIST' }]
          : [{ type: 'APIKey', id: 'LIST' }],
    }),
    createAPIKey: builder.mutation<ApiResponse<{ key: string; name: string }>, { name: string }>({
      query: (body) => ({
        url: '/api/settings/api-keys',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'APIKey', id: 'LIST' }],
    }),
    deleteAPIKey: builder.mutation<ApiResponse<{ message: string }>, number>({
      query: (id) => ({
        url: `/api/settings/api-keys/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: [{ type: 'APIKey', id: 'LIST' }],
    }),
    getWebhook: builder.query<ApiResponse<WebhookConfig>, void>({
      query: () => '/api/settings/webhook',
      providesTags: ['Webhook'],
    }),
    updateWebhook: builder.mutation<ApiResponse<{ message: string }>, WebhookConfig>({
      query: (body) => ({
        url: '/api/settings/webhook',
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Webhook'],
    }),
    testWebhook: builder.mutation<ApiResponse<{ message: string }>, { url: string; secret: string }>({
      query: (body) => ({
        url: '/api/settings/webhook/test',
        method: 'POST',
        body,
      }),
    }),
    getAuditLogs: builder.query<ApiResponse<AuditLog[]>, { page: number; limit: number }>({
      query: (params) => ({
        url: '/api/settings/audit-logs',
        params,
      }),
      providesTags: (result) =>
        result
          ? [...result.data.map(({ ID }) => ({ type: 'AuditLog' as const, id: ID })), { type: 'AuditLog', id: 'LIST' }]
          : [{ type: 'AuditLog', id: 'LIST' }],
    }),
    getBusinessHours: builder.query<ApiResponse<BusinessHourSetting>, void>({
      query: () => '/api/settings/business-hours',
      providesTags: ['BusinessHours'],
    }),
    updateBusinessHours: builder.mutation<ApiResponse<BusinessHourSetting>, Partial<BusinessHourSetting>>({
      query: (body) => ({
        url: '/api/settings/business-hours',
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['BusinessHours'],
    }),
    testBusinessHours: builder.mutation<ApiResponse<{ is_within_hours: boolean; out_of_office_message: string; server_time: string }>, void>({
      query: () => ({
        url: '/api/settings/business-hours/test',
        method: 'POST',
      }),
    }),
    getAutoAssignment: builder.query<ApiResponse<AutoAssignmentSetting>, void>({
      query: () => '/api/settings/auto-assignment',
      providesTags: ['AutoAssignment'],
    }),
    updateAutoAssignment: builder.mutation<ApiResponse<AutoAssignmentSetting>, Partial<AutoAssignmentSetting>>({
      query: (body) => ({
        url: '/api/settings/auto-assignment',
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['AutoAssignment'],
    }),
  }),
});

export const {
  useGetAPIKeysQuery,
  useCreateAPIKeyMutation,
  useDeleteAPIKeyMutation,
  useGetWebhookQuery,
  useUpdateWebhookMutation,
  useTestWebhookMutation,
  useGetAuditLogsQuery,
  useGetBusinessHoursQuery,
  useUpdateBusinessHoursMutation,
  useTestBusinessHoursMutation,
  useGetAutoAssignmentQuery,
  useUpdateAutoAssignmentMutation,
} = settingsApi;
