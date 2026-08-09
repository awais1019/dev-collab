import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth.store.js";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/login",
      name: "login",
      component: () => import("../views/LoginView.vue"),
    },
    {
      path: "/register",
      name: "register",
      component: () => import("../views/RegisterView.vue"),
    },
    {
      path: "/verify-email",
      name: "verify-email",
      component: () => import("../views/VerifyEmailView.vue"),
    },
    {
      path: "/oauth/callback",
      name: "oauth-callback",
      component: () => import("../views/OAuthCallbackView.vue"),
    },
    {
      path: "/dashboard",
      name: "dashboard",
      component: () => import("../views/DashboardView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/",
      redirect: "/dashboard",
    },
    {
      path: "/teams",
      name: "teams",
      component: () => import("../views/TeamListView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/teams/:teamId/projects",
      name: "team-projects",
      component: () => import("../views/ProjectListView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/teams/:teamId/members",
      name: "team-members",
      component: () => import("../views/TeamMembersView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/projects/:id",
      name: "project-detail",
      component: () => import("../views/ProjectDetailView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/tasks/:id",
      name: "task-detail",
      component: () => import("../views/TaskDetailView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/admin",
      name: "admin-dashboard",
      component: () => import("../views/AdminDashboardView.vue"),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/admin/users",
      name: "admin-users",
      component: () => import("../views/AdminUsersView.vue"),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/admin/teams",
      name: "admin-teams",
      component: () => import("../views/AdminTeamsView.vue"),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "not-found",
      component: () => import("../views/NotFoundView.vue"),
    },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return {
      path: "/login",
      query: { redirect: to.fullPath },
    };
  }
  // platform-admin route protection — a completely separate concept from
  // team-scoped permissions (which are enforced per-view, not by the
  // router). Checked after the requiresAuth block above so an
  // unauthenticated visitor is sent to /login first, not silently bounced
  // to /dashboard with no explanation.
  if (to.meta.requiresAdmin && authStore.user?.role !== "admin") {
    return { path: "/dashboard" };
  }
  const guestOnlyRoutes = ["login", "register"];
  if (
    guestOnlyRoutes.includes(to.name as string) &&
    authStore.isAuthenticated
  ) {
    return { path: "/dashboard" };
  }
});

export default router;
