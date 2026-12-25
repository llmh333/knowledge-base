---
title: "Buffered stream và Decorator pattern"
sidebar_label: Buffered và Decorator
description: Vì sao buffered stream nhanh hơn, BufferedReader đọc từng dòng, flush, cách các stream lồng vào nhau theo Decorator pattern, xử lý exception khi làm việc với IO.
tags: [io, design-pattern, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `BufferedInputStream` giúp gì? Tại sao nó nhanh hơn?
- Java IO áp dụng design pattern nào? Giải thích.
- Ghi file bằng `BufferedWriter` mà file trống thì có thể do đâu?

## Vì sao cần buffer?

Mỗi lần gọi `read()` trên `FileInputStream` là một lần **gọi xuống hệ điều hành** (system call), tốn chi phí hơn rất nhiều so với một lời gọi method thường. Đọc file 1 MB từng byte một nghĩa là khoảng một triệu system call.

**Buffered stream** giữ một mảng đệm trong bộ nhớ (mặc định **8 KB**). Lần đầu `read()`, nó đọc luôn 8 KB từ hệ điều hành vào mảng đệm. Các lần `read()` sau chỉ lấy dữ liệu từ mảng trong bộ nhớ, cho tới khi hết mới đọc tiếp. Một triệu system call giảm còn khoảng 128 lần.

Ghi cũng vậy: `BufferedOutputStream`/`BufferedWriter` gom dữ liệu vào mảng đệm, đầy mới ghi xuống một lần.

```java title="BufferedDemo.java"
import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.FileInputStream;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.BufferedInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

public class BufferedDemo {
    public static void main(String[] args) throws IOException {
        Path file = Files.createTempFile("demo", ".txt");
        try {
            // Ghi văn bản qua BufferedWriter
            try (BufferedWriter writer = new BufferedWriter(new FileWriter(file.toFile(), StandardCharsets.UTF_8))) {
                for (int i = 1; i <= 100_000; i++) {
                    writer.write("dòng " + i);
                    writer.newLine();
                }
            }   // close() tự gọi flush(): dữ liệu còn trong buffer được ghi xuống

            // Đọc từng dòng: tiện nhất cho file văn bản
            try (BufferedReader reader = new BufferedReader(new FileReader(file.toFile(), StandardCharsets.UTF_8))) {
                System.out.println("dòng đầu: " + reader.readLine());
                long remaining = reader.lines().count();   // Java 8: Stream các dòng còn lại
                System.out.println("còn lại " + remaining + " dòng");
            }

            // So sánh tốc độ: đọc từng byte có và không có buffer
            System.out.println("không buffer: " + timeRead(new FileInputStream(file.toFile())) + " ms");
            System.out.println("có buffer:    " + timeRead(new BufferedInputStream(new FileInputStream(file.toFile()))) + " ms");
        } finally {
            Files.deleteIfExists(file);
        }
    }

    static long timeRead(InputStream in) throws IOException {
        long start = System.nanoTime();
        try (in) {                       // Java 9: dùng biến đã có trong try-with-resources
            while (in.read() != -1) { }  // cố tình đọc từng byte
        }
        return (System.nanoTime() - start) / 1_000_000;
    }
}
```

Trên máy thường, bản không có buffer chậm hơn vài chục lần.

:::caution[Bẫy: quên flush hoặc close]
Dữ liệu ghi vào `BufferedWriter` nằm trong bộ nhớ cho tới khi buffer đầy, khi gọi `flush()`, hoặc khi `close()`. Nếu chương trình kết thúc mà không đóng writer, phần dữ liệu cuối cùng (có khi là toàn bộ file nhỏ) **không bao giờ được ghi xuống**. Luôn dùng try-with-resources. Với dữ liệu cần gửi đi ngay (ví dụ một dòng tin nhắn qua socket), gọi `flush()` sau khi ghi.
:::

## Decorator pattern: lồng các stream vào nhau

Để ý cách tạo stream: `new BufferedReader(new InputStreamReader(new FileInputStream(file), UTF_8))`. Mỗi lớp **bọc** lớp bên trong và **thêm một khả năng**, nhưng vẫn có **cùng kiểu** với lớp được bọc:

```mermaid
flowchart LR
  F["FileInputStream<br/>đọc byte từ file"] --> I["InputStreamReader<br/>+ giải mã byte thành ký tự"] --> B["BufferedReader<br/>+ buffer, + readLine()"]
```

Đây chính là **Decorator pattern**: thêm hành vi cho object bằng cách bọc nó trong một object khác cùng interface, thay vì tạo lớp con cho mọi tổ hợp. Nhờ vậy có thể ghép tùy ý:

```java
// Đọc số nguyên từ file nén, có buffer
DataInputStream in = new DataInputStream(
        new BufferedInputStream(
                new GZIPInputStream(
                        new FileInputStream("data.bin.gz"))));
```

Nếu dùng kế thừa, ta phải có các lớp như `BufferedGzipDataFileInputStream` cho từng tổ hợp, số lớp sẽ bùng nổ. Trong Java IO, `FilterInputStream`/`FilterOutputStream` là lớp cha của các decorator: chúng giữ tham chiếu tới stream bên trong và chuyển tiếp mọi lời gọi tới nó.

Ghi chú: **đóng lớp ngoài cùng là đủ**. `close()` của decorator sẽ đóng stream bên trong.

:::tip[Liên hệ thực tế]
Decorator xuất hiện ở nhiều nơi khác: `Collections.unmodifiableList(list)`, `Collections.synchronizedMap(map)`, và trong Spring, các proxy thêm transaction, cache, bảo mật quanh bean của bạn cũng dựa trên ý tưởng bọc object để thêm hành vi.
:::

## Xử lý exception khi làm việc với IO

Gần như mọi method IO đều ném `IOException` (checked), vì thao tác với thế giới bên ngoài luôn có thể thất bại: file không tồn tại, hết dung lượng đĩa, mất kết nối.

Jenkov chỉ ra cái bẫy của cách viết trước Java 7: đóng stream trong `finally`, nhưng `close()` cũng ném `IOException`, nên exception từ `close()` có thể **đè mất** exception gốc trong khối `try`. Try-with-resources giải quyết đúng vấn đề này bằng suppressed exception.

```java
// Trước Java 7: dài, dễ sai
InputStream in = null;
try {
    in = new FileInputStream(path);
    // ...
} finally {
    if (in != null) {
        try { in.close(); } catch (IOException ignored) { }
    }
}

// Java 7+
try (InputStream in = new FileInputStream(path)) {
    // ...
}
```

Một số lưu ý:
- `FileNotFoundException` là lớp con của `IOException`. Bắt nó riêng nếu muốn thông báo lỗi rõ hơn.
- Trong ứng dụng web, thường bọc `IOException` thành exception nghiệp vụ hoặc `UncheckedIOException` (Java 8) để không phải khai báo `throws` ở mọi tầng.

## Tự kiểm tra

<details>
<summary>Bọc BufferedInputStream quanh một ByteArrayInputStream có giúp nhanh hơn không?</summary>

Gần như không. `ByteArrayInputStream` đọc từ mảng trong bộ nhớ, không có system call nào, nên không có gì để buffer giảm bớt. Buffer chỉ có lợi khi nguồn hoặc đích là file, mạng, hay những gì tốn chi phí cho mỗi lần đọc và ghi.
</details>

<details>
<summary>Khác nhau giữa Decorator và kế thừa khi thêm tính năng là gì?</summary>

Kế thừa thêm tính năng lúc **biên dịch** và cố định cho cả class. Muốn có mọi tổ hợp tính năng thì cần một lớp con cho mỗi tổ hợp. Decorator thêm tính năng lúc **chạy**, bằng cách bọc từng object, và có thể ghép các lớp bọc theo thứ tự tùy ý.
</details>

## Tóm tắt 30 giây

> Buffered stream giữ một mảng đệm (mặc định 8 KB) để gom nhiều lần đọc và ghi nhỏ thành ít lần gọi xuống hệ điều hành, nên nhanh hơn rất nhiều. `BufferedReader.readLine()` là cách tiện nhất để đọc văn bản theo dòng. Khi ghi phải `flush()` hoặc `close()`, không thì dữ liệu cuối bị mất. Java IO dùng Decorator pattern: các stream bọc lẫn nhau, mỗi lớp thêm một khả năng (buffer, giải mã, nén, đọc kiểu dữ liệu), và đóng lớp ngoài cùng là đủ.

## Nguồn tham khảo

- [Jenkov: Java BufferedInputStream](https://jenkov.com/tutorials/java-io/bufferedinputstream.html)
- [Jenkov: Java BufferedReader](https://jenkov.com/tutorials/java-io/bufferedreader.html)
- [Jenkov: Java IO: FilterInputStream](https://jenkov.com/tutorials/java-io/filterinputstream.html)
- [Jenkov: Java IO: Exception Handling](https://jenkov.com/tutorials/java-io/io-exception-handling.html)
