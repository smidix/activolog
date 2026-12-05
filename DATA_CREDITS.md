# Data credits

## Livsmedelsverket (Swedish Food Agency)

`public/data/slv-foods.json` contains food names and food numbers from Livsmedelsverkets livsmedelsdatabas, fetched from the agency's open API (https://dataportal.livsmedelsverket.se) with `npm run slv:sync`.

- Source: Livsmedelsverket, https://www.livsmedelsverket.se
- License: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/
- Changes: only the food number and name fields were kept; nothing else was altered.

Nutrient values shown in the app are fetched live from the same API and cached in the browser.

## Open Food Facts

Barcode product data is © Open Food Facts contributors, licensed under the Open Database License (ODbL), https://world.openfoodfacts.org.
