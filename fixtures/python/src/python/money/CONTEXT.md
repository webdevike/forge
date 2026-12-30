# money

## Purpose
Exact amounts in one currency.

## Inputs
Whole cents and an ISO 4217 currency code, already validated by the caller.

## Outputs
- `Money`: an amount in whole cents.
- `add_money`: the sum of two amounts.
- `CurrencyMismatchError`: raised when the currencies differ.

## Check
`uv run pytest src/python/money`

## Depends on
- none
