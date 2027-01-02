/** The expense being changed. The saved message can open it from any page, so it lives outside them. */
export const editor = $state({ expense: null });

export const openExpense = (expense) => (editor.expense = expense);
