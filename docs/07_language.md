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
`Object`, `Number`; `parseInt`, `parseFloat`. From engine 4.4.6.917 also `this`,
`setTimeout`, `setInterval`, `clearTimeout` and `clearInterval`.

## What there is not

`switch`, `do .. while`, classes, `async` / `await`, promises,
template strings (`` `a${b}` ``), destructuring, spread (`...`), real regular
expressions, `x => ..` without parentheses, the `arguments` object.

A missing semicolon is an error: the engine does not insert them. A `;` alone
is an empty statement, as in JavaScript: `while (i++ < n) ;` is a loop with
nothing in it (from 4.4.6.919; before, the next statement became its body).

Something that does not exist is a **syntax error**, reported with its line and
column. An error at the top of a module, outside every function, takes the
whole module with it; an error inside a function fails that function only. A
regular expression literal is accepted only when it is plain text
(`s.replace(/'/g, "''")`); a pattern with a special character is a syntax
error, never a wrong result.

Repeating something is a **timer** in `main.xml`, not a loop that waits
([A project](05_project.md#timers)).

## 1. Numbers are 64-bit integers or doubles

From the engine sources 4.4.6.912 on, both operands are widened before an
operation, so the order and the type of a value no longer cut the answer:

```js
var c = 1234;        // an integer
c / 12               // 102.833333333333: integers stay an integer only when they divide exactly
c / 2                // 617
20 + 0.22            // 20.22
Math.floor(c / 12)   // 102: write this when you mean to cut
5 / 0                // Infinity; 0 / 0 and 5 % 0 are NaN (sources before 4.4.6.915: 0)
typeof (c > 5)       // "boolean" (sources before 4.4.6.915: "number")
0.1 + 0.2            // 0.3: a number's text has 15 significant digits
```

Where a divisor can be 0 and a zero is wanted, write `d ? x / d : 0`. From
4.4.6.915 an integer attribute refuses Infinity and NaN (before, 0 was stored):
one `ERROR` line, the attribute keeps its value and `evt.SetValue` answers 0.
`evt.obj.x = ..` and `evt.valn = ..` are refused the same way; for `evt.valn` the
line ends with `evt.valn keeps its value`, and the value being written is stored.

```
T1.val: value refused -- Infinity is no integer (a division by zero?); the attribute keeps its value
```

A comparison and `!x` answer a boolean from the 4.4.6.915 sources on:
`JSON.stringify({t: 1 < 2})` is `{"t":true}` (before: `{"t":1}`). As text a boolean
is `1` or `0`, unlike JavaScript: `"" + (1 < 2)` is `"1"`.

A value read from an integer attribute is an integer and computes as one up to
64 bits; a value **written** into an attribute is converted to the attribute's
type (rounded half away from zero, then cut to its width: `7 / 2` into a 16-bit
attribute stores 4). A text on either side of `-`, `*`, `/` or `%` is read as a
number as JavaScript reads it (`"5" * 2` and `2 * "5"` are 10, `7 * "1x"` is
NaN); `+` with a text joins texts.

**An image built from older sources follows the old rule: the LEFT operand's
type decides** (`c / 12` was 102, `20 + 0.22` was 20, `(t1 - t0) / 1000.0`
stayed an integer), with no error and no log line. The 912 sources compute the
old answer as well and write one WARN line per place where it differs
(`'/': gives 102.83333333333333 -- before 4.4.6.912 it gave 102 (doc/88)`); the
915 sources do it for a division by zero too
(`'/': gives Infinity -- before 4.4.6.915 it gave 0 (doc/88)`).

## 2. A missing value is `undefined`; test it with `!x`

A missing JSON key, an attribute read as a member that the element does not
have (`evt.obj.nope`) and an element that is not there arrive as `undefined`.
`x == ""` does not catch them. One case differs: `evt.GetValue` of an attribute
an existing element does not have answers an empty text `""`. `!x` is true for
all of them — use it for "missing or empty".

Every `<` `>` `<=` `>=` with `undefined` is false, as in JavaScript (in an image
from sources before 4.4.6.912 `undefined < 1` was true). Test for the missing value
before you compare.

## 3. Hex values stay hex in bit operations

A bit operation with a value of a hex type (`evt.stan`, a `sta` attribute) on
the left gives a hex result: `h | 0x10` prints as `0x0313`. Arithmetic gives a
plain number (`h + 1` is `772`; before 912 it printed `0x0304`). Comparisons
work by value, so `(h & 3) == 3` and `h == "0x0303"` both work. Bit operations
are 64 bits wide: `~h` has 48 more bits set than the 16-bit `sta`; write
`0xFFFF ^ m` for a 16-bit mask.

## 4. An attribute keeps its own type

In an attribute's type, `0x01..` is unsigned and `0x02..` signed:
`val_typ="0x0104"` is an unsigned 32-bit integer. `3 - 5` read from such an
attribute is `-2` in the script (before 912: `4294967294`), but written back
into it, it is stored as `4294967294`. Keep anything that can go negative
(counters, times) in a signed type (`0x0204`, `0x0208`) or a float.

## 5. Text counts characters, not bytes

`s.length` and every index are in characters; `String.size(s)` is in bytes.
The difference shows only outside ASCII (`"°C".length` is 2, its size 3).
`s[i]` is the character at `i` as a one-character text (`"AB"[1]` is `"B"`;
before 912 it was the byte as a number, 66); use `s.charCodeAt(i)` for a code
and a `Buffer` for bytes. `s[i] = x` is refused with an error line.

## 6. A few library functions answer differently

```js
[1].push(5)             // 0: a result code, not the new length
[10, 9, 1].sort()       // [1, 9, 10]: by value, not as text
"a-b-c".replace("-", "+")      // "a+b-c": the first one, as in JavaScript
"a-b-c".replaceAll("-", "+")   // "a+b+c"
```

There is no `map`, `filter` or `forEach` with a function argument, and
`sort` with a comparator is refused with an error line: write the loop. `"" + undefined` is `""`, not `"undefined"`.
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

So a `setTimeout` or `setInterval` callback (engine 4.4.6.917) sees a number or a
text of the function around it as a **copy** made with the timer; an object is the
object itself, and the module's variables are read when it runs:

```js
var g_on = 0;
function blink(evt) {
    var t = setInterval(() => { g_on = g_on ? 0 : 1; evt.SetValue("@led", g_on); }, 500);
    setTimeout(() => { clearInterval(t); }, 5000);
}
```

At most 32 timers wait on a board. They are not kept over a restart: make the ones
you always need in `start(evt)`.

`this` is what a function was called on: `o` in `o.f()`, the module in a module's
own function, and in an arrow function that of the function around it. A function
called through a variable has none, and `this.x` there writes an error line.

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
