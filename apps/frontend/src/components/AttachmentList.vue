<script setup lang="ts">
// Upload/delete controls were removed from the user-facing app (uploads
// are out of scope for this release) — this is now a read-only viewer over
// whatever attachments a task already has, with download still working.
// The backend routes/model/tests are untouched; only this and
// AttachmentUploadForm.vue (deleted) changed.
import type { TTaskResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { useTaskStore } from "../stores/task.store.js";
import { Button } from "./ui/button";
import { FileIcon, DownloadIcon, PaperclipIcon } from "@lucide/vue";

const props = defineProps<{
  task: TTaskResponse;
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
</script>

<template>
  <div v-if="task.attachments.length" class="space-y-2">
    <div
      v-for="attachment in task.attachments"
      :key="attachment._id"
      class="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-accent/50 transition-colors"
    >
      <div class="flex min-w-0 items-center gap-3">
        <div
          class="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
        >
          <FileIcon class="size-4" />
        </div>
        <div class="min-w-0">
          <p class="text-sm font-medium truncate">
            {{ attachment.originalName }}
          </p>
          <p class="text-xs text-muted-foreground">
            {{ formatSize(attachment.size) }} ·
            {{ uploaderName(attachment.uploadedBy) }} ·
            {{ new Date(attachment.uploadedAt).toLocaleDateString() }}
          </p>
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          @click="handleDownload(attachment._id, attachment.originalName)"
        >
          <DownloadIcon class="size-3.5" />
          Download
        </Button>
      </div>
    </div>
  </div>
  <div
    v-else
    class="flex flex-col items-center gap-2 rounded-lg border border-dashed py-8 text-center"
  >
    <PaperclipIcon class="size-6 text-muted-foreground" />
    <p class="text-sm text-muted-foreground">No attachments uploaded yet.</p>
  </div>
</template>
