import { SoundId } from "../audio/AudioEvents.js";
import { closePopup, showNoGoldPopup } from "../ui/CityPopups.js";
import { showHireCrewPopup } from "../ui/HireCrewPopup.js";
import { ASSETS } from "./cityContext.js";
const ICON_SIZE = [96, 90];
// Finding members for a new club.
export class ClubController {
    constructor(city) {
        this.city = city;
    }
    open({ item: { sid, def } }) {
        const { state, manifest, lookup } = this.city;
        const taken = state.hiredCrew(sid);
        const crew = state.crewOf(def);
        if (!taken || !crew)
            return;
        const [width, height] = ICON_SIZE.map((n) => `${n}px`);
        const frame = manifest.scalable_window;
        const art = { ...this.city.extrasArt(), frame, frameUrl: ASSETS + frame.file,
            clubIcon: { backgroundImage: `url("${ASSETS}icons/${def.sku}_icon.png")`, backgroundSize: "contain", width, height } };
        showHireCrewPopup(document.getElementById("popup-host"), art, lookup(def.tid, def.name), crew, taken, { hire: (places) => this.hire(sid, places), complete: () => this.complete(sid) });
    }
    hire(sid, places) {
        const missingGold = this.city.state.hireCrew(sid, places);
        if (missingGold !== null) {
            this.city.audio.interface(SoundId.Denied);
            if (missingGold > 0)
                showNoGoldPopup(document.getElementById("popup-host"), this.city.layouts, this.city.uiFrames, this.city.lookup, { missingGold });
            return;
        }
        this.city.audio.sfx(SoundId.Club);
        this.city.persist();
        this.city.refreshHud(false);
        this.city.items.refreshIcons();
        const view = this.city.items.views.find((v) => v.item.sid === sid);
        if (view)
            this.open(view);
    }
    complete(sid) {
        closePopup(document.getElementById("popup-host"));
        if (!this.city.state.completeCrew(sid, this.city.gameTime.now()))
            return;
        this.city.persist();
        this.city.items.refreshIcons();
        const view = this.city.items.views.find((v) => v.item.sid === sid);
        if (view)
            this.city.items.refreshNotice(view);
    }
}
//# sourceMappingURL=ClubController.js.map