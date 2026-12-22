"""Builds runtime assets for the HTML5 client from the original game files (read-only).

Usage: python -I tools/build_assets.py [--source <Datas dir>] [--skus sku1,sku2 | --city <city.json>]

Outputs to public/assets/: item atlases (2x), background tiles, tileset, sounds, rules JSON, and
provenance.json (source path + SHA-256 + conversion method for every output)."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'swfkit'))
import atlas  # noqa: E402
import bitmaps  # noqa: E402
import export  # noqa: E402
import rasterize  # noqa: E402
import swfparse  # noqa: E402

ROOT = os.path.dirname(HERE)
DEFAULT_SOURCE = os.environ.get('MCITY_DATAS_SOURCE', '')
OUT = os.path.join(ROOT, 'public', 'assets')
WORK = os.path.join(ROOT, 'build', 'assets')
ART_SCALE = 2
# BitmapAnimation.update advances one frame per ItemObject.logicUpdate, which runs once per stage frame
# of Dollars.swf (25 fps), independent of the frame rate declared by the item SWF.
ITEM_ANIMATION_FPS = 25

provenance = {}

RENDER_TOOLS = ('export.py', 'svgexport.py', 'swfparse.py', 'bitmaps.py', 'rasterize.py')


def _previous(name):
    path = os.path.join(os.path.dirname(HERE), 'public', 'assets', name)
    return json.load(open(path)) if os.path.exists(path) else {}


PREVIOUS = _previous('provenance.json')
PREVIOUS_MANIFEST = _previous('manifest.json')


def sha256(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def _render_key(swf, symbol, options):
    """Changes with the SWF file, the export options and the tools that draw the symbol."""
    tools = [sha256(os.path.join(HERE, 'swfkit', t)) for t in RENDER_TOOLS]
    return hashlib.sha256(json.dumps([sha256(swf), symbol, options, ART_SCALE, tools], sort_keys=True).encode()).hexdigest()


def render_symbol(browser, swf, work, symbol, **options):
    """Exports a symbol and rasterizes its frames into <work>/png, or returns the previous result when nothing it
    depends on has changed. Returns the export metadata and the PNG file names."""
    key = _render_key(swf, symbol, options)
    stamp = os.path.join(work, 'render.json')
    png = os.path.join(work, 'png')
    if os.path.exists(stamp):
        done = json.load(open(stamp))
        if done['key'] == key and all(os.path.exists(os.path.join(png, f)) for f in done['files']):
            return json.load(open(os.path.join(work, export.file_name(symbol) + '.json'))), done['files']
        os.remove(stamp)
    meta = export.Exporter(swf, work).export(symbol, **options)
    _, files = rasterize.rasterize(browser, work, png, ART_SCALE, export.file_name(symbol) + '.html')
    # Written last, so an interrupted build is not taken for a finished one.
    json.dump({'key': key, 'files': files}, open(stamp, 'w'))
    return meta, files


def record(out_rel, source, method, **extra):
    provenance[out_rel] = dict({'source': os.path.relpath(source, SOURCE).replace('\\', '/') if source else None,
                                'source_sha256': sha256(source) if source and os.path.isfile(source) else None,
                                'method': method}, **extra)


# skinDefinitions.xml; the first skin is the art of the HeadQuarter item itself.
HQ_SKINS = ('HeadQuarter_02', 'HeadQuarter_03', 'HeadQuarter_04')
# useAdvisor="1": the item has one SWF per advisor (ItemDefinition.getSkuToLoad). The art of the first advisor keeps the
# item's own name.
ADVISOR_SUFFIX = '_Ronald'
ADVISOR_ITEMS = ('houses_037_001', 'houses_037_001_Cindy')


# clubDefinitions.xml. The country club has two drawings: "normal", under a red cloth while its members are hired, and
# "normal_2", the open club.
CLUB = 'club_001'
CLUB_COVERED = 'club_001_covered'
CLUB_SYMBOLS = {CLUB: ['normal_2'], CLUB_COVERED: ['normal']}

# Items that no city file or --all-items list names.
EXTRA_ITEMS = HQ_SKINS + ADVISOR_ITEMS + tuple(CLUB_SYMBOLS)


def item_swf(sku):
    if sku in CLUB_SYMBOLS:
        return os.path.join(SOURCE, 'Assets', 'items', CLUB + '.swf'), CLUB_SYMBOLS[sku]
    if sku == 'HeadQuarter':
        return os.path.join(SOURCE, 'Assets', 'items', 'HQDecorations', 'HeadQuarter_01.swf'), ['Asset_new', 'Asset']
    if sku in HQ_SKINS:
        return os.path.join(SOURCE, 'Assets', 'items', 'HQDecorations', sku + '.swf'), ['Asset']
    if sku == ADVISOR_ITEMS[0]:
        return os.path.join(SOURCE, 'Assets', 'items', sku + ADVISOR_SUFFIX + '.swf'), ['normal_new', 'normal']
    for dp, _, fs in os.walk(os.path.join(SOURCE, 'Assets', 'items')):
        if sku + '.swf' in fs:
            return os.path.join(dp, sku + '.swf'), ['normal_new', 'normal']
    return None, None


def bar_position(swf, symbol):
    """ItemObject.buildResources: icons and bars sit at the first child of the item's BarPosition symbol."""
    m = swfparse.Movie(swf)
    name = 'BarPosition_new' if symbol.endswith('_new') and 'BarPosition_new' in m.symbols else 'BarPosition'
    if name not in m.symbols:
        return None
    kind, sp = m.char(m.symbols[name])
    for op, d in sp['frames'][0]['ops'] if kind == 'sprite' else []:
        if op == 'place' and 'char' in d:
            mat = d.get('matrix', swfparse.IDENTITY)
            return [mat[4] / 20.0, mat[5] / 20.0]
    return None


# Collection feedback: StateOnRent rent animation (houses_info Event_Income_anim_ok) and the particle a
# shop shows on each customer house (CommerceTypeDefinition.getDOIconOnHouse -> common.swf Event_common).
FX_SYMBOLS = [
    ('Assets/GUI/houses_info.swf', 'Event_Income_anim_ok'),
    ('Assets/items/CommerceTypes/common.swf', 'Event_common'),
    # Map.buyTerrain / roadTileBuild (AssetManager_TerrainParticle) and Map.destroyTileApplyEconomy.
    ('Assets/GUI/houses_info.swf', 'Event_terraint_anim_ok'),
    ('Assets/GUI/houses_info.swf', 'Event_terraint_destroy_anim_ok'),
    # NotificationConstructionEnd.getButtonClass / getButtonEndClass.
    ('Assets/GUI/houses_info.swf', 'Event_Contract_anim'),
    ('Assets/GUI/houses_info.swf', 'Event_Contract_anim_ok'),
    # NotificationSellingEnd: a rival's building was bought.
    ('Assets/GUI/houses_info.swf', 'Event_Contract_Broken_anim_ok'),
    # StateOnRentVisitor.upgradeDoSetDOs: VISITOR_UPGRADES_SWF (CommerceTypes/upgrades.swf) Event_upgrade.
    ('Assets/items/CommerceTypes/upgrades.swf', 'Event_upgrade'),
    # ItemObject.viewAttach(VIEW_CONNECTED_TO_ROAD_ID) and StateOnRent.mDoubleRentDO.
    ('Assets/GUI/houses_info.swf', 'Event_Start_Income'),
    ('Assets/GUI/houses_info.swf', 'Duplicate'),
    # StateOnRent MODE_COLLECTIBLE: the gift box over a house or a shop, and MODE_GIVING_COLLECTIBLE: the box opens
    # (without the gift, see build_gift_reveal).
    ('Assets/items/CommerceTypes/gift_event.swf', 'Event'),
    ('Assets/items/CommerceTypes/gift_event.swf', 'Event_commerce'),
    ('Assets/GUI/collectables.swf', 'new_gift_001', '#632'),
    # ItemObject.launchHQSkinAnimation.
    ('Assets/GUI/houses_info.swf', 'Event_Contract_anim_ok_superupgrade'),
    # ParticleUpgrade: stars over a house upgraded in a visited city.
    ('Assets/items/CommerceTypes/upgrade_star.swf', 'star_upgrade'),
    # ItemObject.mCrewIcon: the hired members of a club, "1/3".
    ('popups/crew_mechanics/crew_mechanics.swf', 'friends_accepted'),
]
CLIENT_SWF = '../../../../../generated/client/Dollars.private.swf'
CLIENT_ASSET = 'com.dchoc.framework.utils.AssetManager_'


