# The script language

The board runs AyMON's own script language, with AyMON's own engine. It looks
like JavaScript and most of it reads as JavaScript, but it is not JavaScript:
it was made for configuration and short functions on live values, and a few of
its rules differ. The differences below are the ones that cost people time.

Everything here holds on AyMON too: a script that runs on the board runs there.
AyMON's [Scripting guide](https://docs.aymon.ca/docs/03_Scripting/) and its
[language reference](https://docs.aymon.ca/docs/reference/01_Language/) go
further.

## What there is

`var`, `let`, `const`; `if`, `for`, `while`, `for (k in obj)`; `try` /
`catch` / `finally`, `throw`; functions, and arrow functions **with their
parentheses** (`(x) => x + 1`); `?:`, `??`, `?.`, `typeof`; object and array
literals; `JSON.parse` / `JSON.stringify`; `Math`, `String`, `Array`,
`Object`, `Number`; `parseInt`, `parseFloat`.

## What there is not

`switch`, `do .. while`, classes, `async` / `await`, promises, `setTimeout`,
template strings (`` `a${b}` ``), destructuring, spread (`...`), real regular
expressions, `x => ..` without parentheses, the `arguments` object.

A missing semicolon is an error: the engine does not insert them.

Something that does not exist is a **syntax error**, reported with its line and
column. An error at the top of a module, outside every function, takes the
whole module with it; an error inside a function fails that function only. A
regular expression literal is accepted only when it is plain text
(`s.replace(/'/g, "''")`); a pattern with a special character is a syntax
error, never a wrong result.

Repeating something is a **timer** in `main.xml`, not a loop that waits
([A project](05_project.md#timers)).

## 1. Arithmetic is typed, and the left operand decides

```js
var c = 1234;        // an integer
c / 12               // 102
c / 12.0             // 102 as well: the left operand is still an integer
(0.0 + c) / 12       // 102.833333333333
c.toFLT() / 12       // the same
```

No error, no log line: only a value that is wrong. Make the **left** operand a
float with `0.0 + c` or `c.toFLT()`. A value read from an attribute whose type
is a float (`val_typ="0x0308"`) is a float already; one read from an integer
attribute is an integer. A text on the left of `-`, `*`, `/` or `%` is read as a
number (`"5" * 2` is 10); `+` with a text joins texts.

The same rule bites a time difference: `(t1 - t0) / 1000.0` stays an integer.
Write `0.001 * (t1 - t0)`.

## 2. A missing value is `undefined`; test it with `!x`

A missing JSON key, an attribute read as a member that the element does not
have (`evt.obj.nope`) and an element that is not there arrive as `undefined`.
`x == ""` does not catch them. One case differs: `evt.GetValue` of an attribute
an existing element does not have answers an empty text `""`. `!x` is true for
all of them — use it for "missing or empty".

`undefined < 1` is true. Test for the missing value before you compare.

## 3. Hex values stay hex

A value of a hex type (`evt.stan`, a `sta` attribute) keeps being hex after
arithmetic: `h + 1` prints as `0x0304`, not `772`. Comparisons work by number,
so `(h & 3) == 3` and `h == "0x0303"` both work; only printing shows the
difference.

## 4. Unsigned integers wrap

In an attribute's type, `0x01..` is unsigned and `0x02..` signed:
`val_typ="0x0104"` is an unsigned 32-bit integer. `3 - 5` read from such an
attribute is `4294967294`, not `-2`. Keep anything you subtract (counters,
times) in a signed type (`0x0204`, `0x0208`) or a float.

## 5. Text counts characters, not bytes

`s.length` and every index are in characters; `String.size(s)` is in bytes.
The difference shows only outside ASCII (`"°C".length` is 2, its size 3).

## 6. A few library functions answer differently

```js
[1].push(5)             // 0: a result code, not the new length
[10, 9, 1].sort()       // [1, 9, 10]: by value, not as text
"a-b-c".replace("-", "+")      // "a+b-c": the first one, as in JavaScript
"a-b-c".replaceAll("-", "+")   // "a+b+c"
```

There is no `map`, `filter` or `forEach` with a function argument: write the
loop. `"" + undefined` is `""`, not `"undefined"`. `x / 0` is `0`.
`JSON.parse` of a text that is not JSON writes a log line and answers an empty
value; it does not throw.

## 7. Scopes are not closures

`let` has no block scope: a `let` inside an `if` is still there after it. A
function sees the variables of the function that called it, not of the place
where it was written, so a name assigned without `var` can change a variable of
the same name in a calling function. Declare every variable with `var` (or
`let` / `const`) inside the function that uses it, and keep shared state at the
top of the module, where every function of the module and other modules
(`main.x`) reach it.

## 8. An error does not stop the project

A runtime error outside a `try` writes a log line (`Code error`, with the line
and a piece of the code) and the script goes on with the next statement. Inside
a `try`, the error is thrown: `catch (e)` gets an object whose `e.message`
says what failed. Watch the log (`log on` on the console) while a project is
new.

## The board's own scopes

On top of the language, the board has: `evt` and the element objects, `Time`
(`GetTimeMs`, `now`, `SleepMs`), `EVT` (flag constants), `GPIO`, `I2C`, `SPI`,
`PWM`, `ADC`, `UART`, `CHIP`, `LED`, `BOARD`, `NET`, `MQTT`.
`help` on the console lists what this release has, `help <SCOPE>` one of them.
AyMON's scopes that deal with files, SQL, web pages, history or clusters are
not on the board.
