use money::{Currency, CurrencyMismatch, Money, add_money};

const fn usd(cents: i64) -> Money {
    Money {
        cents,
        currency: Currency::Usd,
    }
}

#[test]
fn adds_cents_of_one_currency() {
    assert_eq!(add_money(usd(150), usd(25)), Ok(usd(175)));
}

#[test]
fn refuses_to_mix_currencies() {
    let one_euro = Money {
        cents: 100,
        currency: Currency::Eur,
    };
    assert_eq!(
        add_money(usd(1), one_euro),
        Err(CurrencyMismatch {
            expected: Currency::Usd,
            actual: Currency::Eur,
        })
    );
}
