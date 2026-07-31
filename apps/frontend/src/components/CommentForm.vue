<script setup lang="ts">
import { ref } from "vue";
import { createCommentSchema } from "@dev-collab/shared";
import { useCommentStore } from "../stores/comment.store.js";
import { Button } from "./ui/button";

const props = defineProps<{
  taskId: string;
}>();

const emit = defineEmits<{
  saved: [];
}>();

const commentStore = useCommentStore();

const body = ref("");
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

async function handleSubmit() {
  validationError.value = null;

  const result = createCommentSchema.safeParse({ body: body.value });
  if (!result.success) {
    validationError.value = result.error.issues
      .map((i) => i.message)
      .join(", ");
    return;
  }

  isSubmitting.value = true;
  try {
    await commentStore.createComment(props.taskId, result.data.body);
    body.value = "";
    emit("saved");
  } catch {
    // commentStore.errorByTask already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="space-y-2">
    <textarea
      v-model="body"
      rows="3"
      placeholder="Add a comment..."
      class="w-full rounded-md border px-3 py-2 text-sm"
      :disabled="isSubmitting"
    />

    <p v-if="validationError" class="text-destructive text-sm">
      {{ validationError }}
    </p>

    <Button type="submit" size="sm" :disabled="isSubmitting">
      {{ isSubmitting ? "Posting..." : "Post Comment" }}
    </Button>
  </form>
</template>
