<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import type { TProjectResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";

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

const archiveDialogOpen = ref(false);

async function confirmArchive() {
  archiveDialogOpen.value = false;
  try {
    await projectStore.archiveProject(props.project._id);
    emit("changed");
  } catch {
    // projectStore.error already set
  }
}
</script>

<template>
  <Card
    class="p-4 cursor-pointer hover:bg-gray-50 transition"
    @click="openProject"
  >
    <div class="flex justify-between items-start">
      <div>
        <h3 class="font-semibold">
          {{ project.title }}
          <Badge
            v-if="project.status === 'archived'"
            variant="secondary"
            class="ml-2 align-middle"
          >
            archived
          </Badge>
        </h3>
        <p v-if="project.description" class="text-sm text-gray-500">
          {{ project.description }}
        </p>
      </div>

      <div v-if="canManage" class="flex gap-2 shrink-0" @click.stop>
        <button class="text-primary text-sm" @click="handleEdit">Edit</button>
        <button
          v-if="project.status === 'active'"
          class="text-destructive text-sm"
          @click="archiveDialogOpen = true"
        >
          Archive
        </button>
      </div>
    </div>

    <ConfirmDialog
      v-model:open="archiveDialogOpen"
      description="Archive this project? It will be hidden from the default list."
      confirm-text="Archive"
      @confirm="confirmArchive"
    />
  </Card>
</template>
