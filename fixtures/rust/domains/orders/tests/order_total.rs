use money::{Currency, Money};
use orders::{OrderLine, order_total};

const fn usd(cents: i64) -> Money {
    Money {
        cents,
        currency: Currency::Usd,
    }
}

#[test]
fn stops_at_the_first_line_in_another_currency() {
    let euro_line = OrderLine {
        unit_price: Money {
            cents: 1,
            currency: Currency::Eur,
        },
        quantity: 1,
    };
    assert!(order_total(&[euro_line], Currency::Usd).is_err());
}

#[test]
fn multiplies_each_line_by_its_quantity_and_sums_the_lines() {
    let lines = [
        OrderLine {
            unit_price: usd(250),
            quantity: 2,
        },
        OrderLine {
            unit_price: usd(99),
            quantity: 1,
        },
    ];
    assert_eq!(order_total(&lines, Currency::Usd), Ok(usd(599)));
}
