import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type {
  TProjectResponse,
  TProjectListItemResponse,
  CreateProjectInput,
  UpdateProjectInput,
} from "@dev-collab/shared";
import {
  fetchTeamProjectsRequest,
  fetchProjectByIdRequest,
  createProjectRequest,
  updateProjectRequest,
  archiveProjectRequest,
} from "../services/project.service.js";

type SortBy = "title" | "createdAt" | "taskCount";
type SortOrder = "asc" | "desc";

export const useProjectStore = defineStore("project", () => {
  const projects = ref<TProjectListItemResponse[]>([]);
  const total = ref(0);
  const page = ref(1);
  const pageSize = ref(20);
  const currentProject = ref<TProjectResponse | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  // NOTE: no "current user role" computed here — permission checks reuse
  // teamStore.currentUserRoleInCurrentTeam, this store doesn't re-derive it.

  // remembers the last teamId/search/sort/includeArchived used, so create/
  // update/archive can refetch the current page+filter — same pattern as
  // team.store.ts's lastSearch/lastSortBy/lastSortOrder. Projects is always
  // team-scoped, so teamId has to be remembered too (Teams' own list has
  // no such scope).
  let lastTeamId: string | undefined;
  let lastSearch: string | undefined;
  let lastSortBy: SortBy = "createdAt";
  let lastSortOrder: SortOrder = "desc";
  let lastIncludeArchived = false;

  async function fetchTeamProjects(
    teamId: string,
    opts?: {
      search?: string;
      page?: number;
      pageSize?: number;
      sortBy?: SortBy;
      sortOrder?: SortOrder;
      includeArchived?: boolean;
    },
  ) {
    loading.value = true;
    error.value = null;
    lastTeamId = teamId;
    lastSearch = opts?.search;
    if (opts?.sortBy) lastSortBy = opts.sortBy;
    if (opts?.sortOrder) lastSortOrder = opts.sortOrder;
    if (opts?.includeArchived !== undefined)
      lastIncludeArchived = opts.includeArchived;
    if (opts?.pageSize) pageSize.value = opts.pageSize;
    try {
      const res = await fetchTeamProjectsRequest(teamId, {
        search: opts?.search,
        page: opts?.page ?? 1,
        pageSize: pageSize.value,
        sortBy: lastSortBy,
        sortOrder: lastSortOrder,
        includeArchived: lastIncludeArchived,
      });
      projects.value = res.projects;
      total.value = res.total;
      page.value = res.page;
      pageSize.value = res.pageSize;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load projects";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
  }

  // re-fetches the current team+page+search+sort+archived filter — see the
  // note above `lastTeamId`.
  function refetchCurrentPage() {
    if (!lastTeamId) return Promise.resolve();
    return fetchTeamProjects(lastTeamId, {
      search: lastSearch,
      page: page.value,
      sortBy: lastSortBy,
      sortOrder: lastSortOrder,
      includeArchived: lastIncludeArchived,
    });
  }

  async function fetchProjectById(id: string) {
    loading.value = true;
    error.value = null;
    try {
      currentProject.value = await fetchProjectByIdRequest(id);
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load project";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
  }

  async function createProject(teamId: string, input: CreateProjectInput) {
    error.value = null;
    try {
      const project = await createProjectRequest(teamId, input);
      await refetchCurrentPage();
      toast.success("Project created");
      return project;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to create project";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function updateProject(id: string, input: UpdateProjectInput) {
    error.value = null;
    try {
      const updated = await updateProjectRequest(id, input);
      await refetchCurrentPage();
      if (currentProject.value?._id === id) currentProject.value = updated;
      toast.success("Project updated");
      return updated;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to update project";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function archiveProject(id: string) {
    error.value = null;
    try {
      const updated = await archiveProjectRequest(id);
      await refetchCurrentPage();
      if (currentProject.value?._id === id) currentProject.value = updated;
      toast.success("Project archived");
      return updated;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to archive project";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  return {
    projects,
    total,
    page,
    pageSize,
    currentProject,
    loading,
    error,
    fetchTeamProjects,
    refetchCurrentPage,
    fetchProjectById,
    createProject,
    updateProject,
    archiveProject,
  };
});
