export const GENERIC_ERROR = 'Something went wrong. Please try again.';
export const OFFLINE = 'Chestlist could not reach the server. Check your connection and try again.';

/** An error whose message is written for the person reading it. */
export class UserSafeError extends Error {}

export const errorMessage = (error) =>
  error instanceof UserSafeError ? error.message : GENERIC_ERROR;
