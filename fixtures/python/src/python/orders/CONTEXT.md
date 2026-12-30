# orders

## Purpose
What a customer owes for the lines of an order.

## Inputs
Order lines with a unit price and a quantity, and the currency of the order.

## Outputs
- `OrderLine`: a unit price and how many were bought.
- `order_total`: the sum of all lines; zero for an empty order.

## Check
`uv run pytest src/python/orders`

## Depends on
- `money`: amounts and their addition
