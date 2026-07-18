import { baseApi } from './baseApi';

export type Notification = {
  ID: number;
  user_id: number;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  ref_id?: number;
  ref_type?: string;
  CreatedAt: string;
};

type ApiResponse<T> = { success: true; data: T };

export const notificationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<ApiResponse<Notification[]>, void>({
      query: () => '/api/notifications',
      providesTags: ['Notification'],
    }),
    markNotificationRead: builder.mutation<ApiResponse<any>, number>({
      query: (id) => ({
        url: `/api/notifications/${id}/read`,
        method: 'PUT',
      }),
      invalidatesTags: ['Notification'],
    }),
    markAllNotificationsRead: builder.mutation<ApiResponse<any>, void>({
      query: () => ({
        url: '/api/notifications/read-all',
        method: 'PUT',
      }),
      invalidatesTags: ['Notification'],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationApi;
