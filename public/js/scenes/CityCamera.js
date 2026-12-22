import { ZoomController, clampCentre } from "../game/camera.js";
import { MAP_COLS, MAP_ROWS, TILE } from "../game/geometry.js";
// Zoom and position of the view over the map.
export class CityCamera {
    constructor(city) {
        this.city = city;
        this.zoom = new ZoomController();
        this.mapSize = [0, 0];
    }
    setup() {
        const cam = this.city.cameras.main;
        const [bw, bh] = this.city.manifest.background.size;
        // The scene clamps the camera itself (clampCamera): Phaser's bounds pin a map smaller than the view to the
        // top-left corner, which at the lowest zoom levels left the map in a corner of a wide window.
        this.mapSize = [bw, bh];
        cam.setRoundPixels(false);
        this.applyZoom();
        const { view } = this.city.address;
        const hq = this.city.items.views.find((v) => v.item.def.kind === "headquarters");
        if (view)
            cam.setScroll(view[0], view[1]);
        else if (hq && !this.city.state.data.tutorial)
            cam.centerOn(hq.sprite.x + (hq.item.def.baseCols * TILE) / 2, hq.sprite.y - (hq.item.def.baseRows * TILE) / 2);
        else
            cam.centerOn((MAP_COLS * TILE) / 2, (MAP_ROWS * TILE) / 2);
        this.city.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    }
    close() {
        this.city.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    }
    // Keeps the view inside the background; on an axis where the whole map fits in the view, the map stays
    // entirely visible and can still be dragged (centreRange).
    clamp() {
        const cam = this.city.cameras.main;
        const [bw, bh] = this.mapSize;
        // The view's centre follows from the scroll directly (Camera.midPoint is only refreshed when rendering).
        const cx = cam.scrollX + cam.width / 2;
        const cy = cam.scrollY + cam.height / 2;
        const mx = clampCentre(cx, cam.width / cam.zoom, bw);
        const my = clampCentre(cy, cam.height / cam.zoom, bh);
        if (Math.abs(mx - cx) > 0.01 || Math.abs(my - cy) > 0.01)
            cam.centerOn(mx, my);
    }
    update(delta) {
        if (this.zoom.update(delta))
            this.applyZoom();
        this.clamp();
    }
    applyZoom() {
        const cam = this.city.cameras.main;
        const midX = cam.midPoint.x;
        const midY = cam.midPoint.y;
        cam.setZoom(this.zoom.current * this.city.dpr);
        // Map.onZoom centres the map on an axis where it fits in the stage; dragging may move it afterwards.
        const [bw, bh] = this.mapSize;
        cam.centerOn(cam.width / cam.zoom >= bw ? bw / 2 : midX, cam.height / cam.zoom >= bh ? bh / 2 : midY);
    }
}
//# sourceMappingURL=CityCamera.js.map