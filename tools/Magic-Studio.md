# Magic Studio 98 — Blender 5.3

## Přenos z projektu
V kořenové složce ThreeJS_MagicStudio spusť `python tools/send_to_blender.py`.
Vyžaduje místní Node.js, nainstalovaný balíček three, Python 3 a Blender 5.3 s aktivním doplňkem Blender MCP. Jinou cestu k Blenderu lze nastavit pomocí BLENDER_EXE.

Skript načte specifikace z disku, zkontroluje oba rigy a pro postavu Ch36 vytvoří novou časově označenou složku v Blender/. Server MCP spouští pouze pro dobu přenosu na 127.0.0.1. Otevřený Blender nepoužívá. Přenos je jednosměrný, pracuje s výchozími hodnotami a nezahrnuje dočasné posuvníky z prohlížeče.

## Animace
V souboru Magic-Studio.blend přehrává mezerník pět kouzel při 30 fps. Značky Release jsou na snímcích 16, 67, 126, 189 a 249. Efekty a kniha jsou v oddělených kolekcích a sledují tuto sekvenci. F12 zobrazí výsledné nasvícení a záři.

Pro jednotlivé animace vypni obě stopy NLA a kolekce VFX a PROPS. Vyber Ch36 | Rig a v Action Editoru vyber akci Magic_*. Levá a pravá varianta u TomeCast označuje ruku držící knihu. Chůze s holí a sesílání z knihy mají obě strany, celkem jde o 11 akcí ve dvou režimech. Pád je jednorázový.

Magic-Studio.glb obsahuje postavu a 22 klipů bez efektů a rekvizit. Pohyb vpřed je na Hips. Jde o kostru Ch36, ne o UE Manny. Soubory Unreal a Bridge tento postup nemění.

## NOVÉ • Solar Aegis
Devátá animace je na snímcích 213–296. Na 249 se otevře štít, na 262 přijde záblesk zásahu, na 264 vrcholí ústup ruky. Poslední klíč 297 opakuje výchozí postoj. V Action Editoru je Magic_09_SolarAegis na 0–84. K prohlédnutí samostatného kouzla včetně efektů nastav rozsah přehrávání 213–296.

## Úpravy
- src/casting.js — pózy, fáze a okamžiky seslání
- src/animations.js — IK, masky, kontakty se zemí a vyhlazení
- src/arcaneFX.js — časované efekty pro náhled i Blender
- node tools/bake.mjs --check --audit — kontrola pohybu bez spuštění Blenderu

