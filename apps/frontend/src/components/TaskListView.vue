<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useDebounceFn } from "@vueuse/core";
import type { TTaskListItemResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import { useTaskPermissions } from "../lib/permissions.js";
import SortControl from "./SortControl.vue";
import TableSkeleton from "./skeletons/TableSkeleton.vue";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "./ui/pagination";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  SearchIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ArrowUpDownIcon,
  PaperclipIcon,
  MessageSquareIcon,
  SearchXIcon,
  ListTodoIcon,
  MoreVerticalIcon,
} from "@lucide/vue";

type SortField = "title" | "priority" | "dueDate" | "createdAt";
type StatusFilter = "todo" | "in-progress" | "done";

const props = defineProps<{
  projectId: string;
}>();

const emit = defineEmits<{
  edit: [task: TTaskListItemResponse];
}>();

const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const STATUS_LABELS: Record<StatusFilter, string> = {
  todo: "Todo",
  "in-progress": "In Progress",
  done: "Done",
};
const STATUS_DOT_STYLE: Record<StatusFilter, string> = {
  todo: "var(--status-todo)",
  "in-progress": "var(--status-in-progress)",
  done: "var(--status-done)",
};

const searchInput = ref("");
const statusFilter = ref<StatusFilter | "all">("all");
const sortBy = ref<SortField>("createdAt");
const sortOrder = ref<"asc" | "desc">("desc");

function currentFetchOpts(page: number) {
  return {
    search: searchInput.value,
    page,
    sortBy: sortBy.value,
    sortOrder: sortOrder.value,
    status: statusFilter.value === "all" ? undefined : statusFilter.value,
  };
}

async function loadTasks(page = 1) {
  await taskStore.fetchTasks(props.projectId, currentFetchOpts(page));
}

const debouncedSearch = useDebounceFn(() => {
  loadTasks(1);
}, 300);

function handleSearchInput() {
  debouncedSearch();
}

function clearSearch() {
  searchInput.value = "";
  loadTasks(1);
}

function handleStatusFilterChange(value: unknown) {
  if (typeof value !== "string") return;
  statusFilter.value = value as StatusFilter | "all";
  loadTasks(1);
}

function handlePageChange(newPage: number) {
  loadTasks(newPage);
}

function applySort(field: SortField) {
  if (sortBy.value === field) {
    sortOrder.value = sortOrder.value === "asc" ? "desc" : "asc";
  } else {
    sortBy.value = field;
    sortOrder.value = field === "title" ? "asc" : "desc";
  }
  loadTasks(1);
}

function handleSortFieldChange(field: string) {
  applySort(field as SortField);
}

function handleSortOrderChange(order: "asc" | "desc") {
  sortOrder.value = order;
  loadTasks(1);
}

const sortOptions = [
  { value: "title", label: "Title" },
  { value: "priority", label: "Priority" },
  { value: "dueDate", label: "Due Date" },
  { value: "createdAt", label: "Created Date" },
];

const hasMultiplePages = computed(() => taskStore.total > taskStore.pageSize);

onMounted(() => {
  loadTasks();
});

function openTask(taskId: string) {
  router.push(`/tasks/${taskId}`);
}

function assigneeNames(task: TTaskListItemResponse) {
  return task.assignees.map((id) => {
    const member = teamStore.currentTeam?.members.find((m) => {
      const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
      return memberUserId === id;
    });
    if (!member) return "Unknown User";
    return typeof member.user === "string" ? "Unknown User" : member.user.name;
  });
}

// UI-convenience only, same OR check as TaskCard.vue's `canManage`
// computed (team-admin OR assignee OR project-owner) — reused here since
// this table renders rows directly rather than through TaskCard. Real
// enforcement is assertCanManageTask() in task.service.ts (backend).
function canManageTask(task: TTaskListItemResponse) {
  return (
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    task.assignees.includes(authStore.user?.id ?? "") ||
    projectStore.currentProject?.owner === authStore.user?.id
  );
}

// team-admin OR project-owner only — gates Delete specifically, mirroring
// the backend's assertCanAdministerTask (task.service.ts); canManageTask
// above (assignee-inclusive) still gates Edit.
const { canAdministerTasks } = useTaskPermissions();

const deleteDialogOpen = ref(false);
const pendingDeleteTaskId = ref<string | null>(null);

function requestDeleteTask(taskId: string) {
  pendingDeleteTaskId.value = taskId;
  deleteDialogOpen.value = true;
}

