/**
 * Owners (`m.user_id`) of an open shop (`o`), joined to the column naming the
 * shop. Restock asks, article offers and the owner's record questions all wait
 * on these people and nobody else.
 */
export const shopOwners = (account: string) => `JOIN accounts o ON o.id = ${account} AND o.status = 'active'
        JOIN account_members m ON m.account_id = o.id AND m.role = 'owner' AND m.status = 'active'`;
