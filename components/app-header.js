export default {
  name: "AppHeader",
  data() {
    let userData = {};
    try { userData = JSON.parse(sessionStorage.getItem("authentication") || "{}"); }
    catch (error) { console.error("Unable to retrieve user information:", error); }
    return { 
      fullname: userData.fullname || "User", 
      userGroup: userData.userGroup || "",
      userRole: userData.userRole || "", 
      sideBarOpen: false, 
      showLogoutConfirm: false, 
      iconPath: new URL("../resource/timetable_icon.png",import.meta.url).href
    };
  },
  computed: { currentRoute() { return this.$route.path; } },
  methods: {
    closeSidebar() { this.sideBarOpen = false; },
    openSidebar() { this.sideBarOpen = true; },
    toggleSidebar() { this.sideBarOpen = !this.sideBarOpen; },
    isActive(path) { return this.currentRoute === path; },
    openLogoutConfirm() { this.showLogoutConfirm = true; },
    cancelLogout() { this.showLogoutConfirm = false; },
    handleKeydown(event) { if (event.key === "Escape" && this.showLogoutConfirm) { this.cancelLogout(); } },
    logout() { this.showLogoutConfirm = false; this.sideBarOpen = false; sessionStorage.removeItem("authentication"); alert("Log out Successfull!"); this.$router.replace("/login"); }
  },
  template: `
    <nav class="w3-sidebar w3-bar-block w3-card w3-animate-left ct-sidebar" id="mySidebar" v-show="sideBarOpen">
      <div class="ct-sidebar-header"><span class="ct-sidebar-title">CourseTime</span><button class="ct-sidebar-close" @click="closeSidebar" aria-label="Close navigation menu">&times;</button></div>
      <router-link to="/profile" class="ct-sidebar-profile"><div class="ct-profile-icon"><i class="fa fa-user-circle"></i></div><div class="ct-profile-info"><span class="ct-profile-name">{{ fullname }}</span><span class="ct-profile-role">{{ userGroup }}</span></div><i class="fa fa-angle-right ct-profile-arrow"></i></router-link>
      <div class="ct-sidebar-divider"></div>
      <router-link to="/" class="w3-bar-item w3-button" :class="{active:isActive('/')}"><i class="fa fa-home"></i> Home</router-link>
      <router-link to="/profile" class="w3-bar-item w3-button" :class="{active:isActive('/profile')}"><i class="fa fa-user"></i> My Profile</router-link>
      <router-link to="/courses" class="w3-bar-item w3-button" :class="{active:isActive('/courses')}"><i class="fa fa-book"></i> Courses</router-link>
      <router-link v-if="userRole !== 'admin'" to="/timetable" class="w3-bar-item w3-button" :class="{active:isActive('/timetable')}"><i class="fa fa-calendar"></i> Timetable</router-link>
      <router-link to="/venues" class="w3-bar-item w3-button" :class="{active:isActive('/venues')}"><i class="fa fa-building"></i> Venue Timetable</router-link>
      <router-link to="/analytics" class="w3-bar-item w3-button" :class="{active:isActive('/analytics')}"><i class="fa fa-area-chart"></i> Analytics</router-link>
      <router-link to="/notifications" class="w3-bar-item w3-button" :class="{active:isActive('/notifications')}"><i class="fa fa-bell"></i> Notification</router-link>
      <a class="w3-bar-item w3-button" @click="openLogoutConfirm"><i class="fa fa-sign-out"></i> Logout</a>
    </nav>
    <div v-if="showLogoutConfirm" class="ct-logout-overlay" @click.self="cancelLogout">
      <div class="ct-logout-modal" role="dialog" aria-modal="true" aria-labelledby="logoutModalTitle" aria-describedby="logoutModalMessage">
        <div class="ct-logout-icon">
          <i class="fa fa-sign-out"></i>
        </div>
        <h2 id="logoutModalTitle" class="ct-logout-title">Confirm Logout</h2>
        <p id="logoutModalMessage" class="ct-logout-message">Are you sure you want to log out of CourseTime?</p>
        <div class="ct-logout-actions">
          <button type="button" class="ct-logout-btn ct-logout-cancel" @click="cancelLogout">Cancel</button>
          <button type="button" class="ct-logout-btn ct-logout-confirm" @click="logout">Logout</button>
        </div>
      </div>
    </div>
    <header class="ct-header"><button class="ct-menu-button" @click="toggleSidebar" aria-label="Toggle navigation menu">&#9776;</button><div class="ct-header-brand"><img :src="iconPath" alt="CourseTime Icon" class="ct-header-icon"><span>CourseTime</span></div><div class="ct-header-right"></div></header>
  `
};
