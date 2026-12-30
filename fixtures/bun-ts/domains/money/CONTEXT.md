# money

## Purpose
Exact amounts in one currency.

## Inputs
Whole cents and an ISO 4217 currency code, already validated by the caller.

## Outputs
- `Money`: an amount in whole cents.
- `addMoney`: the sum of two amounts; throws `RangeError` when the currencies differ.

## Check
`bun test domains/money`

## Depends on
- none
