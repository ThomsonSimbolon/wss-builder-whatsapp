import { baseApi } from './baseApi';
import type { AppUser } from '../slices/authSlice';

export type Team = {
  id: number;
  name: string;
  description: string;
  members?: AppUser[];
  created_at: string;
  updated_at: string;
};

export type HRDNote = {
  id: number;
  hrd_user_id: number;
  target_type: 'team' | 'user';
  target_team_id?: number;
  target_user_id?: number;
  content: string;
  createdAt: string;
};

type ApiResponse<T> = { success: true; data: T };

export const teamApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTeams: builder.query<ApiResponse<Team[]>, void>({
      query: () => '/api/teams',
      providesTags: ['Team'],
    }),
    createTeam: builder.mutation<ApiResponse<Team>, { name: string; description: string }>({
      query: (body) => ({ url: '/api/teams', method: 'POST', body }),
      invalidatesTags: ['Team'],
    }),
    updateTeam: builder.mutation<ApiResponse<Team>, { id: number; name: string; description: string }>({
      query: ({ id, ...body }) => ({ url: `/api/teams/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Team'],
    }),
    deleteTeam: builder.mutation<ApiResponse<void>, number>({
      query: (id) => ({ url: `/api/teams/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Team'],
    }),
    addTeamMember: builder.mutation<ApiResponse<void>, { teamId: number; userId: number }>({
      query: ({ teamId, userId }) => ({
        url: `/api/teams/${teamId}/members`,
        method: 'POST',
        body: { user_id: userId },
      }),
      invalidatesTags: ['Team'],
    }),
    removeTeamMember: builder.mutation<ApiResponse<void>, { teamId: number; userId: number }>({
      query: ({ teamId, userId }) => ({
        url: `/api/teams/${teamId}/members/${userId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Team'],
    }),

    // HRD Notes API
    getHRDNotes: builder.query<ApiResponse<HRDNote[]>, void>({
      query: () => '/api/hrd-notes',
      providesTags: ['HRDNote'],
    }),
    createHRDNote: builder.mutation<ApiResponse<HRDNote>, { target_type: 'team' | 'user'; target_team_id?: number; target_user_id?: number; content: string }>({
      query: (body) => ({ url: '/api/hrd-notes', method: 'POST', body }),
      invalidatesTags: ['HRDNote'],
    }),
    deleteHRDNote: builder.mutation<ApiResponse<void>, number>({
      query: (id) => ({ url: `/api/hrd-notes/${id}`, method: 'DELETE' }),
      invalidatesTags: ['HRDNote'],
    }),
  }),
});

export const {
  useGetTeamsQuery,
  useCreateTeamMutation,
  useUpdateTeamMutation,
  useDeleteTeamMutation,
  useAddTeamMemberMutation,
  useRemoveTeamMemberMutation,
  useGetHRDNotesQuery,
  useCreateHRDNoteMutation,
  useDeleteHRDNoteMutation,
} = teamApi;
