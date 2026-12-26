import "../styles.css";
import { Game } from "./game";
import { UI } from "./ui";
import { roster } from "./monster";
import { storage } from "./rules";
const app = document.getElementById("app")!,
  city = document.createElement("div");
city.id = "city";
app.append(city);
const input = new URLSearchParams(location.search).get("block");
const seed =
  input !== null && /^\d+$/.test(input) ? Number(input) >>> 0 : Number(new Date().toISOString().slice(0, 10).replaceAll("-", ""));
try {
  const game = new Game(city, seed, roster.find((m) => m.id === storage("fb-model")) ?? roster[1]);
  new UI(game);
  if (import.meta.env.DEV) Object.assign(window, { game });
} catch (error) {
  console.error(error);
  app.innerHTML =
    '<div class="fallback"><b>FRONTIER BLOCK</b><h1>This browser couldn’t open the 3D city</h1><p>Try a browser with WebGL enabled, or turn on hardware acceleration.</p><button onclick="location.reload()">Try again</button></div>';
}
