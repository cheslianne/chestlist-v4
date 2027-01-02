import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { maskPesos } from '@chestlist/domain/money';
import {
  buildCategories,
  clayIcon,
  ICON_CHOICES,
  medallionFor,
  readLimits,
  resolveCategory,
  slugKey,
  totalsByCategory,
} from '../src/lib/finance/categories.js';
import { CATEGORY_SEEDS } from '../src/lib/finance/category-seeds.js';
import {
  buildAccounts,
  buildDebts,
  buildExpenses,
  buildGoals,
  savedInLastWeek,
} from '../src/lib/finance/ledger.js';
import { expenseSavedMessage } from '../src/lib/finance/saved-message.js';
import { centavosToInput, typedCentavos } from '../src/lib/money.js';

const TODAY = '2027-01-06';
const at = (date) => `${date}T12:00:00+08:00`;
const categories = buildCategories();

const account = (id, name, opening) => ({
  id,
  name,
  type: 'ewallet',
  opening_balance_centavos: opening,
  created_at: at('2027-01-01'),
});
const row = (id, type, amount, more) => ({
  id,
  type,
  amount_centavos: amount,
  account_id: 'a',
  occurred_at: at('2027-01-05'),
  created_at: at('2027-01-05'),
  ...more,
});

describe('categories', () => {
  const sql = (name) =>
    readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8');

  it('match the ones in the database', () => {
    const main = sql('20261209000100_schema_drift_categories_and_themes.sql');
    const subs = sql('20261215000100_system_subcategories.sql') + sql('20261222000200_meals.sql');
    for (const seed of CATEGORY_SEEDS) {
      expect(main).toContain(`(null, '${seed.key}', '${seed.label}'`);
      for (const sub of seed.subcategories) {
        const row = subs.split('\n').find((line) => line.includes(sub.id));
        expect(row, sub.key).toContain(`'${sub.key}', '${sub.label}'`);
      }
    }
  });

  it('take the ids this database gave them and keep a saved name', () => {
    const [food] = buildCategories([
      { id: 'db-food', user_id: null, key: 'food', label: 'Food', icon: 'Utensils' },
    ]);
    expect(food).toMatchObject({ id: 'db-food', icon: '🍽️' });
    expect(food.subcategories.every((sub) => sub.categoryId === 'db-food')).toBe(true);
  });

  it('give Groceries its own cart, and every choice a clay icon', () => {
    const food = resolveCategory(categories, 'food');
    expect(medallionFor(food, 'Groceries').icon).toBe('cart');
    expect(medallionFor(food, 'Lunch').icon).toBe('bowl');
    for (const emoji of ICON_CHOICES) expect(clayIcon(emoji).icon).toMatch(/^[a-z]+$/);
  });

  it('read old names, and fall back to Others', () => {
    expect(resolveCategory(categories, 'School').key).toBe('education');
    expect(resolveCategory(categories, 'Nope').key).toBe('others');
    expect(readLimits({ School: 5000, food: 0 }, categories)).toEqual({ education: 5000 });
  });

  it('never reuse a key', () => {
    expect(slugKey('Coffee shops!', ['coffee_shops'])).toBe('coffee_shops_2');
    expect(slugKey('☕', [])).toBe('category');
  });
});

describe('the ledger', () => {
  const accounts = [account('a', 'GCash', 100_000), account('b', 'Bank', 50_000)];

  it('adds every balance up in whole centavos', () => {
    const rows = [
      row('1', 'expense', 10),
      row('2', 'expense', 20),
      row('3', 'income', 12_345),
      row('4', 'transfer', 30_000, { to_account_id: 'b', description: 'Transfer to Bank' }),
      row('5', 'adjustment', 500, { direction: 'in' }),
      row('6', 'adjustment', 700, { direction: 'out' }),
    ];
    const [gcash, bank] = buildAccounts(accounts, rows, TODAY);
    expect(gcash.balanceCentavos).toBe(100_000 - 30 + 12_345 - 30_000 - 200);
    expect(bank.balanceCentavos).toBe(80_000);
    expect(bank.entries[0]).toMatchObject({ type: 'transfer_in', amountCentavos: 30_000 });
  });

  it('asks to check a balance after a week', () => {
    const [fresh] = buildAccounts([{ ...accounts[0], last_confirmed_date: TODAY }], [], TODAY);
    const [old] = buildAccounts(accounts, [], '2027-01-09');
    expect([fresh.isStale, old.isStale]).toEqual([false, true]);
  });

  it('dates an expense by the day in Manila', () => {
    const late = row('1', 'expense', 100, {
      occurred_at: '2027-01-04T17:30:00Z',
      category: 'food',
    });
    expect(buildExpenses([late], categories, accounts)[0]).toMatchObject({
      date: '2027-01-05',
      category: 'Food',
      account: 'GCash',
    });
  });

  it('totals categories without losing a centavo', () => {
    const rows = [33, 33, 34].map((n, i) => row(String(i), 'expense', n, { category: 'food' }));
    const [food] = totalsByCategory(buildExpenses(rows, categories, accounts), categories);
    expect(food.amountCentavos).toBe(100);
  });

  it('takes withdrawals off a goal', () => {
    const goal = {
      id: 'g',
      title: 'Laptop',
      target_centavos: 100_000,
      start_date: '2027-01-01',
      deadline: '2027-06-01',
    };
    const move = (id, amount, kind, date) => ({
      id,
      goal_id: 'g',
      amount_centavos: amount,
      kind,
      date,
    });
    const goals = buildGoals(
      [goal],
      [move('1', 50_000, 'deposit', '2026-12-01'), move('2', 20_001, 'withdrawal', TODAY)],
      TODAY
    );
    expect(goals[0].savedCentavos).toBe(29_999);
    expect(savedInLastWeek(goals, TODAY)).toBe(-20_001);
  });

  it('knows what is left of a debt and when it is due', () => {
    const [debt] = buildDebts(
      [{ id: 'd', title: 'Phone', total_centavos: 90_000, due_date: '2027-01-09' }],
      [{ id: 'p', debt_id: 'd', amount_centavos: 30_000, date: TODAY }],
      TODAY
    );
    expect(debt).toMatchObject({ remainingCentavos: 60_000, daysLeft: 3 });
  });
});

it('reads typed amounts as centavos and writes them back', () => {
  for (const [typed, centavos] of [
    ['0.1', 10],
    ['1,250.50', 125_050],
    ['19.99', 1999],
    ['500.', 0],
    ['-5', 0],
  ]) {
    expect(typedCentavos(typed), typed).toBe(centavos);
  }
  for (const n of [1, 10, 1999, 125_050]) expect(typedCentavos(centavosToInput(n))).toBe(n);
});

describe('the message after saving an expense', () => {
  const expense = {
    title: 'Jeep',
    amountCentavos: 1300,
    category: 'Transport',
    account: 'GCash',
    date: TODAY,
  };

  it('names what was saved, and hides the amount in Discrete Mode', () => {
    expect(expenseSavedMessage(expense, { discrete: false, today: TODAY })).toBe(
      'Added Jeep, ₱13, Transport, GCash'
    );
    expect(expenseSavedMessage(expense, { discrete: true, today: TODAY })).not.toContain('13');
    expect(maskPesos('Logged ₱1,250.50 as Groceries.')).not.toMatch(/\d/);
  });

  it('says where an older expense went', () => {
    const old = { ...expense, date: '2026-12-20' };
    expect(expenseSavedMessage(old, { discrete: false, today: TODAY })).toMatch('Past weeks');
  });
});
