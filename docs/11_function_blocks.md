# Function blocks

Delays, sums, filters, a thermostat, a PID: the board has these as chain functions,
so a project can do them in `main.xml` with no script. AyMON has the same blocks with
the same fields, and a project written with them runs there unchanged.

A block sits in an attribute's chain, and its settings are attributes of the same
element, named after the chain: in a `val_fnc` they begin with `val_`, in an `evt_fnc`
with `evt_`. The tables below write `x_` for that part.

## Two examples

**A thermostat.** Every 5 seconds the block compares the temperature with the set point
and switches a relay:

```xml
<var id="SP" sta="0x0303" sta_typ="0x142" val="21" val_typ="0x0308"/>
<var id="HEAT" xdb_fnc="[XDB.evt]" sta="0x0303" sta_typ="0x142" sta_fnc="[EVT.sta]"
     evt="" evt_typ="0x1201" evt_cfg="0x0002" evt_per="5" evt_dly="0" evt_syn="0"
     evt_fnc="[CTRL.onoff]" evt_onoff="out" evt_onoff_pv="id('TEMP')/@val" evt_onoff_sp="id('SP')/@val"
     evt_onoff_his="0.5" evt_onoff_mod="heat" evt_onoff_heat="id('RELAY')/@pro" out="0" out_typ="0x0101"/>
```

