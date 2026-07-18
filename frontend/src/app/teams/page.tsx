'use client';

import { Briefcase, Eye, LogOut, Plus, ShieldAlert, Trash2, UserPlus, Users, X } from 'lucide-react';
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
  Team,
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
  const { lang, t: trans } = useTranslation();

  // API Queries & Mutations
  const { data: teamsData, isLoading: loadingTeams } = useGetTeamsQuery();
  const { data: usersData, isError: usersError } = useGetUsersQuery(undefined, {
    skip: !isWriteAllowed, // Only query users if user has permissions to assign members
  });

  const [createTeam, { isLoading: creating }] = useCreateTeamMutation();
  const [updateTeam, { isLoading: updating }] = useUpdateTeamMutation();
  const [deleteTeam] = useDeleteTeamMutation();
  const [addMember, { isLoading: addingMember }] = useAddMemberMutation();
  const [removeMember] = useRemoveTeamMemberMutation();

  // Component States
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [teamToEdit, setTeamToEdit] = useState<Team | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const teams = teamsData?.data ?? [];
  const allUsers = usersData?.data ?? [];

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

    try {
      await deleteTeam(id).unwrap();
      if (selectedTeamId === id) setSelectedTeamId(null);
      setNotice(lang === 'id' ? 'Tim berhasil dihapus.' : 'Team deleted successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal menghapus tim.' : 'Failed to delete team.'));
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

    try {
      await removeMember({ teamId: selectedTeamId, userId }).unwrap();
      setNotice(lang === 'id' ? 'Anggota berhasil dikeluarkan dari tim.' : 'Member removed from team successfully.');
    } catch (err) {
      setError(getErrorMessage(err, lang === 'id' ? 'Gagal mengeluarkan anggota.' : 'Failed to remove member.'));
    }
  }

  return (
    <DashboardShell>
      <RoleGate>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={lang === 'id' ? 'Organisasi' : 'Organization'}
            title={trans('teamTitle')}
            description={trans('teamDesc')}
            actions={
              isWriteAllowed ? (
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
              ) : undefined
            }
          />

          {notice ? <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div> : null}
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

          <section className="grid gap-6 xl:grid-cols-[1fr_420px]">
            {/* Left panel: Teams list */}
            <div className="rounded-md border border-line bg-white shadow-sm">
              <div className="border-b border-line px-5 py-4">
                <h2 className="text-base font-semibold text-ink">{lang === 'id' ? 'Daftar Tim' : 'Team List'}</h2>
                <p className="mt-1 text-sm text-ink/65">
                  {lang === 'id' ? 'Pilih tim untuk melihat anggota departemen.' : 'Select a team to view department members.'}
                </p>
              </div>

              <div className="p-5">
                {loadingTeams ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TeamCardSkeleton />
                    <TeamCardSkeleton />
                    <TeamCardSkeleton />
                    <TeamCardSkeleton />
                  </div>
                ) : null}
                {!loadingTeams && teams.length === 0 ? (
                  <div className="text-sm text-ink/60 py-8 text-center">
                    {lang === 'id' ? 'Belum ada tim yang terdaftar.' : 'No registered teams found.'}
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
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
                        className={`cursor-pointer rounded-lg border p-4 shadow-sm transition-all hover:border-accent/40 ${
                          isSelected ? 'border-accent bg-accent/5 ring-1 ring-accent' : 'border-line bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                            <Briefcase size={18} />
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
                                onClick={() => handleDeleteTeam(team.id)}
                                className="rounded p-1 text-ink/40 hover:bg-red-50 hover:text-red-600"
                                title={lang === 'id' ? 'Hapus Tim' : 'Delete Team'}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <h3 className="mt-3 font-semibold text-ink">{team.name}</h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink/60">
                          {team.description || (lang === 'id' ? 'Tidak ada deskripsi.' : 'No description.')}
                        </p>

                        <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-accent">
                          <Users size={14} />
                          <span>{membersCount} {lang === 'id' ? 'Anggota' : 'Members'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right panel: Team Members */}
            <div className="rounded-md border border-line bg-white shadow-sm">
              {selectedTeam ? (
                <div className="flex flex-col h-full">
                  <div className="flex items-center justify-between border-b border-line px-5 py-4">
                    <div>
                      <h2 className="text-base font-semibold text-ink">{selectedTeam.name}</h2>
                      <p className="mt-1 text-xs text-ink/65">{lang === 'id' ? 'Anggota Departemen' : 'Department Members'}</p>
                    </div>
                    {isWriteAllowed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setShowAddMemberModal(true);
                        }}
                        className="flex h-9 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs font-medium text-ink/75 hover:bg-surface shadow-xs"
                      >
                        <UserPlus size={14} /> {lang === 'id' ? 'Tambah' : 'Add'}
                      </button>
                    ) : null}
                  </div>

                  <div className="divide-y divide-line">
                    {(!selectedTeam.members || selectedTeam.members.length === 0) ? (
                      <div className="px-5 py-8 text-center text-sm text-ink/55">
                        {lang === 'id' ? 'Tim ini belum memiliki anggota.' : 'This team has no members yet.'}
                      </div>
                    ) : null}
                    {selectedTeam.members?.map((member) => (
                      <div key={member.id} className="flex items-center justify-between px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-white text-xs font-bold">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-ink">{member.name}</p>
                            <p className="text-xs text-ink/65">{member.email}</p>
                          </div>
                        </div>

                        {isWriteAllowed ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-red-100 text-red-500 hover:bg-red-50"
                            title={lang === 'id' ? 'Hapus dari Tim' : 'Remove from Team'}
                          >
                            <Trash2 size={13} />
                          </button>
                        ) : (
                          <span className="text-[10px] text-ink/40 font-semibold uppercase">{member.role}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex h-full min-h-64 flex-col items-center justify-center p-6 text-center text-ink/50">
                  <Users size={32} className="text-ink/35 mb-2" />
                  <p className="text-sm">
                    {lang === 'id' ? 'Pilih tim di samping untuk melihat anggota.' : 'Select a team on the left to view members.'}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* CREATE TEAM MODAL */}
          {showCreateModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Briefcase size={18} className="text-accent" />
                    {lang === 'id' ? 'Buat Tim Baru' : 'Create New Team'}
                  </h3>
                  <button onClick={() => setShowCreateModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreateTeam} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('teamFormName')}</label>
                    <input
                      name="name"
                      type="text"
                      required
                      placeholder={lang === 'id' ? 'Nama divisi staf' : 'Division or department name'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Deskripsi Tim (Opsional)' : 'Team Description (Optional)'}
                    </label>
                    <textarea
                      name="description"
                      rows={3}
                      placeholder={lang === 'id' ? 'Tuliskan deskripsi peran tim...' : 'Enter team role description...'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90"
                    >
                      {creating ? trans('loading') : trans('btnSave')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* EDIT TEAM MODAL */}
          {showEditModal && teamToEdit && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Briefcase size={18} className="text-accent" />
                    {lang === 'id' ? 'Edit Informasi Tim' : 'Edit Team Information'}
                  </h3>
                  <button onClick={() => { setShowEditModal(false); setTeamToEdit(null); }} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleUpdateTeam} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">{trans('teamFormName')}</label>
                    <input
                      name="name"
                      type="text"
                      required
                      defaultValue={teamToEdit.name}
                      placeholder={lang === 'id' ? 'Nama divisi staf' : 'Division or department name'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink/75">
                      {lang === 'id' ? 'Deskripsi Tim (Opsional)' : 'Team Description (Optional)'}
                    </label>
                    <textarea
                      name="description"
                      rows={3}
                      defaultValue={teamToEdit.description}
                      placeholder={lang === 'id' ? 'Tuliskan deskripsi peran tim...' : 'Enter team role description...'}
                      className="rounded border border-line px-3 py-1.5 text-sm focus:border-accent focus:outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4 mt-2">
                    <button
                      type="button"
                      onClick={() => { setShowEditModal(false); setTeamToEdit(null); }}
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={updating}
                      className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90"
                    >
                      {updating ? trans('loading') : trans('btnSave')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ADD MEMBER MODAL */}
          {showAddMemberModal && selectedTeam && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <UserPlus size={18} className="text-accent" />
                    {trans('teamMemberAdd')}
                  </h3>
                  <button onClick={() => setShowAddMemberModal(false)} className="text-ink/40 hover:text-ink">
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleAddMember} className="flex flex-col gap-4">
                  <p className="text-xs text-ink/65 leading-relaxed">
                    {lang === 'id' 
                      ? `Pilih anggota yang akan ditambahkan ke tim ${selectedTeam.name}` 
                      : `Select a member to add to the team ${selectedTeam.name}`}
                  </p>

                  <div className="flex flex-col gap-1">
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
                        className="h-10 rounded border border-line px-3 text-sm focus:border-accent focus:outline-none bg-white"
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
                      className="rounded-md border border-line px-4 py-2 text-xs font-semibold hover:bg-surface"
                    >
                      {trans('btnCancel')}
                    </button>
                    {assignableUsers.length > 0 && (
                      <button
                        type="submit"
                        disabled={addingMember}
                        className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90"
                      >
                        {addingMember ? trans('loading') : trans('btnAdd')}
                      </button>
                    )}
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
