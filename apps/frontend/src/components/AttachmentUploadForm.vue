<script setup lang="ts">
import { ref } from "vue";
import { useTaskStore } from "../stores/task.store.js";

const props = defineProps<{
  taskId: string;
}>();

const taskStore = useTaskStore();

const selectedFile = ref<File | null>(null);
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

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
  } catch {
    // taskStore.error already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div>
    <form @submit.prevent="handleSubmit" class="flex items-center gap-2">
      <input
        type="file"
        class="text-xs flex-1 min-w-0"
        :disabled="isSubmitting"
        @change="handleFileChange"
      />
      <button
        type="submit"
        class="text-xs bg-blue-600 text-white px-3 py-1 rounded disabled:opacity-50 shrink-0"
        :disabled="isSubmitting"
      >
        {{ isSubmitting ? "Uploading..." : "Upload" }}
      </button>
    </form>
    <p v-if="validationError" class="text-red-500 text-xs mt-1">
      {{ validationError }}
    </p>
    <p v-if="taskStore.error" class="text-red-500 text-xs mt-1">
      {{ taskStore.error }}
    </p>
  </div>
</template>
