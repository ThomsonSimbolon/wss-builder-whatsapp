import { baseApi } from './baseApi';

export type MessageTemplate = {
  id: number;        // backend TemplateResponse: uint serialised as number
  name: string;
  content: string;
  category: string;
  created_at: string;
  updated_at: string;
};

type ApiResponse<T> = { success: true; data: T };

export const templateApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTemplates: builder.query<ApiResponse<MessageTemplate[]>, void>({
      query: () => '/api/templates',
      providesTags: ['MessageTemplate'],
    }),
    createTemplate: builder.mutation<ApiResponse<MessageTemplate>, { name: string; content: string; category?: string }>({
      query: (body) => ({ url: '/api/templates', method: 'POST', body }),
      invalidatesTags: ['MessageTemplate'],
    }),
    updateTemplate: builder.mutation<ApiResponse<MessageTemplate>, { id: number; name: string; content: string; category?: string }>({
      query: ({ id, ...body }) => ({ url: `/api/templates/${id}`, method: 'PUT', body }),
      invalidatesTags: ['MessageTemplate'],
    }),
    deleteTemplate: builder.mutation<ApiResponse<void>, number>({
      query: (id) => ({ url: `/api/templates/${id}`, method: 'DELETE' }),
      invalidatesTags: ['MessageTemplate'],
    }),
  }),
});

export const {
  useGetTemplatesQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
} = templateApi;
