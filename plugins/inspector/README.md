# Inspector plugin
Bridge's default inspector plugin

## Description
A widget allowing item data to be edited

## Expressions

Text fields evaluate expressions on commit using `$(...)`, for example
`Total: $(2+5)` becomes `Total: 7`. Contents that are not arithmetic remain
variable references. Variable names that look like arithmetic are interpreted
as expressions in these inputs. Expressions are replaced by their results and
are not stored. Leading `=` characters are treated as ordinary text.

Property definitions can set `ui.expressionByDefault` to `true` to accept
bare expressions. Properties with `ui.unit` set to `ms` also accept
durations such as `1.5s`, `1m 30s`, `1:30.500`, and `1:02:03`. Values are
stored in milliseconds.

## Table of contents
- [Description](#description)