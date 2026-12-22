# Roadmap

Statusi su u `RECONSTRUCTION_COMPLETION_CRITERIA.md` i `report.md`, pravila originala u `engine_facts.md`.

0. **Ljudska provera:** slušanje zvuka i dugmadi muzike i efekata, restart Windows-a sa desktop verzijom, instalacija 0.7.0 (instaler je napravljen, ali nije pokretan). Buldožer na 1280 px i 2560×1440 provereni su u fazi 7.
1. **Ručna validacija faze 4** po `docs/manual_checklist.md` (čeka potvrdu korisnika za pokretanje servera): okvir čuda,
   prozor „Not Enough Cash“, avion posle izmene memorije, rezervna kopija snimka.
2. ~~**Poseta NPC gradu**~~ urađeno u fazi 8 (ostaje: HUD vlasnika grada u ulozi posetioca). Raniji opis: učitavanje `npc_boss.json` / `npc_advisor.json` preko `OfflineNpcCitySource` u ulozi
   posetioca (bez gradnje, klik na kuću = nadogradnja preko `VisitSession`), avion sa imenom posećenog grada,
   događaji `visitRonald`/`visitFriend` + `visitCity`, povratak u svoj grad. Broj nadogradnji po poseti nije poznat iz
   klijenta; koristiti 5 iz `social.xml` uz oznaku da je to pretpostavka.
3. ~~**Zamena zlata za novac** kada nema dovoljno novca~~ urađeno u Paketu 1.
4. ~~**Kolekcije** i avioni `plane_02/03/04` (`plane_show.swf` za `plane_04`)~~ urađeno u Paketu 3.
5. ~~**Održavanje:** podela `CityScene.ts` (avion, proširenja, saobraćaj u zasebne klase)~~ urađeno u Paketu 6.
6. Blokirano serverom (ne izmišlja se): prijatelji, partneri, investicije, `collectUpgraded`, Facebook krediti.
7. **Posle faze 7:** ~~info-okviri `InfoBoxWonder` i `InfoBoxAbandoned`; kursor HQ-a; isticanje aktivne kategorije
   prodavnice; sloj sjaja iznad trake vremena~~ urađeno u Paketu 2 (`InfoBoxDecoration` u Paketu 3); vrednost firme
   u HUD-u da prati promene novca i zlata kao `Profile.set DCCoins` (dira ekonomiju, zato posebno i uz testove).
8. **Posle faze 8:** ~~alat Move~~, ~~oznaka „Special Offer“~~, ~~vrednost firme u HUD-u~~ i ~~HUD vlasnika u poseti~~ urađeni u fazi 9; prozor dobrodošlice za usluge original ne prikazuje (ne dodaje se). ~~HUD-prikaz preostalog vremena usluga (`HudOwner.setTipService`)~~ urađen u Paketu 2.
9. **Posle faze 9:** ~~provera povezanosti kuće sa HQ (`isHQConnected`)~~ urađeno u Paketu 1; ~~`VaultBar` sa dugmetom Collectibles~~ urađeno u Paketu 3; ~~traka otkazivanja na kući (`CONTRACT_CANCEL_BAR_ID` 6)~~ urađena u Paketu 2; ~~prelaz između gradova bez ponovnog učitavanja stranice~~ urađeno u Paketu 6.
10. ~~**Dnevni bonus** (`Dailybonus.swf`) i isplata pri poseti NPC gradu (`npcIncome`)~~ urađeno u Paketu 4.
11. ~~**Početni grad i tutorijal**, NPC gradovi iz rasporeda lokalnog servera, dnevni limit nadogradnji~~ urađeno u Paketu 5; ~~`houses_037_001` u izdanju `_Cindy`~~ urađeno u Paketu 6.
12. ~~**Lokalni profili, Trainer i backup**~~ urađeno u Paketu 8; ~~**dodatni zvukovi i animacije**~~ u Paketu 9; ~~**ograde, otključavanje zlatom, novine i magazin, obaveštenja, Country Club, kutije i pokloni, rođendanske nagrade, sneg, zvezdice** i desktop verzija 1.0.0~~ u Paketu 10.

Posle verzije 1.0.0 ostaju samo tačka 0 (ljudska provera) i tačka 6 (blokirano serverom).
