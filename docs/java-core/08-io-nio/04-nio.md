---
title: "NIO: Buffer, Channel, Selector"
sidebar_label: NIO
description: IO và NIO khác nhau thế nào, Buffer với capacity, position, limit và flip, Channel, Selector cho phép một thread phục vụ nhiều kết nối, ứng dụng trong Netty, Tomcat, Spring WebFlux, và virtual thread.
tags: [io, nio, interview]
---

## Câu hỏi phỏng vấn thường gặp

- IO và NIO khác nhau thế nào?
- Blocking IO và non-blocking IO khác nhau ra sao?
- Selector là gì? Tại sao một thread có thể phục vụ hàng nghìn kết nối?
- `flip()` của Buffer làm gì?

## IO và NIO: hai cách tiếp cận

NIO ("New IO", từ Java 1.4) gồm ba thành phần: **Buffer**, **Channel**, **Selector**.

| | IO truyền thống (`java.io`) | NIO (`java.nio`) |
|---|---|---|
| Đơn vị làm việc | **Stream**: đọc tuần tự từng byte, không quay lại được | **Buffer**: đọc một khối vào bộ đệm, di chuyển qua lại trong bộ đệm được |
| Chờ dữ liệu | **Blocking**: `read()` chặn thread cho tới khi có dữ liệu | Có thể **non-blocking**: không có dữ liệu thì trả về ngay |
| Mô hình server | **Một thread cho mỗi kết nối** | **Một thread phục vụ nhiều kết nối** nhờ Selector |
| Code | Đơn giản, dễ đọc | Phức tạp hơn nhiều |

### Vì sao blocking IO tốn tài nguyên?

Với IO truyền thống, server tạo một thread cho mỗi client. Khi client chưa gửi gì, thread đó nằm **chờ** ở `read()`, không làm gì nhưng vẫn chiếm bộ nhớ (khoảng 1 MB stack). 10.000 kết nối đang mở (ví dụ chat, WebSocket) cần 10.000 thread, phần lớn chỉ ngồi chờ.

Với NIO, một thread dùng **Selector** để hỏi hệ điều hành: "trong 10.000 kết nối này, kết nối nào **đang có dữ liệu sẵn sàng**?" rồi chỉ xử lý những kết nối đó.

## Buffer: khối dữ liệu có ba con trỏ

Buffer là một mảng có kích thước cố định, cùng ba chỉ số:

| Chỉ số | Ý nghĩa |
|---|---|
| **capacity** | Kích thước tối đa, cố định khi tạo |
| **position** | Vị trí đọc hoặc ghi tiếp theo |
| **limit** | Ở chế độ ghi: bằng capacity. Ở chế độ đọc: vị trí cuối của dữ liệu đã ghi |

Vòng đời chuẩn của một buffer:

1. **Ghi** dữ liệu vào (từ channel, hoặc `put()`): `position` tăng dần.
2. **`flip()`**: chuyển sang chế độ đọc. `limit = position`, `position = 0`.
3. **Đọc** dữ liệu ra (vào channel, hoặc `get()`): `position` tăng tới `limit`.
4. **`clear()`**: xóa để ghi lại từ đầu (`position = 0`, `limit = capacity`), hoặc **`compact()`**: giữ lại phần chưa đọc, dời lên đầu buffer, rồi ghi tiếp sau đó.

```java title="BufferDemo.java"
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

public class BufferDemo {
    static void show(String step, ByteBuffer b) {
        System.out.printf("%-14s position=%d limit=%d capacity=%d%n", step, b.position(), b.limit(), b.capacity());
    }

    public static void main(String[] args) throws IOException {
        ByteBuffer buf = ByteBuffer.allocate(8);
        show("mới tạo", buf);
        buf.put((byte) 'J').put((byte) 'a').put((byte) 'v');
        show("ghi 3 byte", buf);
        buf.flip();
        show("flip()", buf);
        System.out.println("đọc: " + (char) buf.get() + (char) buf.get());
        show("đọc 2 byte", buf);
        buf.compact();                        // giữ lại 'v', dời lên đầu, sẵn sàng ghi tiếp
        show("compact()", buf);
        buf.clear();
        show("clear()", buf);

        // FileChannel: đọc ghi file qua buffer
        Path file = Files.createTempFile("nio", ".txt");
        try {
            try (FileChannel ch = FileChannel.open(file, StandardOpenOption.WRITE)) {
                ch.write(ByteBuffer.wrap("Xin chào NIO".getBytes(StandardCharsets.UTF_8)));
            }
            try (FileChannel ch = FileChannel.open(file, StandardOpenOption.READ)) {
                ByteBuffer in = ByteBuffer.allocate(64);
                ch.read(in);                  // channel GHI vào buffer
                in.flip();                    // chuyển sang đọc, quên bước này là đọc ra rỗng
                System.out.println(StandardCharsets.UTF_8.decode(in));
            }

            // Copy file: transferTo có thể chuyển thẳng trong nhân hệ điều hành (zero-copy)
            Path copy = Files.createTempFile("nio-copy", ".txt");
            try (FileChannel src = FileChannel.open(file); FileChannel dst = FileChannel.open(copy, StandardOpenOption.WRITE)) {
                src.transferTo(0, src.size(), dst);
            }
            System.out.println("bản copy: " + Files.readString(copy));
            Files.delete(copy);
        } finally {
            Files.deleteIfExists(file);
        }
    }
}
```

