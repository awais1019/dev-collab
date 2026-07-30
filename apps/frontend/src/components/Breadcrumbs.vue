<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./ui/breadcrumb";

const route = useRoute();
const teamStore = useTeamStore();
const projectStore = useProjectStore();

type Crumb = { label: string; to?: string };

// max depth is Team > Project — there's no standalone task route (tasks
// render inline on ProjectDetailView), so this never needs a third level.
// Renders nothing on non-nested routes (Dashboard, Admin, the flat Teams
// list, auth pages).
const crumbs = computed<Crumb[]>(() => {
  const name = route.name as string;

  if (name === "team-detail") {
    return teamStore.currentTeam ? [{ label: teamStore.currentTeam.name }] : [];
  }

  if (name === "team-projects" || name === "team-analytics") {
    return teamStore.currentTeam
      ? [
          {
            label: teamStore.currentTeam.name,
            to: `/teams/${teamStore.currentTeam._id}`,
          },
        ]
      : [];
  }

  if (name === "project-detail") {
    const project = projectStore.currentProject;
    if (!project) return [];
    const list: Crumb[] = [];
    if (teamStore.currentTeam) {
      list.push({
        label: teamStore.currentTeam.name,
        to: `/teams/${project.team}`,
      });
    }
    list.push({ label: project.title });
    return list;
  }

  return [];
});
</script>

<template>
  <Breadcrumb v-if="crumbs.length">
    <BreadcrumbList class="flex-nowrap">
      <template v-for="(crumb, i) in crumbs" :key="i">
        <BreadcrumbItem>
          <BreadcrumbLink v-if="crumb.to" as-child>
            <router-link :to="crumb.to">{{ crumb.label }}</router-link>
          </BreadcrumbLink>
          <BreadcrumbPage v-else class="truncate max-w-40">{{
            crumb.label
          }}</BreadcrumbPage>
        </BreadcrumbItem>
        <BreadcrumbSeparator v-if="i < crumbs.length - 1" />
      </template>
    </BreadcrumbList>
  </Breadcrumb>
</template>
