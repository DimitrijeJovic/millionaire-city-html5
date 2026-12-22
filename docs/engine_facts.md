# Utvrđene činjenice o originalnom klijentu

Izvor: AVM2 kod `Dollars.private.swf` (rastavljen sopstvenim alatom, samo čitanje) i XML pravila.
„Provereno“ znači potvrđeno i poređenjem sa snimkom originala u laboratoriji.

| Činjenica | Izvor | Status |
|---|---|---|
| Mreža je pravougaona, polje 32×32 px | `mapDefinition.xml`, `Map.getTileXToWorld` | provereno |
| Mapa 6×6 oblasti po 15×10 polja = 90×60 | `MapDefinition.build`, `expansions.xml` (36 oblasti) | provereno (ceo prikaz na zumu 0,4) |
| Relativne koordinate iz snimka: polje = x + 45, y + 30; dodatnih gornjih redova nema | `Map.getTileRelative*ToTile`, `Map.setTileData` | provereno |
| Zgrada: tačka registracije simbola je donji levi ugao osnove (`y = baseRows·32`) | `ItemObject.buildResources` | provereno |
| Podrazumevano se koriste simboli `normal_new` (`Config.USE_OLD_ITEM_DESIGNS = false`) | `ItemDefinition.getItemDesignClass` | provereno |
| HQ: `HQDecorations/HeadQuarter_01.swf`, simbol `Asset_new` | `skinDefinitions.xml`, snimak | provereno |
| Pozadina: bitmapa 2886×2467 iz `terrain.swf` (simbol `background`) na (0,0) | `Background.load` | provereno |
| Autotiling: 8 suseda → oblik 0–46; vrednost = oblik + [14, 62, 1][tip]; crta se indeks vrednost−1 iz `tileset.png`, 0 briše polje | `Map.getTileTerrainForm`, `Map.<init>`, `Background.build` | provereno |
| Pešački prelazi oko oblika 16, 17, 19, 20 (ne 18) | `Map.checkCrossWalk` | provereno |
| Zum: nivoi [1; 0,75; 0,5; 0,4], korak 0,05 po kadru od 25 FPS | `OptionsPanel` konstante, ranija analiza | kod |
| Animacije zgrada: 1 kadar po logičkom koraku (25/s) | `BitmapAnimation.update`, `ItemObject.logicUpdate` | kod |
| Iznajmljena kuća (mode 4) prikazuje prvi kadar | snimak originala | provereno |
| Obris pri hoveru: boja 0xFFFF33 | `ItemObject.GLOW_COLOR` | kod |
| Logički ekran 760×594 | `Config.SCREEN_WIDTH/HEIGHT` | kod |
| Zvučni događaji (gradnja, rušenje, ugovor, prihod, nivo, muzika) | `research/millionaire_city/event_asset_map.csv` | ranije istraživanje |
| Kuća: stanja 1 čeka ugovor, 2 potpisivanje (3 s), 4 izdaje se, 5 kirija spremna, 7 napuštena; `time` = preostalo ms od `savedAt` | `StateOnRent.<cinit>`, lokalni server `timers.ts` | kod + test |
| Rok napuštanja = max(trajanje ugovora × 100 %, 60 min) | `settings.xml`, server `getAbandonTimeMs` | kod (server) |
| Kirija = (prihod definicije + `incomeCoins` ugovora) + floor(× uticaj %/100); XP = definicija + ugovor | `ItemObject.getIncomeValue`, `getIncomeXP` | kod |
| Uticaj: oblast = osnova ± `influenceRatio`; kuća sabira `influenceValue` dekoracija | `influenceLoopNeighbours`, `registerItemInfluence` | kod |
| Cene, prihodi i XP ugovora su celi brojevi (97,5 → 97) | `EncryptionUtils.encryptCustom` | kod + test |
| HUD: bez FC kao valute FC je skriven, a novac i zlato pomereni za širinu FC | `HudOwner.load` | provereno |
| Natpisi dugmadi se smanjuju do 10 px dok ne stanu (margine 4/2) | `TextManager.setTextScaled` | provereno |
| Traka iskustva: širina 1 + napredak × (bar_size − 1), rast 0,1 px/ms | `DCFillBar` | provereno |
| Ikonice: kirija `daily_bonus.swf:Event_rent`, naplata `Event_rent_ok`, ugovor `contract_event.swf` | `ModelConfig`, `ItemObject.setIcon` | kod; ikonica ugovora delimično zaključena |
| Prodavnice: `incomeTime` je u minutima (ostalo u satima); bez kupaca tajmer kreće ispočetka; spremna kirija bez kupaca vraća se u izdavanje; nema napuštanja | `ItemDefinition.set incomeTime`, `StateOnRent.doDoLogicUpdate` | kod + test |
| Kupac prodavnice: kuća u oblasti (osnova ± `influenceRatio`) u stanju 4 ili 5; prihod = Σ `incomeValue` × `tenants` | `StateOnRent.isAffectedByType`, `onIncome`, `getIncomeValue` | kod + igra (280 $ = 40 × 7) |
| Ikonice stanja: PNG trake 75×75 (`rentIcon`, `contractIcon`, `CommerceTypes/icons/<sku>.png`), kadrovi 0‑1‑2‑3‑2‑1 po 150/130/130/150/130/130 ms, centrirane na osnovu | `StateOnRent.setAnimationRent`, `TopLayer` | provereno (referentni snimak) |
| Postavljanje: osnova u mapi i kupljenoj oblasti, polja bez objekta i puta; kuće i prodavnice samo na kupljenom terenu, dekoracije bilo gde | `Map.isBuildable`, `ItemDefinition.requiresTerrainMine` | kod + test |
| Zaključavanje: `unlockCondition` level / fan / cross | `ItemDefinition.isLocked` | kod |
| Gradnja: `constructionCoins`/`constructionCash`, `constructionTime` u minutima, završetak klikom na `Event_Contract_anim`; zvuk `Build_Sound` pri postavljanju | `ToolBuild.startBuildingItem`, `StateOnConstruction`, `NotificationConstructionEnd` | kod + test |
| Teren: cena `terrainPrice` za nivo, rušenje vraća 100 %; put je besplatan, bez zvuka, preko parcele je uklanja | `Map.buyTerrain`, `destroyTileApplyEconomy`, `roadTileBuild` | kod + test |
| Rušenje: povraćaj trunc(vrednost × 35 / 100); zvuk buldožera osim za dekoracije | `settingsGetDestroyItemProfit`, `ItemObject.onAccept` | kod + test |
| Prodavnica: kartice Houses/Commerces/Decorations/Wonders; 8 okvira po strani (4×2, x −190,3 + 135·k, y −105 + 190,1·r); cena „60,000“, preko 7 cifara „12M“ | `BuyBox`, `TextManager.convertNumberToString` | kod + test |
| Filter prodavnice: bez HQ, `where` bez „shop“, `freeGift`, isteklog `expireTime` i neobjavljenog `releaseTime` | `ItemDefinition.isAllowedToBeInShop` | kod + test |
| Misije: 87 osnovnih (231 u „alt_missions“ A/B grupi se ne koristi); stanja LOCKED → UNLOCKED → REACHED → GIVEN; brojači `type+parameter`; uslovni pragovi se broje jednom, redom | `MissionObject`, `PollManager`, `PollEvent` | kod + test; stanja stvarnog snimka se reprodukuju |
| Ključevi događaja: gradnja `build`+nameType / nameType_subtype / sku; naplata `collect`+`Houses%<vreme ugovora>` / nameType / sku | `ItemObject.registerEvent`, `StateOnRent.onIncome` | kod + test |
| Saobraćaj: provera svakih `spawnAskForANewAgentTime` (10 s); limit max(min(parcele, 20), 3); verovatnoća 100 % do 3 vozila, zatim opada; najmanje 3 polja razmaka; vozila sa `spawnCondition` samo uz tu zgradu | `TrafficAgentManager.spawnLogicUpdate`, `trafficAgent*.xml` | kod + test |
| Vozilo: max brzina `speed/1000` px/ms, ubrzanje 0,0001 px/ms², kadar = ugao u stepenima (360 kadrova), bledenje 1000 ms, istek `agentExpireTime` minuta | `TrafficAgent.setup`, `movementSetRotation`, `logicUpdate` | kod + test |
| Avion: `PLANE_SPEED` 5 px po kadru, `plane_04` je animirani; okidač nije pronađen | `Plane` | kod |
| Proširenja: 25 parcela iz `expansions.xml`; stanja 0/1/2 (zaključano / na prodaju / kupljeno); kada se kupi ceo red `unlockedOrder`, otvara se sledeći | `Map.buyPlot`, `Plot.<cinit>` | kod + test |
| Cena proširenja: red iz `expansionsPrices.xml` sa indeksom (kupljene parcele − 1); novac `DCCoins` ili zlato `DCCash`; treća opcija traži `InversorsSuccessful` | `Profile.set plots`, `PopupConfirmExpansion.showPopup` | kod + test |
| Prikaz: nekupljene parcele zatamnjene (crno, 30 %), znak `popup_for_sale_expansion` u centru, katanac za zaključane | `Background.createExpansions` | kod + igra |
| Čvrste pločice: `rules/universe/map.xml` `LogicTiles` „tip:x:y“, tip 0 = `LogicTileSolid` → `TileData.isSolid` | `Map.build`, `LogicTileSolid.build` | kod + test |
| `nameCity`: `PopupName.saveName` menja ime, misiju stavlja u REACHED i pokreće avion sa imenom | `PopupName.saveName` | kod + igra |
| Avion: `Plane.start(ime)` posle preimenovanja i pri ulasku u tuđi grad; start na desnoj ivici, y = `getBottomY`/2, ulevo 5 px po kadru | `DollarsGame.changeState`, `Plane.logicUpdate` | kod + igra (preimenovanje) |
| Posete: pri ulasku u tuđi grad `visitFriend` (ili `visitRonald`), `visitPartner` za partnere i uvek `visitCity` | `DollarsGame.changeState` | kod |
| Nadogradnja u poseti: klik na kuću → `upgrade` događaji (`ItemObject.registerEvent`), +100 $ i +10 XP, najviše 5 predmeta po poseti, ponovo posle 12 h | `StateOnRentVisitor.doDoClick`, `social.xml` | kod |
| `collectUpgraded` pri naplati kuće koju je nadogradio prijatelj; `investment` i `investmentDone` pri zatvaranju prozora investicije | `StateOnRent.onIncome`, `PopupInvestSuccess/Fail.close` | kod |
| Skladište: gomile sa brojem komada; postavljanje skida jedan komad i preskače proveru cene | `StorageManager.removeItem`, `ToolBuild.reportMouseUp` | kod + test |
| Smer automobila: kadar = `atan2(y, x)` u stepenima u koordinatama ekrana (nadole = 90) | `TrafficAgent.movementSetCurrentDirection` | kod |
| Izbor ugovora: `ContractBox` iz `contracts.swf`; 6 po strani, slot n na (−114 + 114·(n mod 3), −80 + 147·⌊n/3⌋) posle pomeranja scroll okvira; zaključan ako je nivo ugovora veći od igračevog | `ContractBox.<init>`, `getItems`, `addItem`, `ContractItem.viewBuild` | kod + igra |
| `houses_info.swf` `popup_contract` pripada `PopupMultiContract` (kupovina usluge „contract signator“), a ne izboru ugovora | `PopupMultiContract.<init>`, `getItems` | kod |
| Naziv ugovora: `TID_CONTRACT<n>`, n = redni broj imena u `contractsNames.xml` | `ContractDefinition.build`, `ActionGetDefinitions.itemFromXML` | kod + locale |
| Potvrda rušenja: klip `PopupDestroy` ugrađen u klijent; `TID_DESTROY_MSG` sa iznosom `destroyItemProfitPercentage` % vrednosti, ili `TID_DESTROY_BUILDING_NOREWARD`; vlasnik uvek potvrđuje (`Role.demolitionConfirmationRequired`) | `ItemObject.demolish`, `PopupConfirmDestroy.showPopUp` | kod + igra |
| `TextManager.convertNumberToString`: `TRUNCATE_THOUSAND` deli sa 1000 („K“) pa ponovo za ≥ 1000 („M“); vrednosti < 10 sa razlomkom imaju 2 decimale, ostale 0 | `TextManager.convertNumberToString` | kod + test |
| `TextManager.convertTimeToString(ms, true)`: dani; inače sati i minuti, ili minuti i sekunde; sa trećim argumentom dani + sati | `TextManager.convertTimeToString` | kod + test |
| Info-okviri: ugovor `contracts.swf` `popup_info_box_*`; prodavnica `hud.swf` `popup_info_box_*`, `_commerce_*`, `_decoration_*`; desni, a levi kad desni izlazi van ekrana; kašnjenje 200 ms | `InfoBoxContract`, `ShopMenuInfo*`, `InfoBox.show`, `ItemContent.TOOLTIP_DELAY` | kod + igra |
| Slika misije samo uz `imageIsRequired`: `Assets/missions/<type>_<parameter>.swf` (beat: `<type>_<condition>`), simbol `image`; `TextInfo` slike = uslov (bonus: procenat) | `MissionDefinition.getSkuToLoad`, `MissionDefinition.build`, `PopupMission.<init>` | kod + igra |
| Zastavica aviona: bitmap klipa `Tail` na (tail.x − 20, tail.y), 20 traka, `start(20, 4, 0.01, 0.002)`, `updateWaveFlag(dt)` sa vremenom kadra | `Plane.start`, `Plane.logicUpdate`, `Flag` | kod + igra |
| Nadogradnja u poseti dodaje događaje istim redom kao naplata: `upgrade` + nameType, + nameType_subtype, + sku | `StateOnRentVisitor.doDoClick`, `ItemObject.registerEvent` | kod + test |
| Offline režim: korisnik 0 → `universe.xml`; poslednji NPC (`isBossNPC`) → `universeAdvisorCity1_AbuDabhi.xml`; ostali NPC → `universeAdvisorCity.xml`; ostali → `universeFriend.xml` | `UserDataFacadeOffline.requestTask`, `ModelConfig.<cinit>` | kod + fajlovi |
| Nadogradnje: vrednosti po tipu (`UPGRADE_TYPE_NORMAL` 100 $/10 XP/10 %, `UPGRADE_TYPE_SUPER` 150 $/15 XP/12 % za partnere); broj po poseti stiže kao `upgradesUniverseAvailable` i smanjuje se po nadogradnji | `RulesFacade.socialLoadOnComplete`, `UpgradesManager.setNeighborId`, `load`, `upgradeItem` | kod |
| Investicija: prijatelj iz serverske liste, uspeh kada je gotova i vrednost firme prijatelja ≥ `target`; nagradu obračunava server | `InvestManager.investInFriend`, `applyInvestmentDone`, `InvestObject.isSuccesfully` | kod |
| Nedovoljno novca za ugovor: `PopupConfirm` (`popups/confirm/popup_confirm.swf`); zlato → ponuda zamene, inače Facebook krediti | `ContractBox.onContract`, `PopupConfirm.startExchangeGold`, `startAskForHelpFBCredits`, `startNoAction` | kod |
| `plane_04` = `plane_show.swf` „plane“ (276 kadrova) na (1528, 933), uklanja se na poslednjem kadru; ostali avioni iz `plain.swf` (`plain`, `plane_02..04`) sa zastavicom | `Plane.setPlane`, `Plane.start`, `Plane.logicUpdate` | kod |
| Info-okvir čuda: `popup_info_box_wonder_*`, polja `TopText`, `Size`, `plots`, `Time`, `Time_Number`, `Text` | `ShopMenuInfoWonder` | kod + test |
| `upgrade_maximunOf_items`, `upgrade_repeatUpgrades_time`, `maxUpgradesPerDay` iz `social.xml` klijent ne čita | `RulesFacade.socialLoadOnComplete` | kod |
| Kupci prodavnice zavise samo od stanja kuća; u koraku prodavnica menja se samo stanje prodavnica, pa jedan snimak stanja kuća važi za sve prodavnice | `StateOnRent.isAffectedByType`, `StateOnRent.doDoLogicUpdate` | kod + test (faza 5) |
| Traka komšija: 8 mesta po strani, rang po vrednosti firme; NPC na traci su svi koji nisu savetnici i sopstveni savetnik (`bossGenre`); prvih `BOSS_COUNT` = 2 NPC-a su savetnici | `FriendsBar`, `FriendsManager.npcsLoad`, `RulesFacade.npcsIsAdvisor`, `npcsIsMyAdvisor` | kod + igra (faza 7) |
| `OptionsPanel`: zoomin, zoomout, fullscreen, music, volume, quality, options; isključena muzika/efekti = kadar 2; zupčanik skriva i prikazuje red | `OptionsPanel.onMusicClick`, `onSoundClick`, `onOptionsClick` | kod + igra (faza 7) |
| Klik na HQ otvara `PopupValue`; prelaz mišem menja samo kursor (`CURSOR_HQ_01` + skin), info-okvira nema | `StateOnHeadQuarter.doClick`, `doDoMouseOver` | kod |
| Vrednost firme = novac + zlato × `cashToCoins` + Σ (vrednost predmeta + cena tekućeg ugovora) za predmete koji mogu da se prodaju (ne u izgradnji) + pločice terena × cena terena nivoa + Σ kupljenih proširenja `DCCash × cashToCoins` | `Company.getCompanyValue*`, `ItemObject.getCompanyValue`, `Profile.getCompanyValuePerExpansions`, `RulesFacade.expansionsGetDCCoinsWithFriends` | kod + test (faza 7) |
| Promena novca ili zlata menja i sačuvanu vrednost firme za istu razliku (zlato × `cashToCoins`) | `Profile.set DCCoins`, `Profile.set DCCash` | kod |
| Info-okvir na mapi: kuća `popup_info_house_*` (osim kuće koja čeka ugovor: `InfoBoxWonder`; nepovezana: `InfoBoxAbandoned`), prodavnica `popup_info_commerce_*`; kašnjenje 400 ms; tween 0,35 s ulaz (skala 0,2, Back.easeOut) i 0,25 s izlaz; desni okvir na desnoj ivici predmeta, levi na levoj kad desni izlazi van ekrana | `StateOnRent.doInfoBoxGetBox`, `InfoBox.show`, `InfoBox.<cinit>` | kod + igra (faza 7) |
| Polja info-okvira kuće: `Status` „Tenants:“, `IncomeIn` = `convertTimeToString(t, false, true)`, `DailyXP` (0 crveno), `DailyIncomeMoney` (0 zeleno), `attendance_number` (0 zeleno); prodavnice: `Income_Bonus`, `attendance` „Customers:“, `IncomeIn` = `convertTimeToString(t, false)`, nule crvene | `InfoBoxHouse`, `InfoBoxCommerce` | kod + test |
| `convertTimeToString(t, false)`: ispod sata uvek „M Mins S Secs“, i sa nulom | `TextManager.convertTimeToString` | kod + test |
| `DCFillBar`: dete `bar` dobija širinu MIN_WIDTH (1) + udeo × (širina `bar_size` − 1) | `DCFillBar.setValue` | kod |
| Broj stanovnika: kuća sa ugovorom ima `tenants` definicije; prodavnica zbir stanovnika kuća-kupaca | `ItemObject.getPopulation` | kod |
| `PopupReward`: „Share success“ (`TID_BUTTON_SHARE`) zove `onClose` pa traži Facebook objavu; slika je `feed/<feedImg>` misije | `PopupReward.onShare`, `showPopup`, `loadImage` | kod |
| `NoteRain`: pozadina 50, prednji plan 10 novčanica; tip po sloju (pozadina Note2–Note3, prednji Note–Note1); brzina 5 + rand × 10 px po kadru, rotationZ +5°, rotationX +10°; početak y = −(h + 10) − rand × H/2, x = rand × (W + 200) − 100; nestaje ispod H + H/4 | `NoteRain.createNewPartilce`, `update` | kod + test |
| Specials = definicije sa `featured="1"`; Skyscraper Week = `shopTab="new_items"`, slika `feed/newitemimage.png` | `shopTabDefinitions`, definicije | podaci + igra |
| Zeleni kvadrat na dugmetu cene u prodavnici je rezervisano mesto `ButtonText/icon` za ikonicu valute; `offer` i `old_prize` su za popuste | `shop_box` u `shop.swf` | SWF + igra |
| Najmanji zum originala: `ToolsBar.ZOOM_MIN` = 0,25 (nivoi zuma 1 / 0,75 / 0,5 / 0,4) | `ToolsBar.<cinit>` | kod |
| Poseta: klik na kuću posetioca radi samo ako `isAnyUpgradeAllowed`, kuća je u `MODE_RENTING`, nije već nadograđena i `ItemDefinition.isUpgradeAllowed` (kuće, ne HQ); animacija `CommerceTypes/upgrades.swf` `Event_upgrade` (partner: `super_upgrades.swf`) | `StateOnRentVisitor.doIsMouseOverEnabled`, `doDoClick`, `upgradeDoSetDOs` | kod + igra (faza 8) |
| Offline NPC gradovi: samo `universeAdvisorCity.xml` (savetnik, Ronald ili Cindy po `bossGenre`) i `universeAdvisorCity1_AbuDabhi.xml` (Sheik); `universeFriend.xml` ne postoji. U Sheik`s City sve kuće čekaju ugovor (129 × mode 1), pa nema kuća za nadogradnju; Chocolate Fields ima 21 kuću u najmu | `UserDataFacadeOffline.requestTask`, XML fajlovi | kod + podaci |
| Investicije: lista za ulaganje je `FriendsManager.getFriendsNoNeighbors()` (prijatelji koji nisu komšije); NPC su komšije i nikad nisu ponuđeni | `InvestManager.friendsToInvestPopulate`, `PopupInvest.getFriends` | kod |
| Usluge (Contractors): `ItemService.onContract` sam naplaćuje zlato (`delayedPaymentSetGold`), `Profile.servicesContract` postavlja vreme na sada + `timeDuration` sati (ponovna kupovina zamenjuje preostalo vreme); `timeExpired` sati čekanja posle besplatne probe | `ItemService`, `Profile.servicesContract`, `ServiceDefinition.fromXML` (`hourToMs`) | kod + test |
| Oblast usluga: `settings.xml` 11 × 11; `areaSetSize`: start = −(w >> 1), još −1 za neparno, kraj = −start, pločice start ≤ t < kraj (−6..5); boja `AREA_COLOR` 0x00FF00, alfa 0,1–0,4 korakom 0,01 | `Tool.areaSetSize`, `areaMove`, `areaDraw`, `areaLogicUpdate` | kod + test |
| Rent Collector skuplja predmete sa spremnim prihodom (`isIncomeReady` = `MODE_GET_RENT`); Contract Renewal kuće koje čekaju ugovor (`MODE_WAITING_FOR_CONTRACT`, ne napuštene), istim ugovorom po imenu za tip svake kuće, ako nivo dozvoljava | `ToolMoneyCollector`, `ToolContractSignator.areaDoClick` | kod + igra |
| Kartica zaključanog predmeta (`#63`) ima istu travu kao otključana (`#16`) pod 80 % plavo-sivim slojem (101,151,182, alfa 204) | `shop.swf` | SWF |
| Predmeti ograničenog trajanja posle `expireTime` ne idu u prodavnicu (`isAllowedToBeInShop`) | `ItemDefinition.isAllowedToBeInShop` | kod |

