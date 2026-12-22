import { PhaserStage } from "./scenes/PhaserStage.js";
import { CityNavigator } from "./services/CityNavigator.js";
import { LocalSaveStore } from "./services/SaveStore.js";
import { cityKeys, parseCityAddress } from "./services/cityAddress.js";
import { activeProfile } from "./services/localSettings.js";
const dpr = Math.min(window.devicePixelRatio || 1, 3);
const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: "game",
    backgroundColor: "#ffffff",
    scale: {
        mode: Phaser.Scale.NONE,
        width: Math.round(window.innerWidth * dpr),
        height: Math.round(window.innerHeight * dpr),
        zoom: 1 / dpr,
    },
    render: { antialias: true, mipmapFilter: "LINEAR_MIPMAP_LINEAR", powerPreference: "high-performance" },
    fps: { smoothStep: true },
    audio: { disableWebAudio: false },
    scene: [],
});
game.registry.set("dpr", dpr);
// Visiting begins once the player has a city and has finished the tutorial.
function canOpenCity(search) {
    const address = parseCityAddress(search, activeProfile());
    if (!address.visit)
        return true;
    const own = new LocalSaveStore(cityKeys(address).save).load();
    return own !== null && !own.tutorial;
}
const stage = new PhaserStage(game);
const navigator = new CityNavigator({
    search: () => location.search,
    push: (search) => history.pushState(null, "", location.pathname + search),
    replace: (search) => history.replaceState(null, "", location.pathname + search),
}, stage, canOpenCity);
stage.navigator = navigator;
window.addEventListener("popstate", () => navigator.addressChanged());
// Canvas text (the expansion signs, reward labels) is drawn once in create(); a font that is still loading would be
// replaced by the browser's serif default for good, so the original fonts of assets/fonts/fonts.css load first.
const FONT_WAIT_MS = 3000;
const faces = [];
document.fonts.forEach((f) => faces.push(f));
const fontsLoaded = Promise.all(faces.map((f) => f.load().catch(() => null)));
Promise.race([fontsLoaded, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))])
    .finally(() => navigator.start());
window.addEventListener("resize", () => {
    game.scale.setGameSize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
});
//# sourceMappingURL=main.js.map