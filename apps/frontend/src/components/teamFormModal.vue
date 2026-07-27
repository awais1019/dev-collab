<script setup lang="ts">
import { ref } from "vue";
import { createTeamSchema } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store";

const emit = defineEmits<{
  close: [];
  created: [teamId: string];
}>();

const teamStore = useTeamStore();
const name = ref("");
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

async function handleSubmit() {
  validationError.value = null;

  const result = createTeamSchema.safeParse({ name: name.value });
  if (!result.success) {
    validationError.value = result.error.issues
      .map((i) => i.message)
      .join(", ");
    return;
  }

  isSubmitting.value = true;
  try {
    const team = await teamStore.createTeam(result.data);
    emit("created", team._id);
    emit("close");
  } catch {
    // teamStore.error already set, shown below
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div class="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div class="bg-white rounded-lg p-6 w-full max-w-sm">
      <h2 class="text-lg font-semibold mb-4">Create Team</h2>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-sm mb-1">Team Name</label>
          <input
            v-model="name"
            type="text"
            class="w-full border rounded px-3 py-2"
            :disabled="isSubmitting"
          />
        </div>

        <p v-if="validationError" class="text-red-500 text-sm">
          {{ validationError }}
        </p>
        <p v-if="teamStore.error" class="text-red-500 text-sm">
          {{ teamStore.error }}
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
            {{ isSubmitting ? "Creating..." : "Create" }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
