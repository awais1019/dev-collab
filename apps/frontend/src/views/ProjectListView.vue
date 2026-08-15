<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDebounceFn } from "@vueuse/core";
import type { TProjectListItemResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import ProjectCard from "../components/ProjectCard.vue";
import ProjectFormModal from "../components/ProjectFormModal.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import ViewToggle from "../components/ViewToggle.vue";
import SortControl from "../components/SortControl.vue";
import CardGridSkeleton from "../components/skeletons/CardGridSkeleton.vue";
import TableSkeleton from "../components/skeletons/TableSkeleton.vue";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import PageHeader from "../components/PageHeader.vue";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "../components/ui/pagination";
import {
  SearchIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ArrowUpDownIcon,
  FolderKanbanIcon,
  SearchXIcon,
} from "@lucide/vue";

type SortField = "title" | "createdAt" | "taskCount";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();

const teamId = route.params.teamId as string;

const viewMode = ref<"list" | "grid">("grid");
const searchInput = ref("");
const showArchived = ref(false);

// title defaults to A-Z on first click, everything else (dates, counts)
// defaults to "biggest/most-recent first" — same convention TeamListView
// established.
const sortBy = ref<SortField>("createdAt");
const sortOrder = ref<"asc" | "desc">("desc");

const showFormModal = ref(false);
const editingProject = ref<TProjectListItemResponse | null>(null);

function currentFetchOpts(page: number) {
  return {
    search: searchInput.value,
    page,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
    includeArchived: showArchived.value,
  };
}

async function loadProjects(page = 1) {
  await projectStore.fetchTeamProjects(teamId, currentFetchOpts(page));
}

// debounced, and always goes through the real backend search param — never
// a client-side filter over an already-fetched page.
const debouncedSearch = useDebounceFn(() => {
  loadProjects(1);
}, 300);

function handleSearchInput() {
  debouncedSearch();
}

function clearSearch() {
  searchInput.value = "";
  loadProjects(1);
}

function handlePageChange(newPage: number) {
  loadProjects(newPage);
}

function applySort(field: SortField) {
  if (sortBy.value === field) {
    sortOrder.value = sortOrder.value === "asc" ? "desc" : "asc";
  } else {
    sortBy.value = field;
    sortOrder.value = field === "title" ? "asc" : "desc";
  }
  loadProjects(1);
}

function handleSortFieldChange(field: string) {
  applySort(field as SortField);
}

function handleSortOrderChange(order: "asc" | "desc") {
  sortOrder.value = order;
  loadProjects(1);
}

const sortOptions = [
  { value: "title", label: "Title" },
  { value: "createdAt", label: "Created Date" },
  { value: "taskCount", label: "Task Count" },
];

async function handleToggleArchived() {
  showArchived.value = !showArchived.value;
  await loadProjects(1);
}

const hasMultiplePages = computed(
  () => projectStore.total > projectStore.pageSize,
);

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

function openEditModal(project: TProjectListItemResponse) {
  editingProject.value = project;
  showFormModal.value = true;
}

function closeModal() {
  showFormModal.value = false;
  editingProject.value = null;
}

function openProject(projectId: string) {
  router.push(`/projects/${projectId}`);
}

// UI-convenience only, same OR check as ProjectCard.vue's `canManage`
// computed (owner-OR-team-admin) — reused verbatim here since the table
// view renders rows directly rather than through ProjectCard. Real
// enforcement is assertCanManageProject() in project.service.ts (backend).
function canManageProject(project: TProjectListItemResponse) {
  return (
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    project.owner === authStore.user?.id
  );
}

const archiveDialogOpen = ref(false);
const pendingArchiveProjectId = ref<string | null>(null);

function requestArchiveProject(projectId: string) {
  pendingArchiveProjectId.value = projectId;
  archiveDialogOpen.value = true;
}

async function confirmArchiveProject() {
  archiveDialogOpen.value = false;
  const projectId = pendingArchiveProjectId.value;
  pendingArchiveProjectId.value = null;
  if (!projectId) return;
  try {
    await projectStore.archiveProject(projectId);
  } catch {
    // projectStore.error already set
  }
}
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto">
    <PageHeader title="Projects">
      <label class="flex items-center gap-2 text-sm text-muted-foreground">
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
      class="text-muted-foreground"
    >
      No team selected.
    </p>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div class="relative w-full sm:w-72">
          <SearchIcon
            class="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          />
          <Input
            v-model="searchInput"
            placeholder="Search by title or owner name..."
            class="pl-8"
            @input="handleSearchInput"
          />
        </div>
        <div class="flex items-center gap-3">
          <span class="text-sm text-muted-foreground">
            {{ projectStore.total }} project{{
              projectStore.total === 1 ? "" : "s"
            }}
          </span>
          <SortControl
            :field="sortBy"
            :order="sortOrder"
            :options="sortOptions"
            @update:field="handleSortFieldChange"
            @update:order="handleSortOrderChange"
          />
          <ViewToggle v-model="viewMode" />
        </div>
      </div>

      <CardGridSkeleton
        v-if="
          (teamStore.loading || projectStore.loading) && viewMode === 'grid'
        "
        :count="3"
        :cols="1"
        height="h-36"
      />
      <TableSkeleton
        v-else-if="teamStore.loading || projectStore.loading"
        :columns="6"
        :rows="5"
      />

      <div
        v-else-if="projectStore.projects.length === 0 && searchInput"
        class="flex flex-col items-center gap-3 py-16 text-center"
      >
        <SearchXIcon class="size-10 text-muted-foreground" />
        <p class="text-sm text-muted-foreground">
          No projects match "{{ searchInput }}".
        </p>
        <Button variant="outline" size="sm" @click="clearSearch">
          Clear search
        </Button>
      </div>
      <div
        v-else-if="projectStore.projects.length === 0"
        class="flex flex-col items-center gap-3 py-16 text-center"
      >
        <FolderKanbanIcon class="size-10 text-muted-foreground" />
        <p class="text-sm text-muted-foreground">
          No projects yet. Create one to get started.
        </p>
      </div>

      <template v-else>
        <div v-if="viewMode === 'grid'" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ProjectCard
            v-for="project in projectStore.projects"
            :key="project._id"
            :project="project"
            @edit="openEditModal"
          />
        </div>

        <div v-else>
          <!-- sm and up: real table. Same auto-layout-table truncation fix
          as TeamMemberList.vue/TaskListView.vue. -->
          <div
            class="hidden overflow-hidden rounded-lg border shadow-sm sm:block"
          >
            <div class="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow class="bg-muted hover:bg-muted">
                    <TableHead class="p-0">
                      <button
                        type="button"
                        class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                        @click="applySort('title')"
                      >
                        Title
                        <ArrowUpIcon
                          v-if="sortBy === 'title' && sortOrder === 'asc'"
                          class="size-3.5"
                        />
                        <ArrowDownIcon
                          v-else-if="sortBy === 'title'"
                          class="size-3.5"
                        />
                        <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                      </button>
                    </TableHead>
                    <TableHead
                      class="max-w-40 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                      >Owner</TableHead
                    >
                    <TableHead
                      class="w-[1%] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                      >Status</TableHead
                    >
                    <TableHead class="w-[1%] p-0">
                      <button
                        type="button"
                        class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                        @click="applySort('taskCount')"
                      >
                        Tasks
                        <ArrowUpIcon
                          v-if="sortBy === 'taskCount' && sortOrder === 'asc'"
                          class="size-3.5"
                        />
                        <ArrowDownIcon
                          v-else-if="sortBy === 'taskCount'"
                          class="size-3.5"
                        />
                        <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                      </button>
                    </TableHead>
                    <TableHead class="w-[1%] p-0">
                      <button
                        type="button"
                        class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                        @click="applySort('createdAt')"
                      >
                        Created
                        <ArrowUpIcon
                          v-if="sortBy === 'createdAt' && sortOrder === 'asc'"
                          class="size-3.5"
                        />
                        <ArrowDownIcon
                          v-else-if="sortBy === 'createdAt'"
                          class="size-3.5"
                        />
                        <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                      </button>
                    </TableHead>
                    <TableHead
                      class="w-[1%] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    ></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="project in projectStore.projects"
                    :key="project._id"
                    class="cursor-pointer even:bg-muted/40 hover:bg-accent transition-colors"
                    :class="{ 'opacity-70': project.status === 'archived' }"
                    @click="openProject(project._id)"
                  >
                    <TableCell
                      class="max-w-0 w-full truncate px-4 py-3.5 font-medium"
                      >{{ project.title }}</TableCell
                    >
                    <TableCell class="max-w-40 truncate px-4 py-3.5">{{
                      project.ownerName
                    }}</TableCell>
                    <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                      <Badge
                        v-if="project.status === 'archived'"
                        variant="secondary"
                      >
                        Archived
                      </Badge>
                      <Badge
                        v-else
                        variant="outline"
                        class="text-status-done border-status-done/40"
                      >
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">{{
                      project.taskCount
                    }}</TableCell>
                    <TableCell
                      class="w-[1%] whitespace-nowrap px-4 py-3.5 font-mono text-xs"
                    >
                      {{ new Date(project.createdAt).toLocaleDateString() }}
                    </TableCell>
                    <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                      <div
                        v-if="canManageProject(project)"
                        class="flex items-center justify-end gap-1"
                        @click.stop
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          @click="openEditModal(project)"
                        >
                          Edit
                        </Button>
                        <Button
                          v-if="project.status === 'active'"
                          type="button"
                          variant="ghost"
                          size="xs"
                          class="text-destructive"
                          @click="requestArchiveProject(project._id)"
                        >
                          Archive
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>

          <!-- below sm: stacked cards, not a horizontally-scrolling table —
          same pattern as TeamMemberList.vue/TaskListView.vue. Note "grid"
          view mode (ProjectCard.vue) already looks like this at every
          width; this only covers the "list" toggle on narrow screens. -->
          <ul
            class="divide-y overflow-hidden rounded-lg border shadow-sm sm:hidden"
          >
            <li
              v-for="project in projectStore.projects"
              :key="project._id"
              class="cursor-pointer space-y-2 p-3 active:bg-accent"
              :class="{ 'opacity-70': project.status === 'archived' }"
              @click="openProject(project._id)"
            >
              <div class="flex items-start justify-between gap-2">
                <p class="min-w-0 flex-1 truncate font-medium">
                  {{ project.title }}
                </p>
                <div
                  v-if="canManageProject(project)"
                  class="flex shrink-0 items-center gap-1"
                  @click.stop
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    @click="openEditModal(project)"
                  >
                    Edit
                  </Button>
                  <Button
                    v-if="project.status === 'active'"
                    type="button"
                    variant="ghost"
                    size="xs"
                    class="text-destructive"
                    @click="requestArchiveProject(project._id)"
                  >
                    Archive
                  </Button>
                </div>
              </div>
              <div
                class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
              >
                <Badge v-if="project.status === 'archived'" variant="secondary">
                  Archived
                </Badge>
                <Badge
                  v-else
                  variant="outline"
                  class="text-status-done border-status-done/40"
                >
                  Active
                </Badge>
                <span class="min-w-0 truncate">{{ project.ownerName }}</span>
                <span class="shrink-0">{{ project.taskCount }} tasks</span>
                <span class="font-mono shrink-0">{{
                  new Date(project.createdAt).toLocaleDateString()
                }}</span>
              </div>
            </li>
          </ul>
        </div>

        <!-- page-number pagination reflecting the real backend total — same
        pattern as TeamListView.vue, not the admin views' cursor "Load more". -->
        <Pagination
          v-if="hasMultiplePages"
          v-slot="{ page: paginationPage }"
          :total="projectStore.total"
          :items-per-page="projectStore.pageSize"
          :page="projectStore.page"
          :sibling-count="1"
          show-edges
          class="mt-6"
          @update:page="handlePageChange"
        >
          <PaginationContent v-slot="{ items }">
            <PaginationPrevious />
            <template v-for="(item, index) in items" :key="index">
              <PaginationItem
                v-if="item.type === 'page'"
                :value="item.value"
                :is-active="item.value === paginationPage"
              >
                {{ item.value }}
              </PaginationItem>
              <PaginationEllipsis v-else :index="index" />
            </template>
            <PaginationNext />
          </PaginationContent>
        </Pagination>
      </template>
    </template>

    <ProjectFormModal
      v-if="showFormModal"
      :team-id="teamId"
      :project="editingProject"
      @close="closeModal"
      @saved="closeModal"
    />

    <ConfirmDialog
      v-model:open="archiveDialogOpen"
      description="Archive this project? It will be hidden from the default list."
      confirm-text="Archive"
      @confirm="confirmArchiveProject"
    />
  </div>
</template>
