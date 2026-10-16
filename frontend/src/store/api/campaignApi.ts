import { baseApi } from './baseApi';

export type Campaign = {
  id: number;
  name: string;
  deviceId: number;
  rotateDevices?: boolean;
  devicePool?: string;
  templateId?: number;
  content: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'scheduled' | 'running' | 'paused' | 'completed' | 'failed';
  approvalStatus?: 'draft' | 'pending' | 'approved' | 'rejected';
  approvedById?: number;
  approvedAt?: string;
  rejectionReason?: string;
  scheduledAt?: string;
  total: number;
  sent: number;
  failed: number;
  delayMin: number;
  delayMax: number;
  mediaType?: string;
  mediaUrl?: string;
  createdAt: string;
  updatedAt: string;
  recipients?: CampaignRecipient[];
};

export type CampaignRecipient = {
  id: number;
  campaignId: number;
  deviceId?: number;
  phone: string;
  name: string;
  status: 'pending' | 'sent' | 'failed';
  sentAt?: string;
  errorMsg?: string;
};

export type DeviceRotationStatus = {
  device_id: number;
  name: string;
  phone: string;
  warmup_level: number;
  status: string;
  daily_sent: number;
  daily_limit: number;
  available: number;
  usage_percent: number;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const campaignApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCampaigns: builder.query<ApiResponse<Campaign[]>, void>({
      query: () => '/api/campaigns',
      providesTags: ['Campaign'],
    }),
    getCampaign: builder.query<ApiResponse<Campaign>, number>({
      query: (id) => `/api/campaigns/${id}`,
      providesTags: (result, error, id) => [{ type: 'Campaign', id }],
    }),
    getRotationStatus: builder.query<ApiResponse<DeviceRotationStatus[]>, void>({
      query: () => '/api/campaigns/rotation',
    }),
    createCampaign: builder.mutation<ApiResponse<Campaign>, {
      name: string;
      deviceId?: number;
      rotateDevices?: boolean;
      devicePool?: string;
      templateId?: number;
      content: string;
      scheduledAt?: string;
      delayMin: number;
      delayMax: number;
      mediaType?: string;
      mediaUrl?: string;
      recipients: { phone: string; name: string }[];
    }>({
      query: (body) => ({ url: '/api/campaigns', method: 'POST', body }),
      invalidatesTags: ['Campaign'],
    }),
    submitApproval: builder.mutation<ApiResponse<Campaign>, number>({
      query: (id) => ({ url: `/api/campaigns/${id}/submit-approval`, method: 'POST' }),
      invalidatesTags: (result, error, id) => ['Campaign', { type: 'Campaign', id }],
    }),
    approveCampaign: builder.mutation<ApiResponse<Campaign>, number>({
      query: (id) => ({ url: `/api/campaigns/${id}/approve`, method: 'POST' }),
      invalidatesTags: (result, error, id) => ['Campaign', { type: 'Campaign', id }],
    }),
    rejectCampaign: builder.mutation<ApiResponse<Campaign>, { id: number; reason: string }>({
      query: ({ id, reason }) => ({ url: `/api/campaigns/${id}/reject`, method: 'POST', body: { reason } }),
      invalidatesTags: (result, error, { id }) => ['Campaign', { type: 'Campaign', id }],
    }),
    startCampaign: builder.mutation<ApiResponse<Campaign>, number>({
      query: (id) => ({ url: `/api/campaigns/${id}/start`, method: 'POST' }),
      invalidatesTags: (result, error, id) => ['Campaign', { type: 'Campaign', id }],
    }),
    pauseCampaign: builder.mutation<ApiResponse<Campaign>, number>({
      query: (id) => ({ url: `/api/campaigns/${id}/pause`, method: 'POST' }),
      invalidatesTags: (result, error, id) => ['Campaign', { type: 'Campaign', id }],
    }),
    resumeCampaign: builder.mutation<ApiResponse<Campaign>, number>({
      query: (id) => ({ url: `/api/campaigns/${id}/resume`, method: 'POST' }),
      invalidatesTags: (result, error, id) => ['Campaign', { type: 'Campaign', id }],
    }),
    deleteCampaign: builder.mutation<ApiResponse<void>, number>({
      query: (id) => ({ url: `/api/campaigns/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Campaign'],
    }),
  }),
});

export const {
  useGetCampaignsQuery,
  useGetCampaignQuery,
  useGetRotationStatusQuery,
  useCreateCampaignMutation,
  useSubmitApprovalMutation,
  useApproveCampaignMutation,
  useRejectCampaignMutation,
  useStartCampaignMutation,
  usePauseCampaignMutation,
  useResumeCampaignMutation,
  useDeleteCampaignMutation,
} = campaignApi;
