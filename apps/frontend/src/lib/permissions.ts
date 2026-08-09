import { computed } from "vue";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useAuthStore } from "../stores/auth.store.js";

// UI-convenience only — the backend's assertCanAdministerTask
// (task.service.ts) is the real gate. Centralised here because
// TaskDetailView/TaskCard/TaskListView/TaskFormModal all need the same
// two flags to decide whether to show assignment/delete controls, and
// mirrors assertCanAdministerTask exactly: team-admin OR the current
// project's owner. Deliberately doesn't include the assignee branch
// assertCanManageTask has — that's still computed locally per-task by
// each component (it needs the individual task's assignees, not just the
// team/project), for edit-gating only.
export function useTaskPermissions() {
  const teamStore = useTeamStore();
  const projectStore = useProjectStore();
  const authStore = useAuthStore();

  const isTeamAdmin = computed(
    () => teamStore.currentUserRoleInCurrentTeam === "admin",
  );
  const isProjectOwner = computed(
    () => projectStore.currentProject?.owner === authStore.user?.id,
  );
  const canAdministerTasks = computed(
    () => isTeamAdmin.value || isProjectOwner.value,
  );

  return { isTeamAdmin, isProjectOwner, canAdministerTasks };
}
