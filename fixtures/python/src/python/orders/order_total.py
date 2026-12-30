from collections.abc import Iterable
from dataclasses import dataclass

from python.money import Money, add_money


@dataclass(frozen=True, slots=True)
class OrderLine:
    unit_price: Money
    quantity: int


def order_total(lines: Iterable[OrderLine], currency: str) -> Money:
    total = Money(0, currency)
    for line in lines:
        price = line.unit_price
        total = add_money(total, Money(price.cents * line.quantity, price.currency))
    return total
