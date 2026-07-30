<script setup lang="ts">
import { ref } from "vue";
import { createTeamSchema } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

const emit = defineEmits<{
  close: [];
  created: [teamId: string];
}>();

// the modal only exists in the DOM while the parent's v-if renders it, so
// it's always "open" for its own lifetime — dismissing (Escape, overlay
// click, the X button) surfaces as update:open going false, which we
// translate into the same close event the parent already listens for.
function handleOpenChange(open: boolean) {
  if (!open) emit("close");
}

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
  <Dialog :open="true" @update:open="handleOpenChange">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Create Team</DialogTitle>
      </DialogHeader>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <Label class="mb-1">Team Name</Label>
          <Input v-model="name" type="text" :disabled="isSubmitting" />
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
            {{ isSubmitting ? "Creating..." : "Create" }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
