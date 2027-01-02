import { saveMoney } from './client.js';
import { deleteRow, updateRow } from './tables.js';

export const createGoal = (goal) => saveMoney('/goals', { body: goal });

const move = (kind) => (goalId, movement) => {
  const externalRef = crypto.randomUUID();
  return saveMoney(`/goals/${goalId}/${kind}`, {
    key: externalRef,
    body: { ...movement, externalRef },
  });
};

/** Goal, history and account change together or not at all. A lost answer is safe to ask for again. */
export const depositToGoal = move('deposits');
export const withdrawFromGoal = move('withdrawals');

export const updateGoal = (userId, id, { title, targetCentavos, deadline, skin, backingAccount }) =>
  updateRow('savings_goals', userId, id, {
    ...(title !== undefined && { title }),
    ...(targetCentavos !== undefined && { target_centavos: targetCentavos }),
    ...(deadline !== undefined && { deadline }),
    ...(skin !== undefined && { container_skin: skin }),
    ...(backingAccount !== undefined && { backing_account: backingAccount }),
  });

export const deleteGoal = (userId, id) => deleteRow('savings_goals', userId, id);
