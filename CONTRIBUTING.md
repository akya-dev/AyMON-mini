# Contributing

Thank you for wanting to help. This repository does **not take pull
requests**: one person looks after it, and the images it describes are licensed
by one owner. Pull requests are closed without review, so please do not spend
time on one. There is no contributor agreement to sign either, because nothing
from outside is merged.

What helps, and costs you nothing:

## Report what is broken

Open an [issue](https://github.com/akya-dev/AyMON-mini/issues/new/choose) when
the board, the installer page or a page of the documentation does not do what
it says. The form asks for:

- the kit (its name as the seller writes it, and the chip),
- the first line of `ver` on the board's console (`AyMONmini 4.4.6.<n> <image>`),
- what you did, what you expected and what happened,
- the board's log lines around the problem: `log 7 100` on the console prints
  the last hundred.

Remove Wi-Fi passwords and any other password from what you paste. A security
problem goes by e-mail to security@aymon.ca, never into an issue.

## Ask where you got stuck

A question in
[Discussions → Q&A](https://github.com/akya-dev/AyMON-mini/discussions/categories/q-a)
that shows a page is unclear gets the page fixed. Questions are read about once
a week.

## Share a driver or a project

Keep it in **your own** repository or gist, under the MIT licence or another
permissive licence, and post a link in
[Discussions → Show and tell: drivers and projects](https://github.com/akya-dev/AyMON-mini/discussions/categories/show-and-tell).
The form asks for the chip, the kit, the link, the licence and the status of
your work. A line in [drivers/COMMUNITY.md](drivers/COMMUNITY.md) then points
to it; the code itself stays where you keep it.

[drivers/COMMUNITY.md](drivers/COMMUNITY.md) explains the status lines a
driver's header carries and what the list does and does not promise.

If a shared driver is tested here on a real chip and taken into `drivers/`, it
comes in under its own MIT licence with your name in its header.
