import { homeSearch, startedSearch } from "./cityAddress.js";
// Switches cities without reloading the page. The address names the city, so links and the browser's Back and Forward
// buttons keep working. One city is closed or opened at a time; an address that arrives meanwhile is opened afterwards.
export class CityNavigator {
    constructor(address, stage, allowed) {
        this.address = address;
        this.stage = stage;
        this.allowed = allowed;
        this.shown = null;
        this.busy = false;
        this.stale = false;
    }
    start() {
        this.show(null);
    }
    // Opens the city of `search` as a new entry of the browser history. The same address is opened again as well, which is
    // how another profile's city replaces the one on screen.
    go(search) {
        if (this.busy)
            return;
        const current = this.address.search();
        const started = startedSearch(current);
        if (started !== current)
            this.address.replace(started);
        if (search !== started)
            this.address.push(search);
        this.show(null);
    }
    // The address was changed by the browser (popstate).
    addressChanged() {
        if (this.busy)
            this.stale = true;
        else if (this.address.search() !== this.shown)
            this.show(null);
    }
    opened() {
        this.busy = false;
        this.stage.uncover();
        this.followAddress();
    }
    // The data of the city cannot be loaded.
    failed(message) {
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
    followAddress() {
        if (!this.stale)
            return;
        this.stale = false;
        if (this.address.search() !== this.shown)
            this.show(null);
    }
    show(notice) {
        this.busy = true;
        this.stale = false;
        this.stage.cover();
        this.stage.close(() => {
            if (!this.allowed(this.address.search()))
                this.address.replace(homeSearch(this.address.search()));
            this.stale = false;
            this.shown = this.address.search();
            this.stage.open(this.shown, notice);
        });
    }
}
//# sourceMappingURL=CityNavigator.js.map