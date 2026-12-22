import { knownHqSkin, knownPlane } from "./appearance.js";
import { emptyCollectibles, groupState, isCollectibleSave, pickGift, rentGiftChance, } from "./collectibles.js";
import { birthdayReward, calendarDay, drawDailyReward, emptyDailyBonus, isDailyBonusSave, streakDay, } from "./dailyBonus.js";
import { signsContracts } from "./definitions.js";
import { CONTRACT_SIGN_TIME_MS, Mode, abandonTimeMs, clubIncome, houseIncome, houseInfluencePercent, itemIncomeTimeMs, population, shopCustomers, shopIncome, } from "./economy.js";
import { relativeToTile } from "./geometry.js";
import { FREE_MOVE_SKU, prizeAmount } from "./gifts.js";
import { disconnectedItems } from "./hqConnection.js";
import { isNpcIncomeSave } from "./npcIncome.js";
import { isPressList } from "./press.js";
import { isTutorialSave, newTutorial } from "./tutorial.js";
import { wonderEffects } from "./wonders.js";
export const SAVE_VERSION = 7;
// Expansion areas owned at the start (expansions.xml, unlockedOrder 0).
export const INITIAL_AREAS = [14, 15, 20, 21];
const FIRST_LEVEL = { level: 1, levelStartExp: 0, nextLevelExp: null, progress: 0 };
const HOUSE_MODES_WITH_TIMER = new Set([Mode.Renting, Mode.GetRent, Mode.GivingRent, Mode.SigningContract, Mode.CancelingContract]);
// StateOnRent.MODE_GIVING_COLLECTIBLE: the gift is on its way to the vault.
const ORIGINAL_GIVING_GIFT = 15;
// StateOnRent.CONTRACT_CANCEL_TIME: the cancel bar runs for 3 s, then the house waits for a new contract.
export const CONTRACT_CANCEL_TIME_MS = 3000;
export function importCity(file, now) {
    return {
        version: SAVE_VERSION,
        profile: {
            coins: Number(file.profile.DCCoins) || 0, cash: Number(file.profile.DCCash) || 0, exp: Number(file.profile.exp) || 0,
            cityName: file.profile.cityname ?? "", companyValue: Number(file.profile.companyValue) || 0,
            isFan: file.profile.isFan === "1",
        },
        items: file.items.map((it) => {
            const s = it.state;
            const state = s && s.mode !== undefined
                ? {
                    mode: Number(s.mode), timeMs: Number(s.time ?? 0), savedAt: Number(s.savedAt ?? now) || now, contractSku: s.contractSku,
                    cycle: `${it.sid}:${s.contractSku ?? "shop"}:import:${s.savedAt ?? now}`,
                }
                : undefined;
            return { sid: it.sid, sku: it.sku, x: it.x, y: it.y, state };
        }),
        roads: file.roads,
        terrain: file.terrain,
        areas: file.areas ?? [...INITIAL_AREAS],
        nextSid: Math.max(0, ...[...file.items, ...(file.rivals ?? [])].map((i) => i.sid)) + 1,
        missions: {
            up: [...(file.missions?.up ?? [])], reached: [...(file.missions?.reached ?? [])], given: [...(file.missions?.given ?? [])],
            counts: { ...(file.pollCounts ?? {}) },
        },
        storage: [],
        paidCycles: [],
        collectibles: emptyCollectibles(),
        hqSkin: knownHqSkin(file.profile.hqSkin),
        planeSku: knownPlane(file.profile.planeSku),
        dailyBonus: emptyDailyBonus(),
        npcIncome: {},
        bossGenre: Number(file.profile.bossGenre) || 0,
        tutorial: file.profile.tutorialEnd === "0" ? newTutorial() : null,
        rivals: (file.rivals ?? []).map(({ sid, sku, x, y }) => ({ sid, sku, x, y })),
        unlocked: [],
        press: [],
        boxPositions: {},
        newItemsSeen: 0,
    };
}
// Versioned, side-effect free migration of an older save document; returns null if unsupported.
export function migrateSave(data) {
    if (!data || typeof data !== "object")
        return null;
    let d = data;
    if (d.version === 1) {
        const items = Array.isArray(d.items) ? d.items : [];
        d = {
            ...d, version: 2, areas: [...INITIAL_AREAS], nextSid: Math.max(0, ...items.map((i) => i.sid)) + 1,
            profile: { ...d.profile, isFan: false },
        };
    }
    if (d.version === 2)
        d = { ...d, version: 3, missions: { up: [], reached: [], given: [], counts: {} }, storage: [] };
    if (d.version === 3)
        d = { ...d, version: 4, collectibles: emptyCollectibles(), hqSkin: knownHqSkin(undefined), planeSku: knownPlane(undefined) };
    if (d.version === 4)
        d = { ...d, version: 5, dailyBonus: emptyDailyBonus(), npcIncome: {} };
    if (d.version === 5)
        d = { ...d, version: 6, bossGenre: 0, tutorial: null, rivals: [] };
    if (d.version === 6) {
        d = { ...d, version: 7, dailyBonus: { ...d.dailyBonus, birthday: 0 }, unlocked: [], press: [], boxPositions: {}, newItemsSeen: 0 };
    }
    return validateSave(d) ? d : null;
}
export function validateSave(data) {
    if (!data || typeof data !== "object")
        return false;
    const d = data;
    return d.version === SAVE_VERSION && !!d.profile && Number.isFinite(d.profile.coins) && Number.isFinite(d.profile.exp) &&
        Array.isArray(d.items) && d.items.every((i) => Number.isInteger(i.sid) && typeof i.sku === "string") &&
        Array.isArray(d.roads) && Array.isArray(d.terrain) && Array.isArray(d.paidCycles) && Array.isArray(d.areas) &&
        Number.isInteger(d.nextSid) && typeof d.profile.isFan === "boolean" && !!d.missions && Array.isArray(d.missions.up) &&
        Array.isArray(d.missions.reached) && Array.isArray(d.missions.given) && typeof d.missions.counts === "object" && Array.isArray(d.storage) &&
        isCollectibleSave(d.collectibles) && typeof d.hqSkin === "string" && typeof d.planeSku === "string" &&
        isDailyBonusSave(d.dailyBonus) && isNpcIncomeSave(d.npcIncome) && Number.isInteger(d.bossGenre) &&
        (d.tutorial === null || isTutorialSave(d.tutorial)) && Array.isArray(d.rivals) && d.rivals.every(isRivalItem) &&
        d.items.every((i) => i.crew === undefined || (Array.isArray(i.crew) && i.crew.every(isIndex))) &&
        Array.isArray(d.unlocked) && d.unlocked.every((sku) => typeof sku === "string") && isPressList(d.press) &&
        !!d.boxPositions && typeof d.boxPositions === "object" && Object.values(d.boxPositions).every(isIndex) && isIndex(d.newItemsSeen);
}
const isIndex = (n) => Number.isInteger(n) && n >= 0;
function isRivalItem(r) {
    return Number.isInteger(r.sid) && typeof r.sku === "string" && Number.isInteger(r.x) && Number.isInteger(r.y) &&
        (r.purchase === undefined || (Number.isFinite(r.purchase.timeMs) && Number.isFinite(r.purchase.savedAt)));
}
export class GameState {
    constructor(data, defs, rules, options = {}) {
        this.data = data;
        this.defs = defs;
        this.rules = rules;
        this.options = options;
        // Derived from items and roads; null until needed and after every change of the map (mapChanged).
        this.disconnected = null;
        this.refunded = [];
        this.effects = null;
        this.paid = new Set(data.paidCycles);
        this.releaseUnknownGifts();
    }
    // Must follow every change of roads, items, item positions or finished constructions.
    mapChanged() {
        this.disconnected = null;
        this.effects = null;
    }
    isHqConnected(sid) {
        if (this.options.visiting)
            return true;
        this.disconnected ?? (this.disconnected = disconnectedItems(this.footprints(), this.data.roads));
        return !this.disconnected.has(sid);
    }
    wonderEffects() {
        this.effects ?? (this.effects = wonderEffects(this.data.items.flatMap((it) => {
            const def = this.defs.get(it.sku);
            return def?.kind === "wonder" && !it.construction && this.isHqConnected(it.sid) ? [def] : [];
        })));
        return this.effects;
    }
    // ItemObject.influenceValue of a house: decorations around it plus the wonders of the city.
    houseInfluencePercent(house, all) {
        return houseInfluencePercent(house, all) + this.wonderEffects().houseIncomePercent;
    }
    footprints() {
        return this.footprintsOf(this.data.items);
    }
    rivalFootprints() {
        return this.footprintsOf(this.data.rivals);
    }
    footprintsOf(items) {
        const out = [];
        for (const it of items) {
            const def = this.defs.get(it.sku);
            if (!def)
                continue;
            const t = relativeToTile(it.x, it.y);
            out.push({ sid: it.sid, def, tileX: t.x, tileY: t.y });
        }
        return out;
    }
    item(sid) {
        return this.data.items.find((i) => i.sid === sid);
    }
    // Advances the timers of houses and clubs to `now` (same transitions as the local server's normalizeHouseRentState).
    // Clubs come after the houses whose tenants pay them.
    advance(now) {
        const changed = [];
        const ofKind = (kind) => this.data.items.filter((it) => this.defs.get(it.sku)?.kind === kind);
        for (const it of [...ofKind("house"), ...ofKind("club")]) {
            const s = it.state;
            if (!s || !HOUSE_MODES_WITH_TIMER.has(s.mode))
                continue;
            const before = s.mode;
            let elapsed = Math.max(0, now - s.savedAt);
            if (s.mode === Mode.CancelingContract) {
                if (elapsed < s.timeMs) {
                    s.timeMs -= elapsed;
                    s.savedAt = now;
                }
                else {
                    // StateOnRent.setMode pays when MODE_CANCELING_CONTRACT is left, not when the player accepts. The refund and
                    // the new mode are one change of the save, so a reload while the bar runs cannot pay it twice.
                    const refund = this.cancelRefund(s.contractSku);
                    this.data.profile.coins += refund;
                    if (refund > 0)
                        this.refunded.push(it.sid);
                    it.state = { mode: Mode.WaitingForContract, timeMs: 0, savedAt: now };
                    changed.push(it.sid);
                }
                continue;
            }
            if (s.mode === Mode.SigningContract) {
                if (elapsed < s.timeMs)
                    continue;
                elapsed -= s.timeMs;
                const c = this.rules.contracts.get(s.contractSku ?? "");
                s.mode = Mode.Renting;
                s.timeMs = c ? c.incomeTimeMs : 0;
                s.savedAt = now - elapsed;
            }
            if (s.mode === Mode.Renting) {
                if (elapsed < s.timeMs) {
                    s.timeMs -= elapsed;
                    s.savedAt = now;
                }
                else if (this.options.visiting) {
                    // The owner's houses stay rented for the whole visit, so that they can be upgraded.
                    s.timeMs = this.rules.contracts.get(s.contractSku ?? "")?.incomeTimeMs || s.timeMs;
                    s.savedAt = now;
                }
                else {
                    const overdue = elapsed - s.timeMs;
                    const abandon = abandonTimeMs(this.rules, this.rules.contracts.get(s.contractSku ?? ""), s.timeMs);
                    s.mode = Mode.GetRent;
                    s.timeMs = abandon;
                    s.savedAt = now - overdue;
                    elapsed = overdue;
                }
            }
            if (s.mode === Mode.GetRent || s.mode === Mode.GivingRent) {
                if (elapsed >= s.timeMs) {
                    s.mode = Mode.Abandoned;
                    s.timeMs = 0;
                    s.savedAt = now;
                }
                else {
                    s.timeMs -= elapsed;
                    s.savedAt = now;
                }
            }
            // StateOnRent.doDoLogicUpdate: the fees of a club are lost as soon as nobody lives around it.
            if (s.mode === Mode.GetRent && this.defs.get(it.sku).kind === "club" && this.tenantsAround(it.sid) === 0) {
                it.state = { mode: Mode.Abandoned, timeMs: 0, savedAt: now };
                changed.push(it.sid);
                continue;
            }
            if (s.mode !== before)
                changed.push(it.sid);
        }
        for (const sid of this.advanceShops(now))
            if (!changed.includes(sid))
                changed.push(sid);
        return changed;
    }
    // House modes as shops see them: ItemObject.isAffectedByType leaves out houses without a road to the headquarters.
    modes() {
        return new Map(this.data.items.map((i) => [i.sid, this.isHqConnected(i.sid) ? i.state?.mode : undefined]));
    }
    customers(shopSid, all = this.footprints(), modes = this.modes()) {
        const shop = all.find((f) => f.sid === shopSid);
        return shop ? shopCustomers(shop, all, (sid) => modes.get(sid)) : [];
    }
    // Customers of every shop from one snapshot of footprints and house modes (the per-second mission check).
    allCustomerSids() {
        const all = this.footprints();
        const modes = this.modes();
        const out = new Map();
        for (const f of all)
            if (f.def.kind === "commerce")
                out.set(f.sid, shopCustomers(f, all, (sid) => modes.get(sid)).map((c) => c.sid));
        return out;
    }
    // StateOnRent.doDoLogicUpdate for shops: when the timer ends the shop has income ready only if it has
    // customers; otherwise it starts a new period. Ready income without customers returns to renting.
    // Houses are advanced first, so customers are judged with the houses' state at `now`.
    advanceShops(now) {
        const changed = [];
        // Only shop states change in this loop and customers are houses, so one snapshot serves every shop.
        const all = this.footprints();
        const modes = this.modes();
        for (const it of this.data.items) {
            const def = this.defs.get(it.sku);
            const s = it.state;
            if (!s || !def || def.kind !== "commerce")
                continue;
            const period = itemIncomeTimeMs(def);
            if (period <= 0)
                continue;
            const before = s.mode;
            const hasCustomers = this.customers(it.sid, all, modes).length > 0;
            if (s.mode === Mode.Renting) {
                let elapsed = Math.max(0, now - s.savedAt);
                if (elapsed < s.timeMs) {
                    s.timeMs -= elapsed;
                    s.savedAt = now;
                }
                else if (hasCustomers) {
                    s.mode = Mode.GetRent;
                    s.timeMs = 0;
                    s.savedAt = now;
                }
                else {
                    elapsed -= s.timeMs;
                    const rest = elapsed % period;
                    s.timeMs = period - rest;
                    s.savedAt = now;
                    s.cycle = `${it.sid}:shop:${now - rest}`;
                }
            }
            else if (s.mode === Mode.GetRent && !hasCustomers) {
                Object.assign(s, { mode: Mode.Renting, timeMs: period, savedAt: now, cycle: `${it.sid}:shop:${now}` });
            }
            if (s.mode !== before)
                changed.push(it.sid);
        }
        return changed;
    }
    shopIncomeFor(sid) {
        const it = this.item(sid);
        const def = it && this.defs.get(it.sku);
        if (!it || !def || def.kind !== "commerce")
            return null;
        const shop = this.footprints().find((f) => f.sid === sid);
        return shopIncome(shop, this.customers(sid), this.wonderEffects().shopIncomePercent);
    }
    customerSids(shopSid) {
        return this.customers(shopSid).map((f) => f.sid);
    }
    // ItemObject.getPopulation of a shop or a club: the tenants of the rented houses in its area.
    tenantsAround(sid) {
        return population(this.customers(sid));
    }
    pay(cycle, reward) {
        if (this.paid.has(cycle))
            return false;
        this.paid.add(cycle);
        this.data.paidCycles.push(cycle);
        this.data.profile.coins += reward.coins;
        this.data.profile.exp += reward.xp;
        return true;
    }
    // Collecting shop income pays the period once and starts the next period.
    collectShop(sid, now) {
        this.advance(now);
        const it = this.item(sid);
        const def = it && this.defs.get(it.sku);
        const s = it?.state;
        if (!it || !def || !s || def.kind !== "commerce" || s.mode !== Mode.GetRent)
            return null;
        const reward = this.shopIncomeFor(sid);
        if (!reward || reward.coins <= 0)
            return null;
        if (!this.pay(s.cycle ?? `${sid}:shop:${s.savedAt}`, reward))
            return null;
        this.finishIncome(it, this.rollGift(it, def, (rules) => rules.shopChancePercent), now);
        return reward;
    }
    // One state change: the mission becomes GIVEN and its reward lands in the profile and storage.
    claimMission(missions, sku) {
        const reward = missions.claim(sku);
        if (!reward)
            return null;
        this.data.profile.coins += reward.coins;
        this.data.profile.exp += reward.exp;
        this.data.storage.push(...reward.items);
        return reward;
    }
    // ItemObject.isIncomeReady is false while the item is suspended (no road to the headquarters).
    collect(sid, now) {
        if (!this.isHqConnected(sid))
            return null;
        const def = this.defs.get(this.item(sid)?.sku ?? "");
        return def?.kind === "commerce" ? this.collectShop(sid, now) : this.collectRent(sid, now);
    }
    incomeFor(sid) {
        const it = this.item(sid);
        const def = it && this.defs.get(it.sku);
        const c = it?.state?.contractSku ? this.rules.contracts.get(it.state.contractSku) : undefined;
        if (!it || !def || !c)
            return null;
        if (def.kind === "club")
            return clubIncome(def, c, this.tenantsAround(sid), this.level().level);
        const all = this.footprints();
        const self = all.find((f) => f.sid === sid);
        return houseIncome(def, c, this.houseInfluencePercent(self, all));
    }
    level() {
        return this.options.level?.() ?? FIRST_LEVEL;
    }
    // StateOnRent.giveIncome with a double rent: only the dollars are multiplied.
    withWonderMultiplier(reward) {
        const chance = this.wonderEffects().rentMultiplierChancePercent;
        const random = this.options.random ?? Math.random;
        if (chance <= 0 || random() * 100 >= chance)
            return reward;
        return { ...reward, coins: reward.coins * this.rules.settings.incomeMultiplier, multiplied: true };
    }
    // Collecting rent pays the cycle once and returns the house to "waiting for contract".
    collectRent(sid, now) {
        this.advance(now);
        const it = this.item(sid);
        const s = it?.state;
        if (!it || !s || s.mode !== Mode.GetRent || !s.contractSku)
            return null;
        const income = this.incomeFor(sid);
        if (!income)
            return null;
        const reward = this.defs.get(it.sku).kind === "club" ? income : this.withWonderMultiplier(income);
        if (!this.pay(s.cycle ?? `${sid}:${s.contractSku}`, reward))
            return null;
        const contractMs = this.rules.contracts.get(s.contractSku).incomeTimeMs;
        this.finishIncome(it, this.rollGift(it, this.defs.get(it.sku), (rules) => rentGiftChance(rules, contractMs)), now);
        return reward;
    }
    // What follows a collected income: the gift, if one was found, otherwise the next contract or income period.
    finishIncome(it, gift, now) {
        const def = this.defs.get(it.sku);
        if (gift)
            it.state = { mode: Mode.Collectible, timeMs: 0, savedAt: now, gift };
        else if (def?.kind === "commerce")
            it.state = { mode: Mode.Renting, timeMs: itemIncomeTimeMs(def), savedAt: now, cycle: `${it.sid}:shop:${now}` };
        else
            it.state = { mode: Mode.WaitingForContract, timeMs: 0, savedAt: now };
    }
    rollGift(it, def, chance) {
        const c = this.options.collectibles;
        if (!c || this.options.visiting || !c.isUnlocked())
            return null;
        const random = this.options.random ?? Math.random;
        if (random() * 100 >= chance(c.rules))
            return null;
        const waiting = this.data.items.flatMap((i) => i.state?.gift ?? []);
        const source = def.kind === "commerce" ? def.sku : def.attributes.contractsTypeSku ?? "";
        return pickGift(c.rules, source, it.sid, (sku) => this.giftCount(sku) + waiting.filter((w) => w === sku).length);
    }
    // An original save can hold the gift modes without the gift, and a gift can disappear from the rules.
    releaseUnknownGifts() {
        const known = this.options.collectibles?.rules.gifts;
        for (const it of this.data.items) {
            const s = it.state;
            if (s?.mode === ORIGINAL_GIVING_GIFT || (s?.mode === Mode.Collectible && (!s.gift || (known && !known.has(s.gift)))))
                this.finishIncome(it, null, s.savedAt);
        }
    }
    giftCount(sku) {
        return this.data.collectibles.counts[sku] ?? 0;
    }
    pendingGift(sid) {
        const s = this.item(sid)?.state;
        return s?.mode === Mode.Collectible ? s.gift ?? null : null;
    }
    canKeepGift(sku) {
        return this.giftCount(sku) < (this.options.collectibles?.rules.maxUnits ?? 0);
    }
    groupState(groupSku) {
        const rules = this.options.collectibles?.rules;
        return rules ? groupState(rules, this.data.collectibles, groupSku) : null;
    }
    // Command KEEP. Taking the gift ends Mode.Collectible in the same change, so one drop is kept or sold only once.
    keepGift(sid, now) {
        const sku = this.pendingGift(sid);
        if (!sku || !this.canKeepGift(sku))
            return null;
        this.finishIncome(this.item(sid), null, now);
        return this.addGift(sku);
    }
    // Command SELL, offered for a gift of which the player already has the most allowed; returns the dollars paid.
    sellGift(sid, now) {
        const gift = this.options.collectibles?.rules.gifts.get(this.pendingGift(sid) ?? "");
        if (!gift)
            return null;
        this.finishIncome(this.item(sid), null, now);
        this.data.profile.coins += gift.sellCoins;
        return gift.sellCoins;
    }
    // Command BUY, for gold; gifts of a locked collection are not sold.
    canBuyGift(sku) {
        const gift = this.options.collectibles?.rules.gifts.get(sku);
        if (!gift)
            return "unknown";
        if (this.groupState(gift.group) === "locked")
            return "locked";
        if (!this.canKeepGift(sku))
            return "full";
        return this.data.profile.cash < gift.buyCash ? "cash" : null;
    }
    buyGift(sku) {
        if (this.canBuyGift(sku) !== null)
            return null;
        this.data.profile.cash -= this.options.collectibles.rules.gifts.get(sku).buyCash;
        return this.addGift(sku);
    }
    addGift(sku) {
        const group = this.options.collectibles.rules.gifts.get(sku).group;
        const before = this.groupState(group);
        this.data.collectibles.counts[sku] = this.giftCount(sku) + 1;
        return { sku, completedGroup: before === "incomplete" && this.groupState(group) === "ready" ? group : null };
    }
    // Command GET_REWARD. The skin or plane of the group claimed last is used; `requires` keeps the groups of one kind in
    // order, so it is also the best one. An item reward waits in the storage until it is placed.
    claimGroup(groupSku) {
        if (this.groupState(groupSku) !== "ready")
            return null;
        const group = this.options.collectibles.rules.groups.get(groupSku);
        const { counts, claimed } = this.data.collectibles;
        if (group.tradeIn)
            for (const g of group.gifts)
                counts[g.sku]--;
        else
            claimed.push(groupSku);
        const { reward } = group;
        if (reward.type === "hq")
            this.data.hqSkin = reward.sku;
        else if (reward.type === "plane")
            this.data.planeSku = reward.sku;
        else if (reward.type === "item")
            this.data.storage.push(reward.sku);
        this.data.profile.cash += reward.cash;
        this.data.profile.coins += reward.coins;
        this.data.profile.exp += reward.exp;
        return reward;
    }
    // The reward waiting for the player today, drawn on the first call of the day. A clock set back gives nothing: the
    // last reward then counts as taken today, so the next one comes a day later and the streak goes on.
    openDailyBonus(now) {
        const rules = this.options.dailyRewards;
        if (!rules || this.options.visiting)
            return null;
        const save = this.data.dailyBonus;
        const today = calendarDay(now);
        if (save.lastDay !== null && today < save.lastDay)
            save.lastDay = today;
        const day = streakDay(save, today);
        if (day === null)
            return null;
        const drawn = save.offer?.day === today ? rules.get(save.offer.sku) : undefined;
        if (!this.options.birthdayRewards?.())
            save.birthday = 0;
        const reward = drawn ?? (this.options.birthdayRewards?.() ? birthdayReward(rules, save.birthday) : null) ??
            drawDailyReward(rules, day, this.options.random ?? Math.random);
        if (!reward)
            return null;
        save.offer = { day: today, sku: reward.sku };
        const taken = save.collected.slice(0, day - 1).map((sku) => rules.get(sku));
        return { streakDay: day, reward: this.atLevel(reward), collected: taken.map((r) => (r ? this.atLevel(r) : null)) };
    }
    // DailyBonusManager.keepDailyBonus multiplies the dollars of a dated reward by the level.
    atLevel(reward) {
        return reward.date !== null && reward.type === "coins" ? { ...reward, amount: reward.amount * this.level().level } : reward;
    }
    // DailyBonusManager.keepDailyBonus. The offer ends in the same change, so it is paid once. It is paid for the day it
    // was opened on, also when midnight passes before the click.
    claimDailyBonus() {
        const save = this.data.dailyBonus;
        const rule = this.options.dailyRewards?.get(save.offer?.sku ?? "");
        const day = save.offer && streakDay(save, save.offer.day);
        if (!save.offer || !rule || !day)
            return null;
        const reward = this.atLevel(rule);
        if (reward.date !== null)
            save.birthday++;
        save.collected = [...save.collected.slice(0, day - 1), reward.sku];
        save.lastDay = save.offer.day;
        save.offer = null;
        const { profile, storage } = this.data;
        if (reward.type === "exp")
            profile.exp += reward.amount;
        else if (reward.type === "coins")
            profile.coins += reward.amount;
        else if (reward.type === "cash")
            profile.cash += reward.amount;
        if (reward.itemSku !== null)
            storage.push(reward.itemSku);
        return reward;
    }
    // Puts a gift into the storage; false if the storage already holds the most allowed.
    addToStorage(giftSku) {
        const gift = this.options.gifts?.gifts.get(giftSku);
        if (!gift)
            return false;
        const stored = gift.itemSku ?? gift.sku;
        if (this.storedCount(stored) >= gift.maxAmount)
            return false;
        this.data.storage.push(stored);
        return true;
    }
    storedCount(sku) {
        return this.data.storage.filter((s) => s === sku).length;
    }
    // PopupBoxOpen: every kind of box gives its prizes in a fixed order, which goes on from one box to the next.
    openBox(giftSku) {
        const gifts = this.options.gifts;
        const box = gifts?.gifts.get(giftSku)?.type;
        if (!gifts || !box || box === "move" || box === "item" || !this.data.storage.includes(giftSku))
            return null;
        const prizes = gifts.sequences.get(box);
        if (prizes.length === 0)
            return null;
        const position = (this.data.boxPositions[box] ?? 0) % prizes.length;
        const prize = prizes[position];
        const amount = prizeAmount(prize, this.level());
        const { profile, storage } = this.data;
        storage.splice(storage.indexOf(giftSku), 1);
        this.data.boxPositions[box] = (position + 1) % prizes.length;
        if (prize.type === "cash")
            profile.coins += amount;
        else if (prize.type === "exp")
            profile.exp += amount;
        else if (prize.type === "gold")
            profile.cash += amount;
        else if (prize.type === "move")
            storage.push(...Array(amount).fill(FREE_MOVE_SKU));
        else
            storage.push(prize.itemSku);
        return { prize, amount };
    }
    crewOf(def) {
        return this.options.crews?.get(def.attributes.constructionCrew ?? "") ?? null;
    }
    // The places of a club's crew that are taken, or null for an item that is not looking for members.
    hiredCrew(sid) {
        return this.item(sid)?.crew ?? null;
    }
    // PopupHireCrew: one member, or all that are missing. Null if they were hired, otherwise the gold that is short.
    hireCrew(sid, places) {
        const it = this.item(sid);
        const crew = it && this.crewOf(this.defs.get(it.sku));
        if (!it?.crew || !crew)
            return 0;
        const free = crew.jobTids.map((_, i) => i).filter((i) => !it.crew.includes(i));
        const wanted = places === "all" ? free : free.filter((i) => i === places);
        const missing = wanted.length * crew.goldPrice - this.data.profile.cash;
        if (missing > 0)
            return missing;
        this.data.profile.cash -= wanted.length * crew.goldPrice;
        it.crew.push(...wanted);
        return null;
    }
    // A club with all its members waits for the click that opens it, like any other finished building.
    completeCrew(sid, now) {
        const it = this.item(sid);
        const crew = it && this.crewOf(this.defs.get(it.sku));
        if (!it?.crew || !crew || it.crew.length < crew.jobTids.length)
            return false;
        delete it.crew;
        it.construction = { timeMs: 0, savedAt: now };
        return true;
    }
    // Whether an NPC pays for this visit. After the clock was set back the last payment counts as made now.
    openNpcIncome(npc, now) {
        const paid = this.data.npcIncome;
        if (paid[npc] === undefined)
            return true;
        paid[npc] = Math.min(paid[npc], now);
        return now - paid[npc] >= this.rules.settings.npcIncomePeriodMs;
    }
    // DollarsGame.onCloseDailyIncome.
    claimNpcIncome(npc, coins, now) {
        if (coins <= 0 || !this.openNpcIncome(npc, now))
            return false;
        this.data.npcIncome[npc] = now;
        this.data.profile.coins += coins;
        return true;
    }
    contractsFor(sid) {
        const it = this.item(sid);
        const def = it && this.defs.get(it.sku);
        return def ? this.rules.contractsByType.get(def.attributes.contractsTypeSku ?? "") ?? [] : [];
    }
    signContract(sid, contractSku, now) {
        const it = this.item(sid);
        const c = this.rules.contracts.get(contractSku);
        if (!it || !c || !this.contractsFor(sid).includes(contractSku) || !this.isHqConnected(sid))
            return false;
        const s = it.state;
        if (s && s.mode !== Mode.WaitingForContract && s.mode !== Mode.Abandoned)
            return false;
        if (this.data.profile.coins < c.costCoins)
            return false;
        this.data.profile.coins -= c.costCoins;
        it.state = { mode: Mode.SigningContract, timeMs: CONTRACT_SIGN_TIME_MS, savedAt: now, contractSku, cycle: `${sid}:${contractSku}:${now}` };
        return true;
    }
    // StateOnRent.doDoClick (MODE_RENTING, a house or club connected to the HQ) asks TID_CANCEL_CONTRACT; on accept
    // (contractCancelOnAccept) the mode becomes MODE_CANCELING_CONTRACT.
    canCancelContract(sid) {
        const it = this.item(sid);
        const def = it && this.defs.get(it.sku);
        return !!def && signsContracts(def) && it.state?.mode === Mode.Renting && this.isHqConnected(sid);
    }
    // Houses whose cancelled contract was paid back since the last call.
    takeRefunded() {
        return this.refunded.splice(0);
    }
    // Saves from before the refund existed have no contract while cancelling and get nothing back.
    cancelRefund(contractSku) {
        const cost = this.rules.contracts.get(contractSku ?? "")?.costCoins ?? 0;
        return Math.trunc((cost * this.rules.settings.cancelRefundPercentage) / 100);
    }
    cancelContract(sid, now) {
        if (!this.canCancelContract(sid))
            return false;
        const it = this.item(sid);
        it.state = { mode: Mode.CancelingContract, timeMs: CONTRACT_CANCEL_TIME_MS, savedAt: now, contractSku: it.state.contractSku };
        return true;
    }
    snapshot() {
        return JSON.parse(JSON.stringify(this.data));
    }
}
//# sourceMappingURL=gameState.js.map