async function confirmDeleteTask() {
  deleteDialogOpen.value = false;
  const taskId = pendingDeleteTaskId.value;
  pendingDeleteTaskId.value = null;
  if (!taskId) return;
  try {
    await taskStore.deleteTask(taskId);
  } catch {
    // taskStore.error already set
  }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
      <div class="relative w-full sm:w-72">
        <SearchIcon
          class="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
        />
        <Input
          v-model="searchInput"
          placeholder="Search by title or description..."
          class="pl-8"
          @input="handleSearchInput"
        />
      </div>
      <div class="flex items-center gap-3">
        <span class="text-sm text-muted-foreground">
          {{ taskStore.total }} task{{ taskStore.total === 1 ? "" : "s" }}
        </span>
        <Select
          :model-value="statusFilter"
          @update:model-value="handleStatusFilterChange"
        >
          <SelectTrigger class="w-36" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="todo">Todo</SelectItem>
            <SelectItem value="in-progress">In Progress</SelectItem>
            <SelectItem value="done">Done</SelectItem>
          </SelectContent>
        </Select>
        <SortControl
          :field="sortBy"
          :order="sortOrder"
          :options="sortOptions"
          @update:field="handleSortFieldChange"
          @update:order="handleSortOrderChange"
        />
      </div>
    </div>

    <TableSkeleton v-if="taskStore.loading" :columns="8" :rows="5" />

    <div
      v-else-if="taskStore.tasks.length === 0 && searchInput"
      class="flex flex-col items-center gap-3 py-16 text-center"
    >
      <SearchXIcon class="size-10 text-muted-foreground" />
      <p class="text-sm text-muted-foreground">
        No tasks match "{{ searchInput }}".
      </p>
      <Button variant="outline" size="sm" @click="clearSearch">
        Clear search
      </Button>
    </div>
    <div
      v-else-if="taskStore.tasks.length === 0"
      class="flex flex-col items-center gap-3 py-16 text-center"
    >
      <ListTodoIcon class="size-10 text-muted-foreground" />
      <p class="text-sm text-muted-foreground">
        No tasks yet. Create one to get started.
      </p>
    </div>

    <template v-else>
      <!-- sm and up: real table. Same auto-layout-table fix as
      TeamMemberList.vue — max-w-0 w-full + truncate on the Title column
      (the only unbounded column) so it absorbs the leftover width instead
      of the whole row growing to fit; every other column gets
      w-[1%] whitespace-nowrap so it claims only its content's width. -->
      <div class="hidden overflow-hidden rounded-lg border shadow-sm sm:block">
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
                  class="w-[1%] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >Status</TableHead
                >
                <TableHead class="w-[1%] p-0">
                  <button
                    type="button"
                    class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                    @click="applySort('priority')"
                  >
                    Priority
                    <ArrowUpIcon
                      v-if="sortBy === 'priority' && sortOrder === 'asc'"
                      class="size-3.5"
                    />
                    <ArrowDownIcon
                      v-else-if="sortBy === 'priority'"
                      class="size-3.5"
                    />
                    <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                  </button>
                </TableHead>
                <TableHead
                  class="max-w-48 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >Assignee</TableHead
                >
                <TableHead class="w-[1%] p-0">
                  <button
                    type="button"
                    class="flex w-full items-center gap-1 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                    @click="applySort('dueDate')"
                  >
                    Due Date
                    <ArrowUpIcon
                      v-if="sortBy === 'dueDate' && sortOrder === 'asc'"
                      class="size-3.5"
                    />
                    <ArrowDownIcon
                      v-else-if="sortBy === 'dueDate'"
                      class="size-3.5"
                    />
                    <ArrowUpDownIcon v-else class="size-3.5 opacity-40" />
                  </button>
                </TableHead>
                <TableHead
                  class="w-[1%] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >Attachments</TableHead
                >
                <TableHead
                  class="w-[1%] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >Comments</TableHead
                >
                <TableHead
                  class="w-[1%] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                ></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="task in taskStore.tasks"
                :key="task._id"
                class="cursor-pointer even:bg-muted/40 hover:bg-accent transition-colors"
                @click="openTask(task._id)"
              >
                <TableCell
                  class="max-w-0 w-full truncate px-4 py-3.5 font-medium"
                  >{{ task.title }}</TableCell
                >
                <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                  <Badge variant="outline" class="text-xs">
                    <span
                      class="size-2 rounded-full shrink-0"
                      :style="{
                        backgroundColor: STATUS_DOT_STYLE[task.status],
                      }"
                    />
                    {{ STATUS_LABELS[task.status] }}
                  </Badge>
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                  <Badge variant="outline" class="text-xs"
                    >P{{ task.priority }}</Badge
                  >
                </TableCell>
                <TableCell class="max-w-48 truncate px-4 py-3.5 text-sm">
                  {{ assigneeNames(task).join(", ") || "—" }}
                </TableCell>
                <TableCell
                  class="w-[1%] whitespace-nowrap px-4 py-3.5 font-mono text-xs"
                >
                  {{
                    task.dueDate
                      ? new Date(task.dueDate).toLocaleDateString()
                      : "—"
                  }}
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                  <span class="flex items-center gap-1 text-sm">
                    <PaperclipIcon class="size-3.5 text-muted-foreground" />
                    {{ task.attachmentCount }}
                  </span>
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                  <span class="flex items-center gap-1 text-sm">
                    <MessageSquareIcon class="size-3.5 text-muted-foreground" />
                    {{ task.commentCount }}
                  </span>
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                  <div
                    v-if="canManageTask(task) || canAdministerTasks"
                    class="flex items-center justify-end gap-1"
                    @click.stop
                  >
                    <Button
                      v-if="canManageTask(task)"
                      type="button"
                      variant="outline"
                      size="xs"
                      @click="emit('edit', task)"
                    >
                      Edit
                    </Button>
                    <Button
                      v-if="canAdministerTasks"
                      type="button"
                      variant="ghost"
                      size="xs"
                      class="text-destructive"
                      @click="requestDeleteTask(task._id)"
                    >
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      <!-- below sm: stacked cards instead of a horizontally-scrolling
      8-column table (which would require sideways scrolling to reach
      Edit/Delete) — same pattern as TeamMemberList.vue. -->
      <ul
        class="divide-y overflow-hidden rounded-lg border shadow-sm sm:hidden"
      >
        <li
          v-for="task in taskStore.tasks"
          :key="task._id"
          class="cursor-pointer space-y-2 p-3 active:bg-accent"
          @click="openTask(task._id)"
        >
          <div class="flex items-start justify-between gap-2">
            <p class="min-w-0 flex-1 truncate font-medium">
              {{ task.title }}
            </p>
            <DropdownMenu v-if="canManageTask(task) || canAdministerTasks">
              <DropdownMenuTrigger as-child>
                <button
                  type="button"
                  class="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                  aria-label="Task actions"
                  @click.stop
                >
                  <MoreVerticalIcon class="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" @click.stop>
                <DropdownMenuItem
                  v-if="canManageTask(task)"
                  @click="emit('edit', task)"
                >
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  v-if="canAdministerTasks"
                  variant="destructive"
                  @click="requestDeleteTask(task._id)"
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="outline" class="text-xs">
              <span
                class="size-2 rounded-full shrink-0"
                :style="{ backgroundColor: STATUS_DOT_STYLE[task.status] }"
              />
              {{ STATUS_LABELS[task.status] }}
            </Badge>
            <Badge variant="outline" class="text-xs"
              >P{{ task.priority }}</Badge
            >
          </div>
          <div
            class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
          >
            <span class="min-w-0 truncate">{{
              assigneeNames(task).join(", ") || "Unassigned"
            }}</span>
            <span v-if="task.dueDate" class="font-mono shrink-0">{{
              new Date(task.dueDate).toLocaleDateString()
            }}</span>
            <span class="flex shrink-0 items-center gap-1">
              <PaperclipIcon class="size-3.5" />
              {{ task.attachmentCount }}
            </span>
            <span class="flex shrink-0 items-center gap-1">
              <MessageSquareIcon class="size-3.5" />
              {{ task.commentCount }}
            </span>
          </div>
        </li>
      </ul>

      <!-- page-number pagination reflecting the real backend total — same
      pattern as TeamListView/ProjectListView. -->
      <Pagination
        v-if="hasMultiplePages"
        v-slot="{ page: paginationPage }"
        :total="taskStore.total"
        :items-per-page="taskStore.pageSize"
        :page="taskStore.page"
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

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this task? This cannot be undone."
      @confirm="confirmDeleteTask"
    />
  </div>
</template>
