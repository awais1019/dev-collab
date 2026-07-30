<script setup lang="ts">
import { computed, ref } from "vue";
import { addMemberSchema } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import type { TTeamMemberResponse, TTeamResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Badge } from "./ui/badge";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const props = defineProps<{
  team: TTeamResponse;
}>();

const teamStore = useTeamStore();
const authStore = useAuthStore();

const newMemberEmail = ref("");
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

const isAdmin = computed(
  () => teamStore.currentUserRoleInCurrentTeam === "admin",
);

async function handleAddMember() {
  validationError.value = null;

  const result = addMemberSchema.safeParse({ email: newMemberEmail.value });
  if (!result.success) {
    validationError.value = result.error.issues
      .map((i) => i.message)
      .join(", ");
    return;
  }

  isSubmitting.value = true;
  try {
    await teamStore.addMember(props.team._id, result.data.email);
    newMemberEmail.value = "";
  } catch {
    // teamStore.error already set
  } finally {
    isSubmitting.value = false;
  }
}

const pendingRemoveUserId = ref<string | null>(null);

function requestRemoveMember(userId: string) {
  pendingRemoveUserId.value = userId;
}

async function confirmRemoveMember() {
  const userId = pendingRemoveUserId.value;
  pendingRemoveUserId.value = null;
  if (!userId) return;
  try {
    await teamStore.removeMember(props.team._id, userId);
  } catch {
    // teamStore.error already set
  }
}

function memberDisplayName(member: TTeamMemberResponse) {
  // return typeof member.user === "string" ? member.user : member.user.name;
  return member.user && typeof member.user !== "string"
    ? member.user.name
    : "Unknown User";
}

function memberUserId(member: TTeamResponse["members"][number]) {
  return typeof member.user === "string" ? member.user : member.user._id;
}
</script>

<template>
  <div>
    <h3 class="font-semibold mb-2">Members</h3>

    <ul class="space-y-2 mb-4">
      <li
        v-for="member in team.members"
        :key="member._id"
        class="flex justify-between items-center border rounded px-3 py-2"
      >
        <div class="flex items-center gap-2">
          <Avatar class="size-6">
            <AvatarFallback class="text-xs">
              {{ memberDisplayName(member)[0] }}
            </AvatarFallback>
          </Avatar>
          <span>{{ memberDisplayName(member) }}</span>
          <Badge :variant="member.role === 'admin' ? 'default' : 'secondary'">
            {{ member.role }}
          </Badge>
        </div>
        <button
          v-if="isAdmin && memberUserId(member) !== authStore.user?.id"
          class="text-destructive text-sm"
          @click="requestRemoveMember(memberUserId(member))"
        >
          Remove
        </button>
      </li>
    </ul>

    <form v-if="isAdmin" @submit.prevent="handleAddMember" class="flex gap-2">
      <Input
        v-model="newMemberEmail"
        type="email"
        placeholder="member@example.com"
        class="flex-1"
        :disabled="isSubmitting"
      />
      <Button type="submit" :disabled="isSubmitting">Add</Button>
    </form>

    <p v-if="validationError" class="text-destructive text-sm mt-2">
      {{ validationError }}
    </p>

    <ConfirmDialog
      :open="!!pendingRemoveUserId"
      description="Remove this member from the team?"
      confirm-text="Remove"
      @update:open="(v) => !v && (pendingRemoveUserId = null)"
      @confirm="confirmRemoveMember"
    />
  </div>
</template>
