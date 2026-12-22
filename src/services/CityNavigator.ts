import { homeSearch, startedSearch } from "./cityAddress.js";

export interface AddressBar {
  search(): string;
  push(search: string): void;
  replace(search: string): void;
}

export interface CityStage {
  // Shows the loading page over the city.
  cover(): void;
  // Saves and closes the city on the stage, if there is one, and calls `closed` once nothing of it is left.
  close(closed: () => void): void;
  // Opens the city of an address. The stage reports the outcome with CityNavigator.opened or CityNavigator.failed.
  open(search: string, notice: string | null): void;
  uncover(): void;
  // There is no city to go back to: the message replaces the loading page.
  explain(message: string): void;
}

// Switches cities without reloading the page. The address names the city, so links and the browser's Back and Forward
// buttons keep working. One city is closed or opened at a time; an address that arrives meanwhile is opened afterwards.
export class CityNavigator {
  private shown: string | null = null;
  private busy = false;
  private stale = false;

  constructor(private readonly address: AddressBar, private readonly stage: CityStage, private readonly allowed: (search: string) => boolean) {}

  start(): void {
    this.show(null);
  }

  // Opens the city of `search` as a new entry of the browser history. The same address is opened again as well, which is
  // how another profile's city replaces the one on screen.
  go(search: string): void {
    if (this.busy) return;
    const current = this.address.search();
    const started = startedSearch(current);
    if (started !== current) this.address.replace(started);
    if (search !== started) this.address.push(search);
    this.show(null);
  }

  // The address was changed by the browser (popstate).
  addressChanged(): void {
    if (this.busy) this.stale = true;
    else if (this.address.search() !== this.shown) this.show(null);
  }

  opened(): void {
    this.busy = false;
    this.stage.uncover();
    this.followAddress();
  }

  // The data of the city cannot be loaded.
  failed(message: string): void {
    this.busy = false;
    const current = this.address.search();
    const home = homeSearch(current);
    if (home === current) {
      this.stage.explain(message);
      this.followAddress();
      return;
    }
    this.address.replace(home);
    this.show(message);
  }

  private followAddress(): void {
    if (!this.stale) return;
    this.stale = false;
    if (this.address.search() !== this.shown) this.show(null);
  }

  private show(notice: string | null): void {
    this.busy = true;
    this.stale = false;
    this.stage.cover();
    this.stage.close(() => {
      if (!this.allowed(this.address.search())) this.address.replace(homeSearch(this.address.search()));
      this.stale = false;
      this.shown = this.address.search();
      this.stage.open(this.shown, notice);
    });
  }
}
