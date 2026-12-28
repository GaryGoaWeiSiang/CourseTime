import App from "./App.js";
import router from "./router.js";

const app = Vue.createApp(App);

app.use(router);
app.mount("#app");
