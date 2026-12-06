import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export class OutOfStockError extends Error {
  constructor(public productId: bigint) {
    super("Out of stock");
  }
}

/**
 * Take stock for each line atomically (`stock_qty >= qty` in the same UPDATE), so two
 * checkouts can never both buy the last unit. Throws `OutOfStockError`; run inside the
 * order transaction so nothing is kept when one line fails.
 */
export async function reserveStock(tx: Tx, lines: Array<{ product_id: bigint; quantity: number }>) {
  for (const line of lines) {
    const result = await tx.product.updateMany({
      where: { id: line.product_id, stock_qty: { gte: line.quantity } },
      data: { stock_qty: { decrement: line.quantity } },
    });
    if (result.count === 0) throw new OutOfStockError(line.product_id);
  }
}

/** Give an order's stock back once (cancel / delete). Orders placed before reservation existed are skipped. */
export async function releaseOrderStock(tx: Tx, orderId: bigint) {
  const flipped = await tx.order.updateMany({
    where: { id: orderId, stock_reserved: true },
    data: { stock_reserved: false },
  });
  if (flipped.count === 0) return;
  const items = await tx.orderItem.findMany({
    where: { order_id: orderId, product_id: { not: null } },
    select: { product_id: true, quantity: true },
  });
  for (const item of items) {
    await tx.product.updateMany({
      where: { id: item.product_id! },
      data: { stock_qty: { increment: item.quantity } },
    });
  }
}
