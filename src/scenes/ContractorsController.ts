import { SoundId } from "../audio/AudioEvents.js";
import { RulesNode, signsContracts } from "../game/definitions.js";
import { Mode } from "../game/economy.js";
import { TILE } from "../game/geometry.js";
import { SERVICE_SKUS, ServiceOffer, ServiceSku, ServicesData, buyService, inArea, parseServices, parseServicesData, serviceActive, serviceArea, serviceIcon, serviceTimeLeft, takeExpired } from "../game/services.js";
import { safeGet, safeSet } from "../services/localSettings.js";
import { showNoticePopup } from "../ui/CityPopups.js";
import { ContractorTool, MultifunctionBar, showServicePopup } from "../ui/Contractors.js";
import { CityContext, HOVER_GLOW, ICON_DEPTH, ItemView } from "./cityContext.js";

const SERVICE_ICON_REFRESH_MS = 100;

// Hired contractors: Rent Collector and Contract Renewal work on an area, the crane operator moves an item.
export class ContractorsController {
  private iconTimer = 0;
  // Services found expired when the city was loaded: their icons blink for a moment.
  private expiredSince = new Map<ServiceSku, number>();
  // Contractors (Rent Collector, Contract Renewal): the active area tool, its pulsing area and the bought time.
  multiBar: MultifunctionBar | null = null;
  serviceTool: ServiceSku | null = null;
  moveTool = false;
  // The move tool uses the free moves from the storage.
  freeMove = false;
  private area: Phaser.GameObjects.Graphics | null = null;
  private alpha = { value: 0.1, speed: 0.01 };
  private highlighted: ItemView[] = [];
  services!: ServicesData;
  offers = new Map<ServiceSku, ServiceOffer[]>();

  constructor(private readonly city: CityContext) {}

  setup(): void {
    this.offers = parseServices(this.city.cache.json.get("rules:servicesDefinitions.json") as { _children?: Array<Record<string, unknown>> });
    this.services = parseServicesData(safeGet(this.city.keys.services));
    if (!this.city.visitCity) this.expire((sku, now) => this.expiredSince.set(sku, now));
    const layout = this.city.layouts.button_multifuncion;
    if (!layout || this.city.visitCity) return;
    this.multiBar = new MultifunctionBar(layout, this.city.uiFrames, this.city.lookup, (t) => this.startTool(t), true);
    this.city.toolbar.attach(this.multiBar.panel);
    this.area = this.city.add.graphics().setDepth(ICON_DEPTH - 1);
  }

  private expire(onExpired: (sku: ServiceSku, now: number) => void): void {
    const now = this.city.gameTime.now();
    const expired = takeExpired(this.services, now);
    if (!expired.length) return;
    for (const sku of expired) onExpired(sku, now);
    safeSet(this.city.keys.services, JSON.stringify(this.services));
  }

  // Profile.servicesLogicUpdate: icons with the time left, and Tool.serviceEnd when a service runs out in use.
  private refreshIcons(): void {
    if (this.city.visitCity) return;
    this.expire((sku) => {
      this.city.audio.sfx(SoundId.Service);
      if (this.serviceTool === sku) this.city.setTool("select");
    });
    const now = this.city.gameTime.now();
    for (const sku of SERVICE_SKUS) {
      const left = serviceTimeLeft(this.services, sku, now);
      this.city.hud.setService(sku, serviceIcon(left, now, this.expiredSince.get(sku)), left);
    }
  }

  private startTool(t: ContractorTool): void {
    if (t === "move") {
      this.startMoveTool();
      return;
    }
    this.city.setTool("select");
    this.serviceTool = t;
    this.multiBar?.setSelected(t);
    this.multiBar?.setOpen(false);
    const left = serviceTimeLeft(this.services, t, this.city.gameTime.now());
    this.multiBar?.panel.layer(t === "moneyCollector" ? "collector" : "contract")?.setAttribute("title",
      left > 0 ? `${Math.ceil(left / 3_600_000)} h left` : "not hired");
  }

  // ToolMove.start: STATE_WAITING_FOR_ITEM until an own movable item is clicked.
  private startMoveTool(): void {
    this.city.setTool("select");
    this.moveTool = true;
    this.multiBar?.setSelected("move");
    this.multiBar?.setOpen(false);
  }

  // ToolMove with a stored free move.
  startFreeMove(): void {
    this.startMoveTool();
    this.freeMove = true;
  }

  stopTool(): void {
    this.moveTool = false;
    this.freeMove = false;
    this.serviceTool = null;
    this.multiBar?.setSelected(null);
    this.area?.clear();
    for (const v of this.highlighted) v.sprite.preFX?.clear();
    this.highlighted = [];
  }

  private areaSize(t: ServiceSku): [number, number] {
    const s = (this.city.cache.json.get("rules:settings.json") as RulesNode)._children?.[0] ?? ({} as RulesNode);
    return t === "moneyCollector" ? [Number(s.moneyCollectorAreaX ?? 11), Number(s.moneyCollectorAreaY ?? 11)]
      : [Number(s.contractSignatorAreaX ?? 11), Number(s.contractSignatorAreaY ?? 11)];
  }