Nepotvrđeno:
- Tačan redosled crtanja preklopljenih objekata. Koristi se donja ivica osnove, pa x.
- Kadar kuće u ostalim režimima ugovora.
- `buy` događaj (misija „Pizzalicious“) se u originalu beleži u `NotificationSellingEnd.onAccept`; ovde se beleži pri završetku gradnje.
- Parametar `bonus` misija: koristi se sku kuće i porodica („houses_001“), po imenima iz definicija.
- `isFan`: vrednost dokumenta `fan` različita od „0“ tumači se kao fan.
- Predmet iz skladišta se postavlja već izgrađen. To je zaključeno iz toka `setItemDefinition`, nije potvrđeno.
- Čvrste pločice postoje i u početnim oblastima (npr. −10,−9). Zabrana je potvrđena samo kodom, nije poređena sa originalom u igri.
- Zastavica: svaka traka je ceo bitmap pomeren za širinu/8, pa prve trake ostaju prazne. Tako piše u kodu; nije poređeno sa originalom u igri.
- `maxUpgradesPerDay` (1500), 5 nadogradnji po poseti i 12 h: vrednosti iz `social.xml` koje je verovatno koristio server; klijent ih ne čita.
- Ključ opisa čuda po tipu i cilju (npr. `TID_WONDER_TYPE_INFLUENCE_HOUSES_INFO`) izabran je po imenu; brojač tid-ova tipova nije u pravilima.
- Položaj info-okvira prodavnice računa se od ivica okvira u DOM-u; original koristi `x + width` i `y + height/2` klipa, što može da se razlikuje za nekoliko piksela.
- `NPCS_ADVISOR_USER_ID` se uzima kao 0, a `bossGenre` iz snimka (podrazumevano 0, Ronald); snimak test grada nema to polje.
- Mapiranje `AssetManager_Note`..`Note3` na simbole `note`, `note_01`..`note_03` je iz SWF imena klasa; prikaz nije poređen sa originalom u igri.
- Info-okvir se vezuje za granice crteža zgrade sa senkom; original koristi širinu `ItemObject`-a, što može da se razlikuje.
- Zum 0,3 između 0,4 i 0,25 je izabran u fazi 8; original ima samo konstantu najmanjeg zuma.
- Broj nadogradnji po poseti NPC-u davao je server (`upgradesUniverseAvailable`); lokalno se koristi 5 iz `social.xml`.
- Paket 1: udvostručenu kiriju je određivao originalni server (`UserDataFacadeOnline.isDoubleRent`, polje `doubleRent`), a lokalni server je ne šalje. Lokalno se baca 1 % (Chronos Tower) i 2 % (Dollars Bin) pri naplati kuće, prema tekstu predmeta. To je lokalna rekonstrukcija, ne potvrđeno pravilo.
- Paket 1: u gradu bez HQ-a provera povezanosti se ne primenjuje (lokalna odluka, da stari snimci ostanu igrivi).
- Paket 1: `Event_Start_Income` se prikazuje samo kada nepovezan predmet dobije put. U originalu je ikonica novog predmeta u početku vidljiva, pa bi se klip mogao pojaviti i pri gradnji uz povezan put; nije provereno u igri.
- Paket 1: prozor potvrde za Instant Build otvara se odmah, bez međukoraka `Popup_wonders` (pomoć Facebook prijatelja).
- Original dodeljuje iskustvo zgrade na početku izgradnje (`StateOnConstruction.resume` u `MODE_INIT`), a ova verzija na kraju (`finishConstruction`). Nije menjano.
- Faza 9: cena pomeranja se zaokružuje naniže (`Math.floor`); original sabira `Number` vrednosti bez vidljivog zaokruživanja.
- Faza 9: prevlačenje mape manje od prozora i produžetak ivica pozadine nisu originalni (original centrira mapu na beloj pozadini).
- Faza 9: uvećanje prozora Contractors (do 1,5×) nije originalno.

