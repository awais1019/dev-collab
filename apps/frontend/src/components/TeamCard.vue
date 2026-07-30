<script setup lang="ts">
import { useRouter } from "vue-router";
import type { TTeamResponse } from "@dev-collab/shared";
import { Card } from "./ui/card";

const props = defineProps<{
  team: TTeamResponse;
}>();

const router = useRouter();

function openTeam() {
  router.push(`/teams/${props.team._id}`);
}
</script>

<template>
  <Card
    class="p-4 cursor-pointer hover:bg-gray-50 transition"
    @click="openTeam"
  >
    <h3 class="font-semibold">{{ team.name }}</h3>
    <p class="text-sm text-gray-500">{{ team.members.length }} member(s)</p>
  </Card>
</template>