:::caution[Bẫy: quên flip()]
Sau khi ghi vào buffer mà không `flip()`, `position` đang ở cuối dữ liệu, nên đọc ra sẽ không được gì (hoặc đọc phải rác phía sau). Đây là lỗi phổ biến nhất khi dùng NIO.
:::

**Direct buffer** (`ByteBuffer.allocateDirect`) nằm **ngoài heap**, hệ điều hành đọc và ghi trực tiếp vào đó mà không phải copy qua heap, nên nhanh hơn cho IO lớn và lâu dài. Đổi lại, tạo ra chậm hơn và không do GC quản lý trực tiếp.

## Channel: đường ống hai chiều

Channel giống stream, nhưng:
- **Hai chiều**: cùng một channel vừa đọc vừa ghi được (stream thì chỉ một chiều).
- Luôn làm việc **qua buffer**: channel ghi vào buffer khi đọc, và lấy dữ liệu từ buffer khi ghi.
- Một số channel hỗ trợ **non-blocking**.

| Channel | Dùng cho |
|---|---|
| `FileChannel` | File (luôn blocking). Hỗ trợ `transferTo` (zero-copy), khóa file, ánh xạ file vào bộ nhớ (`map`) |
| `SocketChannel` | Kết nối TCP phía client |
| `ServerSocketChannel` | Lắng nghe kết nối TCP phía server |
| `DatagramChannel` | UDP |

## Selector: một thread, nhiều kết nối

```mermaid
flowchart LR
  T["1 thread"] --> S["Selector"]
  S --> C1["Kết nối 1"]
  S --> C2["Kết nối 2"]
  S --> C3["Kết nối 3"]
  S --> CN["... kết nối N"]
```

1. Đặt channel ở chế độ non-blocking: `channel.configureBlocking(false)`.
2. Đăng ký channel với selector, kèm sự kiện quan tâm: `OP_ACCEPT` (có kết nối mới), `OP_READ` (có dữ liệu để đọc), `OP_WRITE`, `OP_CONNECT`.
3. Vòng lặp: `selector.select()` chặn cho tới khi **ít nhất một** channel sẵn sàng, rồi duyệt `selectedKeys()` để xử lý từng channel đó.

```java title="SelectorDemo.java"
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.channels.SelectionKey;
import java.nio.channels.Selector;
import java.nio.channels.ServerSocketChannel;
import java.nio.channels.SocketChannel;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

public class SelectorDemo {
    public static void main(String[] args) throws Exception {
        Selector selector = Selector.open();
        ServerSocketChannel server = ServerSocketChannel.open();
        server.bind(new InetSocketAddress("localhost", 0));      // cổng 0: hệ điều hành chọn cổng trống
        server.configureBlocking(false);
        server.register(selector, SelectionKey.OP_ACCEPT);
        int port = ((InetSocketAddress) server.getLocalAddress()).getPort();

        // 3 client gửi tin nhắn
        for (int i = 1; i <= 3; i++) {
            int id = i;
            Thread.ofVirtual().start(() -> {
                try (SocketChannel client = SocketChannel.open(new InetSocketAddress("localhost", port))) {
                    client.write(ByteBuffer.wrap(("xin chào từ client " + id).getBytes(StandardCharsets.UTF_8)));
                } catch (IOException e) {
                    throw new RuntimeException(e);
                }
            });
        }

        int received = 0;
        while (received < 3) {
            selector.select();                                   // chờ tới khi có channel sẵn sàng
            Iterator<SelectionKey> it = selector.selectedKeys().iterator();
            while (it.hasNext()) {
                SelectionKey key = it.next();
                it.remove();                                     // phải tự xóa, không selector sẽ báo lại
                if (key.isAcceptable()) {
                    SocketChannel conn = server.accept();
                    conn.configureBlocking(false);
                    conn.register(selector, SelectionKey.OP_READ, ByteBuffer.allocate(256)); // gắn buffer riêng cho kết nối
                } else if (key.isReadable()) {
                    SocketChannel conn = (SocketChannel) key.channel();
                    ByteBuffer buf = (ByteBuffer) key.attachment();
                    int n = conn.read(buf);
                    if (n == -1) {                               // client đã đóng kết nối: tin nhắn đầy đủ
                        buf.flip();
                        System.out.println("[" + Thread.currentThread().getName() + "] nhận: " + StandardCharsets.UTF_8.decode(buf));
                        conn.close();
                        received++;
                    }
                }
            }
        }
        server.close();
        selector.close();
        System.out.println("Một thread duy nhất đã phục vụ cả 3 kết nối");
    }
}
```