def _pivoted_frames(work, meta, files, key):
    """Atlas entries of an exported symbol whose pivot is the symbol's registration point."""
    ox, oy = meta['origin_px']
    frames = []
    for k, fn in enumerate(files):
        img = Image.open(os.path.join(work, 'png', fn)).convert('RGBA')
        cropped, box = atlas.trim(img)
        frames.append(('%s/%d' % (key, k), cropped, img.width, img.height, box[0], box[1],
                       (ox * ART_SCALE / img.width, oy * ART_SCALE / img.height)))
    return frames


def build_fx(browser):
    """Live MovieClip effects: nested clips keep playing, one stage frame (25 fps) per frame."""
    frames, manifest = [], {}
    for rel, symbol, *excluded in FX_SYMBOLS:
        swf = os.path.join(SOURCE, rel)
        key = os.path.splitext(os.path.basename(rel))[0] + '.' + symbol
        work = os.path.join(WORK, 'fx', key)
        meta, files = render_symbol(browser, swf, work, symbol, **({'exclude': excluded} if excluded else {}))
        frames += _pivoted_frames(work, meta, files, key)
        manifest[key] = {'frames': len(files), 'fps': ITEM_ANIMATION_FPS, 'art_scale': ART_SCALE, 'text_fields': len(meta['text_fields'])}
        record('atlas:fx/' + key, swf, 'swfkit export of %s (live clip, nested timelines play) -> Edge raster x%d' % (symbol, ART_SCALE))
    images = atlas.write(atlas.pack(frames), os.path.join(OUT, 'atlas'), 'fx')
    return manifest, images


def build_fences(browser):
    """Background.fencesBuild: one drawing per plot ("fence_7") and per pair of plots sold together ("fence_9_14")."""
    swf = os.path.join(SOURCE, 'Assets', 'terrain', 'fence.swf')
    frames, names = [], []
    for symbol in sorted(s for s in swfparse.Movie(swf).symbols if s.startswith('fence_')):
        work = os.path.join(WORK, 'fences', symbol)
        meta, files = render_symbol(browser, swf, work, symbol)
        frames += _pivoted_frames(work, meta, files, symbol)
        names.append(symbol)
    images = atlas.write(atlas.pack(frames), os.path.join(OUT, 'atlas'), 'fences')
    record('atlas:fences', swf, 'swfkit export of the %d fence symbols -> Edge raster x%d' % (len(names), ART_SCALE))
    return {'json': 'atlas/fences.json', 'images': images, 'names': names, 'art_scale': ART_SCALE}


def _frame_sequence(work, meta):
    """Index of the first frame with the same drawing, for every frame of an exported symbol."""
    first, sequence = {}, []
    for _, _, page in meta['pages']:
        html = open(os.path.join(work, page), encoding='utf-8').read()
        for frame, svg in re.findall(r'<svg id="f(\d+)" (.*?)</svg>', html, re.S):
            sequence.append(first.setdefault(svg.replace('f%s_' % frame, ''), int(frame)))
    return sequence


def build_no_road_icon(browser):
    """ItemObject.mDisplayObjectNotConnectedToHQ. The clip moves for a fraction of its 101 frames, so only different
    frames are drawn, in a small atlas of their own; the manifest keeps the playing order."""
    symbol = CLIENT_ASSET + 'ItemNoRoadIcon'
    swf = os.path.normpath(os.path.join(SOURCE, CLIENT_SWF))
    work = os.path.join(WORK, 'no_road')
    meta = export.Exporter(swf, work).export(symbol)
    sequence = _frame_sequence(work, meta)
    if len(sequence) != meta['frames']:
        raise SystemExit('no road icon: %d of %d frames found in the export' % (len(sequence), meta['frames']))
    unique = sorted(set(sequence))
    _, files = rasterize.rasterize(browser, work, os.path.join(work, 'png'), ART_SCALE, symbol + '.html', only=set(unique))
    ox, oy = meta['origin_px']
    frames = []
    for k, fn in zip(unique, files):
        img = Image.open(os.path.join(work, 'png', fn)).convert('RGBA')
        cropped, box = atlas.trim(img)
        frames.append(('no_road/%d' % k, cropped, img.width, img.height, box[0], box[1],
                       (ox * ART_SCALE / img.width, oy * ART_SCALE / img.height)))
    images = atlas.write(atlas.pack(frames, max_size=1024), os.path.join(OUT, 'atlas'), 'no_road')
    record('atlas:no_road', swf, 'swfkit export of %s, %d different frames of %d -> Edge raster x%d' % (symbol, len(unique), len(sequence), ART_SCALE))
    return {'json': 'atlas/no_road.json', 'images': images, 'sequence': sequence, 'fps': ITEM_ANIMATION_FPS, 'art_scale': ART_SCALE}


def _export_frames(swf, symbol, work, browser, frozen):
    meta = export.Exporter(swf, work, frozen_children=frozen).export(symbol)
    _, files = rasterize.rasterize(browser, work, os.path.join(work, 'png'), ART_SCALE, symbol + '.html')
    ox, oy = meta['origin_px']
    frames = []
    for fn in files:
        img = Image.open(os.path.join(work, 'png', fn)).convert('RGBA')
        cropped, box = atlas.trim(img)
        frames.append((cropped, img.width, img.height, box[0], box[1], (ox * ART_SCALE / img.width, oy * ART_SCALE / img.height)))
    return meta, frames


def build_construction(browser):
    """BuildingState.swf T<rows>x<cols> bitmaps shown while an item is under construction
    (ItemObject.buildResources: bottom-aligned with the base)."""
    swf = os.path.join(SOURCE, 'Assets', 'items', 'bases_building', 'BuildingState.swf')
    m = swfparse.Movie(swf)
    frames, manifest = [], {}
    for name, cid in sorted(m.symbols.items()):
        if not name.startswith('T') or m.chars.get(cid, (None,))[0] not in swfparse.BITMAP_TAGS:
            continue
        img, _ = bitmaps.decode(*m.chars[cid], m.jpeg_tables)
        frames.append(('construction/' + name, img, img.width, img.height, 0, 0, (0, 0)))
        manifest[name] = {'frame': 'construction/' + name, 'w': img.width, 'h': img.height}
    images = atlas.write(atlas.pack(frames), os.path.join(OUT, 'atlas'), 'construction')
    record('atlas:construction', swf, 'BitmapData symbols T<rows>x<cols> copied unscaled')
    return manifest, images


def build_cars(holder):
    """Traffic agents (rules/trafficAgents): 'car_new' (else 'car') with one frame per degree of heading."""
    out_dir = os.path.join(OUT, 'cars')
    manifest = {}
    root = ET.parse(os.path.join(SOURCE, 'rules', 'trafficAgents', 'trafficAgentDefinitions.xml')).getroot()
    for d in root:
        sku = d.get('sku')
        swf = os.path.join(SOURCE, 'Assets', 'items', 'cars', sku + '.swf')
        if not os.path.exists(swf):
            manifest[sku] = {'status': 'missing_swf'}
            continue
        symbols = swfparse.Movie(swf).symbols
        symbol = 'car_new' if 'car_new' in symbols else next(iter(symbols))
        digest = sha256(swf)
        if os.path.exists(os.path.join(out_dir, sku + '.json')) and PREVIOUS.get('cars/' + sku, {}).get('source_sha256') == digest:
            manifest[sku] = PREVIOUS_MANIFEST.get('cars', {}).get(sku) or {'status': 'ok', 'frames': 360, 'atlas': 'cars/' + sku + '.json',
                                                                          'art_scale': ART_SCALE}
            provenance['cars/' + sku] = PREVIOUS['cars/' + sku]
            continue
        # The headless browser occasionally dies on these 360-frame exports; each car gets three attempts.
        frames = None
        for attempt in range(3):
            try:
                meta, frames = _export_frames(swf, symbol, os.path.join(WORK, 'cars', sku), holder.b, True)
                break
            except Exception as e:  # noqa: BLE001
                manifest[sku] = {'status': 'export_failed', 'error': repr(e)[:200], 'attempts': attempt + 1}
                holder.restart()
        if frames is None:
            continue
        # 1024 px pages: the 4096 px pages made the headless renderer crash once cars were drawn.
        atlas.write(atlas.pack([('%s/%d' % (sku, k),) + f for k, f in enumerate(frames)], max_size=1024), out_dir, sku)
        manifest[sku] = {'status': 'ok', 'frames': len(frames), 'atlas': 'cars/' + sku + '.json', 'art_scale': ART_SCALE}
        record('cars/' + sku, swf, 'swfkit export of %s, %d heading frames -> Edge raster x%d' % (symbol, len(frames), ART_SCALE))
    return manifest


