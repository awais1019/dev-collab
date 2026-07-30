<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import type { TProjectResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import ProjectCard from "../components/ProjectCard.vue";
import ProjectFormModal from "../components/ProjectFormModal.vue";
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";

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
  <div class="p-4 sm:p-6 max-w-3xl mx-auto">
    <PageHeader title="Projects">
      <label class="flex items-center gap-2 text-sm text-gray-600">
        <input
          type="checkbox"
          :checked="showArchived"
          @change="handleToggleArchived"
        />
        Show archived
      </label>
      <Button size="sm" @click="openCreateModal">+ New Project</Button>
    </PageHeader>

    <p
      v-if="!teamStore.currentTeam && !teamStore.loading"
      class="text-gray-500"
    >
      No team selected.
    </p>
    <div
      v-else-if="teamStore.loading || projectStore.loading"
      class="grid gap-3"
    >
      <Skeleton v-for="i in 3" :key="i" class="h-20 w-full rounded-lg" />
    </div>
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