## Utvrđeno u fazi 9

- Otkazivanje ugovora: `StateOnRent.doDoClick` u `MODE_RENTING` (nije commerce, `isHQConnected`) otvara `PopupConfirmDestroy` sa `TID_CANCEL_CONTRACT`; `contractCancelOnAccept` → `MODE_CANCELING_CONTRACT` (3); `doDoLogicUpdate` posle `CONTRACT_CANCEL_TIME` = 3000 ms → `MODE_WAITING_FOR_CONTRACT`. Povraćaj: videti Paket 1.
- Move: `ToolMove` (stanja `STATE_WAITING_FOR_ITEM` / `STATE_MOVING_WITH_ITEM`), `isMouseOverEnabled` isključuje HQ; `doIsMoveable`: `StateOnRent` samo čekanje, najam, napuštena; izgradnja i izgrađeno da; notifikacija ne. Cena: `getPlaceItemCoins` = `movePriceCoins` + `getInstantBuildPrice(constructionTime, getMoveFactor)` = timePrice(XPTable nivoa) × minuti × min(`instantBuildFactor`, 1); `getPlaceItemCash` = `movePriceCash`. Usluga `move` (Profile.SERVICES_MOVE_SKU): 24 h, 10 zlata; `PopupConfirmMove` (`popup_confirm_buy_crane_operator`) i `PopupPayMove` (`popup_confirm_buy_rent_crane_operator`).
- `PopupServicePresentation` (`popup_wellcome_crane_operator`) se pravi u `DollarsGame`, ali se nigde ne prikazuje.
- Vrednost firme: `Profile.calculateCompanyValue` u `visitWorld` i `buyPlot`; `Profile.set DCCoins` / `set DCCash` menjaju je za istu razliku; `HudOwner.onUpdate` u poseti NPC-u prikazuje vrednost vlasnika.
- Prodavnica: `ItemContentUnlocked.getBox` → `shop_box_crew` (klubovi), `shop_box_wonder` (čuda), `shop_box`; svi zaključani → `shop_box_locked` (oblik #63: sloj (101,151,182) 80 % preko cele trave); `ItemContentLocked.setupIcon` → alpha 0,5.
- Skladište: `VaultBar` → `PopupStorage` (`Storage.swf` `popup_storage`, `storage_box`, `ITEMS_PER_PAGE` 4, razmak kao `setStorageItemPosition`).
- Proširenja: `PopupConfirmExpansion.showPopup` stavlja `box_invest_pending` u `box_2` i dugme „Invest“.
- Značka „Special Offer“: polje `best` rotirano oko −17° (`ItemService` zadržava rotaciju osim pri zameni fonta).
- Zum: `OptionsPanel.zoomsNormalScreen` i `zoomsFullScreen` su iste liste [1, 0,75, 0,5, 0,4]; `Map.onZoom` centrira mapu užu od stage-a.
- Ekran učitavanja: `pages/Background_loading.png` (760×600, bela okolina); stage `Dollars.swf` ima belu pozadinu.

## Utvrđeno u Paketu 1

- Veza sa HQ-om (`ItemObject.isHQConnected`): put mora da dodiruje stranicu osnove predmeta i stranicu osnove HQ-a, uglovi se ne računaju; pretraga ide samo po putevima, u četiri smera. Važi za sve osim HQ-a i dekoracija (`ItemDefinition.needsHQConnection`), samo u ulozi vlasnika (`RoleOwner.needsToCheckHQConnection`).
- Nepovezan predmet je suspendovan: ikonice stanja su skrivene (`StateOnRent.onSuspend`), nema potpisivanja, naplate ni otkazivanja (`doDoClick`, `isIncomeReady`, `isContractSignReady`), nema Instant Build-a (`isInstantBuildAllowed`), kuća nije kupac prodavnicama (`isAffectedByType`), a čudo nema efekat. Tajmeri nastavljaju: `StateItemObject.logicUpdate` i `isTimerCountDownEnabled` ne proveravaju suspenziju. Završni klik izgradnje radi.
- Povraćaj pri otkazivanju: `StateOnRent.setMode` pri izlasku iz `MODE_CANCELING_CONTRACT`, dakle posle 3000 ms, a ne pri potvrdi, isplaćuje `int(cena × cancelContractProfitPercentage / 100)` (50 u `settings.xml`). Ranija beleška „bez povraćaja“ bila je pogrešna.
- Čuda (`WonderTypeDefinition.doEffect`): `influence` dodaje procenat svim kućama ili svim prodavnicama (ulazi i u misije tipa `bonus` preko `ItemObject.influenceValue`); `npcIncome` povećava dnevni bonus posete (`DollarsGame.visitGetRewardCoins`), isplata dolazi u Paketu 4; `incomeMultiplier` množi samo novac (`StateOnRent.giveIncome`, klip `Duplicate`).
- Instant Build: `int(timePrice(nivo) × preostali minuti × instantBuildFactor)` (`RulesFacade.getInstantBuildPrice`, `Profile.getTimePrice`). `acceleratorDefinitions.xml` ne sadrži cene i ne koristi se ovde. Bez Facebook kredita potvrda je `PopupTradeBox` (`popup_confirm_buy.swf`); `popup_instant_build.swf` je korak za Facebook kredite. Posle plaćanja ostaje završni klik; događaj `instantBuild`.
- Zamena zlata: `PopupConfirm.convertToGold` zaokružuje naviše na cele poluge po `cashToCoins`; višak ostaje igraču, vrednost firme se ne menja, a započeta kupovina se nastavlja (`EVENT_EXCHANGE`). Bez dovoljno zlata: `startNoEnoughGold`, a za više ugovora odjednom i premeštanje `startNoAction`.
- `AssetManager_ItemNoRoadIcon` ima 101 kadar, ali samo 13 različitih crteža; `AssetManager_WonderCursor` i `AssetManager_InstantBuildCursor` su ista slika.

## Utvrđeno u Paketu 2

- Info-okvir predmeta pod kirijom otvara se samo u `MODE_RENTING` i `MODE_WAITING_FOR_CONTRACT` (`StateOnRent.isInfoBoxAllowed`, provera u `doDoMouseOver` i `doDoLogicUpdate`). Napuštena kuća, kuća sa spremnom kirijom i kuća tokom potpisivanja ili otkazivanja nemaju okvir, bez obzira na vezu sa HQ-om.
- Izbor okvira (`StateOnRent.doInfoBoxGetBox`): suspendovan predmet → `InfoBoxAbandoned` (`TID_DISCONNECTED_HOUSE` crveno, zatim `TID_DISCONNECTED_SOLUTION`); kuća koja čeka ugovor → `InfoBoxWonder` (naziv i opis `<TID>_DESCRIPTION`); inače okvir tipa. Uprkos imenu, `InfoBoxAbandoned` se ne odnosi na `MODE_ABANDONED`. Završeno čudo koristi `InfoBoxWonder` sa opisom svog efekta (`StateOnBuilt.doDoMouseOver`), a dekoracije `InfoBoxDecoration` (nije rekonstruisan).
- Trake ugovora (`hud.swf` `Bar_contract`, `Bar_contract_broken`): pune se tokom 3000 ms, stoje na `BarPosition` predmeta (od donjeg levog ugla osnove), smanjuju se na širinu osnove i skrivene su dok je kuća nepovezana.
- Ikonice usluga (`Profile.servicesLogicUpdate`): vidljive dok usluga traje, trepere na 400 ms u poslednjih 5000 ms, a usluga istekla dok je igra bila zatvorena treperi 2000 ms po učitavanju. Oblačić sa vremenom ne prikazuje se dok ikonica treperi. Istek vraća alat na izbor (`Tool.serviceEnd`).
- Kursor HQ-a prikazuje se samo uz alat za izbor, i u poseti (`RoleVisitor` koristi isti `StateOnHeadQuarter`). Izvezena su sva četiri kursora, a do uvođenja izgleda HQ-a koristi se prvi.
- Aktivna kategorija prodavnice: kadar `DownState` i senka natpisa `#2B428A`; prelaz mišem ne menja aktivnu kategoriju (`TabButton`).
- `tools/build_assets.py` (`render_symbol`): simbol se ponovo crta samo kada se promeni SWF, opcije izvoza, razmera ili alat u `tools/swfkit`; pečat je `render.json` u radnom folderu simbola.

## Utvrđeno u Paketu 3

- Šansa za poklon (**pretpostavka**): `collectiblesChances.xml` i `collectRewardInCommerceChances` iz `settings.xml` klijent ne čita, a lokalni server ih ne koristi. Vrednost `finalResult` uzima se kao procenat po naplati kirije, prema trajanju ugovora (npr. 1 h → 3,75 %, 24 h → 20,83 %), a vrednost `collectRewardInCommerceChances` (1) kao procenat po naplati prodavnice.
- Lokalni server nije davao poklone prodavnicama. Tekst `TID_COLLECTIBLES_HELP1` i atribut `commerce` poklona 037–056 navode i prihod prodavnica, pa ih prodavnice ovde daju.
- Izbor poklona (`pickCollectibleSkuForHouse` lokalnog servera): kandidati po tipu ugovora kuće (`contracsGroupList`) ili po prodavnici (`commerce`), zatim najmanji broj komada zajedno sa poklonima koji čekaju u gradu, zatim stabilan heš.
- Poklon koji čeka je stanje predmeta (`MODE_COLLECTIBLE` = 14, sku poklona u `gift`). `KEEP` i `SELL` završavaju to stanje u istoj izmeni, pa se jedan poklon ne može uzeti dvaput. Stanja 14 i 15 bez poznatog poklona pri učitavanju prelaze u čekanje ugovora, odnosno u novi period prodavnice.
- Klik na poklon ga odmah čuva; razotkrivanje i let do dugmeta skladišta su samo prikaz. Prozor `popup_new_gift_found` otvara se samo kada igrač već ima 99 komada, i tada je moguća samo prodaja.
- `GET_REWARD` za `hq` i `plane`: lokalni server postavlja poslednje preuzeti izgled bez poređenja nivoa. Zavisnosti `requirements` (1→3→5 za HQ, 2→4→6 za avione) drže kasnije kolekcije zaključanim, pa je poslednje preuzeto uvek i najviše.
- Zamene (`tradein`) troše po jedan komad svakog poklona i mogu da se ponove; ostale nagrade su jednokratne i ne troše poklone.
- Zastava HQ-a (`Dc.swf`, `flagDefinitions.xml`) se u originalu ne pojavljuje: ukrasi predmeta nastaju iz definicije (`ItemObject.decorationsSetItemDefinition`), a `HeadQuarter` u `itemDefinitions.xml` ima samo ukras `skin`. Zato nije dodata.
- Izgled HQ-a menja `ItemObject.launchHQSkinAnimation`: mapa prelazi na HQ, efekat `Event_Contract_anim_ok_superupgrade`, zatim prozor čestitke.
- `houses_037_001` (Cake house) postoji samo kao `_Cindy` i `_Ronald`; izdanje bira savetnik igrača, vidi Paket 6.
- `plane_show.swf` „plane“: 276 kadrova od oko 2000 × 1300 px sastoji se od malog broja slika koje se pomeraju i pet tragova dima koje otkrivaju pokretne maske. Atlas `air_show` zato sadrži samo delove, a `air_show.json` raspored po kadru. Tragovi dima su u razmeri 1, ostalo u razmeri 2.
- Poklon `new_gift_001`–`060` je isti klip sa drugom slikom poklona: efekat je izvezen jednom, bez poklona, a položaj poklona po kadru je `gift_reveal` u `manifest.json`.
- Izostavljena Facebook dugmad: `askButton`, `share` i „Gift“ u prozorima kolekcija, `AcceptButton`/`FCButton` u prozoru kupovine. Tekstovi pomoći `TID_COLLECTIBLES_HELP1`–`4` su originalni i zato pominju prijatelje.

## Utvrđeno u Paketu 4

- Dnevni bonus (**pretpostavka** za niz): klijent samo prikazuje `dailyRewardsCount` i `dailyRewardsNextRewardId`, a lokalni server samo upisuje ono što dobije, pa pravilo niza i izbor nagrade nisu sačuvani. Ovde se nagrada dobija jednom po lokalnom kalendarskom danu. Propušten dan vraća niz na dan 1, a posle petog dana ciklus se ponavlja (`PopupDailyReward.LAST_DAY` = 5). Nagrada se bira iz grupe tog dana prema `chances`.
- Izabrana nagrada se čuva u snimku, pa ponovno učitavanje istog dana ne menja izbor. Preuzimanje briše ponudu u istoj izmeni i zato se isplaćuje jednom. Animacija kutije je samo prikaz.
- Sat pomeren unazad ne daje nagradu i ne prekida niz: poslednja nagrada se tada računa kao preuzeta tog dana, pa sledeća stiže narednog kalendarskog dana. Isto važi za isplatu pri poseti, uz period od 24 h. Tako ispravka pogrešno podešenog sata ne zaključava bonus do pogrešnog datuma.
- Grupa 6 (`date` od 17. do 24. maja 2011) učitava se, ali se ne dodeljuje. Original je za nagrade sa datumom otvarao `PopupDailyRewardSpecial` i množio novac nivoom igrača (`DailyBonusManager.keepDailyBonus`). Nagrada tipa `item` ide u skladište.
- Klip kutije `Daily_Reward_*` miruje na poslednjem kadru, a klik ga pušta od prvog. Dugme „Play“ se uključuje tek kada se kutija otvori. Iznosi se, kao u originalu, prikazuju bez separatora hiljada.
- Isplata pri poseti (`DollarsGame.visitGetRewardCoins`): savetnik plaća `dailyBonus` (5.000), a čuda povezana sa HQ-om u igračevom gradu dodaju `incomeValue`. Svaki NPC plaća jednom u `dailyBonusMinTime` (24 h), i to pri zatvaranju prozora.
- Šeik nikada ne plaća: nije savetnik, a čuda sa efektom `npcIncome` postoje samo za mete `Ronald`, `Cindy` i `Advisor`.

## Utvrđeno u Paketu 5

- Početni grad (`saveDefaults/starter.js`, `starterDecorations.js` lokalnog servera): 380.000 dolara, vrednost firme 720.000, 61 dekoracija, bez HQ-a i sa četiri suparničke zgrade. Dobija ga svaki novi lokalni profil. Prvi profil zadržava `city.json`, a bez te datoteke i on počinje početnim gradom.
- Suparničke zgrade (`StateOnIA`) su uvek na prodaju, jer je `areRivalCompanySalesTemporal` false. Cena je `int(sellPricePercentage % × (vrednost predmeta + cena placeva pod njim))`. Posle potvrde traka traje 3000 ms (`SELL_BAR_TIME`), a novac se skida tek završnim klikom (`NotificationSellingEnd.onAccept`). Kupovina ne daje iskustvo. Znak za završni klik je klip `Event_Contract_Broken_anim_ok` u petlji; poslednjih 10 od 31 kadra je prazno.
- Koraci tutorijala su izbor savetnika, `TID_TUTORIAL_1`–`9` i završni prozor. Korak je u snimku (verzija 6), a da li je zadatak urađen zaključuje se iz grada, pa se tutorijal nastavlja posle svakog učitavanja. `IntroSplash` ne postoji ni u staroj instalaciji.
- Izgradnja u petom koraku traje kao i inače (10 minuta); original je vreme puštao samo u tom koraku. U osmom koraku kirija je odmah spremna.
- Prozor tutorijala stoji 12 px desnije nego u originalu, da levi rub ne bi bio odsečen.
- Misije miruju do kraja tutorijala (`PollManager.registerEvent`): radnje iz tutorijala se ne broje i ne plaćaju. Na kraju se otvaraju misije 1, 2, 5 i 10 (i 64). Original je neke od njih na kraju zatvarao bez nagrade samo ako brojači već postoje, što posle tutorijala nije slučaj.
- Muzika (`DollarsGame.getCurrentMusic`): `tutorial2.mp3` tokom tutorijala, `tycoon.mp3` u NPC gradu, `main.mp3` inače.
- Savetnik (`bossGenre`) je u snimku igrača i određuje traku komšija, sliku savetnika i vlasnika grada `npc_advisor`. HQ u poseti ima izgled vlasnika: Ronald `_02`, Cindy `_03`, Šeik `_04` (`ronaldLayout.js`, `sheikLayout.js`).
- Raspored NPC gradova u serveru ostavlja 52, odnosno 129 kuća da čekaju ugovor. U poseti se sve računaju kao iznajmljene (**odluka**), jer posetilac inače ne bi imao šta da nadogradi.
- Pet nadogradnji važi po gradu i lokalnom kalendarskom danu, a svaka kuća jednom dnevno. Sat pomeren unazad ne vraća nadogradnje, a grad se ponovo otvara u sledeću ponoć.

## Utvrđeno u Paketu 6

- `ItemDefinition.getSkuToLoad` predmetu sa `useAdvisor="1"` dodaje `_` i ime savetnika (`Profile.bossName`: `bossGenre` 0 je Ronald, sve ostalo Cindy). Jedini takav predmet je `houses_037_001`. U `manifest.json` izdanje sa Ronaldom nosi ime predmeta, a drugo je `houses_037_001_Cindy`.
- Grad se menja bez ponovnog učitavanja stranice. `CityNavigator` vodi adresu (`pushState`, `popstate`) i otvara po jedan grad; `PhaserStage` za svaki grad pravi novu scenu i zamenjuje ceo element `#ui` netaknutom kopijom, pa slušaoci i prozori prethodnog grada ne mogu da ostanu.
- `CityScene.close` vraća sve što živi van scene: zvuk, `RESIZE`, tajmere okvira, kišu novčanica i datoteku grada. Slike, pravila i zvukovi ostaju u kešu, a atlasi predmeta koji sledećem gradu ne trebaju se brišu. Novi globalni slušalac ili tajmer mora da se ugasi u toj metodi.
- Adresa i ključevi snimka (`cityAddress.ts`) čitaju se jednom, pri otvaranju grada. Zato poslednji snimak starog grada ostaje pod svojim profilom i kada je aktivni profil već promenjen.
- Kada datoteka NPC grada nedostaje, igra se vraća kući sa porukom. Poseta pre kraja tutorijala vodi kući i kada je otvorena direktnim linkom.

## Utvrđeno u Paketu 10

- **Ograde** (`fence.swf`, `Background.fencesBuild`): 32 crteža. Broj u imenu je parcela, a dva broja spoj dve parcele. Ograda stoji dok parcela (kod spoja obe) nije kupljena i crta se među objektima. U gornja tri reda je na gornjoj, u donja dva na donjoj ivici parcele.
- **Otključavanje zlatom** (`unlockSegmentsCash`, `unlockSegmentsVisibility`): cena je zbir `baseCash` za svaki nivo od igračevog do nivoa predmeta, uključujući oba, najviše `unlockMaxPrice`. Nudi se samo za najbliže nivoe: 1 do nivoa 6, 3 do 15, 4 do 30, zatim 10.
- **Novine** izlaze na pola puta od nivoa 6 do 7, **magazin** kada firma vredi milion, svaki jednom. Grad koji je pri otvaranju već prešao granicu ne dobija novine. Prozor se pojavljuje 15 kadrova pre kraja leta, a zatvaranje ide unazad od kadra 20.
- **Obaveštenja pri ulasku:** novi predmeti (`newItemsRev`) javljaju se pri svakom ulasku dok se prodavnica ne otvori. Istekli Rent Collector i Contract Renewal nude obnovu po nižoj ceni (`offerPriceCash`, npr. 28 umesto 30), a popust prestaje čim se ponuda zatvori.
- **Country Club** (`club_001`): jedan po gradu, naplaćuje članarinu kao kuća, a prihod zavisi od stanara u okolini. Tri člana koštaju po 2 zlata; dok ih nema, stoji pokriven i ne može da se otvori. U originalu je bio deo A/B grupe, pa se ovde uključuje u Trainer-u.
- **Kutije i pokloni** (`giftDefinitions`, `giftSequenceDefinition`): nagrade idu utvrđenim redom, a mesto u nizu je u snimku. U igri ih je slao server; ovde ih u skladište dodaje Trainer. `fgift_001` je jedno besplatno premeštanje.
- **Rođendanske nagrade** su grupa 6 iz `dailyRewardsDefinitions`: osam nagrada, po jedna dnevno. Njihov prozor ne postoji u fajlovima igre, pa se tekstovi prikazuju u običnom prozoru dnevnog bonusa.
- **Sneg:** 2000 pahulja, dva sata pada pa dva ne pada, po lokalnom satu. **Zvezdice** nad kućama nadograđenim u poseti: 30 s se pojavljuju, 10 s pauza.
- `popup_standard.swf` se rasteže po `DefineScalingGrid`. Pravougaonik u SWF-u je zapisan redom xmin, xmax, ymin, ymax.
- Snimak je verzije 7 (`unlocked`, `press`, `boxPositions`, `newItemsSeen`, `crew` kod kluba); stariji snimci i backup fajlovi se prevode pri učitavanju.