class BrowserHolder:
    """Restarts the headless browser after a crash so one bad page does not stop the build."""

    def __init__(self):
        self.b = rasterize.Browser()

    def restart(self):
        try:
            self.b.close()
        except Exception:  # noqa: BLE001
            pass
        self.b = rasterize.Browser()


def build_items(skus, holder):
    manifest, icons = export_items(skus, holder)
    return manifest, pack_shop_icons(icons)


def export_items(skus, holder):
    """One atlas per item (public/assets/items/<sku>.json), loaded by the client on demand. Items whose
    source SWF hash matches the previous build are reused."""
    out_dir = os.path.join(OUT, 'items')
    os.makedirs(out_dir, exist_ok=True)
    old_manifest = {}
    old_prov = {}
    if os.path.exists(os.path.join(OUT, 'manifest.json')):
        old_manifest = json.load(open(os.path.join(OUT, 'manifest.json'))).get('items', {})
    if os.path.exists(os.path.join(OUT, 'provenance.json')):
        old_prov = json.load(open(os.path.join(OUT, 'provenance.json')))
    manifest, icons = {}, []
    for n, sku in enumerate(sorted(set(skus))):
        swf, candidates = item_swf(sku)
        if swf is None:
            manifest[sku] = {'status': 'missing_swf'}
            continue
        movie_symbols = swfparse.Movie(swf).symbols
        symbol = next((s_ for s_ in candidates if s_ in movie_symbols), None)
        if symbol is None:
            manifest[sku] = {'status': 'missing_symbol', 'swf': os.path.basename(swf)}
            continue
        key = 'items/' + sku
        digest = sha256(swf)
        icon_symbol = next((s_ for s_ in ('icon_02_new', 'icon_02', 'Icon') if s_ in movie_symbols), None)
        work = os.path.join(WORK, 'items', sku)
        reuse = (old_prov.get(key, {}).get('source_sha256') == digest and old_manifest.get(sku, {}).get('status') == 'ok'
                 and os.path.exists(os.path.join(out_dir, sku + '.json')))
        if reuse:
            manifest[sku] = old_manifest[sku]
            provenance[key] = old_prov[key]
        else:
            try:
                meta, frames = _export_frames(swf, symbol, work, holder.b, True)
            except Exception as e:  # noqa: BLE001
                manifest[sku] = {'status': 'export_failed', 'error': repr(e)[:200]}
                print('FAILED', sku, repr(e)[:200], flush=True)
                holder.restart()
                continue
            pages = atlas.pack([('%s/%d' % (sku, k),) + f for k, f in enumerate(frames)])
            atlas.write(pages, out_dir, sku)
            ox, oy = meta['origin_px']
            manifest[sku] = {'status': 'ok', 'frames': len(frames), 'fps': ITEM_ANIMATION_FPS, 'origin': [ox, oy],
                             'bar_position': bar_position(swf, symbol), 'size': meta['canvas_px'], 'art_scale': ART_SCALE,
                             'atlas': 'items/' + sku + '.json', 'labels': meta['labels'], 'skipped': meta['skipped']}
            record(key, swf, 'swfkit export (symbol %s, nested clips frozen) -> SVG -> Edge raster x%d -> trim' % (symbol, ART_SCALE),
                   symbol=symbol)
        if icon_symbol:
            icon_png = os.path.join(WORK, 'icons', sku + '.png')
            if not (reuse and os.path.exists(icon_png)):
                try:
                    _, iframes = _export_frames(swf, icon_symbol, os.path.join(WORK, 'icons_work', sku), holder.b, True)
                except Exception as e:  # noqa: BLE001
                    print('ICON FAILED', sku, repr(e)[:200], flush=True)
                    holder.restart()
                    continue
                os.makedirs(os.path.dirname(icon_png), exist_ok=True)
                iframes[0][0].save(icon_png)
            icon = Image.open(icon_png).convert('RGBA')
            # Some SWFs have an empty icon symbol; fill_shop_icons.py gives those items a picture.
            if icon.getbbox() is None:
                manifest[sku].pop('icon', None)
            else:
                icons.append(('icon/' + sku, icon, 0, 0, 0, 0, (0, 0)))
                manifest[sku]['icon'] = 'icon/' + sku
        if n % 25 == 0:
            print('items', n, len(skus), flush=True)
            # A fresh browser every few dozen pages keeps memory use flat over the full catalogue.
            holder.restart()
    return manifest, icons


def pack_shop_icons(icons):
    icon_frames = [(name, img, img.width, img.height, 0, 0, (0.5, 0.5)) for name, img, *_ in icons]
    images = atlas.write(atlas.pack(icon_frames), os.path.join(OUT, 'atlas'), 'shop_icons')
    record('atlas:shop_icons', None, 'first frame of each item SWF icon symbol (icon_02_new / icon_02), Edge raster x%d' % ART_SCALE)
    return images


def add_items(skus, previous, images, holder):
    """Builds only the items the previous build does not have; the icons of the others come from the work folder."""
    missing = [s for s in skus if previous.get(s, {}).get('status') != 'ok']
    if not missing:
        return previous, images
    icon_png = {s: os.path.join(WORK, 'icons', s + '.png') for s, v in previous.items() if v.get('icon')}
    lost = [s for s, p in icon_png.items() if not os.path.exists(p)]
    if lost:
        raise SystemExit('shop icons of %d items are not in %s; build without --skip-items' % (len(lost), WORK))
    added, icons = export_items(missing, holder)
    icons += [('icon/' + s, Image.open(p).convert('RGBA')) for s, p in sorted(icon_png.items()) if s not in added]
    return dict(previous, **added), pack_shop_icons(icons)


