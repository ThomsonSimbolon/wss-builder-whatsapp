import { baseApi } from './baseApi';

export type Contact = {
  id: string;           // backend sends ID as string via ContactResponse DTO
  phoneNumber: string;  // backend maps Phone → phoneNumber
  name: string;
  email?: string;
  notes?: string;
  source?: string;
  optOut: boolean;
  customFields: Record<string, unknown>;
  labels: { id: string; name: string; color: string }[]; // always array (never null) from backend DTO
  isBlacklisted: boolean;
  isFavorite: boolean;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const contactApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getContacts: builder.query<ApiResponse<Contact[]>, { search?: string; page?: number; limit?: number } | void>({
      query: (params) => ({ url: '/api/contacts', params: params ?? undefined }),
      providesTags: ['Contact'],
    }),
    createContact: builder.mutation<ApiResponse<Contact>, { name?: string; phoneNumber: string; labels?: string[] }>({
      query: (body) => ({ url: '/api/contacts', method: 'POST', body }),
      invalidatesTags: ['Contact'],
    }),
    updateContact: builder.mutation<ApiResponse<Contact>, { id: string; name?: string; phoneNumber?: string; labels?: string[]; isBlacklisted?: boolean; isFavorite?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/api/contacts/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Contact'],
    }),
    importContacts: builder.mutation<ApiResponse<{ total: number; imported: number; updated: number; invalid: number; duplicate: number }>, File>({
      query: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return { url: '/api/contacts/import', method: 'POST', body: formData };
      },
      invalidatesTags: ['Contact'],
    }),
    sendManualMessage: builder.mutation<ApiResponse<{ message: string }>, { id: string; deviceId: number; templateId: number }>({
      query: ({ id, deviceId, templateId }) => ({
        url: `/api/contacts/${id}/send`,
        method: 'POST',
        body: { deviceId, templateId },
      }),
      invalidatesTags: ['Conversation'],
    }),
    getRecipients: builder.mutation<ApiResponse<{ phone: string; name: string }[]>, { tag?: string; favoriteOnly?: boolean; ids?: number[] }>({
      query: (body) => ({
        url: '/api/contacts/recipients',
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const {
  useGetContactsQuery,
  useCreateContactMutation,
  useUpdateContactMutation,
  useImportContactsMutation,
  useSendManualMessageMutation,
  useGetRecipientsMutation,
} = contactApi;

