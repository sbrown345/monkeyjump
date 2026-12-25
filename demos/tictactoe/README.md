# Tic-tac-toe

> **Tech demo.** **Purpose:** Prove that two watches can play one game together over ANT radio. **Goal:** Pair two watches and keep both boards the same through a whole game, even when messages are lost.

Noughts and crosses for two watches over ANT. One watch hosts and plays X; the other joins and plays O. Play with a tap on a cell, or move the highlight with UP and DOWN and press START. The host starts a new round with START when one ends. BACK leaves, also while a watch waits for the other one.

![Both watches at the end of a game: X has won along the diagonal, and the other watch says you lose](../../assets/demos/tictactoe.webp)

> [!WARNING]
> This has only been played on simulated watches. Nobody has tried it on two real ones.

## What to read

- [`source/GameChannel.mc`](source/GameChannel.mc): the host opens a master `Ant.GenericChannel` with a random device number, and the guest opens a slave channel with device number 0, which pairs with any host on the same device type, frequency and network.
- [`source/TicTacToeView.mc`](source/TicTacToeView.mc): the host owns the board and broadcasts it (8 bytes, the cells packed two bits each) every 250 ms. The guest sends its join and each move as acknowledged messages, and resends a move whose send failed. Lost packets don't matter, because the next broadcast carries the whole board.
- [`source/TicTacToeDelegate.mc`](source/TicTacToeDelegate.mc): START comes through `onKey`, since a tap on the watch also sends `onSelect`.

## Run it

```sh
mj build demos/tictactoe
T=demos/tictactoe/bin/TicTacToe.prg
mj run $T --peer $T "wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms; 2: tap 163 174; wait 600ms; tap 301 174; wait 600ms; 2: tap 232 174; wait 600ms; tap 163 312; wait 600ms; shot out/ttt.png"
```

To play both sides in a browser, run `mj web demos/tictactoe out/tictactoe.html` and open the page.

To see what the two watches say to each other, run `mj web demos/tictactoe out/tictactoe.html --build --debug`, open the page and press **DevTools**. The **Game** tab shows the bytes on the radio, the board and the eight lines, as the chosen watch knows them.

In the script above, watch 1 hosts and watch 2 joins, and X wins down the diagonal. The screenshot shows both watches.