TOOL_BUTTONS = {'SelectButton': 4, 'BuyButton': 4, 'BuildButton': 5, 'RoadButton': 4, 'DemolitionButton': 4}
SHOP_TABS = ['Houses', 'Commerces', 'Decorations', 'Wonders']
# (swf, symbol, extra layers): "path@frame" exports a button state (UpState=1, OverState=2, DownState=3, SelectState=last).
UI_SYMBOLS = [
    ('Assets/hud/hud.swf', 'hud_new', ['name_city/arrow_down_red@1', 'name_city/arrow_down_red@2', 'name_city/photo',
                                       'XP/fill_bar/bar', 'XP/fill_bar/bar_size', 'XP/ExperienceStar']),
    ('Assets/hud/hud.swf', 'tool_panel', ['%s@%d' % (b, f) for b, last in TOOL_BUTTONS.items() for f in (2, 3, last)]),
    ('Assets/hud/hud.swf', 'shop', ['%s@%d' % (t, f) for t in SHOP_TABS for f in (2, 3)] +
     ['mArrowLeft@2', 'mArrowLeft@4', 'mArrowRight@2', 'mArrowRight@4', 'mClose@2']),
    # ItemContentUnlocked sets the currency icon, the offer star and the old price at run time, so the button's
    # placeholders are separate layers that the client can hide.
    ('popups/shop/shop.swf', 'shop_box', ['unlock_FC@2', 'unlock_FC@3', 'unlock_FC/ButtonText/icon',
                                          'unlock_FC/ButtonText/offer', 'unlock_FC/ButtonText/old_prize']),
    ('popups/shop/shop.swf', 'shop_box_locked', ['fan@2', 'fan@3']),
    # ItemContentUnlocked.getBox: clubs.
    ('popups/shop/shop.swf', 'shop_box_crew', ['unlock_FC@2', 'unlock_FC@3', 'unlock_FC/ButtonText/icon',
                                               'unlock_FC/ButtonText/offer', 'unlock_FC/ButtonText/old_prize']),
    ('Assets/GUI/Missions.swf', 'popup_mission_background_01', []),
    # PopupMission uses the _image_01 variant when the mission definition has imageIsRequired; the image is the
    # "image" symbol of Assets/missions/<type>_<parameter> (beat: <type>_<condition>), added to the image_01 clip.
    ('Assets/GUI/Missions.swf', 'popup_mission_background_01_image_01', []),
    ('Assets/GUI/Missions.swf', 'popup_well_done', []),
    ('Assets/hud/hud.swf', 'popup_next_level', []),
    ('Assets/GUI/Missions.swf', 'popup_mission_Name_01', ['Done@2', 'Done@3']),
    ('Assets/GUI/expansions.swf', 'popup_for_sale_expansion', []),
    ('Assets/GUI/expansions.swf', 'popup_confirm_expansion', ['mClose@2']),
    ('Assets/GUI/expansions.swf', 'box_cash', []),
    ('Assets/GUI/expansions.swf', 'box_gold', []),
    ('Assets/GUI/expansions.swf', 'button_buy', ['ButtonText']),
    ('plain.swf', 'plain', []),
    # ContractBox (contracts.swf): background with arrows and close, one box per contract, contract_NN icons.
    ('Assets/GUI/contracts.swf', 'popup_background_contract', ['mArrowLeft@2', 'mArrowLeft@4', 'mArrowRight@2', 'mArrowRight@4', 'mClose@2']),
    ('Assets/GUI/contracts.swf', 'popup_box_contract', []),
    ('Assets/GUI/contracts.swf', 'popup_box_contract_locked', []),
    # ShopMenuInfoHouse / Commerce / Deco: hover boxes of the shop (right, or left near the stage edge).
] + [('Assets/hud/hud.swf', 'popup_info_box_%s%s' % (kind, side), []) for kind in ('', 'commerce_', 'decoration_', 'wonder_', 'club_')
     for side in ('left', 'right')] + [
    # PopupConfirm (title, text, close; button_1..3 are slots the original fills with buttons).
    ('popups/confirm/popup_confirm.swf', 'popup_confirm', ['button_close@2']),
    # Phase 7: OptionsPanel, FriendsBar, map info boxes (StateOnRent.doInfoBoxGetBox), PopupValue, NoteRain notes.
    ('Assets/hud/hud.swf', 'options_panel', ['%s@%d' % (b, f) for b in ('zoomin', 'zoomout', 'fullscreen', 'music', 'volume', 'quality', 'options')
                                             for f in (2, 3, 4)]),
    ('Assets/hud/hud.swf', 'friends_bar', ['mArrowRight01@2', 'mArrowRight03@2', 'mArrowLeft01@2', 'mArrowLeft03@2']),
    ('Assets/hud/hud.swf', 'hud_friend_box', []),
    ('Assets/hud/hud.swf', 'hud_friend_box_add_friend', []),
    ('Assets/hud/hud.swf', 'hud_friend_box_yourself', []),
    # DCFillBar scales the FillBar's "bar" child to the remaining time; "bar_size" gives its full width and the unnamed
    # shape above the bar is its gloss.
] + [('Assets/GUI/houses_info.swf', 'popup_info_%s_%s' % (k, side), ['FillBar/bar', 'FillBar/#123', 'FillBar/bar_size'])
     for k in ('house', 'commerce') for side in ('left', 'right')] + [
    # InfoBoxWonder (wonders and houses waiting for a contract) and InfoBoxAbandoned (disconnected items).
] + [('Assets/GUI/houses_info.swf', name % side, []) for name in ('popup_info_wonder_%s', 'popup_info_house_%s_empty')
     for side in ('left', 'right')] + [
    # StateOnRent.contractLoad: the bars over a house while a contract is signed or cancelled.
] + [('Assets/hud/hud.swf', name, ['FillBar/bar', 'FillBar/#1164', 'FillBar/bar_size'])
     for name in ('Bar_contract', 'Bar_contract_broken')] + [
    ('Assets/GUI/houses_info.swf', 'popup_value', ['OkButton@2']),
    ('Assets/GUI/houses_info.swf', 'popup_value_without_gold', ['OkButton@2']),
] + [('Dollars.swf', name, []) for name in ('note', 'note_01', 'note_02', 'note_03', 'note_04')] + [
    # Phase 8, contractors (MultifunctionBar, PopupRentMoneyCollector, PopupMultiContract, ItemService boxes).
    ('Assets/hud/hud.swf', 'button_multifuncion', ['%s@%d' % (b, f) for b in ('move', 'collector', 'contract') for f in (2, 3, 4)]),
    ('Assets/GUI/houses_info.swf', 'PopupRentMoneyCollector', ['mClose@2']),
    ('Assets/GUI/houses_info.swf', 'popup_contract', ['mClose@2']),
] + [('Assets/GUI/houses_info.swf', name, ['ContractButton@2', 'ContractButton@3', 'gold@2'])
     for name in ('popup_collect_box_cash', 'popup_contract_box', 'popup_collect_box_offer', 'popup_contract_box_offer')] + [
    ('Assets/GUI/houses_info.swf', 'popup_collect_box_cash_locked', []),
    ('Assets/GUI/houses_info.swf', 'popup_contract_box_cash_locked', []),
] + [
    # InfoBoxContract: hud.swf has symbols with the same names, hence the aliases.
    ('Assets/GUI/contracts.swf', 'popup_info_box_left', [], 'contract_info_left'),
    ('Assets/GUI/contracts.swf', 'popup_info_box_right', [], 'contract_info_right'),
    # InfoBoxContract of a club.
    ('Assets/GUI/contracts.swf', 'popup_info_box_club_left', [], 'contract_info_club_left'),
    ('Assets/GUI/contracts.swf', 'popup_info_box_club_right', [], 'contract_info_club_right'),
] + [('Assets/GUI/contracts.swf', 'contract_%02d' % n, []) for n in range(2, 15)] + [
    # PopupConfirmDestroy shows the PopupDestroy clip embedded in the client (AssetManager), not houses_info.swf.
] + [('Assets/missions/%s.swf' % n, 'image', [], 'mission_' + n) for n in (
    'beat_2', 'bonus_houses_001', 'bonus_houses_001_001', 'build_Decorations_tree', 'checkInfluence_commerce_pizza')] + [
    ('../../../../../generated/client/Dollars.private.swf', 'com.dchoc.framework.utils.AssetManager_PopupDestroy',
     ['OkButton@2', 'CancelButton@2'], 'popup_destroy'),
    # Phase 9: ItemContentUnlocked.getBox uses shop_box_wonder for wonders; PopupStorage (VaultBar storage) with one
    # StorageItemContent (storage_box) per stored item; PopupConfirmExpansion puts box_invest_pending in box_2;
    # ToolMove: PopupConfirmMove (free move) and PopupPayMove (price or rent the move service).
    ('popups/shop/shop.swf', 'shop_box_wonder', ['unlock_FC@2', 'unlock_FC@3', 'unlock_FC/ButtonText/icon',
                                                 'unlock_FC/ButtonText/offer', 'unlock_FC/ButtonText/old_prize']),
    ('Assets/GUI/Storage.swf', 'popup_storage', ['arrow_left@2', 'arrow_left@4', 'arrow_right@2', 'arrow_right@4', 'mClose@2']),
    ('Assets/GUI/Storage.swf', 'storage_box', ['button_use@2', 'button_use@3']),
    ('Assets/GUI/expansions.swf', 'box_invest_pending', []),
    ('Assets/GUI/houses_info.swf', 'popup_confirm_buy_crane_operator', ['OkButton@2', 'OkButton@3', 'mClose@2']),
    ('Assets/GUI/houses_info.swf', 'popup_confirm_buy_rent_crane_operator', ['OkButton@2', 'OkButton@3', 'RentButton@2', 'mClose@2']),
    # PopupTradeBox (Instant Build) and the green button PopupConfirm and PopupTradeBox put in their button slots.
    ('popups/confirm_buy/popup_confirm_buy.swf', 'popup_confirm_buy', ['button_close@2']),
    ('popups/confirm_buy/popup_confirm_buy.swf', 'button_green', [], 'button_green_buy'),
    ('popups/confirm/popup_confirm.swf', 'button_green', []),
    # Cursor.CURSOR_INSTANT_BUILD; CURSOR_WONDER (AssetManager_WonderCursor) is the same drawing.
    (CLIENT_SWF, CLIENT_ASSET + 'InstantBuildCursor', [], 'cursor_instant_build'),
    # Cursor.CURSOR_COLLECTIBLE and CURSOR_COLLECTIBLE_COMMERCE, over a gift.
    (CLIENT_SWF, CLIENT_ASSET + 'CollectibleCursor', [], 'cursor_gift'),
    (CLIENT_SWF, CLIENT_ASSET + 'CollectibleCommerceCursor', [], 'cursor_gift_commerce'),
    # VaultBar (Storage and Collectibles above the vault button) and NewCollectibleBar (a gift put away). The vault's
    # "alert" clip stays hidden (VaultBar.setAlert).
    ('Assets/hud/hud.swf', 'button_multifuncion_storage', ['storage/alert', 'storage@2', 'storage@3', 'storage@4',
                                                           'collectibles@2', 'collectibles@3', 'collectibles@4', 'collectibles@5']),
    ('Assets/hud/hud.swf', 'button_gifts', []),
    # InfoBoxDecoration.
    ('Assets/GUI/houses_info.swf', 'popup_info_decorations_left', []),
    ('Assets/GUI/houses_info.swf', 'popup_info_decorations_right', []),
    # Cursor.CURSOR_HQ_01..04, one per headquarters skin.
] + [(CLIENT_SWF, CLIENT_ASSET + name, [], 'cursor_hq_%02d' % n)
     for n, name in enumerate(('HQCursor', 'HQ02Cursor', 'HQ03Cursor', 'HQ04Cursor'), 1)]


