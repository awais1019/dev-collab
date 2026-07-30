<script setup lang="ts">
import { ref, computed } from "vue";
import { createProjectSchema, updateProjectSchema } from "@dev-collab/shared";
import type { TProjectResponse } from "@dev-collab/shared";
import { useProjectStore } from "../stores/project.store.js";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

const props = defineProps<{
  teamId: string;
  project?: TProjectResponse | null;
}>();

const emit = defineEmits<{
  close: [];
  saved: [projectId: string];
}>();

function handleOpenChange(open: boolean) {
  if (!open) emit("close");
}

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
  <Dialog :open="true" @update:open="handleOpenChange">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>
          {{ isEditMode ? "Edit Project" : "Create Project" }}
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
