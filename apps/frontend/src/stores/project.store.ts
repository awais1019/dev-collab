import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type {
  TProjectResponse,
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

export const useProjectStore = defineStore("project", () => {
  const projects = ref<TProjectResponse[]>([]);
  const currentProject = ref<TProjectResponse | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  // NOTE: no "current user role" computed here — permission checks reuse
  // teamStore.currentUserRoleInCurrentTeam, this store doesn't re-derive it.

  async function fetchTeamProjects(teamId: string, includeArchived = false) {
    loading.value = true;
    error.value = null;
    try {
      projects.value = await fetchTeamProjectsRequest(teamId, includeArchived);
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load projects";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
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
      projects.value.push(project);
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
      const index = projects.value.findIndex((p) => p._id === id);
      if (index !== -1) projects.value[index] = updated;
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
      const index = projects.value.findIndex((p) => p._id === id);
      if (index !== -1) projects.value[index] = updated;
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
    currentProject,
    loading,
    error,
    fetchTeamProjects,
    fetchProjectById,
    createProject,
    updateProject,
    archiveProject,
  };
});