  // Tool.areaMove: the area follows the tile under the cursor; ToolMoneyCollector affects own items with income ready,
  // ToolContractSignator houses and clubs waiting for a contract (isIncomeReady / isContractSignReady).
  private affectedBy(t: ServiceSku, tile: { x: number; y: number }): ItemView[] {
    const [w, h] = this.areaSize(t);
    const area = serviceArea(tile.x, tile.y, w, h);
    return this.city.items.views.filter((v) => {
      if (!this.city.state.isHqConnected(v.item.sid)) return false;
      const mode = this.city.state.item(v.item.sid)?.state?.mode;
      const ready = t === "moneyCollector" ? mode === Mode.GetRent : signsContracts(v.item.def) && mode === Mode.WaitingForContract;
      return ready && inArea(area, { x: v.item.tileX, y: v.item.tileY, w: v.item.def.baseCols, h: v.item.def.baseRows });
    });
  }

  drawArea(p: Phaser.Input.Pointer): void {
    const t = this.serviceTool;
    if (!t || !this.area) return;
    const tile = this.city.build.pointerTile(p);
    const [w, h] = this.areaSize(t);
    const a = serviceArea(tile.x, tile.y, w, h);
    const g = this.area;
    g.clear();
    // Tool.areaDraw: AREA_COLOR 0x00ff00, alpha pulsing between AREA_MIN_ALPHA 0.1 and AREA_MAX_ALPHA 0.4.
    g.fillStyle(0x00ff00, this.alpha.value).fillRect(a.x0 * TILE, a.y0 * TILE, (a.x1 - a.x0 + 1) * TILE, (a.y1 - a.y0 + 1) * TILE);
    g.lineStyle(2, 0x00ff00, Math.min(1, this.alpha.value + 0.4)).strokeRect(a.x0 * TILE, a.y0 * TILE, (a.x1 - a.x0 + 1) * TILE, (a.y1 - a.y0 + 1) * TILE);
    const affected = this.affectedBy(t, tile);
    for (const v of this.highlighted) if (!affected.includes(v)) v.sprite.preFX?.clear();
    for (const v of affected) if (!this.highlighted.includes(v)) v.sprite.preFX?.addGlow(HOVER_GLOW, 3, 0, false, 0.1, 10);
    this.highlighted = affected;
  }

  update(steps: number, delta: number): void {
    for (let i = 0; i < steps; i++) this.stepAlpha();
    if (this.serviceTool) this.drawArea(this.city.input.activePointer);
    this.iconTimer += delta;
    if (this.iconTimer >= SERVICE_ICON_REFRESH_MS) {
      this.iconTimer = 0;
      this.refreshIcons();
    }
  }

  private stepAlpha(): void {
    const a = this.alpha;
    a.value += a.speed;
    if (a.value >= 0.4) { a.value = 0.4; a.speed = -Math.abs(a.speed); }
    if (a.value <= 0.1) { a.value = 0.1; a.speed = Math.abs(a.speed); }
  }

  // Tool.areaClick: without hired time the contractor's popup offers the service; after hiring (or with time left)
  // the service applies to the area.
  click(p: Phaser.Input.Pointer): void {
    const t = this.serviceTool;
    if (!t) return;
    const tile = this.city.build.pointerTile(p);
    if (serviceActive(this.services, t, this.city.gameTime.now())) {
      this.apply(t, tile);
      return;
    }
    this.offer(t, () => this.apply(t, tile));
  }

  // The renewal costs less only while its offer is open (PopupRentMoneyCollector.close).
  offer(t: ServiceSku, hired: () => void = () => undefined): void {
    showServicePopup(document.getElementById("popup-host")!, this.city.layouts, this.city.uiFrames, this.city.lookup, t, this.offers.get(t) ?? [],
      this.services, () => ({ cash: this.city.state.data.profile.cash, coins: this.city.state.data.profile.coins }),
      () => this.city.gameTime.now(), (offer) => {
        const wallet = { cash: this.city.state.data.profile.cash, coins: this.city.state.data.profile.coins };
        if (!buyService(this.services, offer, this.city.gameTime.now(), wallet)) return;
        const prof = this.city.state.data.profile;
        prof.cash = wallet.cash;
        prof.coins = wallet.coins;
        safeSet(this.city.keys.services, JSON.stringify(this.services));
        this.city.audio.sfx(SoundId.Service);
        this.city.persist();
        this.city.refreshHud(false);
        this.startTool(t);
        hired();
      }, () => {
        this.city.audio.interface(SoundId.Denied);
        showNoticePopup(document.getElementById("popup-host")!, this.city.layouts.popup_confirm, this.city.uiFrames,
          this.city.lookup("TID_NO_GOLD_TITLE", "Not Enough Gold"), this.city.lookup("TID_NO_GOLD_BODY", "You don't have enough gold."));
      }, () => this.declineRenewal(t));
  }

  declineRenewal(sku: ServiceSku): void {
    if (!this.services[sku].renewal) return;
    this.services[sku].renewal = false;
    safeSet(this.city.keys.services, JSON.stringify(this.services));
  }

  private apply(t: ServiceSku, tile: { x: number; y: number }): void {
    const affected = this.affectedBy(t, tile);
    if (affected.length === 0) return;
    if (t === "moneyCollector") {
      // ToolMoneyCollector.areaDoClick: each item is collected as if clicked.
      for (const v of affected) this.city.collect(v);
      return;
    }
    // ToolContractSignator.areaApplyService: ContractBoxMultiple for the houses in the area.
    this.city.contracts.openForAll(affected);
  }
}
