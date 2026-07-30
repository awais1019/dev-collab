<script setup lang="ts">
import { ref, computed } from "vue";
import { useRouter } from "vue-router";
import type { TTeamListItemResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Card } from "./ui/card";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { UsersIcon, FolderKanbanIcon, MoreVerticalIcon } from "@lucide/vue";

const props = defineProps<{
  team: TTeamListItemResponse;
}>();

const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();

// same owner-only gate the old TeamDetailView.vue's Delete Team button used.
const isOwner = computed(() => props.team.owner === authStore.user?.id);

// there's no avatar image field on Team — an initials badge stands in,
// same idea as a user avatar fallback, just derived from the team name.
const initials = computed(() =>
  props.team.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join(""),
);

function openTeam() {
  router.push(`/teams/${props.team._id}/projects`);
}

function openMembers() {
  router.push(`/teams/${props.team._id}/members`);
}

const deleteDialogOpen = ref(false);

async function confirmDeleteTeam() {
  deleteDialogOpen.value = false;
  try {
    await teamStore.deleteTeam(props.team._id);
  } catch {
    // teamStore.error already set
  }
}
</script>

<template>
  <Card class="p-5 flex flex-col gap-4 hover:shadow-md transition-shadow">
    <div class="flex items-start justify-between gap-2">
      <div
        class="flex min-w-0 items-center gap-3 cursor-pointer"
        @click="openTeam"
      >
        <Avatar class="size-10 shrink-0">
          <AvatarFallback
            class="bg-primary text-primary-foreground font-medium"
          >
            {{ initials }}
          </AvatarFallback>
        </Avatar>
        <div class="min-w-0">
          <h3 class="font-semibold text-base truncate">{{ team.name }}</h3>
          <p class="text-xs text-muted-foreground truncate">
            Admin: {{ team.ownerName }}
          </p>
        </div>
      </div>
      <DropdownMenu v-if="isOwner">
        <DropdownMenuTrigger as-child>
          <button
            class="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-accent"
            aria-label="Team actions"
            @click.stop
          >
            <MoreVerticalIcon class="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" @click.stop>
          <DropdownMenuItem
            variant="destructive"
            @click="deleteDialogOpen = true"
          >
            Delete Team
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <div
      class="flex items-center gap-3 text-sm text-muted-foreground cursor-pointer"
      @click="openTeam"
    >
      <span class="flex items-center gap-1">
        <UsersIcon class="size-3.5" />
        {{ team.memberCount }}
      </span>
      <span class="flex items-center gap-1">
        <FolderKanbanIcon class="size-3.5" />
        {{ team.projectCount }}
      </span>
      <span class="font-mono text-xs">
        {{ new Date(team.createdAt).toLocaleDateString() }}
      </span>
    </div>

    <Button
      type="button"
      variant="outline"
      size="xs"
      class="self-start"
      @click.stop="openMembers"
    >
      <UsersIcon class="size-3.5" />
      Members
    </Button>

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this team? This will also delete all its projects, tasks, and comments. This cannot be undone."
      @confirm="confirmDeleteTeam"
    />
  </Card>
</template>
