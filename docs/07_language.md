# The script language

The board runs AyMON's own script language, with AyMON's own engine. It looks
like JavaScript and most of it reads as JavaScript, but it is not JavaScript:
it was made for configuration and short functions on live values, and a few of
its rules differ. The differences below are the ones that cost people time.

Everything here holds on AyMON too: a script that runs on the board runs there.
AyMON's [Scripting guide](https://docs.aymon.ca/docs/03_Scripting/) and its
[language reference](https://docs.aymon.ca/docs/reference/01_Language/) go
further.

This page describes release 4.4.6.983. Some scripts answer differently on older ones: what
changed [since 4.4.6.953](#coming-from-446953) is little, what changed
[since 4.4.6.911](#coming-from-446911) is more.

## What there is

`var`, `let`, `const`; `if`, `for`, `while`, `for (k in obj)`; `try` /
`catch` / `finally`, `throw`; functions, also inside functions, and arrow
functions (`x => x + 1`, `(a, b) => { .. }`); `this`; `?:`, `??`, `?.`,
`typeof`; object and array literals; `JSON.parse` / `JSON.stringify`; `Math`,
`String`, `Array`, `Object`, `Number`; `parseInt`, `parseFloat`; `setTimeout`,
`setInterval`, `clearTimeout`, `clearInterval`.

An array has `map`, `filter`, `forEach`, `reduce`, `some`, `every`, `find`,
`findIndex` and `sort(f)`, with JavaScript's rules:

```js
var hot = list.filter(x => x.val > 80).map(x => x.id);
rows.sort((a, b) => a.prio - b.prio);      // the array itself
```

## What there is not

`switch`, `do .. while`, `for .. of`, classes, `async` / `await`, promises,
template strings (`` `a${b}` ``), destructuring, spread (`...`), real regular
expressions, the `arguments` object, `Date` (use [`Time`](#the-boards-own-scopes)).

A missing semicolon is an error: the engine does not insert them. A `;` alone
is an empty statement, as in JavaScript: `while (i++ < n) ;` is a loop with
nothing in it.

Something that does not exist is a **syntax error**, reported with its line and
column. An error at the top of a module, outside every function, takes the
whole module with it; an error inside a function fails that function only, when
it is first called. A regular expression literal is accepted only when it is
plain text (`s.replace(/'/g, "''")`); a pattern with a special character is a
syntax error, never a wrong result.

Repeating something is a **timer** in `main.xml`, not a loop that waits
([A project](05_project.md#timers)).

## 1. Numbers are 64-bit integers or doubles

Both operands are widened before an operation, so neither the order nor the
type of a value cuts the answer:

```js
var c = 1234;        // an integer
c / 12               // 102.833333333333: integers stay an integer only when they divide exactly
c / 2                // 617
20 + 0.22            // 20.22
Math.floor(c / 12)   // 102: write this when you mean to cut
5 / 0                // Infinity; 0 / 0 and 5 % 0 are NaN
0.1 + 0.2            // 0.3: a number's text has 15 significant digits
```

Where a divisor can be 0 and a zero is wanted, write `d ? x / d : 0`. An
integer attribute refuses Infinity and NaN: one `ERROR` line, the attribute
keeps its value and `evt.SetValue` answers 0. `evt.obj.x = ..` and
`evt.valn = ..` are refused the same way; for `evt.valn` the line ends with
`evt.valn keeps its value`, and the value being written is stored.

```
T1.val: value refused -- Infinity is no integer (a division by zero?); the attribute keeps its value
```

A comparison and `!x` answer a boolean: `JSON.stringify({t: 1 < 2})` is
`{"t":true}`. As text a boolean is `1` or `0`, unlike JavaScript: `"" + (1 < 2)`
is `"1"`.

A value read from an integer attribute is an integer and computes as one up to
64 bits; a value **written** into an attribute is converted to the attribute's
type (rounded half away from zero, then cut to its width: `7 / 2` into a 16-bit
attribute stores 4). A text on either side of `-`, `*`, `/` or `%` is read as a
number as JavaScript reads it (`"5" * 2` and `2 * "5"` are 10, `7 * "1x"` is
NaN); `+` with a text joins texts.

## 2. A missing value is `undefined`; test it with `!x`

A missing JSON key, an attribute read as a member that the element does not
have (`evt.obj.nope`) and an element that is not there arrive as `undefined`.
`x == ""` does not catch them. One case differs: `evt.GetValue` of an attribute
an existing element does not have answers an empty text `""`. `!x` is true for
all of them — use it for "missing or empty".

Every `<` `>` `<=` `>=` with `undefined` is false, as in JavaScript. Test for the
missing value before you compare.

## 3. Hex values stay hex in bit operations

A bit operation with a value of a hex type (`evt.stan`, a `sta` attribute) on
the left gives a hex result: `h | 0x10` prints as `0x0313`. Arithmetic gives a
plain number (`h + 1` is `772`). Comparisons work by value, so `(h & 3) == 3` and
`h == "0x0303"` both work. Bit operations are 64 bits wide: `~h` has 48 more bits
set than the 16-bit `sta`; write `0xFFFF ^ m` for a 16-bit mask.

## 4. An attribute keeps its own type

In an attribute's type, `0x01..` is unsigned and `0x02..` signed:
`val_typ="0x0104"` is an unsigned 32-bit integer. `3 - 5` read from such an
attribute is `-2` in the script, but written back into it, it is stored as
`4294967294`. Keep anything that can go negative (counters, times) in a signed
type (`0x0204`, `0x0208`) or a float.

## 5. Text counts characters, not bytes

`s.length` and every index are in characters; `String.size(s)` is in bytes.
The difference shows only outside ASCII (`"°C".length` is 2, its size 3).
`s[i]` is the character at `i` as a one-character text (`"AB"[1]` is `"B"`); use
`s.charCodeAt(i)` for a code and `BYTES.text(s)` for its bytes. `s[i] = x` is refused with
an error line.

## 6. A few library functions answer differently

```js
[1].push(5)             // 0: a result code, not the new length
[10, 9, 1].sort()       // [1, 9, 10]: by value, not as text
"" + undefined          // "", not "undefined"
"a-b-c".replace("-", "+")      // "a+b-c": the first one, as in JavaScript
"a-b-c".replaceAll("-", "+")   // "a+b+c"
```

`JSON.parse` of a text that is not JSON writes a log line and answers an empty
value; it does not throw.

## 7. What a function sees

A function sees its own variables, those of the functions it is written in and
those at the top of its module. It does **not** see the variables of the function
that called it. `let` and `const` belong to their block. A name you assign
without declaring it is that function's own, and the log says so:

```js
function b() { q = 5; }                    // no var: b's own q, and an ERROR line
function a() { var q = 1; b(); return q; } // 1, as in JavaScript
```

**No closure outlives its call.** A function made inside another one uses the
outer variables while the outer call runs, so a callback for `map` or `sort`
works as you expect. Kept after the call has returned, it no longer has them:

```js
function mk() { var n = 7; return function () { return n; }; }
var f = mk(); f()                          // undefined and an ERROR line (JavaScript: 7)
```

Declare every variable, pass a function what it needs as an argument, and keep
shared state at the top of the module, where every function of the module and
other modules (`main.x`) reach it.

A `setTimeout` or `setInterval` callback sees a number or a text of the function
around it as a **copy** made with the timer; an object is the object itself, and
the module's variables are read when it runs:

```js
var g_on = 0;
function blink(evt) {
    var t = setInterval(() => { g_on = g_on ? 0 : 1; evt.SetValue("@led", g_on); }, 500);
    setTimeout(() => { clearInterval(t); }, 5000);
}
```

At most 32 timers wait on a board. They are not kept over a restart: make the ones
you always need in `start(evt)`.

**An event ends with the function it was given to.** `evt` works in the function
that got it, in the functions that one calls and in a timer it makes. Kept in a
module's variable and used later it is refused with a line; keep the values you
need instead (`evt.id`, `evt.val`).

`this` is what a function was called on: `o` in `o.f()`, the module in a module's
own function, and in an arrow function that of the function around it. A function
called through a variable (`var f = o.f; f()`) has none, and `this.x` there writes
an error line.

## 8. An error does not stop the project

A runtime error outside a `try` writes a log line (`Code error`, with the line
and a piece of the code) and the script goes on with the next statement. Inside
a `try`, the error is thrown: `catch (e)` gets an object whose `e.message`
says what failed. Watch the log (`log on` on the console) while a project is
new.

## The board's own scopes

On top of the language, the board has: `evt` and the element objects, `Time`
(`GetTimeMs`, `now`, `SleepMs`), `EVT` (flag constants), `BYTES` (reads and makes
bytes: `i16be`, `u32le`, `hex`, `crc8` ..), `GPIO`, `I2C`, `SPI`, `PWM`, `ADC`,
`UART`, `CHIP`, `LED`, `BOARD`, `NET`, `MQTT`.
`help` on the console lists what this release has, `help <SCOPE>` one of them.
AyMON's scopes that deal with files, SQL, web pages, history or clusters are
not on the board.

## Coming from 4.4.6.953

Nothing a script did right before has to change. What is new or was wrong:

- **Elements that write each other in a circle** no longer hang the board: the round is ended
  and one `PANIC` line names it (`a loop: A.val > B.val > A.val`).
- **An address that names nothing is said**, in one line and in a field of the element
  ([Function blocks](11_function_blocks.md#when-a-block-does-nothing)). `XDB.get` leaves the
  value as it is then; on 4.4.6.953 a number became NaN.
- **A `Buffer`** (the bytes of a `<bi>`, `evt.GetValue("id('BLK')/@pro")`) that stands in an
  object or an array is changed there by `b[i] = v` and `b.push(v)`. On 4.4.6.953 a copy was
  changed and nothing said so. `b[i] = v` writes one element; it was as wide as the value.
- **A number in front of a long text**, `n + " items were found in the list .."`: from 32
  characters on the text was lost and the number alone was the answer. It is joined now,
  however long it is.
- **A point of 2 to 15 bits that goes on in the next byte**, as four bits (`pro_typ="0x1114"`)
  at `pro_adr="0.6"`: the part in the next byte was read and written as 0. It is whole now,
  and so are `b.get` and `b.put` of a `Buffer`. One bit and whole registers were right.
- **`stop` and `start`** give a project all of its memory again. On an ESP32-S2 without PSRAM
  a large project did not start a second time without `reboot`.

## Coming from 4.4.6.911

The script engine changed with 4.4.6.953. What a script written for 4.4.6.911 may
notice:

| | 4.4.6.911 | since 4.4.6.953 |
|---|---|---|
| `7 / 2`, `20 + 0.22` | 3 and 20: the LEFT operand's type decided | 3.5 and 20.22 |
| `5 / 0`, `5 % 0` | 0 | Infinity, NaN; an integer attribute refuses them |
| `3 - 5` with an unsigned attribute's 3 | 4294967294 | -2 |
| `undefined < 1` | true | false |
| `s[i]` of a text | the byte as a number | the character |
| `typeof (a > b)`, a comparison in JSON | `"number"`, `1` | `"boolean"`, `true` |
| `(a > b) === 1` | true | false: a boolean is not a number (`== 1` holds, and so does the comparison alone) |
| a variable of the calling function | seen, and changed by a forgotten `var` | not seen: an `ERROR` line |
| `let` inside an `if` or a loop | still there after it | ends with its block |
| `list.sort(f)`, `list.map(f)` | the function ignored, no `map` | as in JavaScript |
| an `evt` kept in a variable for later | used, though its event was over | refused with a line |

New since 4.4.6.953 are `this`, the timer functions, the array functions that take
a function, `x => ..` without parentheses and `;` as an empty statement.

The engine helps: for the numbers, `undefined`, `s[i]`, `===` and the caller's
variables it writes one line for each place where the old and the new rule give
different answers, naming the line, the column and what changed. The `(doc/88)` and `(doc/92)` in
such a line stand for these two changes:

```
SCR: #DEMO/DEMO/: Global.a1 [4, 11] '/': gives 3.5 -- before 4.4.6.912 it gave 3 (doc/88)
SCR: #DEMO/DEMO/: Global.inner [10, 1] 'loc': is a variable of t7(), which called this function -- a function does not look in its caller since 4.4.6.924 (doc/92): pass it as an argument
```

After an update run the project once and read them (`log` on the console lists
the last records). Where a whole number was meant, write `Math.floor(a / b)`.
