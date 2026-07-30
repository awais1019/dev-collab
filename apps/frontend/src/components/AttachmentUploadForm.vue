<script setup lang="ts">
import { ref } from "vue";
import { useTaskStore } from "../stores/task.store.js";
import { Button } from "./ui/button";
import { UploadIcon } from "@lucide/vue";

const props = defineProps<{
  taskId: string;
}>();

const taskStore = useTaskStore();

// hidden behind a dedicated "Upload" trigger, per the Task Detail spec —
// not an always-visible inline form like the old Kanban-card version.
const formOpen = ref(false);
const selectedFile = ref<File | null>(null);
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

function openForm() {
  formOpen.value = true;
}

function cancelForm() {
  formOpen.value = false;
  selectedFile.value = null;
  validationError.value = null;
}

function handleFileChange(event: Event) {
  validationError.value = null;
  const input = event.target as HTMLInputElement;
  selectedFile.value = input.files?.[0] ?? null;
}

async function handleSubmit() {
  validationError.value = null;

  if (!selectedFile.value) {
    validationError.value = "Choose a file first";
    return;
  }

  isSubmitting.value = true;
  try {
    await taskStore.uploadAttachment(props.taskId, selectedFile.value);
    selectedFile.value = null;
    formOpen.value = false;
  } catch {
    // taskStore.error already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div>
    <Button v-if="!formOpen" variant="outline" size="sm" @click="openForm">
      <UploadIcon class="size-3.5" />
      Upload
    </Button>

    <form v-else @submit.prevent="handleSubmit" class="flex items-center gap-2">
      <input
        type="file"
        class="min-w-0 flex-1 text-sm"
        :disabled="isSubmitting"
        @change="handleFileChange"
      />
      <Button type="submit" size="sm" :disabled="isSubmitting">
        {{ isSubmitting ? "Uploading..." : "Upload" }}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        :disabled="isSubmitting"
        @click="cancelForm"
      >
        Cancel
      </Button>
    </form>
    <p v-if="validationError" class="text-destructive text-xs mt-1">
      {{ validationError }}
    </p>
  </div>
</template>
