<script setup lang="ts">
import { computed, ref } from "vue";
import { addMemberSchema } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import type { TTeamMemberResponse, TTeamResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";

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

async function handleRemoveMember(userId: string) {
  if (!confirm("Remove this member from the team?")) return;
  try {
    await teamStore.removeMember(props.team._id, userId);
  } catch {
    // teamStore.error already set
  }
}

function memberDisplayName(member: TTeamMemberResponse) {
  // return typeof member.user === "string" ? member.user : member.user.name;
  return member.user && typeof member.user !== "string" ? member.user.name : "Unknown User";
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
        <div>
          <span>{{ memberDisplayName(member) }}</span>
          <span class="text-xs text-gray-500 ml-2">{{ member.role }}</span>
        </div>
        <button
          v-if="isAdmin && memberUserId(member) !== authStore.user?.id"
          class="text-red-500 text-sm"
          @click="handleRemoveMember(memberUserId(member))"
        >
          Remove
        </button>
      </li>
    </ul>

    <form v-if="isAdmin" @submit.prevent="handleAddMember" class="flex gap-2">
      <input
        v-model="newMemberEmail"
        type="email"
        placeholder="member@example.com"
        class="flex-1 border rounded px-3 py-2 text-sm"
        :disabled="isSubmitting"
      />
      <button
        type="submit"
        class="bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50"
        :disabled="isSubmitting"
      >
        Add
      </button>
    </form>

    <p v-if="validationError" class="text-red-500 text-sm mt-2">
      {{ validationError }}
    </p>
    <p v-if="teamStore.error" class="text-red-500 text-sm mt-2">
      {{ teamStore.error }}
    </p>
  </div>
</template>
