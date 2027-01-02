import { CATEGORY_SWATCHES } from '../finance/category-seeds.js';
import { slugKey } from '../finance/categories.js';
import { UserSafeError } from '../errors.js';
import { supabase } from '../supabase.js';
import { deleteRow, insertRow, run, updateRow, updateRows } from './tables.js';

const cleanName = (label, max) => {
  const name = label.trim().replace(/\s+/g, ' ').slice(0, max).trim();
  if (!name) throw new UserSafeError('Enter a name.');
  return name;
};

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function createCategory(userId, categories, { label, icon, color }) {
  const name = cleanName(label, 32);
  if (categories.some((c) => !c.isArchived && sameName(c.label, name))) {
    throw new UserSafeError('You already have a category with that name.');
  }
  return insertRow('categories', {
    id: crypto.randomUUID(),
    user_id: userId,
    key: slugKey(
      name,
      categories.map((c) => c.key)
    ),
    label: name,
    icon,
    color: color || CATEGORY_SWATCHES[0],
    sort_order: categories.filter((c) => c.userId).length,
    is_archived: false,
  });
}

export const updateCategory = (userId, id, { label, icon, color }) =>
  updateRow('categories', userId, id, { label: cleanName(label, 32), icon, color });

export function createSubcategory(userId, category, label) {
  const name = cleanName(label, 24);
  const existing = category.subcategories.find((s) => sameName(s.label, name));
  if (existing && !existing.isArchived) {
    throw new UserSafeError(`${category.label} already has ${existing.label}.`);
  }
  return insertRow('subcategories', {
    id: crypto.randomUUID(),
    category_id: category.id,
    user_id: userId,
    key: slugKey(
      name,
      category.subcategories.map((s) => s.key)
    ),
    label: name,
    sort_order: category.subcategories.length,
    is_archived: false,
  });
}

/** Expenses move first, so nothing is left pointing at a category that is gone. */
export async function deleteCategory(userId, category, expenseIds, moveTo) {
  if (expenseIds.length > 0) {
    await updateRows('transactions', userId, expenseIds, {
      category: moveTo.key,
      category_id: moveTo.id,
      subcategory_id: null,
    });
  }
  await run(
    supabase
      .from('learned_category_rules')
      .delete()
      .eq('category_id', category.id)
      .eq('user_id', userId)
  );
  await run(
    supabase.from('subcategories').delete().eq('category_id', category.id).eq('user_id', userId)
  );
  await deleteRow('categories', userId, category.id);
}

export async function deleteSubcategory(userId, sub, expenseIds) {
  if (expenseIds.length > 0) {
    await updateRows('transactions', userId, expenseIds, { subcategory_id: null });
  }
  await deleteRow('subcategories', userId, sub.id);
}

/** Remembers a category the person picked, so the same words get it next time. */
export const saveRule = (userId, keyword, categoryId, subcategoryId) =>
  run(
    supabase.from('learned_category_rules').upsert(
      {
        user_id: userId,
        keyword,
        category_id: categoryId,
        subcategory_id: subcategoryId ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,keyword' }
    )
  );

export const deleteRule = (userId, id) => deleteRow('learned_category_rules', userId, id);
