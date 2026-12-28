# Phone, LTE and notifications

What a voice app met on a fenix 9 Pro between 2026-11-29 and 2026-12-08. It didn't log the firmware. mj simulates requests, the phone and LTE ([scripting](https://github.com/sbrown345/monkeyjump/blob/main/docs/scripting.md#web-requests-and-the-phone)), but its links are quick and steady, so test with `phone off` and slow replies, then on the watch.

- **Join small requests.** Over a slow link each `Communications.makeWebRequest` reply took 3 to 9 s whatever its size, so 11 small uploads took 29 s for 5 s of speech. mj's `web.roundTrip` is an estimate of about 1 s.
- **Treat `-101` as "wait", not as a failure.** `Communications.makeWebRequest` gives it when too many requests are out. On slow LTE an app that counted it as a failed try gave up after four. Try again later without using up a try, and keep one of the four places free for polling.
- **Make every write safe to send twice, then retry it.** Requests through the phone failed with `0` and `-300` without reaching the server. Four tries, 1.5 s apart, fixed it.
- **Read `System.getDeviceSettings().phoneConnected` again while you wait for a link.** An app that read it once at launch, before the phone had connected, stayed offline. Nothing tells the app when the phone comes back. Once a second is enough: the call is too slow for every frame.
- **Ask for LTE again.** An app that called `Communications.enableConnection` once at the start had no link after the phone went out of range. While there is neither phone nor LTE, call it again every 15 s or so. A `-104` means the link is down, even if the last status said it was up.
- **Prepare one upload in a callback.** Joining, encrypting and hashing three in one callback ended the app with `Watchdog Tripped Error`. Start the next from a 50 ms timer. mj let all three through.
- **Put the message in the title of `Notifications.showNotification`.** The popup showed only the title, so a reminder said just "Reminder". Use the subtitle for the kind and `:body` for the whole text.
