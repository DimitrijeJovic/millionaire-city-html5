import { SoundId } from "../audio/AudioEvents.js";
import { parseContractViews } from "../game/economy.js";
import { showConfirmDestroy } from "../ui/CityPopups.js";
import { ContractBox } from "../ui/ContractBox.js";
// Choosing and signing rental contracts, for one house or for a whole area.
export class ContractsController {
    constructor(city) {
        this.city = city;
        this.names = new Map();
        // ContractDefinition time sku: the contract's incomeTime attribute as written in contracts.xml.
        this.times = new Map();
        this.infos = new Map();
        this.view = null;
        // Houses a Contract Renewal click applies to; the ContractBox then signs the chosen contract for all of them.
        this.multiSign = null;
    }
    setup() {
        const contractsXml = this.city.cache.json.get("rules:contracts.json");
        this.infos = parseContractViews(contractsXml, this.city.cache.json.get("rules:contractsNames.json"));
        for (const n of contractsXml._children ?? []) {
            this.names.set(String(n.sku), String(n.name ?? n.sku));
            this.times.set(String(n.sku), String(n.incomeTime ?? ""));
        }
        this.box = new ContractBox(document.getElementById("contract-panel"), this.city.layouts, this.city.uiFrames, this.city.lookup, (sku) => this.sign(sku), () => this.close());
    }
    open(view) {
        const options = this.city.state.contractsFor(view.item.sid).flatMap((sku) => {
            const c = this.city.rules.contracts.get(sku);
            const v = this.infos.get(sku);
            if (!c || !v)
                return [];
            return [{ sku, name: this.city.texts[v.tid] ?? this.names.get(sku) ?? sku, level: v.level, icon: v.icon,
                    costCoins: c.costCoins, incomeCoins: c.incomeCoins, incomeXp: c.incomeXp, incomeTimeMs: c.incomeTimeMs }];
        });
        this.view = view;
        const isClub = view.item.def.kind === "club";
        this.box.show(options, this.city.level, isClub ? null : Number(view.item.def.attributes.tenants ?? 0));
    }
    // ContractBoxMultiple: the chosen contract is then signed for all the houses. A club shares no contract with them, so it is
    // asked about only when it stands alone.
    openForAll(views) {
        this.multiSign = views;
        this.open(views.find((v) => v.item.def.kind === "house") ?? views[0]);
    }
    close() {
        this.multiSign = null;
        this.view = null;
        this.box.hide();
    }
    sign(sku) {
        if (this.multiSign) {
            this.signForAll(sku);
            return;
        }
        const view = this.view;
        if (!view || (this.infos.get(sku)?.level ?? 1) > this.city.level)
            return;
        const cost = this.city.rules.contracts.get(sku)?.costCoins ?? 0;
        // ContractBox.onContract: DCCoins below the cost opens PopupConfirm instead of signing.
        this.city.withCoins(cost, () => this.signFor(view, sku));
    }
    signFor(view, sku) {
        if (!this.city.state.signContract(view.item.sid, sku, this.city.gameTime.now()))
            return;
        this.city.persist();
        this.city.audio.sfx(SoundId.Contract);
        this.close();
        this.city.items.refreshIcons();
        this.city.refreshHud(false);
    }
    // ToolContractSignator.areaDoClick: every house gets the contract with the chosen name for its own type, if the
    // player's level allows it (cacheContractDefinitionGetByName, level check); each signature costs its contract.
    signForAll(sku) {
        const name = this.names.get(sku);
        const contracts = (this.multiSign ?? []).flatMap((v) => {
            const own = this.city.state.contractsFor(v.item.sid).find((c) => this.names.get(c) === name);
            return own && (this.infos.get(own)?.level ?? 1) <= this.city.level ? [{ sid: v.item.sid, sku: own }] : [];
        });
        // ContractBoxMultiple: the whole area is paid at once (PopupConfirm.startNoAction when the dollars are short).
        const total = contracts.reduce((sum, c) => sum + (this.city.rules.contracts.get(c.sku)?.costCoins ?? 0), 0);
        this.city.withCoins(total, () => this.signEach(contracts), undefined, "noCash");
    }
    signEach(contracts) {
        const signed = contracts.filter((c) => this.city.state.signContract(c.sid, c.sku, this.city.gameTime.now())).length;
        this.close();
        if (!signed)
            return;
        this.city.persist();
        this.city.audio.sfx(SoundId.Contract);
        this.city.items.refreshIcons();
        this.city.refreshHud(false);
    }
    // StateOnRent.doDoClick on a renting house: PopupConfirmDestroy with TID_CANCEL_CONTRACT; accepting starts
    // MODE_CANCELING_CONTRACT (3 s), after which part of the cost is paid back and the house waits for a new contract.
    askCancel(view) {
        const sid = view.item.sid;
        showConfirmDestroy(document.getElementById("popup-host"), this.city.layouts.popup_destroy, this.city.uiFrames, this.city.lookup, this.city.lookup("TID_CANCEL_CONTRACT", "Are you sure you want to cancel the contract?"), () => {
            if (!this.city.state.cancelContract(sid, this.city.gameTime.now()))
                return;
            this.city.mapInfo.schedule(null);
            this.city.items.refreshIcons();
            this.city.persist();
            this.city.refreshHud(false);
        });
    }
}
//# sourceMappingURL=ContractsController.js.map