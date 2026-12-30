# money

## Purpose
Exact amounts in one currency.

## Inputs
Whole cents and a known currency.

## Outputs
- `Currency`: the currencies this shop accepts.
- `Money`: an amount in whole cents.
- `add_money`: the sum of two amounts.
- `CurrencyMismatch`: returned when the currencies differ.

## Check
`cargo test --package money`

## Depends on
- none
