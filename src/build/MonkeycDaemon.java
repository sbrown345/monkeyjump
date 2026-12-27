// A warm monkeyc: loads Garmin's compiler (monkeybrains.jar) once and runs
// its main() for each request, so builds skip JVM start-up and class loading.
// Started by src/build/warm.ts with `java -cp monkeybrains.jar MonkeycDaemon.java`.
//
// Protocol on a Unix socket: the client sends each argument followed by \0,
// then one more \0. The daemon sends \1 when that build's turn comes, and builds
// only if the client answers \2: one that stopped waiting is building cold already,
// maybe to the same file. It then sends everything the compiler printed, \0, the
// exit status and \n, and closes the connection.
// If the compiler ran out of memory it closes without a status, so the client
// builds cold with a bigger heap.
//
// Builds run one at a time (the accept loop is serial), each with its own
// captured stdout/stderr, so concurrent clients never see each other's output.
// The daemon exits after IDLE_MS without a request or after MAX_BUILDS builds,
// and only one daemon can hold the lock for a socket path.

import java.io.*;
import java.lang.reflect.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.nio.channels.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public class MonkeycDaemon {
  static final long IDLE_MS = 15 * 60_000;
  static final int MAX_BUILDS = 200;
  static final int MAX_ARGS = 4096;
  static final int MAX_ARG_BYTES = 1 << 20;
  // A client that connects and sends nothing would otherwise hold the serial accept loop.
  static final long ARGS_TIMEOUT_MS = 10_000;
  static final long ANSWER_TIMEOUT_MS = 10_000;

  static final class Exit extends SecurityException {
    final int status;
    Exit(int s) { super("exit " + s); status = s; }
  }

  // Turns System.exit inside the compiler into an exception we can catch.
  static final class NoExit extends SecurityManager {
    volatile Thread building;
    @Override public void checkPermission(java.security.Permission p) {}
    @Override public void checkPermission(java.security.Permission p, Object ctx) {}
    @Override public void checkExit(int status) {
      if (building != null) throw new Exit(status);
    }
  }

  public static void main(String[] a) throws Exception {
    // Fail before binding the socket if this JVM can't host the compiler
    // (no monkeybrains on the classpath, or Java 24+ without SecurityManager);
    // clients then keep building cold.
    Method main = Class.forName("com.garmin.monkeybrains.Monkeybrains").getMethod("main", String[].class);
    NoExit sm = new NoExit();
    System.setSecurityManager(sm);
    PrintStream realOut = System.out, realErr = System.err;

    Path sock = Paths.get(a[0]);
    FileChannel lockCh = FileChannel.open(Paths.get(a[0] + ".lock"), StandardOpenOption.CREATE, StandardOpenOption.WRITE);
    if (lockCh.tryLock() == null) { System.err.println("another daemon holds " + sock); return; }
    Files.deleteIfExists(sock);
    ServerSocketChannel server = ServerSocketChannel.open(StandardProtocolFamily.UNIX);
    server.bind(UnixDomainSocketAddress.of(sock));
    server.configureBlocking(true);

    // Idle watchdog: closing the server channel ends the accept loop.
    final long[] last = { System.currentTimeMillis() };
    Thread idle = new Thread(() -> {
      while (true) {
        try { Thread.sleep(10_000); } catch (InterruptedException e) { return; }
        synchronized (last) {
          if (sm.building == null && System.currentTimeMillis() - last[0] > IDLE_MS) {
            try { server.close(); } catch (IOException e) {}
            return;
          }
        }
      }
    });
    idle.setDaemon(true);
    idle.start();

    int builds = 0;
    realErr.println("monkeyc daemon ready on " + sock);
    try {
      while (builds < MAX_BUILDS) {
        SocketChannel c;
        try { c = server.accept(); } catch (ClosedChannelException e) { break; }
        try (c) {
          List<String> args = readArgs(c);
          if (args == null) continue;
          writeAll(c, new byte[] { 1 });
          if (!stillWaiting(c)) continue;
          ByteArrayOutputStream buf = new ByteArrayOutputStream();
          PrintStream cap = new PrintStream(buf, true, StandardCharsets.UTF_8);
          int status = 0;
          synchronized (last) { sm.building = Thread.currentThread(); }
          System.setOut(cap);
          System.setErr(cap);
          try {
            main.invoke(null, (Object) args.toArray(new String[0]));
          } catch (InvocationTargetException e) {
            Throwable t = e.getCause();
            if (t instanceof Exit x) status = x.status;
            else { t.printStackTrace(cap); status = 1; }
          } catch (Throwable t) {
            t.printStackTrace(cap);
            status = 1;
          } finally {
            System.setOut(realOut);
            System.setErr(realErr);
            synchronized (last) { sm.building = null; last[0] = System.currentTimeMillis(); }
          }
          cap.flush();
          builds++;
          if (status != 0 && buf.toString(StandardCharsets.UTF_8).contains("java.lang.OutOfMemoryError")) {
            realErr.println("compiler ran out of memory");
          } else {
            byte[] tail = ("\0" + status + "\n").getBytes(StandardCharsets.UTF_8);
            writeAll(c, buf.toByteArray());
            writeAll(c, tail);
          }
        } catch (IOException e) {
          realErr.println("client error: " + e);
        }
        System.gc();
      }
    } finally {
      try { server.close(); } catch (IOException e) {}
      Files.deleteIfExists(sock);
      realErr.println("monkeyc daemon exiting after " + builds + " builds");
      System.exit(0);
    }
  }

  static List<String> readArgs(SocketChannel c) throws IOException {
    ByteArrayOutputStream cur = new ByteArrayOutputStream();
    List<String> args = new ArrayList<>();
    ByteBuffer bb = ByteBuffer.allocate(8192);
    long deadline = System.currentTimeMillis() + ARGS_TIMEOUT_MS;
    int totalBytes = 0;
    c.configureBlocking(false);
    try (Selector sel = Selector.open()) {
      c.register(sel, SelectionKey.OP_READ);
      while (true) {
        long left = deadline - System.currentTimeMillis();
        if (left <= 0) return null;
        if (sel.select(left) == 0) continue;
        sel.selectedKeys().clear();
        bb.clear();
        int n = c.read(bb);
        if (n < 0) return null;
        totalBytes += n;
        if (totalBytes > MAX_ARG_BYTES) return null;
        for (int i = 0; i < n; i++) {
          byte b = bb.get(i);
          if (b != 0) { cur.write(b); continue; }
          if (cur.size() == 0) return args;
          if (args.size() >= MAX_ARGS) return null;
          args.add(cur.toString(StandardCharsets.UTF_8));
          cur.reset();
        }
      }
    } finally {
      if (c.isOpen()) c.configureBlocking(true);
    }
  }

  static boolean stillWaiting(SocketChannel c) throws IOException {
    ByteBuffer answer = ByteBuffer.allocate(1);
    c.configureBlocking(false);
    try (Selector sel = Selector.open()) {
      c.register(sel, SelectionKey.OP_READ);
      return sel.select(ANSWER_TIMEOUT_MS) > 0 && c.read(answer) == 1 && answer.get(0) == 2;
    } finally {
      if (c.isOpen()) c.configureBlocking(true);
    }
  }

  static void writeAll(SocketChannel c, byte[] data) throws IOException {
    ByteBuffer bb = ByteBuffer.wrap(data);
    while (bb.hasRemaining()) c.write(bb);
  }
}
