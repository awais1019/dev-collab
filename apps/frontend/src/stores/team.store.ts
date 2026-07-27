import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import type { TTeamResponse, CreateTeamInput, UpdateTeamInput } from '@dev-collab/shared';
import {
  fetchTeamsRequest,
  fetchTeamByIdRequest,
  createTeamRequest,
  updateTeamRequest,
  deleteTeamRequest,
  addMemberRequest,
  removeMemberRequest,
} from '../services/team.service.js';
import { useAuthStore } from './auth.store.js';

export const useTeamStore = defineStore('team', () => {
  const teams = ref<TTeamResponse[]>([]);
  const currentTeam = ref<TTeamResponse | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const currentUserRoleInCurrentTeam = computed(() => {
    const authStore = useAuthStore();
    if (!currentTeam.value || !authStore.user) return null;

    const membership = currentTeam.value.members.find((m) => {
      const memberUserId = typeof m.user === 'string' ? m.user : m.user._id;
      return memberUserId === authStore.user!.id;
    });

    return membership?.role ?? null;
  });

  async function fetchTeams() {
    loading.value = true;
    error.value = null;
    try {
      teams.value = await fetchTeamsRequest();
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to load teams';
    } finally {
      loading.value = false;
    }
  }

  async function fetchTeamById(id: string) {
    loading.value = true;
    error.value = null;
    try {
      currentTeam.value = await fetchTeamByIdRequest(id);
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to load team';
    } finally {
      loading.value = false;
    }
  }

  async function createTeam(input: CreateTeamInput) {
    error.value = null;
    try {
      const team = await createTeamRequest(input);
      teams.value.push(team);
      return team;
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to create team';
      throw err;
    }
  }

  async function updateTeam(id: string, input: UpdateTeamInput) {
    error.value = null;
    try {
      const updated = await updateTeamRequest(id, input);
      const index = teams.value.findIndex((t) => t._id === id);
      if (index !== -1) teams.value[index] = updated;
      if (currentTeam.value?._id === id) currentTeam.value = updated;
      return updated;
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to update team';
      throw err;
    }
  }

  async function deleteTeam(id: string) {
    error.value = null;
    try {
      await deleteTeamRequest(id);
      teams.value = teams.value.filter((t) => t._id !== id);
      if (currentTeam.value?._id === id) currentTeam.value = null;
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to delete team';
      throw err;
    }
  }

  async function addMember(teamId: string, email: string) {
    error.value = null;
    try {
      const updated = await addMemberRequest(teamId, { email });
      if (currentTeam.value?._id === teamId) currentTeam.value = updated;
      return updated;
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to add member';
      throw err;
    }
  }

  async function removeMember(teamId: string, userId: string) {
    error.value = null;
    try {
      const updated = await removeMemberRequest(teamId, userId);
      if (currentTeam.value?._id === teamId) currentTeam.value = updated;
      return updated;
    } catch (err: any) {
      error.value = err.response?.data?.error ?? 'Failed to remove member';
      throw err;
    }
  }

  return {
    teams,
    currentTeam,
    loading,
    error,
    currentUserRoleInCurrentTeam,
    fetchTeams,
    fetchTeamById,
    createTeam,
    updateTeam,
    deleteTeam,
    addMember,
    removeMember,
  };
});