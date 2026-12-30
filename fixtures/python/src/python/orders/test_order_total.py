from python.money import Money
from python.orders import OrderLine, order_total


def test_multiplies_each_line_by_its_quantity_and_sums_the_lines() -> None:
    lines = [OrderLine(Money(250, "USD"), 2), OrderLine(Money(99, "USD"), 1)]
    assert order_total(lines, "USD") == Money(599, "USD")
