<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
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
const taskStore = useTaskStore();

type Crumb = { label: string; to?: string };

// max depth is 4 (Teams > Team > Project > Task). There's no team-detail
// route (removed — member management and delete moved into the Teams list
// itself), so a Team crumb never links back to a "team home" page; it
// either isn't a link at all (already on that team's Projects) or links to
// the team's Projects list (the closest thing to a team home page that
// still exists).
// Renders nothing on non-nested routes (Dashboard, Admin, the flat Teams
// list, auth pages).
const crumbs = computed<Crumb[]>(() => {
  const name = route.name as string;

  if (name === "team-projects") {
    return teamStore.currentTeam ? [{ label: teamStore.currentTeam.name }] : [];
  }

  if (name === "team-members") {
    return teamStore.currentTeam
      ? [
          { label: "Teams", to: "/teams" },
          {
            label: teamStore.currentTeam.name,
            to: `/teams/${teamStore.currentTeam._id}/projects`,
          },
          { label: "Members" },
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
        to: `/teams/${project.team}/projects`,
      });
    }
    list.push({ label: project.title });
    return list;
  }

  if (name === "task-detail") {
    const task = taskStore.currentTask;
    if (!task) return [];
    const project = projectStore.currentProject;
    const list: Crumb[] = [{ label: "Teams", to: "/teams" }];
    if (teamStore.currentTeam) {
      list.push({
        label: teamStore.currentTeam.name,
        to: `/teams/${teamStore.currentTeam._id}/projects`,
      });
    }
    if (project) {
      list.push({ label: project.title, to: `/projects/${project._id}` });
    }
    list.push({ label: task.title });
    return list;
  }

  return [];
});
</script>

<template>
  <Breadcrumb v-if="crumbs.length" class="min-w-0">
    <!-- flex-nowrap keeps this a single row (wrapping to multiple rows would
    blow out the top bar's height) — but that means every crumb MUST be able
    to shrink below its own min-content width, or the browser's flex-shrink
    algorithm squeezes each one down to its single longest word and wraps
    the rest, which is what happened before this fix (a long team name
    rendered as a ~12-line, 80px-wide column). `min-w-0` on each item plus a
    `max-w-*` + `truncate` on the label is what actually fixes it: the label
    gets a real resolved width to ellipsis against instead of being freely
    compressible text. -->
    <BreadcrumbList class="flex-nowrap min-w-0">
      <template v-for="(crumb, i) in crumbs" :key="i">
        <BreadcrumbItem class="min-w-0 shrink">
          <BreadcrumbLink
            v-if="crumb.to"
            as-child
            class="truncate max-w-24 sm:max-w-40"
          >
            <router-link :to="crumb.to">{{ crumb.label }}</router-link>
          </BreadcrumbLink>
          <BreadcrumbPage v-else class="truncate max-w-24 sm:max-w-40">{{
            crumb.label
          }}</BreadcrumbPage>
        </BreadcrumbItem>
        <BreadcrumbSeparator v-if="i < crumbs.length - 1" class="shrink-0" />
      </template>
    </BreadcrumbList>
  </Breadcrumb>
</template>
