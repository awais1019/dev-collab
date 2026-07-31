<script setup lang="ts">
import { ref } from "vue";
import { useTaskStore } from "../stores/task.store.js";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { UploadIcon } from "@lucide/vue";

const props = defineProps<{
  taskId: string;
}>();

const taskStore = useTaskStore();

// hidden behind a dedicated "Upload Attachment" trigger that opens a
// dialog, per the Task Detail spec — not an always-visible inline form
// like the old Kanban-card version.
const formOpen = ref(false);
const selectedFile = ref<File | null>(null);
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

function openForm() {
  formOpen.value = true;
}

function handleOpenChange(open: boolean) {
  if (!open) cancelForm();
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
    <Button variant="outline" size="sm" @click="openForm">
      <UploadIcon class="size-3.5" />
      Upload Attachment
    </Button>

    <Dialog :open="formOpen" @update:open="handleOpenChange">
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Upload Attachment</DialogTitle>
        </DialogHeader>

        <form @submit.prevent="handleSubmit" class="space-y-2">
          <input
            type="file"
            class="w-full text-sm"
            :disabled="isSubmitting"
            @change="handleFileChange"
          />

          <p v-if="validationError" class="text-destructive text-xs">
            {{ validationError }}
          </p>

          <div class="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              :disabled="isSubmitting"
              @click="cancelForm"
            >
              Cancel
            </Button>
            <Button type="submit" :disabled="isSubmitting">
              {{ isSubmitting ? "Uploading..." : "Upload" }}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
