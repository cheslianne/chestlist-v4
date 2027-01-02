/** Which settings page is open: null, 'menu', 'reminders', 'password', 'pin', 'taste' or 'spotify'. */
export const settings = $state({ page: null });

export const openSettings = (page = 'menu') => {
  settings.page = page;
};
