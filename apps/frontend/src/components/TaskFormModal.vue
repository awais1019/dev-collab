<script setup lang="ts">
import { ref, computed } from "vue";
import { createTaskSchema, updateTaskSchema } from "@dev-collab/shared";
import type { TTaskResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { useTaskStore } from "../stores/task.store.js";
import { useTaskPermissions } from "../lib/permissions.js";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

// narrowed to just the fields this form actually reads/writes — never
// `attachments` — so both TTaskResponse (Task Detail's full shape) and
// TTaskListItemResponse (Board/List's lean shape) satisfy this prop with
// zero mapping at either call site.
type TEditableTask = Pick<
  TTaskResponse,
  "_id" | "title" | "description" | "priority" | "dueDate" | "assignees"
>;

const props = defineProps<{
  projectId: string;
  task?: TEditableTask | null;
}>();

const emit = defineEmits<{
  close: [];
  saved: [taskId: string];
}>();

function handleOpenChange(open: boolean) {
  if (!open) emit("close");
}

const teamStore = useTeamStore();
const taskStore = useTaskStore();
const isEditMode = computed(() => !!props.task);

// team-admin OR project-owner only — mirrors the backend's
// assertCanAdministerTask (task.service.ts), which now gates
// PATCH /tasks/:id/assignees and the assignees field on task creation.
// A plain member never sees the picker, matching backend enforcement.
const { canAdministerTasks } = useTaskPermissions();

const title = ref(props.task?.title ?? "");
const description = ref(props.task?.description ?? "");
const priority = ref(props.task?.priority ?? 3);
// bridges the numeric priority ref to the Select's string model value —
// the underlying `priority` ref (used by the Zod schema/API payload) stays
// a number throughout.
const priorityOptions = [1, 2, 3, 4, 5] as const;
const prioritySelectValue = computed({
  get: () => String(priority.value),
  set: (v) => {
    priority.value = Number(v);
  },
});
const dueDate = ref(props.task?.dueDate ? props.task.dueDate.slice(0, 10) : "");
const assignees = ref<string[]>(props.task?.assignees ?? []);
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

// assignee options are ONLY the parent team's members — no separate user fetch
const memberOptions = computed(() => {
  const team = teamStore.currentTeam;
  if (!team) return [];
  return team.members.map((m) => {
    const id = typeof m.user === "string" ? m.user : m.user._id;
    const name = typeof m.user === "string" ? "Unknown User" : m.user.name;
    return { id, name };
  });
});

function toggleAssignee(userId: string) {
  const index = assignees.value.indexOf(userId);
  if (index === -1) {
    assignees.value.push(userId);
  } else {
    assignees.value.splice(index, 1);
  }
}

function assigneesChanged() {
  const original = props.task?.assignees ?? [];
  if (original.length !== assignees.value.length) return true;
  const originalSet = new Set(original);
  return assignees.value.some((id) => !originalSet.has(id));
}

async function handleSubmit() {
  validationError.value = null;

  const payload = {
    title: title.value,
    description: description.value || undefined,
    priority: priority.value,
    dueDate: dueDate.value || undefined,
  };

  if (isEditMode.value) {
    const result = updateTaskSchema.safeParse(payload);
    if (!result.success) {
      validationError.value = result.error.issues
        .map((i) => i.message)
        .join(", ");
      return;
    }

    isSubmitting.value = true;
    try {
      const task = await taskStore.updateTask(props.task!._id, result.data);
      // assignees are a separate endpoint on the backend (its own ActivityLog
      // entry) — updateTaskSchema doesn't accept them, so this is a second
      // call, unlike ProjectFormModal's single request. Only administering
      // users ever have the picker rendered, so assigneesChanged() is
      // naturally false for everyone else — canAdministerTasks is an
      // explicit belt-and-braces guard, not load-bearing on its own.
      if (canAdministerTasks.value && assigneesChanged()) {
        await taskStore.changeAssignees(props.task!._id, assignees.value);
      }
      emit("saved", task._id);
      emit("close");
    } catch {
      // taskStore.error already set, shown below
    } finally {
      isSubmitting.value = false;
    }
    return;
  }

  const result = createTaskSchema.safeParse({
    ...payload,
    // non-administering users never had the picker rendered, so
    // assignees.value is naturally empty for them — canAdministerTasks is
    // the explicit guard, same reasoning as the edit-mode branch above.
    assignees: canAdministerTasks.value ? assignees.value : [],
  });
  if (!result.success) {
    validationError.value = result.error.issues
      .map((i) => i.message)
      .join(", ");
    return;
  }

  isSubmitting.value = true;
  try {
    const task = await taskStore.createTask(props.projectId, result.data);
    emit("saved", task._id);
    emit("close");
  } catch {
    // taskStore.error already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <Dialog :open="true" @update:open="handleOpenChange">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>
          {{ isEditMode ? "Edit Task" : "Create Task" }}
        </DialogTitle>
      </DialogHeader>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <Label class="mb-1">Title</Label>
          <Input v-model="title" type="text" :disabled="isSubmitting" />
        </div>

        <div>
          <Label class="mb-1">Description</Label>
          <textarea
            v-model="description"
            rows="3"
            class="w-full border rounded px-3 py-2"
            :disabled="isSubmitting"
          />
        </div>

        <!-- flex-col below sm, not always flex-row: native <input
        type="date"> has a hard minimum content width (~150-180px in
        Chromium, for the mm/dd/yyyy + calendar-icon UI) that can't shrink
        below regardless of flex-1/w-full. Below sm this DialogContent is
        fluid width (w-full max-w-[calc(100%-2rem)], only 288px at a 320px
        viewport) — side-by-side there squeezed the date input past its
        floor and the whole dialog visibly overflowed the viewport. At
        sm+ the dialog is a fixed 384px, wide enough for both fields to sit
        side by side without hitting that floor (confirmed via a live
        320px-viewport render before and after this fix). -->
        <div class="flex flex-col gap-3 sm:flex-row">
          <div class="flex-1">
            <Label class="mb-1">Priority</Label>
            <Select v-model="prioritySelectValue" :disabled="isSubmitting">
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="p in priorityOptions"
                  :key="p"
                  :value="String(p)"
                >
                  P{{ p }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="flex-1">
            <Label class="mb-1">Due date</Label>
            <Input v-model="dueDate" type="date" :disabled="isSubmitting" />
          </div>
        </div>

        <div v-if="canAdministerTasks">
          <Label class="mb-1">Assignees</Label>
          <div
            class="space-y-1 max-h-32 overflow-y-auto border rounded px-3 py-2"
          >
            <p v-if="memberOptions.length === 0" class="text-xs text-gray-500">
              No team members to assign.
            </p>
            <label
              v-for="member in memberOptions"
              :key="member.id"
              class="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                class="shrink-0"
                :checked="assignees.includes(member.id)"
                :disabled="isSubmitting"
                @change="toggleAssignee(member.id)"
              />
              <span class="min-w-0 truncate">{{ member.name }}</span>
            </label>
          </div>
        </div>

        <p v-if="validationError" class="text-red-500 text-sm">
          {{ validationError }}
        </p>

        <div class="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            @click="emit('close')"
            :disabled="isSubmitting"
          >
            Cancel
          </Button>
          <Button type="submit" :disabled="isSubmitting">
            {{ isSubmitting ? "Saving..." : isEditMode ? "Save" : "Create" }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
