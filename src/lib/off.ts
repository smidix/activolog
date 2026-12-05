// Open Food Facts lookup for packaged foods (barcode). Uses *_100g values only.
import type { Food } from './nutrition';

export async function offByBarcode(code: string): Promise<Food> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 6) throw new Error('Ogiltig streckkod');
  let r: Response;
  try {
    r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}?fields=product_name,brands,nutriments,quantity`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Open Food Facts går inte att nå just nu. Försök igen eller lägg in maten som egen.');
  }
  if (r.status === 404) throw new Error('Produkten finns inte i Open Food Facts. Lägg in den som egen.');
  if (!r.ok) throw new Error(`Open Food Facts svarade med fel (${r.status}). Försök igen senare.`);
  const j = await r.json();
  if (j.status === 0 || !j.product) throw new Error('Produkten finns inte i Open Food Facts. Lägg in den som egen.');
  const p = j.product, n = p.nutriments || {};
  const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
  let kcal = num(n['energy-kcal_100g']);
  if (!kcal && n['energy-kj_100g']) kcal = num(n['energy-kj_100g']) / 4.184;
  const liquid = /\b(ml|cl|l)\b/i.test(String(p.quantity || ''));
  return {
    key: `off:${clean}`,
    name: p.product_name || `Produkt ${clean}`,
    brand: p.brands ? String(p.brands).split(',')[0].trim() : undefined,
    source: 'off',
    unit: liquid ? 'ml' : 'g',
    per100: { kcal, protein: num(n.proteins_100g), carbs: num(n.carbohydrates_100g), fat: num(n.fat_100g), sugar: num(n.sugars_100g) },
  };
}
