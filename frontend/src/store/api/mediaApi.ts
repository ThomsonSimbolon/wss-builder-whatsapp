import { baseApi } from './baseApi';

export type MediaUploadResponse = {
  url: string;
  filename: string;
  mimetype: string;
  size: number;
  type: 'image' | 'document' | 'audio' | 'video';
};

type ApiResponse<T> = { success: true; data: T };

export const mediaApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    uploadMedia: builder.mutation<ApiResponse<MediaUploadResponse>, FormData>({
      query: (formData) => ({
        url: '/api/media/upload',
        method: 'POST',
        body: formData,
      }),
    }),
  }),
});

export const { useUploadMediaMutation } = mediaApi;