## NIO trong thực tế

Bạn hiếm khi viết code Selector bằng tay. Các framework làm việc đó cho bạn:

- **Netty**: framework mạng dựa trên NIO, nền tảng của rất nhiều hệ thống (gRPC Java, Elasticsearch, Cassandra, Spring WebFlux).
- **Tomcat**: từ Tomcat 8, connector mặc định là NIO. Một số ít thread dùng Selector để **chờ** request trên hàng nghìn kết nối keep-alive, rồi giao request đã sẵn sàng cho thread pool xử lý.
- **Spring WebFlux**: chạy trên Netty, dùng mô hình non-blocking hoàn toàn với số thread bằng số nhân CPU.

:::tip[Góc senior: virtual thread thay đổi bài toán]
Lý do chính để dùng NIO non-blocking là platform thread quá đắt, nên không thể dùng một thread cho mỗi kết nối. **Virtual thread** (Java 21) rất rẻ, nên ta có thể quay lại cách viết blocking đơn giản (một virtual thread cho mỗi kết nối) mà vẫn phục vụ được hàng triệu kết nối. Bên dưới, JVM tự dùng cơ chế non-blocking của hệ điều hành. Đây là lý do nhiều người cho rằng với Java 21, phần lớn ứng dụng không cần chuyển sang lập trình reactive nữa.
:::

## Tự kiểm tra

<details>
<summary>Gọi channel.read(buffer) rồi đọc ngay buffer.get() mà không flip() thì chuyện gì xảy ra?</summary>

`position` đang ở ngay sau byte cuối vừa ghi, nên `get()` đọc phần chưa có dữ liệu phía sau (thường là byte 0), hoặc ném `BufferUnderflowException` nếu buffer đã đầy. Phải `flip()` để đưa `position` về 0 và đặt `limit` tại cuối dữ liệu.
</details>

<details>
<summary>NIO có luôn nhanh hơn IO truyền thống không?</summary>

Không. Với ít kết nối hoặc đọc file tuần tự, IO truyền thống đơn giản hơn và có tốc độ tương đương. NIO có lợi khi có **rất nhiều kết nối đồng thời** mà phần lớn thời gian rảnh, hoặc khi cần các tính năng như zero-copy (`transferTo`) hay ánh xạ file vào bộ nhớ.
</details>

## Tóm tắt 30 giây

> IO truyền thống làm việc với stream và blocking, nên cần một thread cho mỗi kết nối. NIO làm việc với Buffer và Channel, hỗ trợ non-blocking, và dùng Selector để một thread theo dõi nhiều kết nối, chỉ xử lý những kết nối đã sẵn sàng. Buffer có capacity, position, limit, và phải `flip()` trước khi đọc dữ liệu vừa ghi vào. Thực tế dùng NIO qua Netty, Tomcat, WebFlux. Với Java 21, virtual thread cho phép viết code blocking đơn giản mà vẫn mở rộng được như NIO.

## Nguồn tham khảo

- [Jenkov: Java NIO Overview](https://jenkov.com/tutorials/java-nio/overview.html)
- [Jenkov: Java NIO Buffer](https://jenkov.com/tutorials/java-nio/buffers.html)
- [Jenkov: Java NIO Channel](https://jenkov.com/tutorials/java-nio/channels.html)
- [Jenkov: Java NIO Selector](https://jenkov.com/tutorials/java-nio/selectors.html)
- [Jenkov: Java NIO vs. IO](https://jenkov.com/tutorials/java-nio/nio-vs-io.html)
