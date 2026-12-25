# Licence texts

Full texts of the licences referenced by `/NOTICE`, one file per licence or
component. The id in brackets is the `/NOTICE` section that uses the file.

| File | Covers | Source |
|---|---|---|
| `Apache-2.0.txt` | ESP-IDF [esp-idf], the Wi-Fi / PHY / coexistence libraries [esp-wifi], Mbed TLS and TF-PSA-Crypto [mbedtls], ESP Web Tools [esp-web-tools] | ESP-IDF 6.1.1's own `LICENSE`, unchanged (the same text stands in `esp_wifi/lib`, `esp_phy/lib` and `esp_coex/lib`) |
| `FreeRTOS-MIT.txt` | the FreeRTOS kernel [freertos] | `FreeRTOS-Kernel/LICENSE.md` from ESP-IDF 6.1.1, with the copyright line of its source files |
| `lwIP-BSD-3-Clause.txt` | lwIP [lwip] | lwIP's own `COPYING` from ESP-IDF 6.1.1, unchanged |
| `wpa_supplicant-BSD-3-Clause.txt` | wpa_supplicant [wpa-supplicant] | its `COPYING` and the licence section of its `README` from ESP-IDF 6.1.1, unchanged |
| `MPL-2.0.txt` | the root certificates [ca-roots] | the Mozilla Public License 2.0 as mozilla.org publishes it, unchanged |
| `TLSF-BSD-3-Clause.txt` | the TLSF allocator [tlsf] | the standard BSD-3-Clause text with the copyright line of ESP-IDF's `tlsf.c` (the file carries only SPDX tags) |
| `Xtensa-MIT.txt` | the Xtensa port and HAL [xtensa] | quoted from ESP-IDF's `components/xtensa` sources |
| `picolibc-COPYING.picolibc.txt` | picolibc [picolibc] | `share/licenses/picolibc/COPYING.picolibc` of the toolchain esp-15.2.0_20251204, unchanged |
| `picolibc-COPYING.NEWLIB.txt` | picolibc [picolibc] | `share/licenses/picolibc/COPYING.NEWLIB` of the same toolchain, unchanged |
| `GPL-3.0.txt` | libgcc, libstdc++ [gcc-runtime] | `share/licenses/gcc/COPYING3` of the same toolchain, unchanged |
| `GCC-Runtime-Library-Exception-3.1.txt` | libgcc, libstdc++ [gcc-runtime] | `share/licenses/gcc/COPYING.RUNTIME` of the same toolchain, unchanged |
| `littlefs-BSD-3-Clause.txt` | littlefs [littlefs] | littlefs's own `LICENSE.md` (in esp_littlefs 1.23.4), unchanged |
| `esp_littlefs-MIT.txt` | esp_littlefs [littlefs] | esp_littlefs's own `LICENSE`, unchanged |
| `WIZnet-ioLibrary.txt` | the W5500 driver [wiznet-iolibrary], the DHCP / DNS / SNTP origins [netsvc] | the licence of the ioLibrary 3.2.0 source files and the release's `license.txt`, unchanged |
| `EDL-1.0.txt` | the MQTT client's origin, Eclipse Paho Embedded C [netsvc] | `edl-v10` from the Paho Embedded C repository, unchanged |

The terms for AyMONmini itself are not here -- they are in `/LICENSE` at the
top of this repository: Part A for the board images, Part B (MIT) for
everything else.
