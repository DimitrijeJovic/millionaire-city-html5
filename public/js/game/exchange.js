// PopupConfirm.convertToGold: whole gold bars that cover the missing dollars; null without a valid rate.
export function goldForShortfall(price, coins, cashToCoins) {
    if (!(cashToCoins > 0))
        return null;
    return Math.ceil(Math.max(0, price - coins) / cashToCoins);
}
// PopupConfirm.onExangeGold: the surplus of the last bar stays with the player.
export function exchangeGold(wallet, gold, cashToCoins) {
    if (!Number.isInteger(gold) || gold <= 0 || !(cashToCoins > 0) || wallet.cash < gold)
        return false;
    wallet.cash -= gold;
    wallet.coins += gold * cashToCoins;
    return true;
}
//# sourceMappingURL=exchange.js.map