export interface Money {
  readonly cents: number;
  readonly currency: string;
}

export function addMoney(left: Money, right: Money): Money {
  if (left.currency !== right.currency) {
    throw new RangeError(`cannot add ${right.currency} to ${left.currency}`);
  }
  return { cents: left.cents + right.cents, currency: left.currency };
}
