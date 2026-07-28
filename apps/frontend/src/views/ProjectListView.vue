<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import type { TProjectResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import ProjectCard from "../components/ProjectCard.vue";
import ProjectFormModal from "../components/ProjectFormModal.vue";

const route = useRoute();
const teamStore = useTeamStore();
const projectStore = useProjectStore();

const teamId = route.params.teamId as string;

const showArchived = ref(false);
const showFormModal = ref(false);
const editingProject = ref<TProjectResponse | null>(null);

async function loadProjects() {
  await projectStore.fetchTeamProjects(teamId, showArchived.value);
}

onMounted(async () => {
  // currentTeam may be empty on a direct navigation/refresh — load it first
  // so permission checks (owner/admin) in ProjectCard have team membership to read.
  if (!teamStore.currentTeam || teamStore.currentTeam._id !== teamId) {
    await teamStore.fetchTeamById(teamId);
  }
  if (teamStore.currentTeam) {
    await loadProjects();
  }
});

function openCreateModal() {
  editingProject.value = null;
  showFormModal.value = true;
}

function openEditModal(project: TProjectResponse) {
  editingProject.value = project;
  showFormModal.value = true;
}

function closeModal() {
  showFormModal.value = false;
  editingProject.value = null;
}

async function handleToggleArchived() {
  showArchived.value = !showArchived.value;
  // always a server refetch — never filter the already-fetched list client-side
  await loadProjects();
}
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-xl font-semibold">Projects</h1>
      <div class="flex items-center gap-4">
        <label class="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            :checked="showArchived"
            @change="handleToggleArchived"
          />
          Show archived
        </label>
        <button
          class="bg-blue-600 text-white px-4 py-2 rounded text-sm"
          @click="openCreateModal"
        >
          + New Project
        </button>
      </div>
    </div>

    <p
      v-if="!teamStore.currentTeam && !teamStore.loading"
      class="text-gray-500"
    >
      No team selected.
    </p>
    <p
      v-else-if="teamStore.loading || projectStore.loading"
      class="text-gray-500"
    >
      Loading projects...
    </p>
    <p v-else-if="teamStore.error" class="text-red-500">
      {{ teamStore.error }}
    </p>
    <p v-else-if="projectStore.error" class="text-red-500">
      {{ projectStore.error }}
    </p>
    <p v-else-if="projectStore.projects.length === 0" class="text-gray-500">
      No projects yet. Create one to get started.
    </p>

    <div v-else class="grid gap-3">
      <ProjectCard
        v-for="project in projectStore.projects"
        :key="project._id"
        :project="project"
        @edit="openEditModal"
        @changed="loadProjects"
      />
    </div>

    <ProjectFormModal
      v-if="showFormModal"
      :team-id="teamId"
      :project="editingProject"
      @close="closeModal"
      @saved="closeModal"
    />
  </div>
</template>
