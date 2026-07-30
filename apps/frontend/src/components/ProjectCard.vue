<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import type { TProjectListItemResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { FolderKanbanIcon, ListChecksIcon } from "@lucide/vue";

const props = defineProps<{
  project: TProjectListItemResponse;
}>();

const emit = defineEmits<{
  edit: [project: TProjectListItemResponse];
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
    // no manual refresh needed — projectStore.archiveProject() already
    // refetches the current page/search/sort internally, same pattern as
    // teamStore.deleteTeam(); Pinia reactivity updates every consumer of
    // projectStore.projects, including this card's own parent list.
    await projectStore.archiveProject(props.project._id);
  } catch {
    // projectStore.error already set
  }
}
</script>

<template>
  <Card
    class="p-5 flex flex-col gap-4 hover:shadow-md transition-shadow"
    :class="{ 'opacity-70': project.status === 'archived' }"
  >
    <div class="flex items-start justify-between gap-2">
      <div
        class="flex min-w-0 items-center gap-3 cursor-pointer"
        @click="openProject"
      >
        <div
          class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
        >
          <FolderKanbanIcon class="size-4.5" />
        </div>
        <div class="min-w-0">
          <h3 class="flex items-center gap-2 font-semibold text-base truncate">
            <span class="truncate">{{ project.title }}</span>
            <Badge
              v-if="project.status === 'archived'"
              variant="secondary"
              class="shrink-0"
            >
              Archived
            </Badge>
            <Badge
              v-else
              variant="outline"
              class="shrink-0 text-status-done border-status-done/40"
            >
              Active
            </Badge>
          </h3>
          <p class="text-xs text-muted-foreground truncate">
            Owner: {{ project.ownerName }}
          </p>
        </div>
      </div>

      <div v-if="canManage" class="flex shrink-0 gap-1.5" @click.stop>
        <Button type="button" variant="outline" size="xs" @click="handleEdit">
          Edit
        </Button>
        <Button
          v-if="project.status === 'active'"
          type="button"
          variant="ghost"
          size="xs"
          class="text-destructive"
          @click="archiveDialogOpen = true"
        >
          Archive
        </Button>
      </div>
    </div>

    <p
      v-if="project.description"
      class="text-sm text-muted-foreground line-clamp-2 cursor-pointer"
      @click="openProject"
    >
      {{ project.description }}
    </p>

    <div
      class="flex items-center gap-3 text-sm text-muted-foreground cursor-pointer"
      @click="openProject"
    >
      <span class="flex items-center gap-1">
        <ListChecksIcon class="size-3.5" />
        {{ project.taskCount }}
      </span>
      <span class="font-mono text-xs">
        {{ new Date(project.createdAt).toLocaleDateString() }}
      </span>
    </div>

    <ConfirmDialog
      v-model:open="archiveDialogOpen"
      description="Archive this project? It will be hidden from the default list."
      confirm-text="Archive"
      @confirm="confirmArchive"
    />
  </Card>
</template>
