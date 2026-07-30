<script setup lang="ts">
import { ref } from "vue";
import type { TTaskResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { useTaskStore } from "../stores/task.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";

const props = defineProps<{
  task: TTaskResponse;
  // passed down from TaskCard.vue's own `canManage` computed — reused as-is,
  // not re-derived here (same team-admin OR assignee OR project-owner rule).
  canManage: boolean;
}>();

const teamStore = useTeamStore();
const taskStore = useTaskStore();

function uploaderName(userId: string) {
  const member = teamStore.currentTeam?.members.find((m) => {
    const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
    return memberUserId === userId;
  });
  if (!member) return "Unknown User";
  return typeof member.user === "string" ? "Unknown User" : member.user.name;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function handleDownload(attachmentId: string, originalName: string) {
  try {
    await taskStore.downloadAttachment(
      props.task._id,
      attachmentId,
      originalName,
    );
  } catch {
    // taskStore.error already set
  }
}

const pendingDeleteId = ref<string | null>(null);

function requestDelete(attachmentId: string) {
  pendingDeleteId.value = attachmentId;
}

async function confirmDelete() {
  const attachmentId = pendingDeleteId.value;
  pendingDeleteId.value = null;
  if (!attachmentId) return;
  try {
    await taskStore.deleteAttachment(props.task._id, attachmentId);
  } catch {
    // taskStore.error already set
  }
}
</script>

<template>
  <ul v-if="task.attachments.length" class="space-y-1">
    <li
      v-for="attachment in task.attachments"
      :key="attachment._id"
      class="flex justify-between items-center border rounded px-2 py-1.5 text-xs"
    >
      <div class="min-w-0">
        <button
          class="text-primary truncate block"
          @click="handleDownload(attachment._id, attachment.originalName)"
        >
          {{ attachment.originalName }}
        </button>
        <span class="text-gray-400">
          {{ formatSize(attachment.size) }} —
          {{ uploaderName(attachment.uploadedBy) }}
        </span>
      </div>
      <button
        v-if="canManage"
        class="text-destructive shrink-0 ml-2"
        @click="requestDelete(attachment._id)"
      >
        Delete
      </button>
    </li>
  </ul>
  <p v-else class="text-xs text-gray-500">No attachments yet.</p>

  <ConfirmDialog
    :open="!!pendingDeleteId"
    description="Delete this attachment?"
    @update:open="(v) => !v && (pendingDeleteId = null)"
    @confirm="confirmDelete"
  />
</template>