It heats from half a degree below the set point until just above it. `TEMP` is a value a
script or a driver writes, `RELAY` an output as in [A project](05_project.md#connections).

**A light that stays on.** The light is on while `MOVE` is 1 and for 30 s after:

```xml
<var id="MOVE" sta="0x0303" sta_typ="0x142" val="0" val_typ="0x1104"
     val_fnc="[TMR.tof,XDB.put]" val_tmr_ms="30000" val_xdb_put_lnk="id('RELAY')/@pro"/>
```

A write to `MOVE` is the timer's input and what `MOVE` stores is its output, so the
functions after the block run only when the output changes. `XDB.put` writes it on to
another element.

## Timers

| Block | The output is 1 | Settings |
|---|---|---|
| `TMR.ton` | once the input has been 1 for the time | `x_tmr_ms` |
| `TMR.tof` | while the input is 1, and for the time after it fell | `x_tmr_ms` |
| `TMR.tp` | for the time after the input rose: one pulse | `x_tmr_ms` |
| `TMR.blk` | and 0 in turn while the input is 1: a blinker | `x_blk_on`, `x_blk_off` |

The times are in **milliseconds** (the `evt_*` fields of a timer element are seconds). A
timer that is running when the board restarts is not carried over.

## Computing

| Block | The result |
|---|---|
| `CALC.sum`, `CALC.avg`, `CALC.min`, `CALC.max` | over all inputs |
| `CALC.sub`, `CALC.div` | the first input minus, or divided by, the others (a divisor 0 gives 0) |
| `CALC.mul` | the product |
| `CALC.and`, `CALC.or`, `CALC.xor` | logic: an input is true when it is not 0; the result is 1 or 0 |
| `ATR.crv` | the value read off a curve: `x_crv="0:30, 2:30, 10:100"`, up to 32 points, straight lines between them |

`x_calc_in` lists the inputs, separated by commas: an address (`id('A')/@val`), a number,
or `.` for the value the chain has reached. On a timer `evt_calc` names the field that
takes the result, and that field's own chain runs:

```xml
<var id="T_AVG" xdb_fnc="[XDB.evt]" sta="0x0303" sta_typ="0x142" sta_fnc="[EVT.sta]"
     evt="" evt_typ="0x1201" evt_cfg="0x0002" evt_per="1" evt_dly="0" evt_syn="0"
     evt_fnc="[CALC.avg]" evt_calc_in="id('T1')/@val, id('T2')/@val" evt_calc="val" val="0" val_typ="0x0308"/>
```

An input that cannot be read or is no number means that nothing is written: an average
with a missing part is not an average.

## Filters

A write is a sample; what the attribute stores is the filtered value, and the functions
after the filter see that.

| Block | | Settings |
|---|---|---|
| `FILTER.lpf` | a low-pass | `x_flt_lpf_ms` = its time constant, or `x_flt_lpf_k` = the weight of a sample, 0 to 1 |
| `FILTER.avg` | the mean of the last samples | `x_flt_avg_n`, 1 to 32 |
| `FILTER.med` | the median of the last samples: takes out single spikes | `x_flt_med_n`, 1 to 32 |

```xml
<var id="LEVEL" sta="0x0303" sta_typ="0x142" val="0" val_typ="0x1308"
     val_fnc="[FILTER.med,FILTER.lpf]" val_flt_med_n="5" val_flt_lpf_ms="5000"/>
```

## Controllers

Both run in the `evt_fnc` of a timer element, one step per period.

**`CTRL.onoff`** — the thermostat above.

| Setting | |
|---|---|
| `x_onoff` | the element's field that holds the state: `0` off, `1` heating, `2` cooling (required) |
| `x_onoff_pv`, `x_onoff_sp` | the measurement and the set point: an address or a number |
| `x_onoff_his` | the band, in the measurement's unit |
| `x_onoff_mod` | `heat`, `cool`, or `mix` (heats below the band, cools above it) |
| `x_onoff_heat`, `x_onoff_cool` | the outputs' addresses |
| `x_onoff_man` | `1` = manual: the state field is yours to write |

**`CTRL.pid`**

```xml
<var id="PID" xdb_fnc="[XDB.evt]" sta="0x0303" sta_typ="0x142" sta_fnc="[EVT.sta]"
     evt="" evt_typ="0x1201" evt_cfg="0x0002" evt_per="0.5" evt_dly="0" evt_syn="0"
     evt_fnc="[CTRL.pid]" evt_pid="val" evt_pid_pv="id('TEMP')/@val" evt_pid_sp="id('SP')/@val"
     evt_pid_kp="4" evt_pid_ki="0.05" evt_pid_kd="0" evt_pid_min="0" evt_pid_max="100"
     val="0" val_typ="0x1308" val_fnc="[main.heater]"/>
```

| Setting | |
|---|---|
| `x_pid` | the element's field that takes the output (required) |
| `x_pid_pv`, `x_pid_sp` | the measurement and the set point: an address or a number |
| `x_pid_kp`, `x_pid_ki`, `x_pid_kd` | the gains; `ki` per second, `kd` in seconds |
| `x_pid_min`, `x_pid_max` | the output's limits. Give them: the integral stops growing at a limit |
| `x_pid_rev` | `1` = the output rises when the measurement is above the set point (cooling) |
| `x_pid_man` | `1` = manual: the output field is yours to write; back to `0` it goes on from there with no jump |

A measurement that cannot be read holds the output where it is.

## Lights and alarms

**`ATR.bar`** shows a value on a row of lights: `x_bar_lnk` lists their addresses,
`x_bar_min` and `x_bar_max` the range, `x_bar_mod` is `bar` (as many as the value), `dot`
(one light at its place) or `bit` (the value's bits). Only a light that changes is written.

**`ALM.up`** and **`ALM.sum`** carry an alarm up a tree of elements, so that one
element shows whether anything below it is in alarm: a point has `sta_fnc="[ALM.up]"`
and names its parent in `sta_up="id('ROOM')"`; the parent has `sum_typ="0x1401"
sum_fnc="[ALM.sum]"`. The parent's `sta` is then the highest alarm below it, and
`sum_alm`, `sum_new` and the like are the counts.

## When a block does nothing

A block that cannot work writes nothing, says why in one log line and keeps the reason in
a field of the element until it works again: `x_calc_err`, `x_pid_err`, `x_onoff_err`,
`x_flt_err`, `x_bar_err`. So do the functions that write or read an address: when it
names nothing, `XDB.put`, `XDB.get`, `XDB.add` and the like say it in `x_xdb_put_err`,
`x_xdb_get_err` .., `STA.lnk` in `sta_lnk_err`, `ALM.put` in `sta_alm_put_err`; the chain
goes on, and what `XDB.get` could not read leaves the value as it was.

In a value chain, check the type first: a `val` without the `0x1000` in its `val_typ`
never runs its chain.
