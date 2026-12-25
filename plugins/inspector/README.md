# Inspector plugin
Bridge's default inspector plugin

## Description
A widget allowing item data to be edited

## Expressions

Text fields evaluate arithmetic expressions beginning with `=` when committed.
Use `==` to enter a literal leading `=`. Existing variable references remain
unchanged. Expressions are replaced by their results and are not stored.

Property definitions can set `ui.expressionByDefault` to `true` to accept
expressions without `=`. Properties with `ui.unit` set to `ms` also accept
durations such as `1.5s`, `1m 30s`, `1:30.500`, and `1:02:03`. Values are
stored in milliseconds.

## Table of contents
- [Description](#description)