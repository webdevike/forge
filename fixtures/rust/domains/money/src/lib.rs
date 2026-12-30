#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Currency {
    Usd,
    Eur,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Money {
    pub cents: i64,
    pub currency: Currency,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct CurrencyMismatch {
    pub expected: Currency,
    pub actual: Currency,
}

pub fn add_money(left: Money, right: Money) -> Result<Money, CurrencyMismatch> {
    if left.currency != right.currency {
        return Err(CurrencyMismatch {
            expected: left.currency,
            actual: right.currency,
        });
    }
    Ok(Money {
        cents: left.cents + right.cents,
        currency: left.currency,
    })
}
