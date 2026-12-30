use money::{Currency, CurrencyMismatch, Money, add_money};

#[derive(Clone, Copy, Debug)]
pub struct OrderLine {
    pub unit_price: Money,
    pub quantity: i64,
}

pub fn order_total(lines: &[OrderLine], currency: Currency) -> Result<Money, CurrencyMismatch> {
    lines
        .iter()
        .try_fold(Money { cents: 0, currency }, |total, line| {
            let price = Money {
                cents: line.unit_price.cents * line.quantity,
                currency: line.unit_price.currency,
            };
            add_money(total, price)
        })
}
