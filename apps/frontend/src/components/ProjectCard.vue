<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import type { TProjectResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";

const props = defineProps<{
  project: TProjectResponse;
}>();

const emit = defineEmits<{
  edit: [project: TProjectResponse];
  changed: [];
}>();

const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();

// UI-convenience only — hides buttons the backend would reject anyway.
// Real enforcement is assertCanManageProject() in project.service.ts (backend):
// owner-OR-team-admin, same OR check, not re-derived here.
const canManage = computed(
  () =>
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    props.project.owner === authStore.user?.id,
);

function openProject() {
  router.push(`/projects/${props.project._id}`);
}

function handleEdit() {
  emit("edit", props.project);
}

async function handleArchive() {
  if (
    !confirm("Archive this project? It will be hidden from the default list.")
  )
    return;
  try {
    await projectStore.archiveProject(props.project._id);
    emit("changed");
  } catch {
    // projectStore.error already set
  }
}
</script>

<template>
  <div
    class="border rounded-lg p-4 cursor-pointer hover:bg-gray-50 transition"
    @click="openProject"
  >
    <div class="flex justify-between items-start">
      <div>
        <h3 class="font-semibold">
          {{ project.title }}
          <span
            v-if="project.status === 'archived'"
            class="text-xs text-gray-500 border rounded px-1.5 py-0.5 ml-2 align-middle"
          >
            archived
          </span>
        </h3>
        <p v-if="project.description" class="text-sm text-gray-500">
          {{ project.description }}
        </p>
      </div>

      <div v-if="canManage" class="flex gap-2 shrink-0" @click.stop>
        <button class="text-blue-600 text-sm" @click="handleEdit">Edit</button>
        <button
          v-if="project.status === 'active'"
          class="text-red-500 text-sm"
          @click="handleArchive"
        >
          Archive
        </button>
      </div>
    </div>
  </div>
</template>
