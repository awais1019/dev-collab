import { ref, computed } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type {
  TTeamResponse,
  TTeamListItemResponse,
  CreateTeamInput,
  UpdateTeamInput,
} from "@dev-collab/shared";
import {
  fetchTeamsRequest,
  fetchTeamByIdRequest,
  createTeamRequest,
  updateTeamRequest,
  deleteTeamRequest,
  addMemberRequest,
  removeMemberRequest,
  updateMemberRoleRequest,
} from "../services/team.service.js";
import { useAuthStore } from "./auth.store.js";

// the store's own default when a caller omits pageSize — see fetchTeams'
// reset-not-preserve comment below for why this needs a name.
const DEFAULT_PAGE_SIZE = 20;

export const useTeamStore = defineStore("team", () => {
  const teams = ref<TTeamListItemResponse[]>([]);
  const total = ref(0);
  const page = ref(1);
  const pageSize = ref(DEFAULT_PAGE_SIZE);
  const currentTeam = ref<TTeamResponse | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  // starts false so views can gate their skeleton on `loading || !hasLoaded`
  // — loading alone starts false too, and onMounted fires after the first
  // render, so a plain `v-if="loading"` briefly renders the EMPTY state
  // first (e.g. "You're not part of any teams yet.") before the skeleton.
  const hasLoaded = ref(false);
  // remembers the last search/pageSize/sort used, so create/update/delete
  // can refetch the current page+filter+sort instead of hand-mutating the
  // array — optimistic array surgery doesn't compose safely with a
  // server-side total/page (an insert might not even belong on the current
  // page, and a stale total is worse than one extra request for this small
  // list).
  let lastSearch: string | undefined;
  let lastSortBy: "name" | "createdAt" | "projectCount" | "memberCount" =
    "createdAt";
  let lastSortOrder: "asc" | "desc" = "desc";

  const currentUserRoleInCurrentTeam = computed(() => {
    const authStore = useAuthStore();
    if (!currentTeam.value || !authStore.user) return null;

    const membership = currentTeam.value.members.find((m) => {
      const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
      return memberUserId === authStore.user!.id;
    });

    return membership?.role ?? null;
  });

  async function fetchTeams(opts?: {
    search?: string;
    page?: number;
    pageSize?: number;
    sortBy?: "name" | "createdAt" | "projectCount" | "memberCount";
    sortOrder?: "asc" | "desc";
  }) {
    loading.value = true;
    error.value = null;
    lastSearch = opts?.search;
    if (opts?.sortBy) lastSortBy = opts.sortBy;
    if (opts?.sortOrder) lastSortOrder = opts.sortOrder;
    // reset, don't preserve — an omitted pageSize means "this view's
    // default," not "whatever the last view asked for." Dashboard's team
    // picker requests pageSize:100; without this reset, TeamListView's own
    // mount fetch (which omits pageSize) silently inherited 100 and its
    // Pagination control (gated on total > pageSize) stopped appearing.
    pageSize.value = opts?.pageSize ?? DEFAULT_PAGE_SIZE;
    try {
      const res = await fetchTeamsRequest({
        search: opts?.search,
        page: opts?.page ?? 1,
        pageSize: pageSize.value,
        sortBy: lastSortBy,
        sortOrder: lastSortOrder,
      });
      teams.value = res.teams;
      total.value = res.total;
      page.value = res.page;
      pageSize.value = res.pageSize;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load teams";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
      hasLoaded.value = true;
    }
  }

  // re-fetches the current page+search+sort — see the note above
  // `lastSearch`.
  async function refetchCurrentPage() {
    const opts = {
      search: lastSearch,
      pageSize: pageSize.value,
      sortBy: lastSortBy,
      sortOrder: lastSortOrder,
    };
    await fetchTeams({ ...opts, page: page.value });
    // deleting the last item on a page past the first leaves that page
    // beyond the end of the list — the server echoes back the requested
    // page with an empty array, so the view would render its "nothing
    // yet" empty state even though earlier pages still have data. Clamp
    // and fetch once more. fetchTeams never clamps on its own, so this
    // can't recurse.
    const lastPage = Math.max(1, Math.ceil(total.value / pageSize.value));
    if (page.value > lastPage) await fetchTeams({ ...opts, page: lastPage });
  }

  async function fetchTeamById(id: string) {
    // navigating between two teams' pages otherwise keeps the PREVIOUS
    // team's name/members on screen while the new one loads, since the
    // loading guard elsewhere is `loading && !currentTeam`.
    if (currentTeam.value?._id !== id) currentTeam.value = null;
    loading.value = true;
    error.value = null;
    try {
      currentTeam.value = await fetchTeamByIdRequest(id);
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load team";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
  }

  // called from authStore.logout() — without this, teams/currentTeam from
  // the previous session stay populated until a view happens to refetch,
  // so logging in as a different user briefly shows the last user's teams.
  function reset() {
    teams.value = [];
    total.value = 0;
    page.value = 1;
    pageSize.value = DEFAULT_PAGE_SIZE;
    currentTeam.value = null;
    loading.value = false;
    error.value = null;
    hasLoaded.value = false;
  }

  async function createTeam(input: CreateTeamInput) {
    error.value = null;
    try {
      const team = await createTeamRequest(input);
      await refetchCurrentPage();
      toast.success("Team created");
      return team;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to create team";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function updateTeam(id: string, input: UpdateTeamInput) {
    error.value = null;
    try {
      const updated = await updateTeamRequest(id, input);
      await refetchCurrentPage();
      if (currentTeam.value?._id === id) currentTeam.value = updated;
      toast.success("Team updated");
      return updated;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to update team";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function deleteTeam(id: string) {
    error.value = null;
    try {
      await deleteTeamRequest(id);
      await refetchCurrentPage();
      if (currentTeam.value?._id === id) currentTeam.value = null;
      toast.success("Team deleted");
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to delete team";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function addMember(
    teamId: string,
    userId: string,
    role: "admin" | "member" = "member",
  ) {
    error.value = null;
    try {
      const updated = await addMemberRequest(teamId, { userId, role });
      if (currentTeam.value?._id === teamId) currentTeam.value = updated;
      toast.success("Member added");
      return updated;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to add member";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function removeMember(teamId: string, userId: string) {
    error.value = null;
    try {
      const updated = await removeMemberRequest(teamId, userId);
      if (currentTeam.value?._id === teamId) currentTeam.value = updated;
      toast.success("Member removed");
      return updated;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to remove member";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function updateMemberRole(
    teamId: string,
    userId: string,
    role: "admin" | "member",
  ) {
    error.value = null;
    try {
      const updated = await updateMemberRoleRequest(teamId, userId, { role });
      if (currentTeam.value?._id === teamId) currentTeam.value = updated;
      toast.success(
        role === "admin"
          ? "Member promoted to admin"
          : "Member demoted to member",
      );
      return updated;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to change member role";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  return {
    teams,
    total,
    page,
    pageSize,
    currentTeam,
    loading,
    error,
    hasLoaded,
    currentUserRoleInCurrentTeam,
    fetchTeams,
    fetchTeamById,
    createTeam,
    updateTeam,
    deleteTeam,
    addMember,
    removeMember,
    updateMemberRole,
    reset,
  };
});
