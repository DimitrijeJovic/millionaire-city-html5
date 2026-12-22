import { SOUND_FILES } from "../audio/AudioEvents.js";
import { advisorArtSku, coveredArtSku, hqArtSku } from "../game/appearance.js";
import { definitionFiles } from "../game/definitions.js";
import { beginsWithStarterCity, starterCity } from "../game/starterCity.js";
import { cityFileOf } from "../services/cityAddress.js";
import { safeGet } from "../services/localSettings.js";
import { ASSETS } from "./cityContext.js";
const RULE_FILES = ["XPTable", "contracts", "contractsTypes", "contractsNames", "settings", "missionDefinitions",
    "trafficAgents__trafficAgentDefinitions", "trafficAgents__trafficAgentManagerDefinition", "expansions", "expansionsPrices",
    "universe__map", "NPCDefinitions", "social", "servicesDefinitions", "collectiblesDefinitions", "collectiblesGroupsDefinitions",
    "collectiblesRewardDefinitions", "collectiblesChances", "dailyRewardsDefinitions", "giftDefinitions", "boxPrizeDefinition",
    "giftSequenceDefinition", "unlockSegmentsCash", "unlockSegmentsVisibility", "crewMechanicsDefinition"];
const CITY_KEY = "city";
const MANIFEST_KEY = "manifest";
const STARTER_TEXTURE = "starter";
const ITEM_PREFIX = "item:";
// The files of a city. Art, rules and sounds stay in the game's caches from one city to the next; the city's own file and
// the item atlases that the next city does not need are given up.
export class CityLoader {
    constructor(city) {
        this.city = city;
        this.needed = new Set();
    }
    // Undefined if the city's file could not be loaded.
    get cityFile() {
        return this.city.cache.json.get(CITY_KEY);
    }
    get manifest() {
        return this.city.cache.json.get(MANIFEST_KEY);
    }
    queue() {
        const { load } = this.city;
        this.queueCityFile();
        for (const f of definitionFiles())
            load.json("rules:" + f, ASSETS + "rules/" + f);
        for (const f of RULE_FILES)
            load.json(`rules:${f}.json`, `${ASSETS}rules/${f}.json`);
        for (const [id, file] of Object.entries(SOUND_FILES))
            load.audio(id, ASSETS + "sounds/" + file);
        // The loader reports nothing for a file that is already in the cache.
        if (this.manifest)
            this.queueArt(this.manifest);
        else {
            load.once("filecomplete-json-" + MANIFEST_KEY, () => this.queueArt(this.manifest));
            load.json(MANIFEST_KEY, ASSETS + "manifest.json");
        }
    }
    queueCityFile() {
        const { load, address } = this.city;
        const { visit, cityName, profile, fresh } = address;
        if (!visit && beginsWithStarterCity(cityName, profile, !fresh && this.savedCity() !== null)) {
            this.useStarterCity();
            return;
        }
        load.once("filecomplete-json-" + CITY_KEY, () => this.queueCityArt());
        if (!visit && !cityName)
            load.on("loaderror", (file) => file.key === CITY_KEY && this.useStarterCity());
        load.json(CITY_KEY, cityFileOf(address));
    }
    queueArt(m) {
        const { load } = this.city;
        this.atlas("fx", m.fx_atlas.json, "atlas/");
        this.atlas("no_road", m.no_road_icon.json, "atlas/");
        this.atlas("construction", m.construction_atlas.json, "atlas/");
        load.json("shop_icons", ASSETS + m.shop_icon_atlas.json);
        this.atlas("ui", m.ui_atlas.json, "atlas/");
        this.atlas("fences", m.fences.json, "atlas/");
        for (const [sku, car] of Object.entries(m.cars ?? {}))
            if (car.atlas)
                this.atlas("car:" + sku, car.atlas, "cars/");
        this.queueCityArt();
        const icons = m.status_icons;
        const strip = { frameWidth: icons.frame, frameHeight: icons.frame };
        load.spritesheet("icon:rent", ASSETS + icons.rent, strip);
        load.spritesheet("icon:contract", ASSETS + icons.contract, strip);
        for (const [sku, file] of Object.entries(icons.commerce))
            load.spritesheet("icon:" + sku, ASSETS + file, strip);
        for (const t of m.background.tiles)
            load.image("bg:" + t.file, ASSETS + "background/" + t.file);
        load.image("tileset", ASSETS + m.tileset.file);
        load.json("ui_atlas", ASSETS + m.ui_atlas.json);
        load.json("ui_layout", ASSETS + m.ui_atlas.layout);
        load.json("collectables_atlas", ASSETS + m.collectables.json);
        load.json("collectables_layout", ASSETS + m.collectables.layout);
        load.json("daily_bonus_atlas", ASSETS + m.daily_bonus.json);
        load.json("daily_bonus_layout", ASSETS + m.daily_bonus.layout);
        load.json("starter_atlas", ASSETS + m.starter.json);
        load.json("starter_layout", ASSETS + m.starter.layout);
        load.json("extras_atlas", ASSETS + m.extras.json);
        load.json("extras_layout", ASSETS + m.extras.layout);
        load.json("locale", ASSETS + m.locale);
    }
    // Queued once both the manifest and the city's file are there, whichever comes last.
    queueCityArt() {
        const m = this.manifest;
        const city = this.cityFile;
        if (!m || !city)
            return;
        const saved = this.savedCity();
        const rivals = [...(city.rivals ?? []), ...(saved?.rivals ?? [])];
        const skus = new Set([...city.items, ...(saved?.items ?? []), ...rivals].map((i) => advisorArtSku(i.sku, saved?.bossGenre ?? 0, m.items)));
        const skins = [saved?.hqSkin, ...Object.values(city.hqSkins ?? {})];
        for (const skin of skins)
            if (skin)
                skus.add(hqArtSku(skin));
        for (const { sku } of (saved?.items ?? []).filter((i) => i.crew || i.construction))
            if (coveredArtSku(sku) in m.items)
                skus.add(coveredArtSku(sku));
        for (const sku of skus) {
            this.needed.add(ITEM_PREFIX + sku);
            this.queueItemArt(sku);
        }
        // The signs, bars and cursor of the rival's buildings.
        if (rivals.length > 0) {
            this.needed.add(STARTER_TEXTURE);
            this.atlas(STARTER_TEXTURE, m.starter.json, "atlas/");
        }
    }
    // The stored save as it is, before it is checked and migrated.
    savedCity() {
        try {
            return JSON.parse(safeGet(this.city.keys.save) ?? "null");
        }
        catch {
            return null;
        }
    }
    useStarterCity() {
        this.city.cache.json.add(CITY_KEY, starterCity());
        this.queueCityArt();
    }
    atlas(key, json, folder) {
        if (!this.city.textures.exists(key))
            this.city.load.multiatlas(key, ASSETS + json, ASSETS + folder);
    }
    queueItemArt(sku) {
        const art = this.manifest.items[sku];
        if (!art?.atlas || this.city.textures.exists(ITEM_PREFIX + sku))
            return false;
        this.atlas(ITEM_PREFIX + sku, art.atlas, "items/");
        return true;
    }
    // Loads an item's art outside preload (shop purchases); resolves false if the item has no art.
    ensureItemArt(sku) {
        const { load, textures } = this.city;
        if (textures.exists(ITEM_PREFIX + sku))
            return Promise.resolve(true);
        if (!this.queueItemArt(sku))
            return Promise.resolve(false);
        return new Promise((resolve) => {
            load.once(Phaser.Loader.Events.COMPLETE, () => resolve(textures.exists(ITEM_PREFIX + sku)));
            load.start();
        });
    }
    // Item art of the previous city that this one does not show.
    releaseUnusedArt() {
        const { textures } = this.city;
        for (const key of textures.getTextureKeys()) {
            if ((key.startsWith(ITEM_PREFIX) || key === STARTER_TEXTURE) && !this.needed.has(key))
                textures.remove(key);
        }
    }
    // The city's file is read again for every visit: the simulation works on its arrays.
    releaseCityFile() {
        if (this.city.cache.json.exists(CITY_KEY))
            this.city.cache.json.remove(CITY_KEY);
    }
}
//# sourceMappingURL=CityLoader.js.map