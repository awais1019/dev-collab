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
      path: "/teams/:id",
      name: "team-detail",
      component: () => import("../views/TeamDetailView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/teams/:teamId/projects",
      name: "team-projects",
      component: () => import("../views/ProjectListView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/projects/:id",
      name: "project-detail",
      component: () => import("../views/ProjectDetailView.vue"),
      meta: { requiresAuth: true },
    },
    {
      path: "/teams/:teamId/analytics",
      name: "team-analytics",
      component: () => import("../views/AnalyticsView.vue"),
      meta: { requiresAuth: true },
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
  const guestOnlyRoutes = ["login", "register"];
  if (
    guestOnlyRoutes.includes(to.name as string) &&
    authStore.isAuthenticated
  ) {
    return { path: "/dashboard" };
  }
});

export default router;
