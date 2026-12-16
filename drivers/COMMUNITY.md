# Drivers and projects from the community

This page lists drivers and projects that their authors shared in
[Discussions → Show and tell: drivers and projects](https://github.com/akya-dev/AyMON-mini/discussions/categories/show-and-tell).
The code is **not** in this repository: each line points to the author's own
repository or gist, under the licence the author chose.

## How a line gets here

1. Write the driver or project and keep it in a public repository or gist of
   your own.
2. Give it the MIT licence or another permissive licence (BSD, Apache-2.0,
   ISC ..), and say which in the file's header.
3. Put the two status lines below into the header of each driver.
4. Post it in the Show and tell category. The form asks for the chip, the kit,
   the link, the licence and the status.
5. A line is added to the table below. Nothing else is needed: no pull
   request, no agreement to sign.

A post is read before its line is added. A line can be taken out again when its
link stops working or the post asks for it.

## The status lines

Every driver in [drivers/](.) and every shared driver says in its header how far
it has been tried:

```
// Status:  tested-on-chip | tested-on-model | untested
// Tested:  2026-12-20, AyMONmini 4.4.6.905, ESP32-S3-DevKitC-1 N16R8 (+ AyMON 4.4.6, Pi 5, AyLIB_hw)
```

| Status | Means |
|---|---|
| `tested-on-chip` | run against the real chip. The `Tested:` line names the date, the release, the kit, and any other platform it ran on (here AyMON on a Raspberry Pi 5) |
| `tested-on-model` | run against a software model of the chip, written from its datasheet, not against the chip itself. A real chip can still differ |
| `untested` | written, not run |

The `Tested:` line names the release because a later release may behave
differently; a driver tested on an older one is worth trying again.

## What this list promises

Nothing beyond the link. **The status shown below is what the author says
about the work** ("according to its author"); it has not been checked here
unless the line says so. Read the code before you run it, and run it on a
bench before you wire it to anything that matters.

## The list

| Name | Chip or part | Kit | Author's repository | Licence | Status (according to its author) |
|---|---|---|---|---|---|
| *none yet* | | | | | |
