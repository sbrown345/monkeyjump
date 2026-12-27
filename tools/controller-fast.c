/* Asks a connected watch for a 15 ms Bluetooth LE connection interval.
 *
 *   controller-fast <adapter number> <watch address>
 *
 * The watch drops to 250 ms soon after connecting, whatever it is asked for before that. Linux only asks
 * at the moment of connecting, and has no way for a program to ask later except a raw packet, which needs
 * CAP_NET_RAW. This program holds that right alone, and can send nothing but this one request. */
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <unistd.h>

#define BTPROTO_HCI 1
#define HCIGETCONNINFO _IOR('H', 213, int)
#define LE_LINK 0x80

struct sockaddr_hci { uint16_t family, device, channel; };
struct conn_info { uint16_t handle; uint8_t address[6]; uint8_t type, out; uint16_t state; uint32_t link_mode; };
struct conn_request { uint8_t address[6]; uint8_t type; struct conn_info info; };

static int fail(const char *what) {
    fprintf(stderr, "%s: %s\n", what, strerror(errno));
    return 1;
}

int main(int argc, char **argv) {
    struct conn_request watch = { .type = LE_LINK };
    unsigned int a[6];
    char end;
    if (argc != 3 || sscanf(argv[2], "%2x:%2x:%2x:%2x:%2x:%2x%c", &a[5], &a[4], &a[3], &a[2], &a[1], &a[0], &end) != 6) {
        fprintf(stderr, "usage: controller-fast <adapter number> <watch address>\n");
        return 2;
    }
    for (int i = 0; i < 6; i++) watch.address[i] = (uint8_t)a[i];

    int s = socket(AF_BLUETOOTH, SOCK_RAW | SOCK_CLOEXEC, BTPROTO_HCI);
    if (s < 0) return fail("socket");
    struct sockaddr_hci adapter = { .family = AF_BLUETOOTH, .device = (uint16_t)atoi(argv[1]) };
    if (bind(s, (struct sockaddr *)&adapter, sizeof adapter) < 0) return fail("bind");
    if (ioctl(s, HCIGETCONNINFO, &watch) < 0) return fail("find the watch");

    uint16_t handle = watch.info.handle & 0x0FFF;
    uint8_t packet[] = {
        0x02, (uint8_t)handle, (uint8_t)(handle >> 8), 16, 0, /* ACL data */
        12, 0, 0x05, 0,                                       /* L2CAP LE signalling */
        0x12, 0x6D, 8, 0,                                     /* connection parameter update request */
        12, 0, 12, 0,                                         /* 15 ms, in units of 1.25 ms */
        0, 0, 0x90, 0x01,                                     /* no skipped events, 4 s timeout */
    };
    if (write(s, packet, sizeof packet) != sizeof packet) return fail("ask the watch");
    return 0;
}