# Collections window (PopupCollectables and the popups around it), in an atlas of its own that only the page's HTML
# uses. Gift and reward pictures are drawn at the "mark" clips, which the client removes together with "gift". The
# clients' second frames (a gift the player has, a reward to claim) are separate layouts.
COLLECTABLES = 'Assets/GUI/collectables.swf'
_UNIT_PARTS = ['BuyButton@2', 'BuyButton@3', 'BuyButton@4']
_REWARD_PARTS = ['claim@2', 'claim@3']
COLLECTABLE_SYMBOLS = [
    (COLLECTABLES, 'popup_background_collectables', ['bg@2', 'mArrowDown@2', 'mArrowDown@4', 'mArrowUp@2', 'mArrowUp@4', 'mClose@2',
                                                     'Buttonhelp@2', 'Commerces@2', 'Commerces@3', 'Decorations@2', 'Decorations@3']),
    (COLLECTABLES, 'collectableItemGroup', []),
    (COLLECTABLES, 'collectableItemGroup/item1', _UNIT_PARTS, 'collectable_unit'),
    (COLLECTABLES, 'collectableItemGroup/item1', _UNIT_PARTS, 'collectable_unit_owned', 1),
    (COLLECTABLES, 'collectableItemGroup/reward', _REWARD_PARTS, 'collectable_reward'),
    (COLLECTABLES, 'collectableItemGroup/reward', _REWARD_PARTS, 'collectable_reward_locked', 1),
    (COLLECTABLES, 'popup_new_gift_found', ['keep@2', 'sell@2']),
    (COLLECTABLES, 'popup_celebrate_building', ['share@2', 'skip@2']),
    (COLLECTABLES, 'help_text', []),
    (COLLECTABLES, 'help_image_text', []),
    ('Assets/GUI/houses_info.swf', 'popup_help_01', ['mClose@2', 'NextButton@2', 'NextButton@4', 'BackButton@2', 'BackButton@4']),
    ('Assets/GUI/houses_info.swf', 'popup_confirm_buy', ['OkButton@2', 'CancelButton@2'], 'popup_confirm_sell'),
    ('Assets/GUI/houses_info.swf', 'popup_found_gift', ['CancelButton@2', 'mClose@2']),
] + [(COLLECTABLES, name, []) for name in ('HeadQuarter_02', 'HeadQuarter_03', 'HeadQuarter_04', 'plane_02', 'plane_03', 'plane_04')
] + [(COLLECTABLES, kind + '_collection_01', []) for kind in ('food', 'sport', 'shopping', 'entertainmet', 'luxury')
] + [(COLLECTABLES, '%sgift_%03d' % (prefix, n), []) for prefix in ('', 'coll_') for n in range(1, 61)]
# Plane.setPlane: the banner planes won in collections; the first plane ("plain") is in the UI atlas.
PLANE_SYMBOLS = [('plain.swf', name, []) for name in ('plane_02', 'plane_03')]

DAILY_BONUS = 'Assets/GUI/Dailybonus.swf'
DAILY_SYMBOLS = [
    (DAILY_BONUS, 'popup_dailyreward', ['ConfirmButton@2', 'ConfirmButton@3']),
    (DAILY_BONUS, 'popup_box_dailyreward', ['okButton@2', 'okButton@3']),
    (DAILY_BONUS, 'popup_box_dailyreward_lock', []),
    (DAILY_BONUS, 'popup_box_dailyreward_special', ['okButton@2', 'okButton@3']),
    (DAILY_BONUS, 'popup_box_dailyreward_special_lock', []),
] + [(DAILY_BONUS, name, []) for name in ('Reward_Xp_2', 'Reward_coins_2', 'Reward_DC_cash_2', 'boss_02')
] + [('Assets/hud/hud.swf', 'popup_stocks_background_%02d' % n, ['OkButton@2', 'OkButton@3']) for n in (1, 2)]
# The boxes of the daily reward, played when the player opens one.
DAILY_CLIPS = [(DAILY_BONUS, name) for name in ('Daily_Reward_01', 'Daily_Reward_02', 'Daily_Reward_03', 'Daily_Reward_04',
                                                'Daily_Reward_special_01')]

# A new city: the choice of the advisor, the tutorial and the rival's buildings for sale.
STARTER_SYMBOLS = [
    ('Assets/GUI/houses_info.swf', 'popup_tutorial_%02d' % n, ['OkButton@2', 'OkButton@3']) for n in (1, 2)
] + [
    ('Assets/hud/hud.swf', 'popup_select_advisor', ['select_boss_01@2', 'select_boss_02@2']),
    (CLIENT_SWF, CLIENT_ASSET + 'PopupForSale', [], 'for_sale'),
    # Cursor.CURSOR_BUY, over a building for sale.
    (CLIENT_SWF, CLIENT_ASSET + 'BuyCursor', [], 'cursor_buy'),
    (CLIENT_SWF, CLIENT_ASSET + 'SellBarOnHouse', ['FillBar/bar', 'FillBar/#71', 'FillBar/bar_size'], 'Bar_sell'),
]
STARTER_CLIPS = [(CLIENT_SWF, 'tutorial_arrow'), (CLIENT_SWF, CLIENT_ASSET + 'NextButtonAnim', 'next_button_anim')]


# Windows outside everyday play: early unlock (PopupUnlockItem), the newspaper and the magazine (NewsPaper and
# PopupJournal), start-up notices (PopupNewItem, PopupServiceExpired), an opened gift box (PopupBoxOpen) and the hiring of
# a club's members (PopupHireCrew, CrewItemContent). The buttons of buttons.swf are whole clips.
_HOUSES_INFO = 'Assets/GUI/houses_info.swf'
_BUTTONS = 'popups/buttons.swf'
_CREW = 'popups/crew_mechanics/crew_mechanics.swf'
_EXPIRED_PARTS = ['AcceptButton@2', 'AcceptButton@3', 'CancelButton@2']
EXTRA_SYMBOLS = [
    (_HOUSES_INFO, 'popup_Unlock', ['actionButton@2', 'actionButton@3', 'skipButton@2']),
    (_HOUSES_INFO, 'popup_Unlock/mItem', ['gold@2'], 'unlock_item'),
    (_HOUSES_INFO, 'popup_box_house_build_wonder', ['gold@2'], 'unlock_item_wonder'),
    ('newspaper.swf', 'popup_journal', ['Done@2', 'Done@4'], 'newspaper_window'),
    ('magazine_cover.swf', 'popup_journal', ['Done@2', 'Done@4'], 'magazine_window'),
    ('Assets/GUI/Missions.swf', 'popup_new_item', ['mClose@2', 'go_to_the_shop@2', 'go_to_the_shop@3']),
    (_HOUSES_INFO, 'moneyCollector', _EXPIRED_PARTS, 'expired_moneyCollector'),
    (_HOUSES_INFO, 'contractSignator', _EXPIRED_PARTS, 'expired_contractSignator'),
    ('Assets/GUI/Storage.swf', 'popup_box_open', ['mClose@2']),
    ('popups/popup_standard.swf', 'popup', [], 'popup_standard'),
    ('popups/popup_standard.swf', 'text_title', [], 'popup_standard_title'),
    (_CREW, 'crew_box', []),
    (_CREW, 'profesional', []),
    # FriendsManager.silhouette, the face of a place that nobody has taken.
    (_HOUSES_INFO, 'popup_wonders_friend_x', [], 'crew_silhouette'),
] + [(_BUTTONS, name, [], '%s_%d' % (name, frame + 1), frame)
     for name in ('button_possitive', 'button_gold_icon', 'button_close') for frame in range(3)]
# NewsPaper: the clip "newspaper" moves one drawing, "news", through its frames.
PRESS = {'newspaper': 'newspaper.swf', 'magazine': 'magazine_cover.swf'}


