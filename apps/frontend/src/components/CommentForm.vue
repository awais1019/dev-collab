<script setup lang="ts">
import { ref } from "vue";
import { createCommentSchema } from "@dev-collab/shared";
import { useCommentStore } from "../stores/comment.store.js";
import { Button } from "./ui/button";

const props = defineProps<{
  taskId: string;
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
  } catch {
    // commentStore.errorByTask already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="space-y-1.5">
    <textarea
      v-model="body"
      rows="2"
      placeholder="Add a comment..."
      class="w-full border rounded px-2 py-1.5 text-xs"
      :disabled="isSubmitting"
    />

    <p v-if="validationError" class="text-destructive text-xs">
      {{ validationError }}
    </p>

    <Button type="submit" size="xs" :disabled="isSubmitting">
      {{ isSubmitting ? "Posting..." : "Post" }}
    </Button>
  </form>
</template>
