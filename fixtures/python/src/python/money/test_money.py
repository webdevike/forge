import pytest

from python.money import CurrencyMismatchError, Money, add_money


def test_adds_cents_of_one_currency() -> None:
    assert add_money(Money(150, "USD"), Money(25, "USD")) == Money(175, "USD")


def test_refuses_to_mix_currencies() -> None:
    with pytest.raises(CurrencyMismatchError) as refusal:
        add_money(Money(1, "USD"), Money(1, "EUR"))
    assert refusal.value.args == ("USD", "EUR")