def build_press_motion():
    """The matrix [a, b, c, d, x, y] of the paper in every frame, and the symbol that draws it."""
    motion, pages = {}, []
    for name, rel in PRESS.items():
        movie = swfparse.Movie(os.path.join(SOURCE, rel))
        lists = _display_lists(movie, movie.symbols['newspaper'])
        placed = [next(iter(frame.values())) for frame in lists]
        if any(len(frame) != 1 for frame in lists) or len({p['char'] for p in placed}) != 1:
            raise SystemExit('%s: the clip has more than one drawing' % rel)
        motion[name] = [_px_matrix(p['matrix']) for p in placed]
        pages.append((rel, '#%d' % placed[0]['char'], [], name + '_page'))
    return motion, pages


SCALABLE_WINDOW = 'popups/popup_standard.swf'
DEFINE_SCALING_GRID = 78


def _scaling_grid(movie, cid):
    tag = next(t for code, t in movie.tags if code == DEFINE_SCALING_GRID and int.from_bytes(t[:2], 'little') == cid)
    left, right, top, bottom = (v / 20.0 for v in swfparse.Bits(tag, 2).rect())
    return left, top, right, bottom


def build_scalable_window(browser):
    """PopupExtended.setBodySize stretches "popup_base", which has a DefineScalingGrid: the picture on its own, with the
    widths (px) of the edges that keep their size."""
    swf = os.path.join(SOURCE, SCALABLE_WINDOW)
    movie = swfparse.Movie(swf)
    base = next(d for op, d in movie.char(movie.symbols['popup'])[1]['frames'][0]['ops'] if op == 'place' and d.get('name') == 'popup_base')
    grid = _scaling_grid(movie, base['char'])
    work = os.path.join(WORK, 'scalable_window')
    meta, files = render_symbol(browser, swf, work, '#%d' % base['char'])
    img, box = atlas.trim(Image.open(os.path.join(work, 'png', files[0])).convert('RGBA'))
    img.save(os.path.join(OUT, 'icons', 'popup_base.png'))
    record('icons/popup_base.png', swf, 'swfkit export of popup_base -> Edge raster x%d' % ART_SCALE)
    ox, oy = meta['origin_px']
    left, top = box[0] / ART_SCALE - ox, box[1] / ART_SCALE - oy
    width, height = img.width / ART_SCALE, img.height / ART_SCALE
    grid_left, grid_top, grid_right, grid_bottom = grid
    edges = [ART_SCALE * e for e in (grid_top - top, left + width - grid_right, top + height - grid_bottom, grid_left - left)]
    return {'file': 'icons/popup_base.png', 'size': [width, height], 'edges': [round(e, 2) for e in edges], 'art_scale': ART_SCALE}


def _export_clip(browser, rel, symbol, atlas_name):
    """An animated symbol as a layout with one layer, "clip", whose variants "clip@<n>" are the frames after the first."""
    swf = os.path.normpath(os.path.join(SOURCE, rel))
    work = os.path.join(WORK, atlas_name, symbol)
    meta, files = render_symbol(browser, swf, work, symbol)
    ox, oy = meta['origin_px']
    frames, layers, known = [], {}, {}
    for n, fn in enumerate(files, 1):
        cropped, box = atlas.trim(Image.open(os.path.join(work, 'png', fn)).convert('RGBA'))
        key = known.setdefault((cropped.size, cropped.tobytes()), '%s/%d' % (symbol, n))
        if key == '%s/%d' % (symbol, n):
            frames.append((key, cropped, cropped.width, cropped.height, 0, 0, (0, 0)))
        layers['clip' if n == 1 else 'clip@%d' % n] = {'frame': key, 'x': box[0] / ART_SCALE - ox, 'y': box[1] / ART_SCALE - oy,
                                                       'w': cropped.width / ART_SCALE, 'h': cropped.height / ART_SCALE}
    record('atlas:%s/%s' % (atlas_name, symbol), swf, 'swfkit export, different frames only -> Edge raster x%d' % ART_SCALE)
    return {'layers': layers, 'order': list(layers), 'text_fields': [], 'bounds': {}, 'origins': {}}, frames


def _export_layers(browser, symbols, atlas_name, clips=()):
    """Exports symbols layer by layer (one image per top-level instance) with their text fields into one atlas.
    Entries are (swf, symbol, extra layers[, layout name[, frame index]])."""
    frames = []
    frame_keys = set()
    layouts = {}
    for entry in symbols:
        rel, symbol, explode = entry[:3]
        alias = entry[3] if len(entry) > 3 else symbol
        options = {'frame': entry[4]} if len(entry) > 4 else {}
        swf = os.path.normpath(os.path.join(SOURCE, rel))
        work = os.path.join(WORK, 'ui', alias)
        meta, files = render_symbol(browser, swf, work, symbol, layers=True, explode=explode, **options)
        ox, oy = meta['origin_px']
        layers = {}
        for name, fn in zip(meta['layers'], files):
            img = Image.open(os.path.join(work, 'png', fn)).convert('RGBA')
            cropped, box = atlas.trim(img)
            if box == (0, 0, 1, 1):
                continue
            key = '%s/%s' % (alias, name)
            # An exploded child can repeat a layer name (button_buy/ButtonText); the atlas keeps the first image.
            if key in frame_keys:
                continue
            frame_keys.add(key)
            frames.append((key, cropped, cropped.width, cropped.height, 0, 0, (0, 0)))
            layers[name] = {'frame': key, 'x': box[0] / ART_SCALE - ox, 'y': box[1] / ART_SCALE - oy,
                            'w': cropped.width / ART_SCALE, 'h': cropped.height / ART_SCALE}
        kind, clip = swfparse.Movie(swf).char(meta['char'])
        ops = clip['frames'][0]['ops'] if kind == 'sprite' else []
        # Registration points of named children, where the original adds clips at run time (addChild).
        origins = {op[1]['name']: [op[1]['matrix'][4] / 20.0, op[1]['matrix'][5] / 20.0]
                   for op in ops if op[0] == 'place' and op[1].get('name') and op[1].get('matrix')}
        layouts[alias] = {'layers': layers, 'order': [n for n in meta['layers'] if n in layers], 'text_fields': meta['text_fields'],
                          'bounds': meta['layer_bounds_px'], 'origins': origins}
        record('atlas:%s/%s' % (atlas_name, alias), swf, 'swfkit layer export (one image per top-level instance) -> Edge raster x%d' % ART_SCALE)
    for rel, symbol, *alias in clips:
        layouts[alias[0] if alias else symbol], clip_frames = _export_clip(browser, rel, symbol, atlas_name)
        frames += clip_frames
    return layouts, atlas.write(atlas.pack(frames), os.path.join(OUT, 'atlas'), atlas_name)


def _write_json(data, name):
    json.dump(data, open(os.path.join(OUT, name), 'w'), separators=(',', ':'))
    return name


def build_ui(browser):
    import fonts
    layouts, images = _export_layers(browser, UI_SYMBOLS, 'ui')
    font_files = {}
    for swf in sorted({os.path.normpath(os.path.join(SOURCE, entry[0])) for entry in UI_SYMBOLS}):
        for cid, (code, t) in swfparse.Movie(swf).chars.items():
            if code not in (48, 75):
                continue
            f = fonts.parse_font(code, t)
            if not f['name'] or f['name'] in font_files or len(f['glyphs']) < 20:
                continue
            fn = ''.join(ch for ch in f['name'] if ch.isalnum()) + '.ttf'
            os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)
            fonts.to_ttf(f, os.path.join(OUT, 'fonts', fn))
            font_files[f['name']] = fn
            record('fonts/' + fn, swf, 'DefineFont%d %d glyph outlines -> TrueType (fontTools)' % (3 if code == 75 else 2, cid))
    css = ''.join('@font-face{font-family:"%s";src:url("%s") format("truetype");}' % (n, f) + chr(10) for n, f in font_files.items())
    open(os.path.join(OUT, 'fonts', 'fonts.css'), 'w').write(css)
    json.dump(layouts, open(os.path.join(OUT, 'ui_layout.json'), 'w'), indent=1)
    return images, font_files


def build_layer_atlas(browser, symbols, atlas_name, clips=()):
    layouts, images = _export_layers(browser, symbols, atlas_name, clips)
    return {'json': 'atlas/%s.json' % atlas_name, 'images': images, 'layout': _write_json(layouts, atlas_name + '_layout.json')}


def _display_lists(movie, cid):
    """The display list of every frame of a clip: {depth: placement}, each with the frame it was placed in."""
    live, out = {}, []
    for n, frame in enumerate(movie.char(cid)[1]['frames']):
        for op, d in frame['ops']:
            depth = d['depth'] if isinstance(d, dict) else d
            if op == 'remove':
                live.pop(depth, None)
            elif op == 'place':
                known = {k: v for k, v in d.items() if v is not None}
                live[depth] = {**live[depth], **known} if d.get('move') and depth in live else dict(known, since=n)
        out.append({depth: dict(p) for depth, p in live.items()})
    return out


