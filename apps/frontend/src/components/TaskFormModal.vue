<script setup lang="ts">
import { ref, computed } from "vue";
import { createTaskSchema, updateTaskSchema } from "@dev-collab/shared";
import type { TTaskResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { useTaskStore } from "../stores/task.store.js";

const props = defineProps<{
  projectId: string;
  task?: TTaskResponse | null;
}>();

const emit = defineEmits<{
  close: [];
  saved: [taskId: string];
}>();

const teamStore = useTeamStore();
const taskStore = useTaskStore();
const isEditMode = computed(() => !!props.task);

const title = ref(props.task?.title ?? "");
const description = ref(props.task?.description ?? "");
const priority = ref(props.task?.priority ?? 3);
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
      // call, unlike ProjectFormModal's single request.
      if (assigneesChanged()) {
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
    assignees: assignees.value,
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
  <div class="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div class="bg-white rounded-lg p-6 w-full max-w-sm">
      <h2 class="text-lg font-semibold mb-4">
        {{ isEditMode ? "Edit Task" : "Create Task" }}
      </h2>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-sm mb-1">Title</label>
          <input
            v-model="title"
            type="text"
            class="w-full border rounded px-3 py-2"
            :disabled="isSubmitting"
          />
        </div>

        <div>
          <label class="block text-sm mb-1">Description</label>
          <textarea
            v-model="description"
            rows="3"
            class="w-full border rounded px-3 py-2"
            :disabled="isSubmitting"
          />
        </div>

        <div class="flex gap-3">
          <div class="flex-1">
            <label class="block text-sm mb-1">Priority</label>
            <select
              v-model.number="priority"
              class="w-full border rounded px-3 py-2"
              :disabled="isSubmitting"
            >
              <option v-for="p in [1, 2, 3, 4, 5]" :key="p" :value="p">
                P{{ p }}
              </option>
            </select>
          </div>
          <div class="flex-1">
            <label class="block text-sm mb-1">Due date</label>
            <input
              v-model="dueDate"
              type="date"
              class="w-full border rounded px-3 py-2"
              :disabled="isSubmitting"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm mb-1">Assignees</label>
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
                :checked="assignees.includes(member.id)"
                :disabled="isSubmitting"
                @change="toggleAssignee(member.id)"
              />
              {{ member.name }}
            </label>
          </div>
        </div>

        <p v-if="validationError" class="text-red-500 text-sm">
          {{ validationError }}
        </p>
        <p v-if="taskStore.error" class="text-red-500 text-sm">
          {{ taskStore.error }}
        </p>

        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="px-4 py-2 text-sm border rounded"
            @click="emit('close')"
            :disabled="isSubmitting"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="px-4 py-2 text-sm bg-blue-600 text-white rounded disabled:opacity-50"
            :disabled="isSubmitting"
          >
            {{ isSubmitting ? "Saving..." : isEditMode ? "Save" : "Create" }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
