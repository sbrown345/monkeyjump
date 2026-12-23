# Secrets on the watch

Everything below was checked on the fenix 9 Pro over MTP on 2026-12-06 by pulling the files with `mj device pull`. Re-check it on another watch, or after a firmware update, before relying on it there.

## What a USB cable reads

| Where the app puts it | File on the watch | Readable over USB | Secrets |
| --- | --- | --- | --- |
| `Application.Storage` | `GARMIN/Apps/DATA/<APP>.DAT` and `.IDX` | No. The watch encrypts it: two apps' `.DAT` files start with the same 8-byte header (`70 11 94 7e 00 00 00 04`), then bytes with no readable text (7.99 bits of entropy per byte over one app's 21 KB) | **The only place for them** |
| Properties and settings | `GARMIN/Apps/SETTINGS/<APP>.SET` | Yes, plain: a test app's `.SET` shows its server URL as text. The owner can also change settings from Garmin Connect on the phone | Never |
| Constants in the source | The PRG | Yes: a PRG is plain bytecode and data. It sits in `GARMIN/Apps` until the watch installs it at the next unplug, and in `bin/` or `out/` on the computer that built it | At most one bootstrap key, once (below) |
| `System.println` | `GARMIN/Apps/LOGS/<APP>.TXT` | Yes, plain text. Crash reports in `CIQ_LOG.TXT`/`.BAK` are plain too, with file, line and function | Never, not even in a debug build |

Installed apps leave `GARMIN/Apps`, and the installed copy isn't visible over MTP. Storage is erased when the app is deleted from the watch, so a design that keeps a key there needs a way to get a new one (pair again, or a new USB key).

## Rules

1. **Keys live in `Application.Storage`.** A key that reaches the watch inside a PRG is a bootstrap: on its first run the app copies it into Storage and uses it from there. Later builds of the app ship with no key, and an app update keeps Storage, so the key, and the server's record of that watch, survives updates. An app that instead compiled a new key into every build lost reminders: each install was a new watch to the server, and a reminder set between install and first sync went to the old key and was lost (2026-12-06).
2. **Keep a key out of the PRG once that PRG has been copied.** Stage a PRG that carries a key in a folder only the user can read (mode 700), delete it once the watch has it, and never commit it.
3. **Never print secrets**, in the app or in tools. When reading a table or a file that holds keys (a database `devices` table, a `.secrets.local`), select or filter the fields first. Don't dump the rows and look afterwards.
4. **Keep every update of an app signed with the same developer key.** The watch keeps `Application.Storage` only for the key that signed the app: an app update signed by a fresh key came up with no stored key and asked to pair again (2026-12-06). mj signs with `$CIQ_KEY`, else `~/.monkeyjump/developer_key.der` (mode 600, never in a repo), and `mj device push` refuses a build whose signer differs from the app's last push.
5. **Never use keys or nonces made in mj for anything real.** mj's `Cryptography.randomBytes` is deterministic (each `--wall-clock` run gets its own seed), so its "random" keys repeat across runs.
6. **Release builds carry no diagnostics** ([release-build.md](release-build.md)): a stray `println` of a request or reply is a plaintext log on the watch.

# Post-quantum

Assume an attacker records traffic now and decrypts it later with a quantum computer ("harvest now, decrypt later"). Anything that has to stay secret past then must rest only on pieces a quantum computer doesn't break. When you design, write or review security code, state the post-quantum status of each primitive it uses, and call out every gap.

| Primitive | After quantum computers | On the watch |
| --- | --- | --- |
| AES-256, HMAC-SHA256, SHA-256 | Safe (Grover's algorithm halves the strength: 256-bit keys keep 128 bits) | `Cipher` with `CIPHER_AES256`, `HashBasedMessageAuthenticationCode`, `Hash` |
| AES-128 | Weakened to about 64 bits | Use `CIPHER_AES256` instead |
| ECDH, ECDSA (secp256r1, secp224r1), RSA | Broken (Shor's algorithm) | `KeyPair`, `KeyAgreement`: the only key exchange Connect IQ has |
| ML-KEM (Kyber), ML-DSA | Designed to be safe | Not in Connect IQ |

So the pattern for a watch app is:

- **Run the post-quantum key exchange off the watch and give the watch only a symmetric key**, over a channel a remote attacker can't record. A USB key exchange does this: the computer makes a one-time ML-KEM-768 key pair, the server encapsulates a 32-byte secret to it (`@noble/post-quantum`), and the secret reaches the watch over the USB cable. From then on the watch only signs with HMAC-SHA256 and seals with AES-256.
- **Treat ECDH on the watch as a known gap**, not as equal to the above. A pairing that derives its key from P-256 ECDH (a QR pairing, say) leaves a recording of the pairing plus its traffic open to a future quantum attacker. If ECDH can't be avoided, mix a post-quantum secret into the key (a hybrid), or replace the ECDH key with a post-quantum one at the first chance (for example over USB).
- Symmetric keys are 32 bytes, from a real random source (not mj's).