def _px_matrix(m):
    return [round(v, 5) for v in m[:4]] + [round(m[4] / 20.0, 2), round(m[5] / 20.0, 2)]


def _alpha(placement):
    cx = placement.get('cxform')
    return round(cx[0][3], 3) if cx else 1


def _mask_outlines(movie, cid):
    """Corners (px) of a mask at the start and end of its morph; a plain shape has the same corners twice."""
    kind, data = movie.char(cid)
    if kind == 'morph':
        shape = swfparse.parse_morph(*movie.chars[cid])
        records = [[r[1:] for r in shape[side] if r[0] == 'edge'] for side in ('start', 'end')]
    else:
        edges = [(e[3], e[4], e[5], e[6], e[7], e[8]) for g in data['groups'] for e in g['edges']]
        records = [edges, edges]
    if any(e[2] is not None for side in records for e in side):
        raise SystemExit('air show: mask %d has curved edges' % cid)
    return [[[round(e[0] / 20.0, 2), round(e[1] / 20.0, 2)] for e in side] for side in records]


AIR_SHOW_SWF = 'Assets/items/planes/plane_show.swf'
# The smoke trails are soft bitmaps of up to 1774 x 1309 px; at twice that size they would take over 100 MB of memory.
AIR_SHOW_LARGE_PX = 1000


def build_air_show(browser):
    """plane_04 (plane_show.swf "plane"): 276 frames of about 2000 x 1300 px. The clip only moves a few pictures and
    uncovers five smoke trails with moving masks, so its parts go to a small atlas and the manifest keeps, for every
    frame, what is placed where."""
    swf = os.path.normpath(os.path.join(SOURCE, AIR_SHOW_SWF))
    movie = swfparse.Movie(swf)
    clip = movie.symbols['plane']
    root = _display_lists(movie, clip)
    frames, parts, scales, masks = [], {}, {}, {}

    def part(cid):
        if str(cid) in parts:
            return
        meta, files = render_symbol(browser, swf, os.path.join(WORK, 'air_show', str(cid)), '#%d' % cid)
        ox, oy = meta['origin_px']
        for k, fn in enumerate(files):
            img = Image.open(os.path.join(WORK, 'air_show', str(cid), 'png', fn)).convert('RGBA')
            if img.width > AIR_SHOW_LARGE_PX * ART_SCALE:
                img = img.resize((round(img.width / ART_SCALE), round(img.height / ART_SCALE)), Image.LANCZOS)
                scales[str(cid)] = 1
            scale = scales.setdefault(str(cid), ART_SCALE)
            cropped, box = atlas.trim(img)
            frames.append(('%d/%d' % (cid, k), cropped, img.width, img.height, box[0], box[1],
                           (ox * scale / img.width, oy * scale / img.height)))
        parts[str(cid)] = {'frames': len(files), 'text_fields': meta['text_fields']}

    nested = {}

    def children(cid):
        if cid not in nested:
            nested[cid] = _display_lists(movie, cid)
        return nested[cid]

    timeline = []
    for n, placements in enumerate(root):
        drawn = []
        covers = [(d, p) for d, p in sorted(placements.items()) if 'clip_depth' in p]
        for depth, p in sorted(placements.items()):
            if 'clip_depth' in p:
                continue
            mask = next(([m['char'], round(m.get('ratio', 0) / 65535.0, 4)] for d, m in covers if d < depth <= m['clip_depth']), None)
            if mask:
                masks.setdefault(str(mask[0]), _mask_outlines(movie, mask[0]))
            m = _px_matrix(p.get('matrix', swfparse.IDENTITY))
            if p.get('name') == 'Tail':
                part(p['char'])
                drawn.append({'part': p['char'], 'frame': 0, 'at': m, 'alpha': 1})
                continue
            clip_frames = children(p['char'])
            for _, q in sorted(clip_frames[(n - p['since']) % len(clip_frames)].items()):
                part(q['char'])
                at = _px_matrix(export.svgexport.mat_mul(p.get('matrix', swfparse.IDENTITY), q.get('matrix', swfparse.IDENTITY)))
                kind, inner = movie.char(q['char'])
                frame = (n - p['since']) % inner['frame_count'] if kind == 'sprite' else 0
                drawn.append(dict({'part': q['char'], 'frame': frame, 'at': at, 'alpha': round(_alpha(p) * _alpha(q), 3)},
                                  **({'mask': mask} if mask else {})))
        timeline.append(drawn)
    images = atlas.write(atlas.pack(frames), os.path.join(OUT, 'atlas'), 'air_show')
    record('atlas:air_show', swf, 'swfkit export of the %d parts of "plane" -> Edge raster x%d; placements per frame in air_show.json' % (len(parts), ART_SCALE))
    tail = next(p['char'] for p in root[0].values() if p.get('name') == 'Tail')
    data = {'tail': tail, 'tail_fields': parts[str(tail)]['text_fields'], 'scales': scales, 'masks': masks, 'timeline': timeline}
    return {'json': 'atlas/air_show.json', 'images': images, 'timeline': _write_json(data, 'air_show.json'), 'frames': len(timeline)}


GIFT_REVEAL = 'new_gift_001'


def build_gift_reveal():
    """The clips new_gift_001..060 differ only in the gift that pops out of the box. The effect atlas has the clip
    without it; this is the gift's [scale, x, y, alpha] in every frame."""
    movie = swfparse.Movie(os.path.join(SOURCE, COLLECTABLES))
    frames = _display_lists(movie, movie.symbols[GIFT_REVEAL])
    gift = movie.char(movie.symbols['coll_gift_001'])[1]['frames'][0]['ops'][0][1]['char']
    out = []
    for placements in frames:
        p = next(p for p in placements.values() if _shows(movie, p['char'], gift))
        m = _px_matrix(p['matrix'])
        out.append([round(m[0], 4), m[4], m[5], _alpha(p)])
    return out


def _shows(movie, cid, shape):
    kind, clip = movie.char(cid)
    return kind == 'sprite' and any(op == 'place' and d.get('char') == shape for op, d in clip['frames'][0]['ops'])


