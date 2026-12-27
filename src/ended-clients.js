// Accounts of ended Gershon clients (Olivier). They are blocked from signing in,
// get no client e-mail, and are not listed on the admin page or in admin reports.
// Accounts and history stay in D1: remove the id here to restore a returning client.
export const ENDED_CLIENT_USER_IDS = new Set([
  2, // Enzymicals
  9, // PhiTech
  8  // Flying Secoya
]);

export const isEndedClient = userId => ENDED_CLIENT_USER_IDS.has(Number(userId));
