const { createRouter, createWebHashHistory } = VueRouter;
import LoginView from "./views/LoginView.js";
import DashboardView from "./views/DashboardView.js";
import ProfileView from "./views/ProfileView.js";
import CourseListView from "./views/CourseListView.js";
import TimetableView from "./views/TimetableView.js";
import AnalyticsView from "./views/AnalyticsView.js";
import VenueTimetableView from "./views/VenueTimetableView.js";
import NotificationView from "./views/NotificationView.js";

const routes = [
  { path: "/login", component: LoginView, meta: { guestOnly: true } },
  { path: "/", component: DashboardView, meta: { requiresAuth: true } },
  { path: "/profile", component: ProfileView, meta: { requiresAuth: true } },
  { path: "/courses", component: CourseListView, meta: { requiresAuth: true } },
  { path: "/timetable", component: TimetableView, meta: { requiresAuth: true, allowedRoles: ["student", "lecturer"] } },
  { path: "/analytics", component: AnalyticsView, meta: { requiresAuth: true } },
  { path: "/venues", component: VenueTimetableView, meta: { requiresAuth: true } },
  { path: "/notifications", component: NotificationView, meta: { requiresAuth: true } },
  { path: "/:pathMatch(.*)*", redirect: "/" }
];

const router = createRouter({ history: createWebHashHistory(), routes, 

    scrollBehavior(to, from, savedPosition) {
        if (savedPosition) {
            return savedPosition;
        }

        return { top: 0, left: 0, behavior: "instant" };
    }
});

router.beforeEach((to) => {
  const authenticated = !!sessionStorage.getItem("authentication");
  if (to.meta.requiresAuth && !authenticated) return "/login";
  if (to.meta.guestOnly && authenticated) return "/";
  return true;
});


export default router;
