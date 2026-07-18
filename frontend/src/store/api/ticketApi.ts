import { baseApi } from './baseApi';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketCategory = 'billing' | 'technical' | 'complaint' | 'general';
export type SLAStatus = 'on_track' | 'at_risk' | 'breached';

export type TicketResponse = {
  id: number;
  title: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  category: TicketCategory;
  conversation_id?: number;
  customer_id?: number;
  assigned_to?: number;
  assigned_to_name?: string;
  created_by_id: number;
  created_by_name?: string;
  due_at?: string;
  first_response_at?: string;
  resolved_at?: string;
  sla_status: SLAStatus;
  sla_breached_at?: string;
  tags?: string;
  source: string;
  created_at: string;
  updated_at: string;
};

export type CommentResponse = {
  id: number;
  ticket_id: number;
  author_id: number;
  author_name: string;
  content: string;
  is_internal: boolean;
  created_at: string;
};

export type TicketDetailResponse = {
  ticket: TicketResponse;
  comments: CommentResponse[];
};

export type TicketStats = {
  total: number;
  open: number;
  in_progress: number;
  resolved: number;
  closed: number;
  sla_on_track: number;
  sla_at_risk: number;
  sla_breached: number;
};

type ApiResponse<T> = { success: true; data: T };
type ApiListResponse<T> = { success: true; data: T[]; meta: { page: number; per_page: number; total: number } };

// ─── API Endpoints ──────────────────────────────────────────────────────────

export const ticketApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // List tickets with filter + pagination
    getTickets: builder.query<ApiListResponse<TicketResponse>, {
      page?: number;
      perPage?: number;
      status?: string;
      priority?: string;
      assigned_to?: number;
      search?: string;
    }>({
      query: (params) => ({
        url: '/api/v1/tickets',
        params: {
          page: params?.page ?? 1,
          per_page: params?.perPage ?? 20,
          ...(params.status && { status: params.status }),
          ...(params.priority && { priority: params.priority }),
          ...(params.assigned_to && { assigned_to: params.assigned_to }),
          ...(params.search && { search: params.search }),
        },
      }),
      providesTags: (res, err, arg) => res
        ? [{ type: 'Ticket', id: 'LIST' }, ...res.data.map(t => ({ type: 'Ticket' as const, id: t.id }))]
        : ['Ticket'],
    }),

    // Get ticket detail with comments
    getTicketDetail: builder.query<ApiResponse<TicketDetailResponse>, number>({
      query: (id) => `/api/v1/tickets/${id}`,
      providesTags: (res, err, id) => [{ type: 'Ticket', id }],
    }),

    // Create ticket
    createTicket: builder.mutation<ApiResponse<TicketResponse>, {
      title: string;
      description?: string;
      priority?: string;
      category?: string;
      conversation_id?: number;
      customer_id?: number;
    }>({
      query: (body) => ({ url: '/api/v1/tickets', method: 'POST', body }),
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }],
    }),

    // Update ticket
    updateTicket: builder.mutation<ApiResponse<TicketResponse>, {
      id: number;
      priority?: string;
      status?: string;
      category?: string;
      tags?: string;
    }>({
      query: ({ id, ...body }) => ({ url: `/api/v1/tickets/${id}`, method: 'PUT', body }),
      invalidatesTags: (res, err, arg) => [{ type: 'Ticket', id: arg.id }, { type: 'Ticket', id: 'LIST' }],
    }),

    // Delete ticket
    deleteTicket: builder.mutation<ApiResponse<null>, number>({
      query: (id) => ({ url: `/api/v1/tickets/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }],
    }),

    // Assign ticket
    assignTicket: builder.mutation<ApiResponse<TicketResponse>, { id: number; assigned_to: number }>({
      query: ({ id, assigned_to }) => ({ url: `/api/v1/tickets/${id}/assign`, method: 'POST', body: { assigned_to } }),
      invalidatesTags: (res, err, arg) => [{ type: 'Ticket', id: arg.id }, { type: 'Ticket', id: 'LIST' }],
    }),

    // Resolve ticket
    resolveTicket: builder.mutation<ApiResponse<TicketResponse>, number>({
      query: (id) => ({ url: `/api/v1/tickets/${id}/resolve`, method: 'POST' }),
      invalidatesTags: (res, err, id) => [{ type: 'Ticket', id }, { type: 'Ticket', id: 'LIST' }],
    }),

    // Close ticket
    closeTicket: builder.mutation<ApiResponse<TicketResponse>, number>({
      query: (id) => ({ url: `/api/v1/tickets/${id}/close`, method: 'POST' }),
      invalidatesTags: (res, err, id) => [{ type: 'Ticket', id }, { type: 'Ticket', id: 'LIST' }],
    }),

    // Add comment
    createTicketComment: builder.mutation<ApiResponse<CommentResponse>, {
      ticketId: number;
      content: string;
      isInternal?: boolean;
    }>({
      query: ({ ticketId, ...body }) => ({ url: `/api/v1/tickets/${ticketId}/comments`, method: 'POST', body }),
      invalidatesTags: (res, err, arg) => [{ type: 'Ticket', id: arg.ticketId }],
    }),

    // Delete comment
    deleteTicketComment: builder.mutation<ApiResponse<null>, { ticketId: number; commentId: number }>({
      query: ({ ticketId, commentId }) => ({
        url: `/api/v1/tickets/${ticketId}/comments/${commentId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (res, err, arg) => [{ type: 'Ticket', id: arg.ticketId }],
    }),

    // Get stats
    getTicketStats: builder.query<ApiResponse<TicketStats>, void>({
      query: () => '/api/v1/tickets/stats',
      providesTags: ['TicketStats'],
    }),
  }),
});

export const {
  useGetTicketsQuery,
  useGetTicketDetailQuery,
  useCreateTicketMutation,
  useUpdateTicketMutation,
  useDeleteTicketMutation,
  useAssignTicketMutation,
  useResolveTicketMutation,
  useCloseTicketMutation,
  useCreateTicketCommentMutation,
  useDeleteTicketCommentMutation,
  useGetTicketStatsQuery,
} = ticketApi;
