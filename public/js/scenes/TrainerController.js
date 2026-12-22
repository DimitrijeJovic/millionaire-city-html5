import { adjustResource, cleanProfileName, setResource } from "../game/localProfile.js";
import { readBackup, writeBackup } from "../game/profileBackup.js";
import { profileId } from "../game/profileBook.js";
// Carries out what the player does in the Trainer.
export class TrainerController {
    constructor(d) {
        this.d = d;
    }
    get preferences() {
        return this.d.preferences;
    }
    savePreferences() {
        this.d.store.savePreferences(this.d.profile, this.d.preferences);
    }
    city() {
        return { ...this.summary(this.d.city), exp: this.d.city.profile.exp, ...this.d.player() };
    }
    saveNames(userName, cityName, picture) {
        const { city, store, profile } = this.d;
        const player = { userName: cleanProfileName(userName, this.d.player().userName), picture };
        store.savePlayer(profile, player);
        city.profile.cityName = cleanProfileName(cityName, city.profile.cityName);
        this.d.playerChanged(player);
    }
    changeResource(resource, delta) {
        adjustResource(this.d.city.profile, resource, delta, this.d.cashToCoins);
        this.d.totalsChanged();
    }
    setResource(resource, total) {
        setResource(this.d.city.profile, resource, total, this.d.cashToCoins);
        this.d.totalsChanged();
    }
    // The new offset is stored first: a city saved with later timestamps than its clock would stand still.
    skipTime(ms) {
        const { gameTime, preferences } = this.d;
        const before = preferences.clockOffsetMs;
        preferences.clockOffsetMs = gameTime.offsetMs + ms;
        try {
            this.savePreferences();
        }
        catch (e) {
            preferences.clockOffsetMs = before;
            throw e;
        }
        gameTime.skip(ms);
        this.d.timeSkipped();
    }
    setOption(option, on) {
        const { options } = this.d.preferences;
        const before = options[option];
        options[option] = on;
        try {
            this.savePreferences();
        }
        catch (e) {
            options[option] = before;
            throw e;
        }
        this.d.optionsChanged();
    }
    gifts() {
        return this.d.gifts();
    }
    addGift(sku) {
        return this.d.addGift(sku);
    }
    profiles() {
        const { active, profiles } = this.d.store.book();
        return profiles.map(({ id, name }) => {
            const city = id === this.d.profile ? this.d.city : this.d.store.city(id);
            return { id, name, active: id === active, city: city && this.summary(city) };
        });
    }
    openProfile(id) {
        this.d.store.activate(id);
        this.d.openActiveProfile();
    }
    createProfile(name) {
        this.d.store.createNew(name);
        this.d.openActiveProfile();
    }
    copyProfile(name) {
        this.d.saveCity();
        this.d.store.createCopy(name);
        this.d.openActiveProfile();
    }
    renameProfile(id, name) {
        this.d.store.rename(id, name);
    }
    deleteProfile(id) {
        this.d.store.remove(id);
    }
    backup(which) {
        const { store, profile } = this.d;
        this.d.saveCity();
        const ids = which === "all" ? store.book().profiles.map((p) => p.id) : [profile];
        const backups = ids.map((id) => store.backup(id));
        const now = new Date();
        const label = which === "all" ? "svi-profili" : profileId(backups[0].name).replace(/_/g, "-") || "profil";
        return { fileName: `millionaire-city-${label}-${fileStamp(now)}.json`, text: writeBackup(backups, now) };
    }
    readBackup(text) {
        return readBackup(text).map((backup) => ({ backup, city: backup.city && this.summary(backup.city) }));
    }
    restore(profiles) {
        return this.d.store.restore(profiles);
    }
    summary({ profile }) {
        return { cityName: profile.cityName, level: this.d.levelOf(profile.exp), coins: profile.coins, cash: profile.cash };
    }
}
// Local date and time: 2026-12-22-1405.
function fileStamp(d) {
    const two = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
}
//# sourceMappingURL=TrainerController.js.map