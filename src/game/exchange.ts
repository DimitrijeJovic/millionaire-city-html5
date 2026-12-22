// PopupConfirm.startExchangeGold: gold (DCCash) pays for the dollars (DCCoins) missing from a price.
export interface Wallet {
  coins: number;
  cash: number;
}

// PopupConfirm.convertToGold: whole gold bars that cover the missing dollars; null without a valid rate.
export function goldForShortfall(price: number, coins: number, cashToCoins: number): number | null {
  if (!(cashToCoins > 0)) return null;
  return Math.ceil(Math.max(0, price - coins) / cashToCoins);
}

// PopupConfirm.onExangeGold: the surplus of the last bar stays with the player.
export function exchangeGold(wallet: Wallet, gold: number, cashToCoins: number): boolean {
  if (!Number.isInteger(gold) || gold <= 0 || !(cashToCoins > 0) || wallet.cash < gold) return false;
  wallet.cash -= gold;
  wallet.coins += gold * cashToCoins;
  return true;
}
