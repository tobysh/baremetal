---
related: tcp, udp, file-descriptor, packet, big-endian
---
A socket is an endpoint for sending and receiving data between programs, usually across a network. To the program it looks much like a file: on Unix a socket is a file descriptor you can `read` and `write`. The operating system handles everything underneath: packets, retransmission, routing and the network card.

## What identifies a connection

A TCP connection is identified by four values: source IP, source port, destination IP and destination port. A server listening on port 443 can have thousands of simultaneous connections to it, each distinguished by the client's address and port.

## A TCP server, step by step

```c
int s = socket(AF_INET, SOCK_STREAM, 0);          // 1. create an IPv4 TCP socket

int yes = 1;
setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes);

struct sockaddr_in addr = {
    .sin_family = AF_INET,
    .sin_port = htons(8080),                       // port in network byte order
    .sin_addr.s_addr = htonl(INADDR_ANY),
};
bind(s, (struct sockaddr *)&addr, sizeof addr);    // 2. claim the address and port
listen(s, 16);                                     // 3. start accepting connections

for (;;) {
    int c = accept(s, NULL, NULL);                 // 4. wait for a client: a NEW socket
    char buf[1024];
    ssize_t n = read(c, buf, sizeof buf);          // 5. talk to it
    if (n > 0) write(c, buf, (size_t)n);           //    (echo it back)
    close(c);                                      // 6. hang up
}
```

A client is shorter: `socket`, then `connect` to the server's address, then `read` and `write`. Every call returns −1 on error, and real code checks each one.

Note that `accept` returns a **new** socket for each client. The original listening socket keeps waiting for more.

## Socket types

| Type | Protocol | Behaviour |
|---|---|---|
| `SOCK_STREAM` | TCP | reliable, ordered byte stream over a connection |
| `SOCK_DGRAM` | UDP | separate messages, no connection, no guarantees |
| `SOCK_RAW` | IP itself | build your own headers (needs privileges) |
| `AF_UNIX` family | local only | fast communication between processes on one machine |

## In Go and Rust

Higher-level languages wrap the same calls: Go's `net.Listen("tcp", ":8080")` and `ln.Accept()`, Rust's `TcpListener::bind` and `TcpStream::connect`. Underneath they're the same system calls.

## Common mistakes

- **Assuming one `read` returns one message.** TCP is a stream: a read may return half a message or two messages joined. Frame your messages, with a length prefix or a delimiter, and loop.
- **Forgetting `htons`** on the port number.
- **Not closing accepted sockets**, which leaks file descriptors until `accept` fails.
- **"Address already in use"** after a restart; set `SO_REUSEADDR` before `bind`.
- **Handling one client at a time** in a blocking loop; use threads, goroutines or `poll`/`epoll`.

## Where you'll meet it

The socket and echo server lessons in C networking, `net` in Go protocols and services, `std::net` in the Rust HTTP course, and port scanning in ethical hacking.
