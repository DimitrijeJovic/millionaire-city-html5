import { AudioEvents, SoundId } from "../audio/AudioEvents.js";
import { hqArtSku } from "../game/appearance.js";
import { CityModel } from "../game/city.js";
import { FixedStepClock } from "../game/clock.js";
import { parseCollectibles } from "../game/collectibles.js";
import { companyValueParts } from "../game/companyValue.js";
import { Builder, parseLevels } from "../game/construction.js";
import { parseCrews } from "../game/crew.js";
import { parseDailyRewards } from "../game/dailyBonus.js";
import { buildDefinitions, definitionFiles } from "../game/definitions.js";
import { parseUnlockRules } from "../game/earlyUnlock.js";
import { parseRules } from "../game/economy.js";
import { exchangeGold, goldForShortfall } from "../game/exchange.js";
import { parseExpansions, parseSolidTiles } from "../game/expansions.js";
import { GameState, importCity } from "../game/gameState.js";
import { GameTime } from "../game/gameTime.js";
import { MAP_COLS, MAP_ROWS, TILE, relativeToTile } from "../game/geometry.js";
import { parseGifts } from "../game/gifts.js";
import { cleanProfileName, parseLocalProfile } from "../game/localProfile.js";
import { bonusParameters, collectEvents, itemEvents } from "../game/missionEvents.js";
import { Missions, parseMissionRules } from "../game/missions.js";
import { levelForExp, parseXpTable } from "../game/progression.js";
import { RivalMarket } from "../game/rivals.js";
import { Tutorial } from "../game/tutorial.js";
import { composeVisitSave, isNpcCityFile, isUpgradable, mergeVisitorProgress, rentOutHouses } from "../game/visitMode.js";
import { npcCityFile } from "../game/visits.js";
import { ProfileStore } from "../services/ProfileStore.js";
import { LocalSaveStore } from "../services/SaveStore.js";
import { cityFileOf, cityKeys, homeSearch, visitSearch } from "../services/cityAddress.js";
import { readSettings, safeGet, writeSettings } from "../services/localSettings.js";
import { FriendsBar, OptionsPanel } from "../ui/BottomBar.js";
import { showCompanyValuePopup, showExchangePopup, showNamePopup, showNoCashPopup, showNoGoldPopup, showNoticePopup, showTradePopup } from "../ui/CityPopups.js";
import { Hud } from "../ui/Hud.js";
import { InfoPanel } from "../ui/InfoPanel.js";
import { LevelPopup, MissionPanel } from "../ui/MissionPanel.js";
import { NoteRainView } from "../ui/NoteRainView.js";
import { ProfilePanel } from "../ui/ProfilePanel.js";
import { ShopPanel } from "../ui/ShopPanel.js";
import { StoragePanel } from "../ui/StoragePanel.js";
import { UiFrames } from "../ui/SwfPanel.js";
import { UiSounds } from "../ui/UiSounds.js";
import { Toolbar } from "../ui/Toolbar.js";
import { DailyRewardPopup } from "../ui/bonusPopups.js";
import { showUnlockPopup } from "../ui/extraPopups.js";
import { Announcements } from "./Announcements.js";
import { BuildTools } from "./BuildTools.js";
import { CityCamera } from "./CityCamera.js";
import { ClubController } from "./ClubController.js";
import { CollectiblesController } from "./CollectiblesController.js";
import { ContractorsController } from "./ContractorsController.js";
import { ContractsController } from "./ContractsController.js";
import { EffectsLayer, FX_BUILDING_BOUGHT, FX_DOUBLE_RENT, FX_GIFT_OPENED, FX_HOUSE_INCOME, FX_HQ_SKIN, FX_SHOP_CUSTOMER } from "./EffectsLayer.js";
import { EnhancedEffects } from "./EnhancedEffects.js";
import { ExpansionSigns } from "./ExpansionSigns.js";
import { GiftsController } from "./GiftsController.js";
import { ItemViews } from "./ItemViews.js";
import { MapInfoController } from "./MapInfoController.js";
import { MapInteractions } from "./MapInteractions.js";
import { CityLoader } from "./CityLoader.js";
import { PlaneController } from "./PlaneController.js";
import { RivalsController } from "./RivalsController.js";
import { ShopCatalogue } from "./ShopCatalogue.js";
import { SnowView } from "./SnowView.js";
import { TrafficView } from "./TrafficView.js";
import { TrainerController } from "./TrainerController.js";
import { TutorialController } from "./TutorialController.js";
import { VisitorController } from "./VisitorController.js";
import { ADVISOR_COUNT, ASSETS, BASE_OK, ICON_DEPTH } from "./cityContext.js";
import { addMapSurround } from "./mapSurround.js";
const FEMALE_BOSS = 1;
function toggleFullScreen() {
    if (document.fullscreenElement)
        void document.exitFullscreen();
    else
        void document.documentElement.requestFullscreen?.();
}
const HQ_PAN_MS = 500;
// Tutorial: the tiles to paint, 2 px line and 25 % fill.
const TUTORIAL_TILE_ALPHA = 0.25;
const ECONOMY_TICK_MS = 1000;
// Original logic tick: one ItemObject.logicUpdate per 25 fps stage frame.
const LOGIC_STEP_MS = 40;
// How quickly a looping sound takes its next volume; long enough for the steps of the simulation to blend.
const VOLUME_SMOOTHING_S = 0.05;
class PhaserSound {
    constructor(scene) {
        this.scene = scene;
    }
    play(id, loop, { delayMs = 0, volume = 1 } = {}) {
        if (loop) {
            const existing = this.scene.sound.get(id);
            if (existing?.isPlaying)
                return;
            this.scene.sound.play(id, { loop: true, volume });
        }
        else if (!this.scene.sound.locked) {
            // While the browser holds sound back, effects would pile up and all start with the first click.
            this.scene.sound.play(id, { delay: delayMs / 1000, volume });
        }
    }
    setVolume(id, volume) {
        const sound = this.scene.sound.get(id);
        if (sound instanceof Phaser.Sound.WebAudioSound)
            sound.volumeNode.gain.setTargetAtTime(volume, sound.volumeNode.context.currentTime, VOLUME_SMOOTHING_S);
        else if (sound instanceof Phaser.Sound.HTML5AudioSound)
            sound.setVolume(volume);
    }
    // A stopped sound would stay in the manager.
    stop(id) {
        this.scene.sound.removeByKey(id);
    }
}
export class CityScene extends Phaser.Scene {
    constructor() {
        super("city");
        this.loader = new CityLoader(this);
        this.effects = new EffectsLayer(this);
        this.enhanced = new EnhancedEffects(this);
        this.items = new ItemViews(this);
        this.planes = new PlaneController(this);
        this.trafficView = new TrafficView(this);
        this.expansions = new ExpansionSigns(this);
        this.camera = new CityCamera(this);
        this.mapInfo = new MapInfoController(this);
        this.contracts = new ContractsController(this);
        this.contractors = new ContractorsController(this);
        this.build = new BuildTools(this);
        this.interactions = new MapInteractions(this);
        this.catalogue = new ShopCatalogue(this);
        this.visitor = new VisitorController(this);
        this.clubs = new ClubController(this);
        this.storedGifts = new GiftsController(this);
        this.announcements = new Announcements(this);
        this.snow = new SnowView(this);
        this.notice = null;
        // The city has been created and can be simulated and saved.
        this.ready = false;
        this.clock = new FixedStepClock(LOGIC_STEP_MS);
        this.profiles = new ProfileStore();
        this.dpr = 1;
        this.texts = {};
        this.lookup = (tid, fallback) => this.texts[tid] ?? fallback;
        this.xpTable = [];
        this.economyTimer = 0;
        this.level = 1;
        // Absent in a visited city.
        this.collectibles = null;
        this.dailyReward = null;
        this.rivals = null;
        // Null once the tutorial is over.
        this.tutorial = null;
        this.tutorialTiles = null;
        this.uiSounds = null;
        this.profilePanel = null;
        // Visitor role in an original offline NPC city (?visit=npc_advisor|npc_boss); null in the player's own city.
        this.visitCity = null;
        this.ownSave = null;
        this.logicSteps = 0;
    }
    init({ address, navigator, notice }) {
        this.address = address;
        this.keys = cityKeys(address);
        this.preferences = this.profiles.preferences(address.profile);
        this.gameTime = new GameTime(this.preferences.clockOffsetMs);
        this.visitCity = address.visit;
        this.navigator = navigator;
        this.notice = notice;
    }
    preload() {
        this.loader.queue();
    }
    create() {
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.close, this);
        const file = this.loader.cityFile;
        if (!file) {
            this.navigator.failed(`The file public/${cityFileOf(this.address)} was not found. It is not included in the repository; see README, "Preparing the City Data".`);
            return;
        }
        this.loader.releaseUnusedArt();
        this.dpr = this.registry.get("dpr") ?? 1;
        this.manifest = this.cache.json.get("manifest");
        const rules = {};
        for (const f of definitionFiles()) {
            const data = this.cache.json.get("rules:" + f);
            if (data)
                rules[f] = data;
        }
        const defs = buildDefinitions(rules);
        const contractsXml = this.cache.json.get("rules:contracts.json");
        this.rules = parseRules(contractsXml, this.cache.json.get("rules:contractsTypes.json"), this.cache.json.get("rules:settings.json"));
        this.store = new LocalSaveStore(this.keys.save);
        let data;
        if (this.visitCity) {
            // canOpenCity has checked that there is one.
            this.ownSave = this.store.load();
            const now = this.gameTime.now();
            const skin = file.hqSkins?.[this.visitor.visitedNpc(this.ownSave.bossGenre)];
            const visited = importCity({ ...file, profile: { ...file.profile, ...(skin ? { hqSkin: skin } : {}) } }, now);
            data = composeVisitSave(this.ownSave, rentOutHouses(visited, defs, this.rules, now));
        }
        else {
            data = this.address.fresh ? null : this.store.load();
            if (!data) {
                data = importCity(file, this.gameTime.now());
                this.store.save(data);
            }
        }
        const hasItem = (sku) => defs.has(sku) && this.manifest.items[sku]?.status === "ok";
        const collectibleRules = parseCollectibles({
            gifts: this.cache.json.get("rules:collectiblesDefinitions.json"), groups: this.cache.json.get("rules:collectiblesGroupsDefinitions.json"),
            rewards: this.cache.json.get("rules:collectiblesRewardDefinitions.json"), chances: this.cache.json.get("rules:collectiblesChances.json"),
            settings: this.cache.json.get("rules:settings.json"),
        }, hasItem);
        const node = (name) => this.cache.json.get(`rules:${name}.json`);
        this.gifts = parseGifts(node("giftDefinitions"), node("boxPrizeDefinition"), node("giftSequenceDefinition"), hasItem);
        this.state = new GameState(data, defs, this.rules, { visiting: !!this.visitCity,
            collectibles: { rules: collectibleRules, isUnlocked: () => this.builder.level() >= collectibleRules.unlockLevel },
            dailyRewards: parseDailyRewards(this.cache.json.get("rules:dailyRewardsDefinitions.json"), hasItem),
            birthdayRewards: () => this.preferences.options.birthdayRewards, gifts: this.gifts, crews: parseCrews(node("crewMechanicsDefinition")),
            level: () => levelForExp(this.xpTable, this.state.data.profile.exp) });
        this.state.advance(this.gameTime.now());
        // Contracts that ended while the game was closed are not news.
        this.state.takeRefunded();
        this.city = new CityModel({
            ...file, roads: data.roads, terrain: data.terrain,
            items: data.items.map((i) => ({ sid: i.sid, sku: i.sku, x: i.x, y: i.y, state: { mode: String(i.state?.mode ?? "") } })),
        }, defs);
        this.audio = new AudioEvents(new PhaserSound(this), () => this.time.now);
        this.audio.addedEnabled = this.preferences.options.enhancedEffects;
        this.texts = this.cache.json.get("locale");
        this.panel = new InfoPanel(document.getElementById("info-panel"), this.texts, () => this.interactions.select(null));
        this.setupHud();
        const settingsXml = this.cache.json.get("rules:settings.json")._children?.[0] ?? {};
        this.builder = new Builder(this.state, parseLevels(this.cache.json.get("rules:XPTable.json")), {
            itemProfitPercentage: Number(settingsXml.destroyItemProfitPercentage ?? 35),
            terrainProfitPercentage: Number(settingsXml.destroyTerrainProfitPercentage ?? 100),
        }, parseSolidTiles(this.cache.json.get("rules:universe__map.json")), parseExpansions(this.cache.json.get("rules:expansions.json"), this.cache.json.get("rules:expansionsPrices.json")), parseUnlockRules(node("unlockSegmentsCash"), node("unlockSegmentsVisibility"), node("settings")));
        this.uiFrames = new UiFrames(this.cache.json.get("ui_atlas"), ASSETS + "atlas/");
        this.layouts = this.cache.json.get("ui_layout");
        this.contracts.setup();
        this.builder.advance(this.gameTime.now());
        this.missions = new Missions(parseMissionRules(this.cache.json.get("rules:missionDefinitions.json")), this.state.data.missions, () => this.state.data.tutorial === null);
        this.market = new RivalMarket(this.state, this.builder, Number(settingsXml.sellPricePercentage ?? 20));
        this.level = this.builder.level();
        this.setupTools();
        this.contractors.setup();
        if (!this.visitCity)
            this.setupCollectibles(collectibleRules);
        this.setupBottomBar();
        this.setupMissions();
        this.trafficView.setup();
        if (!this.visitCity)
            this.expansions.draw();
        if (this.state.data.rivals.length > 0)
            this.setupRivals();
        this.buildBackground();
        this.buildGround();
        this.items.build();
        this.items.refreshConnections("silent");
        this.interactions.setupCursors();
        this.camera.setup();
        this.interactions.setup();
        this.uiSounds = new UiSounds(document.getElementById("ui"), (sound) => this.audio.interface(sound));
        this.sound.pauseOnBlur = false;
        this.game.events.on(Phaser.Core.Events.HIDDEN, this.audio.endSustained, this.audio);
        if (this.sound.locked)
            this.sound.once(Phaser.Sound.Events.UNLOCKED, this.playCurrentMusic, this);
        else
            this.playCurrentMusic();
        if (this.visitCity)
            this.visitor.start();
        else if (this.state.data.tutorial)
            this.startTutorial();
        else
            this.offerDailyBonus();
        this.announcements.setup(this.xpTable);
        window.mcity = this.debugApi();
        if (this.notice)
            showNoticePopup(document.getElementById("popup-host"), this.layouts.popup_confirm, this.uiFrames, "City not found", this.notice);
        this.ready = true;
        this.navigator.opened();
    }
    // DollarsGame.getCurrentMusic.
    playCurrentMusic() {
        this.audio.music(this.visitCity ? SoundId.RonaldMusic : this.state.data.tutorial ? SoundId.TutorialMusic : SoundId.MainMusic);
    }
    setupHud() {
        this.hud = new Hud(document.getElementById("hud"), this.cache.json.get("ui_layout").hud_new, this.cache.json.get("ui_atlas"), ASSETS + "atlas/", this.lookup);
        this.xpTable = parseXpTable(this.cache.json.get("rules:XPTable.json"));
        this.refreshHud(false);
    }
    // The next frame runs the economy without waiting for the rest of the second.
    runEconomySoon() {
        this.economyTimer = ECONOMY_TICK_MS;
    }
    refreshHud(animate) {
        const p = this.state.data.profile;
        // Profile.calculateCompanyValue (Company.getCompanyValue) runs when a city loads; afterwards every change of
        // coins, gold, items, contracts and terrain moves the value by the same amount (Profile.set DCCoins / DCCash,
        // initItemAfterBuying, demolish, StateOnRent.setMode, Map.setTileTerrain), which equals recomputing it.
        // HudOwner.onUpdate shows the owner's value while visiting an NPC.
        // The first refresh in create() comes before the builder and the local profile exist; later ones recompute.
        const ready = !!this.builder && !!this.localProfile;
        if (!this.visitCity && ready)
            p.companyValue = this.companyValue().total;
        const shownValue = this.visitCity && ready ? this.visitor.visitedCompanyValue() : p.companyValue;
        const lvl = levelForExp(this.xpTable, p.exp);
        this.hud.setExperienceProgress(lvl.progress, animate ? performance.now() : undefined);
        this.hud.set({
            level: lvl.level, exp: p.exp, coins: p.coins, cash: p.cash, cityName: this.visitCity ? this.visitor.visitedCityName() : p.cityName,
            companyValue: shownValue, addLabel: this.texts.TID_BUTTON_TEXT_ADD ?? "Add",
        });
        this.profilePanel?.refresh();
    }
    // Runs `proceed` once the price can be paid: PopupConfirm first offers gold for the missing dollars, and the
    // exchange continues the purchase that opened it. `withoutGold` is the popup shown when the gold is short as well.
    withCoins(price, proceed, cancel = () => { }, withoutGold = "noGold") {
        const wallet = this.state.data.profile;
        if (wallet.coins >= price) {
            proceed();
            return;
        }
        const host = document.getElementById("popup-host");
        const rate = this.rules.settings.cashToCoins;
        const gold = goldForShortfall(price, wallet.coins, rate);
        if (gold !== null && wallet.cash >= gold) {
            showExchangePopup(host, this.layouts, this.uiFrames, this.lookup, { gold, coins: gold * rate }, () => {
                if (!exchangeGold(wallet, gold, rate))
                    return;
                this.audio.sfx(SoundId.GoldExchanged);
                this.enhanced.goldExchanged(gold, gold * rate);
                this.persist();
                this.refreshHud(false);
                proceed();
            }, cancel);
            return;
        }
        cancel();
        this.audio.interface(SoundId.Denied);
        if (gold === null || withoutGold === "noCash")
            showNoCashPopup(host, this.layouts, this.uiFrames, this.lookup);
        else
            showNoGoldPopup(host, this.layouts, this.uiFrames, this.lookup, { gold, coins: gold * rate, ownedGold: wallet.cash });
    }
    persist() {
        try {
            if (this.visitCity) {
                const own = this.store.load() ?? this.ownSave;
                if (own)
                    this.store.save(mergeVisitorProgress(own, this.state.snapshot()));
                return;
            }
            this.store.save(this.state.snapshot());
        }
        catch (e) {
            console.error("save failed", e);
        }
    }
    collect(view) {
        const now = this.gameTime.now();
        const customers = view.item.def.kind === "commerce" ? this.state.customerSids(view.item.sid) : [];
        const contractSku = this.state.item(view.item.sid)?.state?.contractSku;
        const contractTime = contractSku ? this.contracts.times.get(contractSku) ?? null : null;
        const reward = this.state.collect(view.item.sid, now);
        if (!reward)
            return false;
        this.missionEvents(collectEvents(view.item.def, contractTime));
        this.persist();
        this.audio.sfx(SoundId.Income);
        this.items.refreshIcons();
        const [x, y] = this.items.baseCentre(view);
        if (view.item.def.kind === "commerce") {
            for (const sid of customers) {
                const house = this.items.views.find((v) => v.item.sid === sid);
                if (house)
                    this.effects.play(FX_SHOP_CUSTOMER, ...this.items.baseCentre(house));
            }
        }
        else {
            this.effects.play(FX_HOUSE_INCOME, x, y);
            if (reward.multiplied) {
                this.effects.play(FX_DOUBLE_RENT, x, y);
                this.enhanced.doubleRent(view);
            }
        }
        this.effects.floatText(x, y, `+$${reward.coins.toLocaleString("en-US")}`);
        this.refreshHud(true);
        return true;
    }
    buildBackground() {
        for (const t of this.manifest.background.tiles)
            this.add.image(t.x, t.y, "bg:" + t.file).setOrigin(0, 0).setDepth(-2);
        addMapSurround(this, this.manifest.background.tiles.map((t) => ({ key: "bg:" + t.file, x: t.x, y: t.y })), this.manifest.background.size);
    }
    starterLayouts() {
        return this.cache.json.get("starter_layout");
    }
    ensureItemArt(sku) {
        return this.loader.ensureItemArt(sku);
    }
    groundRows() {
        this.city = new CityModel({
            format: "mcity-html5-city/1", profile: {}, hqLevel: 0, items: [], roads: this.state.data.roads, terrain: this.state.data.terrain,
        }, this.state.defs);
        const idx = this.city.tileIndices();
        const rows = [];
        for (let y = 0; y < MAP_ROWS; y++)
            rows.push(Array.from(idx.subarray(y * MAP_COLS, (y + 1) * MAP_COLS)));
        return rows;
    }
    buildGround() {
        const map = this.make.tilemap({ data: this.groundRows(), tileWidth: TILE, tileHeight: TILE });
        const tiles = map.addTilesetImage("tileset", "tileset", TILE, TILE, 0, 0, 0);
        this.groundLayer = map.createLayer(0, tiles, 0, 0).setDepth(-1);
    }
    refreshGround() {
        this.groundLayer.putTilesAt(this.groundRows(), 0, 0);
        this.trafficView.refreshRoads();
        this.items.refreshConnections();
    }
    openNamePopup() {
        if (this.visitCity || this.tutorial)
            return;
        const p = this.state.data.profile;
        const rule = this.missions.rules.find((r) => r.type === "nameCity" && this.missions.save.up.includes(r.sku));
        const reward = rule ? `${this.texts.TID_GEN_REWARD ?? "Reward"}${this.texts.TID_ESPACIO2PUNTOS ?? ":"} $${Number(rule.rewardAmount).toLocaleString("en-US")}` : "";
        showNamePopup(document.getElementById("popup-host"), this.layouts.popup_mission_Name_01, this.uiFrames, this.lookup, p.cityName, reward, (name) => {
            // PopupName.saveName: new name, nameCity mission reached, HUD updated, plane flies with the name.
            p.cityName = name;
            if (rule)
                this.missions.markReached(rule.sku);
            this.afterProgress(false);
            this.planes.start(name);
        });
    }
    setupTools() {
        const ui = new UiFrames(this.cache.json.get("ui_atlas"), ASSETS + "atlas/");
        const layouts = this.cache.json.get("ui_layout");
        this.toolbar = new Toolbar(document.getElementById("toolbar"), layouts.tool_panel, ui, this.texts.TID_GEN_FREE ?? "Free", (t) => this.chooseTool(t), (a) => this.toolbarAction(a), !!this.visitCity);
        this.shop = new ShopPanel(document.getElementById("shop-panel"), layouts, ui, {
            entries: (kind) => this.catalogue.shopEntries(kind),
            specials: (tab) => this.catalogue.specialEntries(tab),
            imageUrl: (name) => ASSETS + "icons/" + name,
            iconStyle: (sku) => this.catalogue.itemIcon(sku),
            text: (tid, fallback) => this.texts[tid] ?? fallback,
        }, (sku) => this.build.startPlacement(sku), () => this.setTool("select"), (sku) => this.offerUnlock(sku));
        this.storage = new StoragePanel(document.getElementById("storage-panel"), layouts, ui, {
            entries: () => this.catalogue.storageEntries(),
            iconStyle: (sku) => this.catalogue.itemIcon(sku),
            text: (tid, fallback) => this.texts[tid] ?? fallback,
        }, (sku) => this.storedGifts.use(sku), () => this.setTool("select"));
        this.build.setup();
    }
    // BuyBox.onUnlockItem.
    offerUnlock(sku) {
        const def = this.state.defs.get(sku);
        const price = this.builder.unlockPrice(def);
        if (price === null)
            return;
        const host = document.getElementById("popup-host");
        const amount = (attribute) => Number(def.attributes[attribute] ?? 0) || 0;
        showUnlockPopup(host, this.extrasArt(), { name: this.lookup(def.tid, def.name).trim(), icon: this.itemIcon(sku), isWonder: def.kind === "wonder", price,
            exp: amount("exp"), coins: amount("constructionCoins"), cash: amount("constructionCash") }, () => {
            const refusal = this.builder.unlock(def);
            if (refusal === "cash") {
                this.audio.interface(SoundId.Denied);
                showNoGoldPopup(host, this.layouts, this.uiFrames, this.lookup, { missingGold: price - this.state.data.profile.cash });
            }
            if (refusal)
                return;
            this.audio.sfx(SoundId.EarlyUnlock);
            this.persist();
            this.refreshHud(false);
            this.shop.reload();
        });
    }
    setupCollectibles(rules) {
        this.collectibles = new CollectiblesController({
            state: this.state, rules, toolbar: this.toolbar, layouts: this.layouts, ui: this.uiFrames, reveal: this.manifest.gift_reveal,
            art: {
                layouts: this.cache.json.get("collectables_layout"),
                ui: new UiFrames(this.cache.json.get("collectables_atlas"), ASSETS + "atlas/"),
                text: this.lookup, itemIcon: (sku) => this.catalogue.itemIcon(sku), itemDef: (sku) => this.state.defs.get(sku),
            },
            popupHost: document.getElementById("popup-host"), panelHost: document.getElementById("collectibles-panel"),
            giftLayer: document.getElementById("gift-layer"),
            now: () => this.gameTime.now(),
            openStorage: () => this.setTool("storage"),
            changed: () => {
                this.persist();
                this.items.refreshIcons();
                this.interactions.updateHoverCursor();
                this.refreshHud(true);
            },
            rewarded: (reward) => this.receiveReward(reward),
            missingGold: (missingGold) => {
                this.audio.interface(SoundId.Denied);
                showNoGoldPopup(document.getElementById("popup-host"), this.layouts, this.uiFrames, this.lookup, { missingGold });
            },
            giftTaken: () => this.audio.sfx(SoundId.Collectible),
            collectionCompleted: (popup) => {
                this.audio.sfx(SoundId.Collectible);
                this.enhanced.collectionCompleted(popup);
            },
        });
    }
    setupRivals() {
        const clip = this.manifest.fx[FX_BUILDING_BOUGHT];
        const host = document.getElementById("popup-host");
        this.rivals = new RivalsController({
            scene: this, market: this.market, layouts: this.starterLayouts(), text: this.lookup, depth: ICON_DEPTH,
            readyClip: { name: FX_BUILDING_BOUGHT, frames: clip.frames, fps: clip.fps, scale: 1 / clip.art_scale },
            now: () => this.gameTime.now(),
            confirm: (price, accept) => showTradePopup(host, this.layouts, this.uiFrames, this.lookup, this.lookup("TID_BUY_FOR", "Buy For:"), price, accept),
            withCoins: (price, proceed) => this.withCoins(price, proceed),
            changed: () => {
                this.persist();
                this.interactions.updateHoverCursor();
            },
            bought: (sid, price) => this.rivalBought(sid, price),
        });
    }
    // NotificationSellingEnd.onAccept.
    rivalBought(sid, price) {
        const saved = this.state.item(sid);
        this.audio.sfx(SoundId.RivalBought);
        this.items.remove(sid);
        const view = this.items.add(saved);
        this.refreshGround();
        this.missionEvents(itemEvents("buy", this.state.defs.get(saved.sku)));
        this.afterProgress(false);
        if (!view)
            return;
        const [x, y] = this.items.baseCentre(view);
        this.effects.play(FX_BUILDING_BOUGHT, x, y);
        this.effects.floatText(x, y, `-$${price.toLocaleString("en-US")}`);
    }
    startTutorial() {
        const element = (id) => document.getElementById(id);
        this.tutorialTiles = this.add.graphics().setDepth(ICON_DEPTH - 2);
        document.getElementById("ui").classList.add("tutorial");
        this.tutorial = new TutorialController({
            tutorial: new Tutorial(this.state), toolbar: this.toolbar, shop: this.shop, contracts: this.contracts.box, rain: this.rain,
            layouts: this.starterLayouts(), ui: new UiFrames(this.cache.json.get("starter_atlas"), ASSETS + "atlas/"), text: this.lookup,
            hosts: { advisor: element("bonus-popup"), panel: element("tutorial-panel"), arrow: element("tutorial-arrow"), popup: element("popup-host") },
            now: () => this.gameTime.now(),
            bossGenre: () => this.bossGenre(),
            baseSize: (sku) => ({ cols: this.state.defs.get(sku).baseCols, rows: this.state.defs.get(sku).baseRows }),
            itemKind: (sku) => this.state.defs.get(sku).kind,
            screenRect: ({ x, y, w, h }) => {
                const t = relativeToTile(x, y);
                const cam = this.cameras.main;
                const scale = cam.zoom / this.dpr;
                return { x: (t.x * TILE - cam.worldView.x) * scale, y: (t.y * TILE - cam.worldView.y) * scale, w: w * TILE * scale, h: h * TILE * scale };
            },
            highlight: (tiles) => this.highlightTiles(tiles),
            placing: () => this.build.placement?.sku ?? null,
            attachItem: (sku) => void this.build.startPlacement(sku),
            selectTool: (tool) => this.setTool(tool),
            saved: () => this.persist(),
            advisorChosen: () => this.friends.render(),
            finished: () => this.endTutorial(),
        });
        this.tutorial.start();
    }
    highlightTiles(tiles) {
        this.tutorialTiles?.clear().lineStyle(2, BASE_OK, 1).fillStyle(BASE_OK, TUTORIAL_TILE_ALPHA);
        for (const [rx, ry] of tiles) {
            const t = relativeToTile(rx, ry);
            this.tutorialTiles?.fillRect(t.x * TILE, t.y * TILE, TILE, TILE).strokeRect(t.x * TILE, t.y * TILE, TILE, TILE);
        }
    }
    // Tutorial.onStep11: the whole game is open from here on. Missions begin now: nothing done in the tutorial has counted,
    // so each of them is still paid exactly once.
    endTutorial() {
        this.tutorial = null;
        this.tutorialTiles?.destroy();
        this.tutorialTiles = null;
        document.getElementById("ui").classList.remove("tutorial");
        this.playCurrentMusic();
        this.afterProgress(false);
        this.offerDailyBonus();
    }
    bonusArt() {
        return {
            layouts: this.cache.json.get("daily_bonus_layout"),
            ui: new UiFrames(this.cache.json.get("daily_bonus_atlas"), ASSETS + "atlas/"),
            text: this.lookup, itemIcon: (sku) => this.catalogue.itemIcon(sku), femaleAdvisor: this.bossGenre() === FEMALE_BOSS,
        };
    }
    extrasArt() {
        return { layouts: this.cache.json.get("extras_layout"),
            ui: new UiFrames(this.cache.json.get("extras_atlas"), ASSETS + "atlas/"), text: this.lookup };
    }
    itemIcon(sku) {
        return this.catalogue.itemIcon(sku);
    }
    player() {
        return this.localProfile;
    }
    get newestItems() {
        return Number(this.cache.json.get("rules:settings.json")._children?.[0]?.newItemsRev ?? 0);
    }
    // Profile.isNewItem.
    hasNewItems() {
        return this.state.data.newItemsSeen < this.newestItems;
    }
    // WelcomeProgress.STEP_DAILY_BONUS, the first popup after the player's own city has loaded.
    offerDailyBonus() {
        const offer = this.state.openDailyBonus(this.gameTime.now());
        this.persist();
        if (!offer)
            return;
        this.dailyReward = new DailyRewardPopup(this.bonusHost(), this.bonusArt(), () => {
            const reward = this.state.claimDailyBonus();
            if (reward)
                this.afterProgress(true);
            return reward;
        }, (day, at) => {
            this.audio.sfx(SoundId.DailyBonus);
            this.enhanced.dayClaimed(day, at);
        });
        this.dailyReward.show(offer);
    }
    bonusHost() {
        return document.getElementById("bonus-popup");
    }
    bossGenre() {
        return this.state.data.bossGenre;
    }
    npcNames() {
        return (this.cache.json.get("rules:NPCDefinitions.json")?._children ?? []).map((n) => String(n.name));
    }
    // The vault button opens the bar with Storage and Collectibles.
    chooseTool(tool) {
        if (tool !== "storage" || !this.collectibles) {
            this.setTool(tool);
            return;
        }
        const wasOpen = this.collectibles.vaultBarOpen;
        this.setTool("select");
        this.contractors.multiBar?.setOpen(false);
        if (!wasOpen)
            this.collectibles.toggleVaultBar(this.builder.level());
    }
    receiveReward(reward) {
        this.audio.sfx(SoundId.Income);
        this.afterProgress(true);
        if (reward.type === "item")
            void this.build.startPlacement(reward.sku, true);
        else if (reward.type === "hq")
            void this.showHqSkin(reward);
        else if (reward.type === "plane") {
            void this.planes.start(this.state.data.profile.cityName);
            this.collectibles?.announceReward(reward);
        }
    }
    // ItemObject.launchHQSkinAnimation: the map moves to the headquarters, which change under an effect; then the popup.
    async showHqSkin(reward) {
        this.interactions.refreshHqCursor();
        await this.ensureItemArt(hqArtSku(this.state.data.hqSkin));
        const old = this.items.views.find((v) => v.item.def.kind === "headquarters");
        if (!old) {
            this.collectibles?.announceReward(reward);
            return;
        }
        const [x, y] = this.items.baseCentre(old);
        this.cameras.main.pan(x, y, HQ_PAN_MS);
        this.effects.play(FX_HQ_SKIN, x, y);
        this.items.remove(old.item.sid);
        this.items.add(this.state.item(old.item.sid));
        this.interactions.updateHoverCursor();
        const fx = this.manifest.fx[FX_HQ_SKIN];
        this.time.delayedCall((fx.frames * 1000) / fx.fps, () => this.collectibles?.announceReward(reward));
    }
    takeGift(view) {
        const { sid } = view.item;
        if (this.state.pendingGift(sid) === null)
            return false;
        this.panel.hide();
        this.mapInfo.schedule(null);
        const centre = this.items.baseCentre(view);
        const opened = this.collectibles?.take(sid, () => {
            const cam = this.cameras.main;
            return { x: ((centre[0] - cam.worldView.x) * cam.zoom) / this.dpr, y: ((centre[1] - cam.worldView.y) * cam.zoom) / this.dpr, zoom: cam.zoom / this.dpr };
        });
        if (opened)
            this.effects.play(FX_GIFT_OPENED, ...centre);
        return true;
    }
    // OptionsPanel, FriendsBar, the reward note rain, the map info boxes and the local profile panel.
    setupBottomBar() {
        const ui = this.uiFrames;
        const layouts = this.layouts;
        const host = document.getElementById("bottom-bar");
        const settings = readSettings();
        this.audio.musicEnabled = settings.music;
        this.audio.sfxEnabled = settings.sound;
        new OptionsPanel(host, layouts.options_panel, ui, { ...settings }, {
            zoomIn: () => this.camera.zoom.zoomIn(),
            zoomOut: () => this.camera.zoom.zoomOut(),
            fullScreen: () => toggleFullScreen(),
            setMusic: (on) => {
                this.audio.setMusicEnabled(on);
                writeSettings({ ...readSettings(), music: on });
            },
            setSound: (on) => {
                this.audio.sfxEnabled = on;
                writeSettings({ ...readSettings(), sound: on });
            },
        });
        const stored = safeGet(this.keys.profile);
        this.localProfile = parseLocalProfile(stored);
        if (!stored) {
            const fromCity = this.loader.cityFile?.profile.userName;
            this.localProfile.userName = cleanProfileName(fromCity ?? "", this.localProfile.userName);
        }
        this.friends = new FriendsBar(host, layouts, ui, this.lookup, () => this.neighbors(), (what) => this.serverOnly(what), (n) => this.selectNeighbor(n));
        this.rain = new NoteRainView(document.getElementById("rain-back"), document.getElementById("rain-front"), layouts, ui);
        this.mapInfo.setup();
        if (!this.visitCity)
            this.setupTrainer();
    }
    setupTrainer() {
        this.profilePanel = new ProfilePanel(document.getElementById("profile-host"), new TrainerController({
            profile: this.address.profile, store: this.profiles, preferences: this.preferences, gameTime: this.gameTime, city: this.state.data,
            cashToCoins: this.cashToCoins(), levelOf: (exp) => levelForExp(this.xpTable, exp).level,
            player: () => this.localProfile,
            playerChanged: (player) => {
                this.localProfile = player;
                this.persist();
                this.refreshHud(false);
                this.friends.render();
            },
            totalsChanged: () => {
                this.afterProgress(false);
                this.friends.render();
            },
            gifts: () => [...this.gifts.gifts.values()].map((gift) => {
                const stored = gift.itemSku ?? gift.sku;
                return { sku: gift.sku, name: this.lookup(this.state.defs.get(gift.itemSku ?? "")?.tid ?? gift.tid, gift.sku).trim(), kind: gift.type,
                    icon: this.itemIcon(stored), stored: this.state.storedCount(stored), maxAmount: gift.maxAmount };
            }),
            addGift: (sku) => {
                if (!this.state.addToStorage(sku))
                    return false;
                this.persist();
                if (this.storage.open)
                    this.storage.show();
                return true;
            },
            timeSkipped: () => {
                this.runEconomySoon();
                if (!this.tutorial && document.getElementById("bonus-popup").hidden)
                    this.offerDailyBonus();
            },
            optionsChanged: () => {
                this.shop.reload();
                this.audio.addedEnabled = this.preferences.options.enhancedEffects;
                if (!this.audio.addedEnabled)
                    this.enhanced.close();
            },
            saveCity: () => this.persist(),
            openActiveProfile: () => this.goHome(),
        }));
    }
    cashToCoins() {
        const s = this.cache.json.get("rules:settings.json")._children?.[0] ?? {};
        return Number(s.cashToCoins ?? 0) || 0;
    }
    // FriendsManager.npcsLoad: every NPC that is not an advisor plus the player's own advisor (profile bossGenre picks
    // one of the BOSS_COUNT = 2 advisors), then the player. Friends come from the server and are not listed.
    neighbors() {
        const npcs = (this.cache.json.get("rules:NPCDefinitions.json")?._children ?? []);
        const genre = this.bossGenre();
        const list = npcs.filter((_, i) => i >= ADVISOR_COUNT || i === genre).map((n) => ({
            name: String(n.name), companyValue: Number(n.companyValue) || 0, level: levelForExp(this.xpTable, Number(n.xp) || 0).level,
            photo: n.url ? ASSETS + "icons/npcs/" + String(n.url) : null, myself: false,
            city: npcCityFile(npcs.map((x) => ({ name: String(x.name) })), String(n.name)),
        }));
        const own = this.visitCity && this.ownSave ? this.ownSave : this.state.data;
        list.push({ name: this.localProfile.userName, companyValue: this.companyValue(own).total, level: this.builder.level(),
            photo: this.localProfile.picture, myself: true, city: null });
        return list;
    }
    companyValue(d = this.state.data) {
        return companyValueParts({
            coins: d.profile.coins, cash: d.profile.cash, cashToCoins: this.cashToCoins(),
            items: d.items.map((it) => {
                const def = this.state.defs.get(it.sku);
                const contract = it.state?.contractSku ? this.rules.contracts.get(it.state.contractSku) : undefined;
                return { companyValue: Math.trunc(Number(def?.attributes.companyValue ?? 0)) || 0, contractCost: contract?.costCoins ?? 0,
                    underConstruction: !!(it.construction || it.crew) };
            }),
            terrainTiles: d.terrain.length, terrainPrice: this.builder.terrainPrice(),
            expansionCash: this.builder.expansionPriceList.map((x) => x.cash), expansionsBought: this.builder.expansionsBought(d.areas),
        });
    }
    openCompanyValue() {
        showCompanyValuePopup(document.getElementById("popup-host"), this.layouts.popup_value, this.uiFrames, this.lookup, this.companyValue());
    }
    toolbarAction(a) {
        if (a === "home")
            this.goHome();
        else if (a === "multifunction" && this.contractors.multiBar) {
            this.collectibles?.close();
            this.contractors.multiBar.setOpen(!this.contractors.multiBar.open);
        }
        else
            this.serverOnly(a);
    }
    selectNeighbor(n) {
        if (n.myself) {
            if (this.visitCity)
                this.goHome();
            return;
        }
        if (!isNpcCityFile(n.city) || n.city === this.visitCity)
            return;
        this.navigator.go(visitSearch(this.address.search, n.city));
    }
    goHome() {
        this.navigator.go(homeSearch(this.address.search));
    }
    // Functions that needed the original online server only explain that they are not available. NPC visits are
    // possible offline in the original but are not reconstructed yet (roadmap), which the message says plainly.
    serverOnly(what) {
        const titles = {
            multifunction: this.lookup("TID_HINT_BUTTION_MULTIFUNCTION", "Contractors"),
            invest: this.lookup("TID_INVESTMENTS_TOOLTIP", "Investments"),
            neighbors: this.lookup("TID_BUTTON_TEXT_ADDNEIGHBORS", "Add Neighbors"),
            visit: this.lookup("TID_BUTTON_TEXT_ADDNEIGHBORS", "Add Neighbors"),
        };
        const body = what === "visit"
            ? "Visiting neighbour cities is not available in this version yet."
            : "This feature needs the original online server, which the desktop version does not have.";
        showNoticePopup(document.getElementById("popup-host"), this.layouts.popup_confirm, this.uiFrames, titles[what] ?? what, body);
    }
    setupMissions() {
        const ui = new UiFrames(this.cache.json.get("ui_atlas"), ASSETS + "atlas/");
        const layouts = this.cache.json.get("ui_layout");
        const texts = {
            text: (tid, fallback) => this.texts[tid] ?? fallback,
            icon: (type) => (this.manifest.mission_icons[type] ? ASSETS + this.manifest.mission_icons[type] : null),
            feed: (img) => (this.manifest.feed_images?.includes(img) ? ASSETS + "feed/" + img : null),
        };
        this.missionPanel = new MissionPanel(document.getElementById("missions"), document.getElementById("popup-host"), layouts, ui, this.missions, texts, (sku) => this.claimMission(sku), () => this.openNamePopup(), this.rain);
        this.hud.onCityNameClick(() => this.openNamePopup());
        this.levelPopup = new LevelPopup(document.getElementById("level-popup"), layouts.popup_next_level, ui, texts, this.rain);
        this.checkMissionConditions();
        this.missions.evaluate(this.level);
        this.missionPanel.refresh();
    }
    claimMission(sku) {
        const reward = this.state.claimMission(this.missions, sku);
        if (!reward)
            return null;
        this.persist();
        // MissionItem.applyReward plays SOUND_INCOME.
        this.audio.sfx(SoundId.Income);
        this.afterProgress(true);
        return reward;
    }
    missionEvents(events) {
        let any = false;
        for (const [type, param] of events)
            any = this.missions.register(type, param) || any;
        if (any)
            this.afterProgress(false);
    }
    // Profile.eventCheck (earn), StateOnRent.doDoLogicUpdate (checkInfluence) and
    // ItemObject.checkInfluenceEvent (bonus) report values that satisfy thresholds once.
    checkMissionConditions() {
        const p = this.state.data.profile;
        let changed = this.missions.check("earn", "DCCoins", p.coins);
        changed = this.missions.check("earn", "companyValue", p.companyValue) || changed;
        if (this.visitCity)
            return changed;
        const all = this.state.footprints();
        const bySid = new Map(all.map((f) => [f.sid, f]));
        const customers = this.state.allCustomerSids();
        for (const f of all) {
            if (f.def.kind === "commerce") {
                const population = (customers.get(f.sid) ?? []).reduce((n, sid) => n + Number(bySid.get(sid)?.def.attributes.tenants ?? 0), 0);
                changed = this.missions.check("checkInfluence", f.def.sku, population) || changed;
            }
            else if (f.def.kind === "house") {
                const pct = this.state.houseInfluencePercent(f, all);
                for (const param of bonusParameters(f.def.sku))
                    changed = this.missions.check("bonus", param, pct) || changed;
            }
        }
        return changed;
    }
    // Re-evaluates missions and the level after anything that changes counts, coins or experience.
    afterProgress(animateHud) {
        this.checkMissionConditions();
        const level = this.builder.level();
        if (level > this.level) {
            const unlocked = [...this.state.defs.values()].filter((d) => Number(d.attributes.level) === level && d.attributes.unlockCondition === "level").length;
            this.level = level;
            // PopupLevel.showPopup plays SOUND_LEVEL.
            this.audio.sfx(SoundId.Level);
            this.levelPopup.show(level, unlocked);
        }
        else {
            // The Trainer can take experience away.
            this.level = level;
        }
        this.missions.evaluate(this.level);
        this.missionPanel.refresh();
        this.persist();
        this.refreshHud(animateHud);
    }
    setTool(tool) {
        this.contractors.stopTool();
        this.build.cancelPlacement();
        this.collectibles?.close();
        this.build.cursor.clear();
        this.interactions.select(null);
        this.input.setDefaultCursor("default");
        if (tool === "build" || tool === "storage") {
            this.toolbar.select(tool);
            this.storage.hide();
            this.shop.hide();
            // ToolsBar: the notice about new items ends with the first look at the shop.
            if (tool === "build")
                this.state.data.newItemsSeen = Math.max(this.state.data.newItemsSeen, this.newestItems);
            (tool === "build" ? this.shop : this.storage).show();
            return;
        }
        this.shop.hide();
        this.storage.hide();
        this.toolbar.select(tool);
    }
    // Runs when the scene is stopped, before Phaser destroys its sprites, input and timers. What lives outside the scene
    // (the page, the sound and scale managers, the caches) has to be given back here.
    close() {
        if (this.ready)
            this.persist();
        this.ready = false;
        this.sound.off(Phaser.Sound.Events.UNLOCKED, this.playCurrentMusic, this);
        this.uiSounds?.close();
        this.enhanced.close();
        if (this.audio)
            this.game.events.off(Phaser.Core.Events.HIDDEN, this.audio.endSustained, this.audio);
        this.sound.removeAll();
        this.rain?.destroy();
        this.hud?.destroy();
        this.mapInfo.close();
        this.contracts.box?.hide();
        this.shop?.destroy();
        this.planes.end();
        this.camera.close();
        this.input.setDefaultCursor("default");
        this.loader.releaseCityFile();
        delete window.mcity;
    }
    update(_time, delta) {
        if (!this.ready)
            return;
        this.audio.flush();
        const steps = this.clock.advance(delta);
        this.logicSteps += steps;
        for (let i = 0; i < steps; i++) {
            this.trafficView.step(LOGIC_STEP_MS);
            this.planes.step();
            this.collectibles?.step(LOGIC_STEP_MS);
            this.dailyReward?.step();
            this.tutorial?.step();
            this.snow.step();
            this.visitor.step(LOGIC_STEP_MS);
            this.announcements.step();
        }
        this.trafficView.draw();
        this.contractors.update(steps, delta);
        this.camera.update(delta);
        this.tutorial?.draw();
        this.rivals?.update(this.clock.simulatedMs);
        this.mapInfo.refresh(delta);
        this.items.updateBars();
        const t = this.clock.simulatedMs;
        this.economyTimer += delta;
        if (this.economyTimer >= ECONOMY_TICK_MS) {
            this.economyTimer = 0;
            const now = this.gameTime.now();
            const changed = [...this.state.advance(now), ...this.builder.advance(now)];
            if (changed.length) {
                this.persist();
                this.items.refreshIcons();
                for (const v of this.items.views)
                    this.items.refreshNotice(v);
                this.interactions.updateHoverCursor();
                // The refund of a cancelled contract arrives with the end of its timer.
                this.refreshHud(false);
            }
            this.showRefunds();
            if (this.checkMissionConditions())
                this.afterProgress(false);
            // A new day may have begun during the visit.
            if (this.visitor.visit)
                this.toolbar.setUpgradesLeft(this.visitor.visit.remaining(now));
        }
        this.effects.update(t);
        this.enhanced.update(delta);
        this.items.animate(t);
    }
    showRefunds() {
        for (const sid of this.state.takeRefunded()) {
            this.audio.sfx(SoundId.ContractCancelled);
            const view = this.items.views.find((v) => v.item.sid === sid);
            if (view)
                this.enhanced.contractCancelled(view, this.rules.settings.cancelRefundPercentage);
        }
    }
    debugApi() {
        return {
            scene: this,
            itemAt: (sx, sy) => {
                const hits = this.input.hitTestPointer({ x: sx * this.dpr, y: sy * this.dpr, camera: this.cameras.main });
                return hits.map((h) => h.getData("view")?.item.sku);
            },
            state: () => ({
                services: { tool: this.contractors.serviceTool, data: this.contractors.services },
                visit: this.visitCity,
                visitUpgradesLeft: this.visitor.visit?.remaining(this.gameTime.now()) ?? null,
                tutorial: this.state.data.tutorial && { ...this.state.data.tutorial },
                bossGenre: this.state.data.bossGenre,
                rivals: this.state.data.rivals.map((r) => [r.sid, r.sku, this.market.price(r.sid), this.market.purchaseLeftMs(r.sid, this.gameTime.now())]),
                upgradable: this.visitCity ? this.state.data.items.filter((i) => isUpgradable(this.state.defs.get(i.sku), i.state?.mode)).map((i) => i.sid) : [],
                views: this.items.views.length,
                missing: this.city.missingDefinitions,
                zoom: this.camera.zoom.current,
                logicSteps: this.logicSteps,
                simulatedMs: this.clock.simulatedMs,
                selected: this.interactions.selected?.item.sku ?? null,
                profile: this.state.data.profile,
                modes: this.state.data.items.filter((i) => i.state).map((i) => [i.sid, i.sku, i.state.mode, i.state.timeMs]),
                icons: this.items.views.filter((v) => v.icon).map((v) => [v.item.sid, v.icon.texture]),
                tool: this.toolbar.tool,
                disconnected: [...this.items.disconnectedSids],
                wonders: this.state.wonderEffects(),
                shopOpen: this.shop.open,
                storage: [...this.state.data.storage],
                placing: this.build.placement?.sku ?? null,
                construction: this.state.data.items.filter((i) => i.construction).map((i) => [i.sid, i.sku, i.construction.timeMs]),
                roads: this.state.data.roads.length,
                plane: this.planes.plane ? [Math.round(this.planes.plane.position.x), Math.round(this.planes.plane.position.y)] : null,
                planeFlag: this.planes.plane?.flagOffsets?.map((y) => Math.round(y * 100) / 100) ?? null,
                planeSku: this.state.data.planeSku,
                hqSkin: this.state.data.hqSkin,
                collectibles: structuredClone(this.state.data.collectibles),
                gifts: this.items.views.filter((v) => v.giftIcon).map((v) => [v.item.sid, this.state.pendingGift(v.item.sid)]),
                dailyBonus: structuredClone(this.state.data.dailyBonus),
                npcIncome: { ...this.state.data.npcIncome },
                giftsFlying: this.collectibles?.flying ?? 0,
                plots: this.builder.plots(),
                areas: [...this.state.data.areas],
                cars: this.trafficView.traffic?.agents.map((a) => [a.sku, Math.round(a.x), Math.round(a.y), Math.round(a.angle)]) ?? [],
                level: this.level,
                missions: { up: [...this.state.data.missions.up], reached: [...this.state.data.missions.reached], given: [...this.state.data.missions.given] },
                counts: { ...this.state.data.missions.counts },
                terrain: this.state.data.terrain.length,
                items: this.state.data.items.length,
                effects: this.effects.running.map((e) => e.key),
                enhancedEffects: this.enhanced.running,
                snow: this.snow.isFalling,
                unlocked: [...this.state.data.unlocked],
                press: [...this.state.data.press],
                crews: this.state.data.items.filter((i) => i.crew).map((i) => [i.sid, [...i.crew]]),
                moveTool: this.contractors.moveTool ? (this.contractors.freeMove ? "gift" : "paid") : null,
                camera: { x: this.cameras.main.midPoint.x, y: this.cameras.main.midPoint.y, zoom: this.cameras.main.zoom },
                fps: this.game.loop.actualFps,
            }),
            worldToScreen: (wx, wy) => {
                const cam = this.cameras.main;
                return { x: ((wx - cam.worldView.x) * cam.zoom) / this.dpr, y: ((wy - cam.worldView.y) * cam.zoom) / this.dpr };
            },
            // Test hook: shifts every stored timestamp back, as if `ms` of real time had passed.
            fastForward: (ms) => {
                for (const it of this.state.data.items) {
                    if (it.state)
                        it.state.savedAt -= ms;
                    if (it.construction)
                        it.construction.savedAt -= ms;
                }
                this.runEconomySoon();
            },
            selectTool: (t) => this.setTool(t),
            why: (rx, ry, sku) => {
                const t = relativeToTile(rx, ry);
                return { terrain: this.builder.canBuyTerrain(t.x, t.y), road: this.builder.canBuildRoad(t.x, t.y), place: sku ? this.builder.canPlace(sku, t.x, t.y) : null };
            },
            buy: (sku) => this.build.startPlacement(sku),
            tileScreen: (rx, ry) => {
                const t = relativeToTile(rx, ry);
                const cam = this.cameras.main;
                return { x: ((t.x * TILE + TILE / 2 - cam.worldView.x) * cam.zoom) / this.dpr, y: ((t.y * TILE + TILE / 2 - cam.worldView.y) * cam.zoom) / this.dpr };
            },
            screenOf: (sid) => {
                const v = this.items.views.find((x) => x.item.sid === sid);
                if (!v)
                    return null;
                const cam = this.cameras.main;
                const [ix, iy] = [v.sprite.x + (v.item.def.baseCols * TILE) / 2, v.sprite.y - (v.item.def.baseRows * TILE) / 2];
                return { x: ((ix - cam.worldView.x) * cam.zoom) / this.dpr, y: ((iy - cam.worldView.y) * cam.zoom) / this.dpr };
            },
            views: () => this.items.views.map((v) => ({ sku: v.item.sku, x: v.sprite.x, y: v.sprite.y, frame: v.sprite.frame.name })),
        };
    }
}
//# sourceMappingURL=CityScene.js.map