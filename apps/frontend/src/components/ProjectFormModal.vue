<script setup lang="ts">
import { ref, computed } from "vue";
import { createProjectSchema, updateProjectSchema } from "@dev-collab/shared";
import type { TProjectResponse } from "@dev-collab/shared";
import { useProjectStore } from "../stores/project.store.js";

const props = defineProps<{
  teamId: string;
  project?: TProjectResponse | null;
}>();

const emit = defineEmits<{
  close: [];
  saved: [projectId: string];
}>();

const projectStore = useProjectStore();
const isEditMode = computed(() => !!props.project);

const title = ref(props.project?.title ?? "");
const description = ref(props.project?.description ?? "");
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

async function handleSubmit() {
  validationError.value = null;

  if (isEditMode.value) {
    const result = updateProjectSchema.safeParse({
      title: title.value,
      description: description.value || undefined,
    });
    if (!result.success) {
      validationError.value = result.error.issues
        .map((i) => i.message)
        .join(", ");
      return;
    }

    isSubmitting.value = true;
    try {
      const project = await projectStore.updateProject(
        props.project!._id,
        result.data,
      );
      emit("saved", project._id);
      emit("close");
    } catch {
      // projectStore.error already set, shown below
    } finally {
      isSubmitting.value = false;
    }
    return;
  }

  const result = createProjectSchema.safeParse({
    title: title.value,
    description: description.value || undefined,
  });
  if (!result.success) {
    validationError.value = result.error.issues
      .map((i) => i.message)
      .join(", ");
    return;
  }

  isSubmitting.value = true;
  try {
    const project = await projectStore.createProject(props.teamId, result.data);
    emit("saved", project._id);
    emit("close");
  } catch {
    // projectStore.error already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div class="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div class="bg-white rounded-lg p-6 w-full max-w-sm">
      <h2 class="text-lg font-semibold mb-4">
        {{ isEditMode ? "Edit Project" : "Create Project" }}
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

        <p v-if="validationError" class="text-red-500 text-sm">
          {{ validationError }}
        </p>
        <p v-if="projectStore.error" class="text-red-500 text-sm">
          {{ projectStore.error }}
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
