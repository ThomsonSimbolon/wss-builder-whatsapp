import { baseApi } from './baseApi';

export type Segment = {
  id: string;
  name: string;
  filters: Record<string, unknown>;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const segmentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSegments: builder.query<ApiResponse<Segment[]>, void>({
      query: () => '/api/segments',
      providesTags: ['Segment'],
    }),
    createSegment: builder.mutation<ApiResponse<Segment>, { name: string; filters: Record<string, unknown> }>({
      query: (body) => ({ url: '/api/segments', method: 'POST', body }),
      invalidatesTags: ['Segment'],
    }),
    previewSegment: builder.mutation<ApiResponse<{ segmentId: string; total: number; sample: { id: string; name: string | null; phoneNumber: string }[] }>, string>({
      query: (id) => ({ url: `/api/segments/${id}/preview`, method: 'POST' }),
    }),
  }),
});

export const { useGetSegmentsQuery, useCreateSegmentMutation, usePreviewSegmentMutation } = segmentApi;
