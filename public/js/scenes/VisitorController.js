import { SoundId } from "../audio/AudioEvents.js";
import { GameState } from "../game/gameState.js";
import { itemEvents } from "../game/missionEvents.js";
import { npcIncomeCoins } from "../game/npcIncome.js";
import { NpcVisit, parseVisitLedger } from "../game/visitMode.js";
import { npcCityFile, npcTarget, parseSocialRules, visitMissionEvents } from "../game/visits.js";
import { safeGet, safeSet } from "../services/localSettings.js";
import { showNpcIncome } from "../ui/bonusPopups.js";
import { FX_VISIT_UPGRADE } from "./EffectsLayer.js";
import { UpgradeStarsView } from "./UpgradeStarsView.js";
import { ADVISOR_COUNT } from "./cityContext.js";
// The player as a visitor of an NPC city.
export class VisitorController {
    constructor(city) {
        this.city = city;
        this.visit = null;
        this.stars = new UpgradeStarsView(city);
    }
    step(deltaMs) {
        this.stars.step(deltaMs);
    }
    // DollarsGame.visitCheckGiveReward. The wonders that count are those of the player's own city.
    offerNpcIncome(npc) {
        const own = new GameState(structuredClone(this.city.ownSave), this.city.state.defs, this.city.rules);
        const isAdvisor = this.city.npcNames().indexOf(npc) < ADVISOR_COUNT;
        const coins = npcIncomeCoins({ name: npc, isAdvisor }, this.city.rules.settings.npcIncomeCoins, own.wonderEffects().npcDailyBonus);
        if (coins <= 0 || !this.city.state.openNpcIncome(npc, this.city.gameTime.now()))
            return;
        showNpcIncome(this.city.bonusHost(), this.city.bonusArt(), coins, () => {
            if (!this.city.state.claimNpcIncome(npc, coins, this.city.gameTime.now()))
                return;
            this.city.audio.sfx(SoundId.DailyBonus);
            this.city.afterProgress(true);
        });
    }
    visitedCompanyValue() {
        return this.city.neighbors().find((n) => n.city === this.city.visitCity)?.companyValue ?? 0;
    }
    visitedCityName() {
        return this.city.loader.cityFile?.profile.cityname ?? "";
    }
    // The NPC that owns the visited city: the player's advisor or Sheik.
    visitedNpc(bossGenre) {
        const npcs = this.city.npcNames().map((name) => ({ name }));
        return npcs.find((n, i) => (i >= ADVISOR_COUNT || i === bossGenre) && npcCityFile(npcs, n.name) === this.city.visitCity)?.name ?? "";
    }
    // DollarsGame.changeState (visitor role): the visit events, then the banner plane with the visited city's name.
    start() {
        const npcs = this.city.npcNames().map((name) => ({ name }));
        const owner = this.visitedNpc(this.city.bossGenre());
        const target = npcTarget(npcs, owner, this.visitedCityName());
        const rules = parseSocialRules(this.city.cache.json.get("rules:social.json"));
        this.visit = new NpcVisit(this.city.visitCity, target, rules, parseVisitLedger(safeGet(this.city.keys.visits)));
        this.city.toolbar.setUpgradesLeft(this.visit.remaining(this.city.gameTime.now()));
        this.stars.show(this.visit.upgradedToday(this.city.gameTime.now()));
        const banner = document.getElementById("visit-banner");
        banner.textContent = `${owner}: ${this.visitedCityName()} (offline NPC city)`;
        banner.hidden = false;
        this.city.missionEvents(visitMissionEvents(target));
        this.city.planes.start(this.visitedCityName());
        this.offerNpcIncome(owner);
    }
    // StateOnRentVisitor.doDoClick: upgradeApply (Event_upgrade), MISSION_EVENT_UPGRADE, then the visitor gets
    // DCCoins and experience for the upgrade.
    click(view) {
        const v = this.visit;
        if (!v)
            return;
        const mode = this.city.state.item(view.item.sid)?.state?.mode;
        const now = this.city.gameTime.now();
        const reward = v.upgrade(view.item.sid, view.item.def, mode, now);
        if (!reward)
            return;
        safeSet(this.city.keys.visits, JSON.stringify(v.ledger));
        const p = this.city.state.data.profile;
        p.coins += reward.coins;
        p.exp += reward.exp;
        this.city.missionEvents(itemEvents("upgrade", view.item.def));
        this.city.toolbar.setUpgradesLeft(v.remaining(now));
        this.stars.show([view.item.sid]);
        const [x, y] = this.city.items.baseCentre(view);
        this.city.audio.sfx(SoundId.DailyBonus);
        this.city.effects.play(FX_VISIT_UPGRADE, x, y);
        this.city.effects.floatText(x, y, `+$${reward.coins} +${reward.exp} XP`);
        this.city.afterProgress(true);
    }
}
//# sourceMappingURL=VisitorController.js.map