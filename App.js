import AppHeader from "./components/app-header.js";
import AppFooter from "./components/app-footer.js";
export default {
  name: "App",
  components: { AppHeader, AppFooter },
  computed: { showLayout() { return this.$route.path !== "/login"; } },
  template: 
  `
  <div id="courseTimeApp" :class="{'login-layout': !showLayout }">
    <app-header v-if="showLayout" />
      <main class="spa-main">
        <router-view />
      </main>
    <app-footer v-if="showLayout" />
  </div>
  `
};
