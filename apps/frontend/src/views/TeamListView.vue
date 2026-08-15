<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useDebounceFn } from "@vueuse/core";
import { useAuthStore } from "../stores/auth.store.ts";
import { useTeamStore } from "../stores/team.store.ts";
import TeamCard from "../components/TeamCard.vue";
import TeamFormModal from "../components/TeamFormModal.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import ViewToggle from "../components/ViewToggle.vue";
import SortControl from "../components/SortControl.vue";
import CardGridSkeleton from "../components/skeletons/CardGridSkeleton.vue";
import TableSkeleton from "../components/skeletons/TableSkeleton.vue";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import {
  SearchIcon,
  UsersIcon,
  MoreVerticalIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ArrowUpDownIcon,
  UsersRoundIcon,
  SearchXIcon,
} from "@lucide/vue";

type SortField = "name" | "createdAt" | "projectCount" | "memberCount";

const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();
const showCreateModal = ref(false);

// list/grid is Teams-specific state, but ViewToggle.vue itself is generic
// — the same component is meant to be reused for Projects next.
const viewMode = ref<"list" | "grid">("grid");

const searchInput = ref("");

// name defaults to A-Z on first click, everything else (dates, counts)
// defaults to "biggest/most-recent first" — the natural admin-dashboard
// reading for each field.
const sortBy = ref<SortField>("createdAt");
const sortOrder = ref<"asc" | "desc">("desc");

// debounced, and always goes through the real backend search param — never
// a client-side filter over an already-fetched page (that's the deliberate
// exception made for Dashboard's small team picker only, not here).
const debouncedSearch = useDebounceFn(() => {
  teamStore.fetchTeams({
    search: searchInput.value,
    page: 1,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
  });
}, 300);

function handleSearchInput() {
  debouncedSearch();
}

function clearSearch() {
  searchInput.value = "";
  teamStore.fetchTeams({
    page: 1,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
  });
}

function handlePageChange(newPage: number) {
  teamStore.fetchTeams({
    search: searchInput.value,
    page: newPage,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
  });
}

// shared by the List view's clickable column headers and the Grid view's
// Select + toggle button — same sort state drives both.
function applySort(field: SortField) {
  if (sortBy.value === field) {
    sortOrder.value = sortOrder.value === "asc" ? "desc" : "asc";
  } else {
    sortBy.value = field;
    sortOrder.value = field === "name" ? "asc" : "desc";
  }
  teamStore.fetchTeams({
    search: searchInput.value,
    page: 1,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
  });
}

// SortControl (shown in both view modes) drives the same refs/refetch as
// the List view's clickable column headers above.
function handleSortFieldChange(field: string) {
  applySort(field as SortField);
}

function handleSortOrderChange(order: "asc" | "desc") {
  sortOrder.value = order;
  teamStore.fetchTeams({
    search: searchInput.value,
    page: 1,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
  });
}

const sortOptions = [
  { value: "name", label: "Team Name" },
  { value: "createdAt", label: "Created Date" },
  { value: "projectCount", label: "Projects" },
  { value: "memberCount", label: "Members" },
];

const hasMultiplePages = computed(() => teamStore.total > teamStore.pageSize);

function openTeam(teamId: string) {
  router.push(`/teams/${teamId}/projects`);
}

function openMembers(teamId: string) {
  router.push(`/teams/${teamId}/members`);
}

const deleteDialogOpen = ref(false);
const pendingDeleteTeamId = ref<string | null>(null);

function requestDeleteTeam(teamId: string) {
  pendingDeleteTeamId.value = teamId;
  deleteDialogOpen.value = true;
}

async function confirmDeleteTeam() {
  deleteDialogOpen.value = false;
  const teamId = pendingDeleteTeamId.value;
  pendingDeleteTeamId.value = null;
  if (!teamId) return;
  try {
    await teamStore.deleteTeam(teamId);
  } catch {
    // teamStore.error already set
  }
}

