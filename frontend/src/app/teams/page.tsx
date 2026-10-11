'use client';

import { Briefcase, Eye, LogOut, Plus, ShieldAlert, Trash2, UserPlus, Users, X, StickyNote, MessageSquare, Clock, Loader2 } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { RoleGate } from '@/components/common/RoleGate';
import { TeamCardSkeleton } from '@/components/common/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppSelector } from '@/store/hooks';
import {
  useGetTeamsQuery,
  useCreateTeamMutation,
  useUpdateTeamMutation,
  useDeleteTeamMutation,
  useAddTeamMemberMutation as useAddMemberMutation,
  useRemoveTeamMemberMutation,
  useGetHRDNotesQuery,
  useCreateHRDNoteMutation,
  useDeleteHRDNoteMutation,
  Team,
  HRDNote,
} from '@/store/api/teamApi';
import { useGetUsersQuery } from '@/store/api/userApi';

type ApiError = {
  data?: { error?: { message?: string } };
  error?: string;
};

function getErrorMessage(error: unknown, fallback: string) {
  const apiError = error as ApiError;
  return apiError?.data?.error?.message ?? apiError?.error ?? fallback;
}

export default function TeamsPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const isWriteAllowed = currentUser?.role === 'admin' || currentUser?.role === 'hrd';
  const isHRD = currentUser?.role === 'hrd';
  const { lang, t: trans } = useTranslation();

  // API Queries & Mutations
  const { data: teamsData, isLoading: loadingTeams } = useGetTeamsQuery();
  const { data: usersData, isError: usersError } = useGetUsersQuery(undefined, {
    skip: !isWriteAllowed, // Only query users if user has permissions to assign members
  });

  // HRD Notes Query (only for HRD)
  const { data: hrdNotesData, isLoading: loadingHRDNotes } = useGetHRDNotesQuery(undefined, {
    skip: !isHRD,
  });

  const [createTeam, { isLoading: creating }] = useCreateTeamMutation();
  const [updateTeam, { isLoading: updating }] = useUpdateTeamMutation();
  const [deleteTeam] = useDeleteTeamMutation();
  const [addMember, { isLoading: addingMember }] = useAddMemberMutation();
  const [removeMember] = useRemoveTeamMemberMutation();
  const [createHRDNote, { isLoading: creatingHRDNote }] = useCreateHRDNoteMutation();
  const [deleteHRDNote] = useDeleteHRDNoteMutation();

  // Component States
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [showHRDNotesModal, setShowHRDNotesModal] = useState(false);
  const [teamToEdit, setTeamToEdit] = useState<Team | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletingTeamId, setDeletingTeamId] = useState<number | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<number | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null);

  // HRD Note form state
  const [hrdNoteContent, setHrdNoteContent] = useState('');
  const [hrdNoteTargetType, setHrdNoteTargetType] = useState<'team' | 'user'>('team');
  const [hrdNoteTargetId, setHrdNoteTargetId] = useState<number | null>(null);

  const teams = teamsData?.data ?? [];
  const allUsers = usersData?.data ?? [];
  const hrdNotes = hrdNotesData?.data ?? [];

  const selectedTeam = useMemo(() => {
    return teams.find((t) => t.id === selectedTeamId);
  }, [teams, selectedTeamId]);

  // Filter users that can be added to the team (active and not already in this team)
  const assignableUsers = useMemo(() => {
    if (!selectedTeam) return [];
    const currentMemberIds = new Set(selectedTeam.members?.map((m) => m.id) ?? []);
    return allUsers.filter((u) => u.is_active && !currentMemberIds.has(u.id));
  }, [allUsers, selectedTeam]);

  async function handleCreateTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();

    if (!name) {
      setError(lang === 'id' ? 'Nama tim wajib diisi.' : 'Team name is required.');
      return;
    }

    try {
      await createTeam({ name, description }).unwrap();
      form.reset();
      setShowCreateModal(false);
      setNotice(lang === 'id' ? 'Tim baru berhasil dibuat.' : 'New team created successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal membuat tim.' : 'Failed to create team.'));
    }
  }

  async function handleUpdateTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!teamToEdit) return;
    setError(null);
    setNotice(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();

    if (!name) {
      setError(lang === 'id' ? 'Nama tim wajib diisi.' : 'Team name is required.');
      return;
    }

    try {
      await updateTeam({ id: teamToEdit.id, name, description }).unwrap();
      setShowEditModal(false);
      setTeamToEdit(null);
      setNotice(lang === 'id' ? 'Informasi tim berhasil diperbarui.' : 'Team info updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal memperbarui tim.' : 'Failed to update team.'));
    }
  }

  async function handleDeleteTeam(id: number) {
    setError(null);
    setNotice(null);
    const confirmMsg = lang === 'id'
      ? 'Apakah Anda yakin ingin menghapus tim ini?'
      : 'Are you sure you want to delete this team?';

    if (!window.confirm(confirmMsg)) return;

    setDeletingTeamId(id);
    try {
      await deleteTeam(id).unwrap();
      if (selectedTeamId === id) setSelectedTeamId(null);
      setNotice(lang === 'id' ? 'Tim berhasil dihapus.' : 'Team deleted successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menghapus tim.' : 'Failed to delete team.'));
    } finally {
      setDeletingTeamId(null);
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTeamId) return;
    setError(null);
    setNotice(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const userId = Number(formData.get('userId'));

    if (!userId) {
      setError(lang === 'id' ? 'Silakan pilih staf terlebih dahulu.' : 'Please select a staff member first.');
      return;
    }

    try {
      await addMember({ teamId: selectedTeamId, userId }).unwrap();
      setShowAddMemberModal(false);
      setNotice(lang === 'id' ? 'Anggota berhasil ditambahkan ke tim.' : 'Member added to team successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menambahkan anggota.' : 'Failed to add member.'));
    }
  }

  async function handleRemoveMember(userId: number) {
    if (!selectedTeamId) return;
    setError(null);
    setNotice(null);

    const confirmMsg = lang === 'id'
      ? 'Apakah Anda yakin ingin mengeluarkan anggota ini dari tim?'
      : 'Are you sure you want to remove this member from the team?';
    if (!window.confirm(confirmMsg)) return;

    setRemovingMemberId(userId);
    try {
      await removeMember({ teamId: selectedTeamId, userId }).unwrap();
      setNotice(lang === 'id' ? 'Anggota berhasil dikeluarkan dari tim.' : 'Member removed from team successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal mengeluarkan anggota.' : 'Failed to remove member.'));
    } finally {
      setRemovingMemberId(null);
    }
  }

  // HRD Notes Handlers
  async function handleCreateHRDNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!hrdNoteContent.trim()) {
      setError(lang === 'id' ? 'Catatan tidak boleh kosong.' : 'Note content is required.');
      return;
    }

    if (!hrdNoteTargetId) {
      setError(lang === 'id' ? 'Pilih tim atau anggota terlebih dahulu.' : 'Please select a team or member first.');
      return;
    }

    try {
      await createHRDNote({
        target_type: hrdNoteTargetType,
        target_team_id: hrdNoteTargetType === 'team' ? hrdNoteTargetId : undefined,
        target_user_id: hrdNoteTargetType === 'user' ? hrdNoteTargetId : undefined,
        content: hrdNoteContent.trim(),
      }).unwrap();

      setHrdNoteContent('');
      setHrdNoteTargetId(null);
      setShowHRDNotesModal(false);
      setNotice(lang === 'id' ? 'Catatan berhasil ditambahkan.' : 'Note added successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menambahkan catatan.' : 'Failed to add note.'));
    }
  }

  async function handleDeleteHRDNote(noteId: number) {
    const confirmMsg = lang === 'id'
      ? 'Apakah Anda yakin ingin menghapus catatan ini?'
      : 'Are you sure you want to delete this note?';
    if (!window.confirm(confirmMsg)) return;

    setError(null);
    setNotice(null);
    setDeletingNoteId(noteId);

    try {
      await deleteHRDNote(noteId).unwrap();
      setNotice(lang === 'id' ? 'Catatan berhasil dihapus.' : 'Note deleted successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menghapus catatan.' : 'Failed to delete note.'));
    } finally {
      setDeletingNoteId(null);
    }
  }

  function getTargetName(note: HRDNote): string {
    if (note.target_type === 'team') {
      const team = teams.find(t => t.id === note.target_team_id);
      return team?.name ?? `Team #${note.target_team_id}`;
    } else {
      const user = allUsers.find(u => u.id === note.target_user_id);
      return user?.name ?? `User #${note.target_user_id}`;
    }
  }

  return (
    <DashboardShell>
      <RoleGate allowedRoles={['admin', 'cs', 'marketing', 'hrd']}>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={lang === 'id' ? 'Organisasi' : 'Organization'}
            title={trans('teamTitle')}
            description={trans('teamDesc')}
            actions={
              <div className="flex items-center gap-2">
                {isHRD && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setShowHRDNotesModal(true);
                    }}
                    className="flex h-10 items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 text-sm font-medium text-amber-700 hover:bg-amber-100 transition-colors"
                  >
                    <StickyNote size={16} />
                    {lang === 'id' ? 'Catatan HRD' : 'HRD Notes'}
                  </button>
                )}
                {isWriteAllowed && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setShowCreateModal(true);
                    }}
                    className="flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white shadow-sm hover:bg-accent/90"
                  >
                    <Plus size={16} /> {trans('teamAddBtn')}
                  </button>
                )}
              </div>
            }
          />

          {notice ? <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div> : null}
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

          {/* HRD Notes Section - Prominent for HRD role */}
          {isHRD && (
            <section className="rounded-md border border-amber-200 bg-gradient-to-r from-amber-50 to-yellow-50 shadow-sm overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200/50 px-4 sm:px-5 py-3 sm:py-4 bg-white/50">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <StickyNote size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-amber-800">{lang === 'id' ? 'Catatan HRD' : 'HRD Notes'}</h2>
                    <p className="hidden xs:block text-[10px] sm:text-xs text-amber-600/80">{lang === 'id' ? 'Catatan internal untuk tim atau individu' : 'Internal notes for teams or individuals'}</p>
                  </div>
                </div>
                <span className="self-start sm:self-auto rounded-full bg-amber-200/60 px-2.5 sm:px-3 py-0.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-amber-800">
                  {hrdNotes.length} {lang === 'id' ? 'catatan' : 'notes'}
                </span>
              </div>
              <div className="p-4 sm:p-5">
                {loadingHRDNotes ? (
                  <div className="text-sm text-amber-600/70">{lang === 'id' ? 'Memuat catatan...' : 'Loading notes...'}</div>
                ) : hrdNotes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-4 sm:py-6 text-center">
                    <StickyNote size={28} className="text-amber-300 mb-2" />
                    <p className="text-xs sm:text-sm text-amber-700/70">
                      {lang === 'id' ? 'Belum ada catatan. Tambahkan catatan baru.' : 'No notes yet. Add a new note.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowHRDNotesModal(true)}
                      className="mt-3 flex items-center gap-2 rounded-md bg-amber-500 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-amber-600 transition-colors"
                    >
                      <Plus size={14} />
                      {lang === 'id' ? 'Tambah Catatan' : 'Add Note'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 sm:space-y-3 max-h-48 sm:max-h-64 overflow-y-auto">
                    {hrdNotes.slice(0, 5).map((note) => (
                      <div key={note.id} className="flex items-start gap-2 sm:gap-3 rounded-lg border border-amber-200/50 bg-white/70 p-2.5 sm:p-3">
                        <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 text-[10px] sm:text-xs font-bold">
                          {note.target_type === 'team' ? <Briefcase size={12} /> : <Users size={12} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1 sm:gap-2 mb-1">
                            <span className="text-[10px] sm:text-xs font-semibold text-amber-800">{getTargetName(note)}</span>
                            <span className={`rounded px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold uppercase ${
                              note.target_type === 'team' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
                            }`}>
                              {note.target_type === 'team' ? 'Team' : 'User'}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-ink/80 line-clamp-2">{note.content}</p>
                          <div className="flex items-center gap-2 sm:gap-3 mt-1.5 sm:mt-2">
                            <span className="flex items-center gap-1 text-[9px] sm:text-[10px] text-ink/45">
                              <Clock size={9} />
                              {new Date(note.createdAt).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US')}
                            </span>
                            <button
                              type="button"
                              disabled={deletingNoteId === note.id}
                              onClick={() => handleDeleteHRDNote(note.id)}
                              className="text-[9px] sm:text-[10px] text-red-500 hover:text-red-700 hover:underline disabled:opacity-50 inline-flex items-center gap-1 transition-colors"
                            >
                              {deletingNoteId === note.id && <Loader2 size={10} className="animate-spin" />}
                              <span>{lang === 'id' ? 'Hapus' : 'Delete'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    {hrdNotes.length > 5 && (
                      <p className="text-center text-[10px] sm:text-xs text-amber-600/70 pt-2">
                        {lang === 'id' ? `dan ${hrdNotes.length - 5} catatan lainnya...` : `and ${hrdNotes.length - 5} more notes...`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="grid gap-4 sm:gap-6 lg:grid-cols-[1fr_420px]">
            {/* Left panel: Teams list */}
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
              <div className="border-b border-line px-4 sm:px-5 py-3 sm:py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                <h2 className="text-base font-bold text-ink">{lang === 'id' ? 'Daftar Tim' : 'Team List'}</h2>
                <p className="mt-1 text-xs sm:text-sm text-ink/65">
                  {lang === 'id' ? 'Pilih tim untuk melihat anggota departemen.' : 'Select a team to view department members.'}
                </p>
              </div>

              <div className="p-4 sm:p-5">
                {loadingTeams ? (
                  <div className="grid gap-3 sm:gap-4 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-2">
                    <TeamCardSkeleton />
                    <TeamCardSkeleton />
                    <TeamCardSkeleton />
                    <TeamCardSkeleton />
                  </div>
                ) : null}
                {!loadingTeams && teams.length === 0 ? (
                  <div className="text-sm text-ink/60 py-6 sm:py-8 text-center">
                    {lang === 'id' ? 'Belum ada tim yang terdaftar.' : 'No registered teams found.'}
                  </div>
                ) : null}

                <div className="grid gap-3 sm:gap-4 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-2">
                  {teams.map((team) => {
                    const isSelected = team.id === selectedTeamId;
                    const membersCount = team.members?.length ?? 0;
                    return (
                      <div
                        key={team.id}
                        onClick={() => {
                          setSelectedTeamId(team.id);
                          setError(null);
                        }}
                        className={`cursor-pointer rounded-lg border p-3 sm:p-4 shadow-sm transition-all hover:border-accent/40 ${
                          isSelected ? 'border-accent bg-accent/5 ring-1 ring-accent' : 'border-line bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 sm:gap-3">
                          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                            <Briefcase size={16} />
                          </div>
                          {isWriteAllowed ? (
                            <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => {
                                  setTeamToEdit(team);
                                  setError(null);
                                  setShowEditModal(true);
                                }}
                                className="rounded p-1 text-ink/40 hover:bg-surface hover:text-ink"
                                title={lang === 'id' ? 'Edit Tim' : 'Edit Team'}
                              >
                                <Eye size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={deletingTeamId === team.id}
                                onClick={() => handleDeleteTeam(team.id)}
                                className="rounded p-1 text-ink/40 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition-colors"
                                title={lang === 'id' ? 'Hapus Tim' : 'Delete Team'}
                              >
                                {deletingTeamId === team.id ? <Loader2 size={15} className="animate-spin text-red-600" /> : <Trash2 size={15} />}
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <h3 className="mt-2 sm:mt-3 font-semibold text-sm sm:text-base text-ink">{team.name}</h3>
                        <p className="mt-1 line-clamp-2 text-[11px] sm:text-xs leading-relaxed text-ink/60">
                          {team.description || (lang === 'id' ? 'Tidak ada deskripsi.' : 'No description.')}
                        </p>

                        <div className="mt-3 sm:mt-4 flex items-center gap-1.5 text-xs font-medium text-accent">
                          <Users size={13} />
                          <span>{membersCount} {lang === 'id' ? 'Anggota' : 'Members'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right panel: Team Members */}
            <div className="rounded-xl border border-line bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md">
              {selectedTeam ? (
                <div className="flex flex-col h-full">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line px-4 sm:px-5 py-3 sm:py-4 bg-gradient-to-r from-slate-50/50 to-transparent dark:from-slate-900/30">
                    <div>
                      <h2 className="text-base font-bold text-ink">{selectedTeam.name}</h2>
                      <p className="mt-0.5 text-[11px] sm:text-xs text-ink/65">{lang === 'id' ? 'Anggota Departemen' : 'Department Members'}</p>
                    </div>
                    {isWriteAllowed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setShowAddMemberModal(true);
                        }}
                        className="flex h-8 sm:h-9 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-[11px] sm:text-xs font-medium text-ink/75 hover:bg-surface shadow-xs"
                      >
                        <UserPlus size={13} /> {lang === 'id' ? 'Tambah' : 'Add'}
                      </button>
                    ) : null}
                  </div>

                  <div className="divide-y divide-line">
                    {(!selectedTeam.members || selectedTeam.members.length === 0) ? (
                      <div className="px-4 sm:px-5 py-6 sm:py-8 text-center text-xs sm:text-sm text-ink/55">
                        {lang === 'id' ? 'Tim ini belum memiliki anggota.' : 'This team has no members yet.'}
                      </div>
                    ) : null}
                    {selectedTeam.members?.map((member) => (
                      <div key={member.id} className="flex items-center justify-between px-4 sm:px-5 py-2.5 sm:py-3">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-accent text-white text-[10px] sm:text-xs font-bold shrink-0">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-ink truncate">{member.name}</p>
                            <p className="text-[10px] sm:text-xs text-ink/65 truncate">{member.email}</p>
                          </div>
                        </div>

                        {isWriteAllowed ? (
                          <button
                            type="button"
                            disabled={removingMemberId === member.id}
                            onClick={() => handleRemoveMember(member.id)}
                            className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-md border border-red-100 text-red-500 hover:bg-red-50 disabled:opacity-50 shrink-0 ml-1 transition-colors"
                            title={lang === 'id' ? 'Hapus dari Tim' : 'Remove from Team'}
                          >
                            {removingMemberId === member.id ? <Loader2 size={12} className="animate-spin text-red-500" /> : <Trash2 size={12} />}
                          </button>
                        ) : (
                          <span className="text-[9px] sm:text-[10px] text-ink/40 font-semibold uppercase shrink-0 ml-1">{member.role}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex h-full min-h-48 sm:min-h-64 flex-col items-center justify-center p-4 sm:p-6 text-center text-ink/50">
                  <Users size={28} className="text-ink/35 mb-2" />
                  <p className="text-xs sm:text-sm">
                    {lang === 'id' ? 'Pilih tim di samping untuk melihat anggota.' : 'Select a team on the left to view members.'}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* CREATE TEAM MODAL */}
          {showCreateModal && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
              <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-white p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-sm sm:text-base font-bold text-ink flex items-center gap-2">
                    <Briefcase size={16} className="text-accent sm:hidden" />
                    <Briefcase size={18} className="text-accent hidden sm:block" />
                    {lang === 'id' ? 'Buat Tim Baru' : 'Create New Team'}
                  </h3>
                  <button onClick={() => setShowCreateModal(false)} className="text-ink/40 hover:text-ink p-1 -mr-1">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreateTeam} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{trans('teamFormName')}</label>
                    <input
                      name="name"
                      type="text"
                      required
                      placeholder={lang === 'id' ? 'Nama divisi staf' : 'Division or department name'}
                      className="w-full rounded border border-line px-3 py-2 sm:py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Deskripsi Tim (Opsional)' : 'Team Description (Optional)'}
                    </label>
                    <textarea
                      name="description"
                      rows={3}
                      placeholder={lang === 'id' ? 'Tuliskan deskripsi peran tim...' : 'Enter team role description...'}
                      className="w-full rounded border border-line px-3 py-2 sm:py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="flex-1 sm:flex-none rounded-md border border-line px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {creating ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{trans('loading')}</span>
                        </>
                      ) : (
                        <span>{trans('btnSave')}</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* EDIT TEAM MODAL */}
          {showEditModal && teamToEdit && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
              <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-white p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-sm sm:text-base font-bold text-ink flex items-center gap-2">
                    <Briefcase size={16} className="text-accent sm:hidden" />
                    <Briefcase size={18} className="text-accent hidden sm:block" />
                    {lang === 'id' ? 'Edit Informasi Tim' : 'Edit Team Information'}
                  </h3>
                  <button onClick={() => { setShowEditModal(false); setTeamToEdit(null); }} className="text-ink/40 hover:text-ink p-1 -mr-1">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleUpdateTeam} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{trans('teamFormName')}</label>
                    <input
                      name="name"
                      type="text"
                      required
                      defaultValue={teamToEdit.name}
                      placeholder={lang === 'id' ? 'Nama divisi staf' : 'Division or department name'}
                      className="w-full rounded border border-line px-3 py-2 sm:py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Deskripsi Tim (Opsional)' : 'Team Description (Optional)'}
                    </label>
                    <textarea
                      name="description"
                      rows={3}
                      defaultValue={teamToEdit.description}
                      placeholder={lang === 'id' ? 'Tuliskan deskripsi peran tim...' : 'Enter team role description...'}
                      className="w-full rounded border border-line px-3 py-2 sm:py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => { setShowEditModal(false); setTeamToEdit(null); }}
                      className="flex-1 sm:flex-none rounded-md border border-line px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={updating}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                    >
                      {updating ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{trans('loading')}</span>
                        </>
                      ) : (
                        <span>{trans('btnSave')}</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ADD MEMBER MODAL */}
          {showAddMemberModal && selectedTeam && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
              <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl bg-white p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-sm sm:text-base font-bold text-ink flex items-center gap-2">
                    <UserPlus size={16} className="text-accent sm:hidden" />
                    <UserPlus size={18} className="text-accent hidden sm:block" />
                    {trans('teamMemberAdd')}
                  </h3>
                  <button onClick={() => setShowAddMemberModal(false)} className="text-ink/40 hover:text-ink p-1 -mr-1">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleAddMember} className="flex flex-col gap-4">
                  <p className="text-xs text-ink/65 leading-relaxed">
                    {lang === 'id'
                      ? `Pilih anggota yang akan ditambahkan ke tim ${selectedTeam.name}`
                      : `Select a member to add to the team ${selectedTeam.name}`}
                  </p>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">{lang === 'id' ? 'Pilih Staf' : 'Select Staff'}</label>
                    {assignableUsers.length === 0 ? (
                      <div className="rounded border border-yellow-100 bg-yellow-50/50 p-3 text-xs text-yellow-800 flex items-start gap-2">
                        <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                        <span>
                          {lang === 'id'
                            ? 'Tidak ada staf baru yang tersedia untuk ditambahkan.'
                            : 'No new staff members available to add.'}
                        </span>
                      </div>
                    ) : (
                      <select
                        name="userId"
                        className="w-full h-10 sm:h-10 rounded border border-line px-3 text-sm focus:border-accent focus:outline-none bg-white"
                        defaultValue=""
                      >
                        <option value="" disabled>-- {lang === 'id' ? 'Pilih operator' : 'Select operator'} --</option>
                        {assignableUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.role.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddMemberModal(false)}
                      className="flex-1 sm:flex-none rounded-md border border-line px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    {assignableUsers.length > 0 && (
                      <button
                        type="submit"
                        disabled={addingMember}
                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white hover:bg-accent/90 disabled:opacity-60 transition-colors"
                      >
                        {addingMember ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>{trans('loading')}</span>
                          </>
                        ) : (
                          <span>{trans('btnAdd')}</span>
                        )}
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* HRD NOTES MODAL */}
          {showHRDNotesModal && isHRD && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
              <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-white p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-sm sm:text-base font-bold text-ink flex items-center gap-2">
                    <StickyNote size={16} className="text-accent sm:hidden" />
                    <StickyNote size={18} className="text-accent hidden sm:block" />
                    {lang === 'id' ? 'Tambah Catatan HRD' : 'Add HRD Note'}
                  </h3>
                  <button
                    onClick={() => {
                      setShowHRDNotesModal(false);
                      setHrdNoteContent('');
                      setHrdNoteTargetId(null);
                    }}
                    className="text-ink/40 hover:text-ink transition-colors p-1 -mr-1"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreateHRDNote} className="flex flex-col gap-4">
                  <p className="text-xs text-ink/65 leading-relaxed">
                    {lang === 'id'
                      ? 'Catatan bersifat privat untuk HRD dan tidak mengirim notifikasi.'
                      : 'Notes are private to HRD and do not send notifications.'}
                  </p>

                  {/* Target Type Selection */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Tipe Target' : 'Target Type'}
                    </label>
                    <div className="flex gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setHrdNoteTargetType('team');
                          setHrdNoteTargetId(null);
                        }}
                        className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 rounded-md border px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                          hrdNoteTargetType === 'team'
                            ? 'border-accent bg-accent/5 text-accent'
                            : 'border-line bg-white text-ink/70 hover:bg-surface'
                        }`}
                      >
                        <Briefcase size={14} />
                        {lang === 'id' ? 'Tim' : 'Team'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHrdNoteTargetType('user');
                          setHrdNoteTargetId(null);
                        }}
                        className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 rounded-md border px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                          hrdNoteTargetType === 'user'
                            ? 'border-accent bg-accent/5 text-accent'
                            : 'border-line bg-white text-ink/70 hover:bg-surface'
                        }`}
                      >
                        <Users size={14} />
                        {lang === 'id' ? 'Anggota' : 'Member'}
                      </button>
                    </div>
                  </div>

                  {/* Target Selection */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Pilih Target' : 'Select Target'}
                    </label>
                    {hrdNoteTargetType === 'team' ? (
                      <select
                        value={hrdNoteTargetId ?? ''}
                        onChange={(e) => setHrdNoteTargetId(e.target.value ? Number(e.target.value) : null)}
                        className="w-full h-10 rounded-md border border-line px-3 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                      >
                        <option value="">-- {lang === 'id' ? 'Pilih Tim' : 'Select Team'} --</option>
                        {teams.map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.name} ({team.members?.length ?? 0} {lang === 'id' ? 'anggota' : 'members'})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={hrdNoteTargetId ?? ''}
                        onChange={(e) => setHrdNoteTargetId(e.target.value ? Number(e.target.value) : null)}
                        className="w-full h-10 rounded-md border border-line px-3 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink"
                      >
                        <option value="">-- {lang === 'id' ? 'Pilih Anggota' : 'Select Member'} --</option>
                        {allUsers
                          .filter((u) => u.is_active)
                          .map((user) => (
                            <option key={user.id} value={user.id}>
                              {user.name} ({user.role.toUpperCase()})
                            </option>
                          ))}
                      </select>
                    )}
                  </div>

                  {/* Note Content */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Isi Catatan' : 'Note Content'}
                    </label>
                    <textarea
                      value={hrdNoteContent}
                      onChange={(e) => setHrdNoteContent(e.target.value)}
                      rows={4}
                      placeholder={
                        lang === 'id'
                          ? 'Contoh: Response time CS-A tinggi minggu ini, perlu ditinjau...'
                          : 'Example: CS-A response time is high this week, needs review...'
                      }
                      className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-1 focus:ring-accent/35 bg-white text-ink resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowHRDNotesModal(false);
                        setHrdNoteContent('');
                        setHrdNoteTargetId(null);
                      }}
                      className="flex-1 sm:flex-none rounded-md border border-line px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creatingHRDNote || !hrdNoteContent.trim() || !hrdNoteTargetId}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
                    >
                      {creatingHRDNote ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{trans('loading')}</span>
                        </>
                      ) : (
                        <span>{lang === 'id' ? 'Simpan Catatan' : 'Save Note'}</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </RoleGate>
    </DashboardShell>
  );
}