def build_background():
    swf = os.path.join(SOURCE, 'Assets', 'terrain', 'terrain.swf')
    m = swfparse.Movie(swf)
    kind, sprite = m.char(m.symbols['background'])
    place = sprite['frames'][0]['ops'][0][1]
    shape = m.char(place['char'])[1]
    fill = next(f for g in shape['groups'] for f in g['fills'] if f['type'] == 'bitmap' and f['bitmap'] in m.chars)
    img, fmt_ = bitmaps.decode(*m.chars[fill['bitmap']], m.jpeg_tables)
    a, b, c, d, tx, ty = fill['matrix']
    pm = place.get('matrix', swfparse.IDENTITY)
    if abs(a - 20) > 1e-3 or abs(d - 20) > 1e-3 or b or c or pm[:4] != (1.0, 0.0, 0.0, 1.0):
        raise SystemExit('background bitmap is transformed; expected a 1:1 bitmap fill')
    offset = [(tx + pm[4]) / 20.0, (ty + pm[5]) / 20.0]
    out_dir = os.path.join(OUT, 'background')
    os.makedirs(out_dir, exist_ok=True)
    tiles = []
    T = 1024
    for ty_ in range(0, img.height, T):
        for tx_ in range(0, img.width, T):
            tile = img.crop((tx_, ty_, min(tx_ + T, img.width), min(ty_ + T, img.height)))
            fn = 'bg_%d_%d.png' % (tx_ // T, ty_ // T)
            tile.convert('RGB').save(os.path.join(out_dir, fn), optimize=True)
            tiles.append({'file': fn, 'x': tx_ + offset[0], 'y': ty_ + offset[1], 'w': tile.width, 'h': tile.height})
    record('background/', swf, 'bitmap %d (%s) of symbol "background", split into %dpx tiles, unscaled' % (fill['bitmap'], fmt_, T))
    return {'tiles': tiles, 'size': list(img.size), 'offset': offset}


def copy_file(src_rel, dst_rel, method='copied unchanged'):
    src = os.path.join(SOURCE, src_rel)
    dst = os.path.join(OUT, dst_rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(src, dst)
    record(dst_rel, src, method)


def xml_to_json(path):
    def conv(el):
        node = dict(el.attrib)
        kids = [conv(k) for k in el]
        if kids:
            node['_children'] = kids
        node['_tag'] = el.tag
        return node
    return conv(ET.parse(path).getroot())


def build_rules():
    out = os.path.join(OUT, 'rules')
    os.makedirs(out, exist_ok=True)
    rules_dir = os.path.join(SOURCE, 'rules')
    names = []
    for dp, _, fs in os.walk(rules_dir):
        for f in fs:
            if f.endswith('.xml'):
                src = os.path.join(dp, f)
                rel = os.path.relpath(src, rules_dir).replace('\\', '/')
                dst = rel[:-4].replace('/', '__') + '.json'
                json.dump(xml_to_json(src), open(os.path.join(out, dst), 'w'), separators=(',', ':'))
                record('rules/' + dst, src, 'XML -> JSON (attributes as strings, children in _children)')
                names.append(dst)
    return sorted(names)


def main():
    global SOURCE
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', default=DEFAULT_SOURCE)
    ap.add_argument('--skus', default='')
    ap.add_argument('--city', default=os.path.join(ROOT, 'public', 'data', 'city.json'))
    ap.add_argument('--all-items', action='store_true', help='every sku in the item, commerce, decoration and wonder rules')
    ap.add_argument('--skip-items', action='store_true', help='keep the item atlases and shop icons of the previous build')
    args = ap.parse_args()
    if not args.source:
        ap.error('--source is required (or set MCITY_DATAS_SOURCE) pointing to the original game Datas directory')
    SOURCE = os.path.abspath(args.source)
    if os.path.commonpath([SOURCE, ROOT]) == ROOT:
        raise SystemExit('source must not be inside the project')
    skus = [s for s in args.skus.split(',') if s]
    if args.all_items:
        for f in ('itemDefinitions', 'commerceDefinitions', 'decorationDefinitions', 'wonderDefinitions'):
            path = os.path.join(SOURCE, 'rules', f + '.xml')
            if os.path.exists(path):
                skus += [d.get('sku') for d in ET.parse(path).getroot() if d.get('sku')]
    if not skus and os.path.exists(args.city):
        skus = sorted({it['sku'] for it in json.load(open(args.city))['items']})
    os.makedirs(OUT, exist_ok=True)
    holder = BrowserHolder()
    try:
        if args.skip_items:
            prev = json.load(open(os.path.join(OUT, 'manifest.json')))
            items, images = prev['items'], prev['shop_icon_atlas']['images']
            provenance.update({k: v for k, v in json.load(open(os.path.join(OUT, 'provenance.json'))).items()
                               if k.startswith('items/') or k == 'atlas:shop_icons'})
            items, images = add_items(EXTRA_ITEMS, items, images, holder)
        else:
            items, images = build_items(skus + list(EXTRA_ITEMS), holder)
        ui_images, font_files = build_ui(holder.b)
        collectables = build_layer_atlas(holder.b, COLLECTABLE_SYMBOLS, 'collectables')
        planes = build_layer_atlas(holder.b, PLANE_SYMBOLS, 'planes')
        air_show = build_air_show(holder.b)
        daily_bonus = build_layer_atlas(holder.b, DAILY_SYMBOLS, 'daily_bonus', DAILY_CLIPS)
        starter = build_layer_atlas(holder.b, STARTER_SYMBOLS, 'starter', STARTER_CLIPS)
        press_motion, press_pages = build_press_motion()
        extras = build_layer_atlas(holder.b, EXTRA_SYMBOLS + press_pages, 'extras')
        scalable_window = build_scalable_window(holder.b)
        fences = build_fences(holder.b)
        fx, fx_images = build_fx(holder.b)
        no_road_icon = build_no_road_icon(holder.b)
        construction, construction_images = build_construction(holder.b)
        cars = build_cars(holder)
    finally:
        holder.b.close()
    bg = build_background()
    copy_file('Assets/terrain/tiles/tileset.png', 'terrain/tileset.png')
    for icon in ('rentIcon.png', 'contractIcon.png'):
        copy_file('Assets/items/common/' + icon, 'icons/' + icon)
    # FriendsBar NPC photos (NPCDefinitions url) and the Skyscraper Week tab picture (shopTabDefinitions feedImg).
    for npc in ('Ronald.png', 'Cindy.png', 'Sheik.png'):
        copy_file('Assets/npcs/' + npc, 'icons/npcs/' + npc)
    copy_file('feed/newitemimage.png', 'icons/newitemimage.png')
    # The original loading screen (pages/Background_loading.png), shown while a city loads.
    copy_file('pages/Background_loading.png', 'icons/Background_loading.png')
    for icon in ('cash.png', 'gold.png'):
        copy_file('button/common/' + icon, 'icons/' + icon)
    copy_file('popups/crew_mechanics/icons/club_001_icon.png', 'icons/club_001_icon.png')
    # Pictures of gift boxes, free moves and what a box held (FreeGiftPrize.mResname).
    for icon in sorted(os.listdir(os.path.join(SOURCE, 'freegifts'))):
        copy_file('freegifts/' + icon, 'icons/gifts/' + icon)
    # PopupReward.loadImage: the mission's feedImg from feed/ (only pictures that exist in the original files).
    missions_xml = ET.parse(os.path.join(SOURCE, 'rules', 'missionDefinitions.xml')).getroot()
    feed_images = []
    for img in sorted({m.get('feedImg') for m in missions_xml.iter() if m.get('feedImg')}):
        if os.path.isfile(os.path.join(SOURCE, 'feed', img)):
            copy_file('feed/' + img, 'feed/' + img)
            feed_images.append(img)
    mission_icons = sorted(os.listdir(os.path.join(SOURCE, 'Assets', 'missions', 'icons')))
    for icon in mission_icons:
        copy_file('Assets/missions/icons/' + icon, 'icons/missions/' + icon)
    icon_dir = os.path.join(SOURCE, 'Assets', 'items', 'CommerceTypes', 'icons')
    commerce_icons = sorted(f for f in os.listdir(icon_dir) if f.endswith('.png'))
    for icon in commerce_icons:
        copy_file('Assets/items/CommerceTypes/icons/' + icon, 'icons/commerce/' + icon)
    for snd in sorted(os.listdir(os.path.join(SOURCE, 'sounds'))):
        copy_file('sounds/' + snd, 'sounds/' + snd)
    rules = build_rules()
    locale_out = os.path.join(OUT, 'locale', 'en.json')
    subprocess.run([sys.executable, '-I', os.path.join(HERE, 'extract_locale.py'), os.path.join(SOURCE, 'Dollars.swf'),
                    os.path.join(SOURCE, 'Locale', 'EN.txt'), locale_out], check=True)
    record('locale/en.json', os.path.join(SOURCE, 'Locale', 'EN.txt'), 'line index from TextIDs constants in Dollars.swf ABC')
    manifest = {'items': items, 'shop_icon_atlas': {'json': 'atlas/shop_icons.json', 'images': images},
                'ui_atlas': {'json': 'atlas/ui.json', 'images': ui_images, 'layout': 'ui_layout.json'},
                'fx': fx, 'fx_atlas': {'json': 'atlas/fx.json', 'images': fx_images},
                'no_road_icon': no_road_icon,
                'collectables': collectables, 'planes': planes, 'air_show': air_show, 'gift_reveal': build_gift_reveal(),
                'daily_bonus': daily_bonus, 'starter': starter,
                'extras': extras, 'press_motion': press_motion, 'scalable_window': scalable_window, 'fences': fences,
                'cars': cars,
                'construction': construction, 'construction_atlas': {'json': 'atlas/construction.json', 'images': construction_images},
                'mission_icons': {f[:-4]: 'icons/missions/' + f for f in mission_icons if f.endswith('.png')},
                'feed_images': feed_images,
                'status_icons': {'rent': 'icons/rentIcon.png', 'contract': 'icons/contractIcon.png', 'frame': 75,
                                 'commerce': {f[:-4]: 'icons/commerce/' + f for f in commerce_icons}},
                'fonts': font_files, 'locale': 'locale/en.json', 'background': bg,
                'tileset': {'file': 'terrain/tileset.png', 'tile': 32, 'columns': 16},
                'sounds': sorted(os.listdir(os.path.join(OUT, 'sounds'))), 'rules': rules}
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    json.dump(provenance, open(os.path.join(OUT, 'provenance.json'), 'w'), indent=1)
    bad = {k: v for k, v in items.items() if v['status'] != 'ok'}
    print('items', len(items), 'not ok', bad, 'atlas pages', images, 'rules', len(rules))


if __name__ == '__main__':
    main()