onMounted(() => {
  teamStore.fetchTeams();
});
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto">
    <PageHeader title="My Teams">
      <Button size="sm" @click="showCreateModal = true">+ New Team</Button>
    </PageHeader>

    <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
      <div class="relative w-full sm:w-72">
        <SearchIcon
          class="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
        />
        <Input
          v-model="searchInput"
          placeholder="Search by team or admin name..."
          class="pl-8"
          @input="handleSearchInput"
        />
      </div>
      <div class="flex items-center gap-3">
        <span class="text-sm text-muted-foreground">
          {{ teamStore.total }} team{{ teamStore.total === 1 ? "" : "s" }}
        </span>
        <!-- shown in both List and Grid — List also has clickable column
        headers, but this makes sorting discoverable without needing the
        table to be visible, and gives Grid its only sort affordance. -->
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
      v-if="teamStore.loading && viewMode === 'grid'"
      :count="4"
    />
    <TableSkeleton v-else-if="teamStore.loading" :columns="6" :rows="5" />

    <div
      v-else-if="teamStore.teams.length === 0 && searchInput"
      class="flex flex-col items-center gap-3 py-16 text-center"
    >
      <SearchXIcon class="size-10 text-muted-foreground" />
      <p class="text-sm text-muted-foreground">
        No teams match "{{ searchInput }}".
      </p>
      <Button variant="outline" size="sm" @click="clearSearch">
        Clear search
      </Button>
    </div>
    <div
      v-else-if="teamStore.teams.length === 0"
      class="flex flex-col items-center gap-3 py-16 text-center"
    >
      <UsersRoundIcon class="size-10 text-muted-foreground" />
      <p class="text-sm text-muted-foreground">
        You're not part of any teams yet. Create one to get started.
      </p>
    </div>

    <template v-else>
      <div v-if="viewMode === 'grid'" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TeamCard
          v-for="team in teamStore.teams"
          :key="team._id"
          :team="team"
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
                      @click="applySort('name')"
                    >
                      Name
                      <ArrowUpIcon
                        v-if="sortBy === 'name' && sortOrder === 'asc'"
                        class="size-3.5"
                      />
                      <ArrowDownIcon
                        v-else-if="sortBy === 'name'"
                        class="size-3.5"
                      />
                      <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                    </button>
                  </TableHead>
                  <TableHead
                    class="max-w-40 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >Admin</TableHead
                  >
                  <TableHead class="w-[1%] p-0">
                    <button
                      type="button"
                      class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                      @click="applySort('projectCount')"
                    >
                      Projects
                      <ArrowUpIcon
                        v-if="sortBy === 'projectCount' && sortOrder === 'asc'"
                        class="size-3.5"
                      />
                      <ArrowDownIcon
                        v-else-if="sortBy === 'projectCount'"
                        class="size-3.5"
                      />
                      <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                    </button>
                  </TableHead>
                  <TableHead class="w-[1%] p-0">
                    <button
                      type="button"
                      class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                      @click="applySort('memberCount')"
                    >
                      Members
                      <ArrowUpIcon
                        v-if="sortBy === 'memberCount' && sortOrder === 'asc'"
                        class="size-3.5"
                      />
                      <ArrowDownIcon
                        v-else-if="sortBy === 'memberCount'"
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
                  v-for="team in teamStore.teams"
                  :key="team._id"
                  class="cursor-pointer even:bg-muted/40 hover:bg-accent transition-colors"
                  @click="openTeam(team._id)"
                >
                  <TableCell
                    class="max-w-0 w-full truncate px-4 py-3.5 font-medium"
                    >{{ team.name }}</TableCell
                  >
                  <TableCell class="max-w-40 truncate px-4 py-3.5">{{
                    team.ownerName
                  }}</TableCell>
                  <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">{{
                    team.projectCount
                  }}</TableCell>
                  <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">{{
                    team.memberCount
                  }}</TableCell>
                  <TableCell
                    class="w-[1%] whitespace-nowrap px-4 py-3.5 font-mono text-xs"
                  >
                    {{ new Date(team.createdAt).toLocaleDateString() }}
                  </TableCell>
                  <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                    <div
                      class="flex items-center justify-end gap-1"
                      @click.stop
                    >
                      <button
                        class="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                        aria-label="View members"
                        @click="openMembers(team._id)"
                      >
                        <UsersIcon class="size-4" />
                      </button>
                      <DropdownMenu v-if="team.owner === authStore.user?.id">
                        <DropdownMenuTrigger as-child>
                          <button
                            class="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                            aria-label="Team actions"
                          >
                            <MoreVerticalIcon class="size-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            variant="destructive"
                            @click="requestDeleteTeam(team._id)"
                          >
                            Delete Team
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>

        <!-- below sm: stacked cards, not a horizontally-scrolling table —
        same pattern as TeamMemberList.vue/TaskListView.vue. Note "grid"
        view mode (TeamCard.vue) already looks like this at every width;
        this only covers the "list" toggle on narrow screens. -->
        <ul
          class="divide-y overflow-hidden rounded-lg border shadow-sm sm:hidden"
        >
          <li
            v-for="team in teamStore.teams"
            :key="team._id"
            class="cursor-pointer space-y-2 p-3 active:bg-accent"
            @click="openTeam(team._id)"
          >
            <div class="flex items-start justify-between gap-2">
              <p class="min-w-0 flex-1 truncate font-medium">
                {{ team.name }}
              </p>
              <div class="flex shrink-0 items-center gap-1" @click.stop>
                <button
                  class="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                  aria-label="View members"
                  @click="openMembers(team._id)"
                >
                  <UsersIcon class="size-4" />
                </button>
                <DropdownMenu v-if="team.owner === authStore.user?.id">
                  <DropdownMenuTrigger as-child>
                    <button
                      class="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                      aria-label="Team actions"
                    >
                      <MoreVerticalIcon class="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      @click="requestDeleteTeam(team._id)"
                    >
                      Delete Team
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <div
              class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
            >
              <span class="min-w-0 truncate">Admin: {{ team.ownerName }}</span>
              <span class="shrink-0">{{ team.projectCount }} projects</span>
              <span class="shrink-0">{{ team.memberCount }} members</span>
              <span class="font-mono shrink-0">{{
                new Date(team.createdAt).toLocaleDateString()
              }}</span>
            </div>
          </li>
        </ul>
      </div>

      <!-- page-number pagination reflecting the real backend total — a
      deliberate divergence from the admin views' cursor "Load more"
      append pattern, not an inconsistency. -->
      <Pagination
        v-if="hasMultiplePages"
        v-slot="{ page }"
        :total="teamStore.total"
        :items-per-page="teamStore.pageSize"
        :page="teamStore.page"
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
              :is-active="item.value === page"
            >
              {{ item.value }}
            </PaginationItem>
            <PaginationEllipsis v-else :index="index" />
          </template>
          <PaginationNext />
        </PaginationContent>
      </Pagination>
    </template>

    <TeamFormModal
      v-if="showCreateModal"
      @close="showCreateModal = false"
      @created="showCreateModal = false"
    />

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this team? This will also delete all its projects, tasks, and comments. This cannot be undone."
      @confirm="confirmDeleteTeam"
    />
  </div>
</template>
