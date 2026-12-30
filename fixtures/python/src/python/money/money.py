from dataclasses import dataclass


class CurrencyMismatchError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class Money:
    cents: int
    currency: str


def add_money(left: Money, right: Money) -> Money:
    if left.currency != right.currency:
        raise CurrencyMismatchError(left.currency, right.currency)
    return Money(left.cents + right.cents, left.currency)
