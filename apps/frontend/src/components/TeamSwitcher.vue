<script setup lang="ts">
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import type { TTeamResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { ChevronDownIcon, PlusIcon } from "@lucide/vue";

const emit = defineEmits<{
  navigate: [];
}>();

const router = useRouter();
const teamStore = useTeamStore();

onMounted(() => {
  if (teamStore.teams.length === 0) {
    teamStore.fetchTeams();
  }
});

// no dedicated "set current team" action exists in the store — selecting a
// team here navigates to its Projects list, whose existing onMounted guard
// (fetchTeamById) is what actually sets teamStore.currentTeam. Same pattern
// every team-scoped view already uses on direct navigation/refresh.
function selectTeam(team: TTeamResponse) {
  router.push(`/teams/${team._id}/projects`);
  emit("navigate");
}

function goToCreateTeam() {
  router.push("/teams");
  emit("navigate");
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <button
        class="flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-sm hover:bg-accent"
      >
        <span class="truncate">{{
          teamStore.currentTeam?.name ?? "Select team"
        }}</span>
        <ChevronDownIcon class="size-4 text-muted-foreground shrink-0" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" class="w-56">
      <DropdownMenuItem
        v-for="team in teamStore.teams"
        :key="team._id"
        @click="selectTeam(team)"
      >
        {{ team.name }}
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="teamStore.teams.length === 0"
        disabled
        class="text-muted-foreground"
      >
        No teams yet
      </DropdownMenuItem>
      <DropdownMenuItem @click="goToCreateTeam">
        <PlusIcon class="size-4" />
        Create a team
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
