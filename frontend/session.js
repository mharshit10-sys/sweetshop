function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function migrateLegacySession() {
  const savedAccounts = readJsonStorage("smartbasketUsers", []);
  const activeAccountId = localStorage.getItem("smartbasketActiveUserId");
  const legacyUser = readJsonStorage("smartbasketUser", null);

  if (savedAccounts.length === 0 && legacyUser) {
    localStorage.setItem("smartbasketUsers", JSON.stringify([legacyUser]));
    localStorage.setItem("smartbasketActiveUserId", legacyUser.id);
  } else if (!activeAccountId && savedAccounts.length > 0) {
    localStorage.setItem("smartbasketActiveUserId", savedAccounts[0].id);
  }

  localStorage.removeItem("smartbasketUser");
}

function getSavedAccounts() {
  migrateLegacySession();
  return readJsonStorage("smartbasketUsers", []);
}

function saveAccounts(accounts) {
  localStorage.setItem("smartbasketUsers", JSON.stringify(accounts));
}

function getActiveAccount() {
  const accounts = getSavedAccounts();
  const activeAccountId = localStorage.getItem("smartbasketActiveUserId");
  return accounts.find(account => account.id === activeAccountId) || accounts[0] || null;
}

function setActiveAccount(userId) {
  const accounts = getSavedAccounts();
  const account = accounts.find(entry => entry.id === userId);
  if (!account) {
    return null;
  }

  localStorage.setItem("smartbasketActiveUserId", account.id);
  return account;
}

function saveAccountSession(user) {
  const accounts = getSavedAccounts();
  const nextAccounts = accounts.filter(account => account.id !== user.id && account.email !== user.email);
  nextAccounts.push(user);
  saveAccounts(nextAccounts);
  localStorage.setItem("smartbasketActiveUserId", user.id);
  return user;
}

function removeActiveAccount() {
  const active = getActiveAccount();
  if (!active) {
    return null;
  }

  const remaining = getSavedAccounts().filter(account => account.id !== active.id);
  saveAccounts(remaining);

  if (remaining.length > 0) {
    localStorage.setItem("smartbasketActiveUserId", remaining[0].id);
    return remaining[0];
  }

  localStorage.removeItem("smartbasketActiveUserId");
  return null;
}
