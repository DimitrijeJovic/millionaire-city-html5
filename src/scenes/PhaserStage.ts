import { CityNavigator, CityStage } from "../services/CityNavigator.js";
import { parseCityAddress } from "../services/cityAddress.js";
import { activeProfile } from "../services/localSettings.js";
import { CityScene, CitySceneData } from "./CityScene.js";

const SCENE_KEY = "city";
const UI_ID = "ui";
// The first frame after the click still belongs to the old city; the loading page is on the screen after the second.
const FRAMES_UNTIL_COVERED = 2;

// The page around a city: every city gets a scene of its own and untouched elements for its panels, so nothing of the
// previous one (fields, listeners, open popups) can reach it.
export class PhaserStage implements CityStage {
  private readonly emptyUi: Node;
  navigator!: CityNavigator;

  constructor(private readonly game: Phaser.Game) {
    this.emptyUi = document.getElementById(UI_ID)!.cloneNode(true);
  }

  private get loadingPage(): HTMLElement {
    return document.getElementById("loading-screen")!;
  }

  private get scene(): CityScene | null {
    return this.game.scene.getScene(SCENE_KEY) as CityScene | null;
  }

  cover(): void {
    this.loadingPage.hidden = false;
    if (this.scene) this.scene.input.enabled = false;
  }

  uncover(): void {
    this.loadingPage.hidden = true;
  }

  explain(message: string): void {
    this.loadingPage.textContent = message;
  }

  close(closed: () => void): void {
    const { scene } = this;
    if (!scene) {
      closed();
      return;
    }
    this.afterFrames(FRAMES_UNTIL_COVERED, () => this.afterLoading(scene, () => {
      this.game.scene.stop(SCENE_KEY);
      this.game.scene.remove(SCENE_KEY);
      document.getElementById(UI_ID)!.replaceWith(this.emptyUi.cloneNode(true));
      closed();
    }));
  }

  open(search: string, notice: string | null): void {
    const data: CitySceneData = { address: parseCityAddress(search, activeProfile()), navigator: this.navigator, notice };
    this.game.scene.add(SCENE_KEY, CityScene, true, data);
  }

  // Scenes can only be removed between two steps of the game; PRE_STEP comes before the scenes are processed.
  private afterFrames(count: number, then: () => void): void {
    this.game.events.once(Phaser.Core.Events.PRE_STEP, () => (count > 1 ? this.afterFrames(count - 1, then) : then()));
  }

  // Art requested by a purchase may still be on its way, and Phaser's loader cannot be stopped halfway.
  private afterLoading(scene: CityScene, then: () => void): void {
    if (!scene.load.isLoading()) then();
    else scene.load.once(Phaser.Loader.Events.COMPLETE, () => this.afterFrames(1, () => this.afterLoading(scene, then)));
  }
}
