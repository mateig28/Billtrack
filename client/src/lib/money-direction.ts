/** Does this row bring money in? Transfers are money moving between people. */
export const isMoneyIn = (type: string) => type === 'income' || type === 'transfer_in';
