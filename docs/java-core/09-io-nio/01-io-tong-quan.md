---
title: "Java IO: byte stream và character stream"
sidebar_label: Tổng quan Java IO
description: Nguồn và đích dữ liệu, InputStream/OutputStream đọc byte, Reader/Writer đọc ký tự, encoding và UTF-8, cầu nối InputStreamReader, đọc theo từng byte so với theo mảng, try-with-resources.
tags: [io]
---

## Câu hỏi tự hỏi

- Byte stream và character stream khác nhau thế nào? Khi nào dùng cái nào?
- `InputStreamReader` dùng để làm gì?
- Tại sao đọc file mà không chỉ định encoding có thể bị lỗi font tiếng Việt?
- Đóng stream đúng cách như thế nào?

## Bản chất: dữ liệu chảy từ nguồn tới đích

Java IO xoay quanh khái niệm **stream** (luồng dữ liệu): một dãy dữ liệu chảy **một chiều**, đọc **tuần tự** từ đầu tới cuối, không quay lại được (khác với mảng truy cập được theo chỉ số).

- **Nguồn** (đọc vào): file, kết nối mạng, mảng byte trong bộ nhớ, bàn phím (`System.in`), output của tiến trình khác.
- **Đích** (ghi ra): file, kết nối mạng, mảng byte, màn hình (`System.out`).

:::note
Stream của IO **không liên quan** tới Stream API ở phần 7. Hai khái niệm chỉ trùng tên.
:::

## Hai họ class: byte và ký tự

| | Byte stream | Character stream |
|---|---|---|
| Đơn vị | `byte` (8 bit) | `char` (ký tự Unicode) |
| Class gốc đọc | `InputStream` | `Reader` |
| Class gốc ghi | `OutputStream` | `Writer` |
| Dùng cho | Dữ liệu nhị phân: ảnh, PDF, file zip, dữ liệu mạng | **Văn bản**: `.txt`, `.csv`, `.json`, `.html` |
| Cài đặt cho file | `FileInputStream`, `FileOutputStream` | `FileReader`, `FileWriter` |
| Cài đặt cho bộ nhớ | `ByteArrayInputStream`... | `StringReader`, `StringWriter` |
| Có buffer | `BufferedInputStream`... | `BufferedReader`, `BufferedWriter` |

**Tại sao cần hai họ?** File trên đĩa và dữ liệu trên mạng chỉ là các **byte**. Một ký tự có thể chiếm **nhiều byte** tùy encoding: chữ `a` chiếm 1 byte trong UTF-8, nhưng chữ `ệ` chiếm **3 byte**. Reader và Writer lo việc chuyển đổi giữa byte và ký tự theo một **encoding** (charset), để bạn làm việc với ký tự mà không phải tự giải mã từng byte.

## Encoding: nguồn gốc của lỗi font

Chuyển ký tự thành byte gọi là **encode** (mã hóa), chuyển byte thành ký tự gọi là **decode** (giải mã). Phải dùng **cùng một encoding** ở cả hai đầu. Ghi bằng UTF-8 mà đọc bằng ISO-8859-1 thì "Việt Nam" sẽ thành một chuỗi ký tự lạ.

- Trước **Java 18**, `FileReader`, `FileWriter`, `String.getBytes()`... dùng **encoding mặc định của hệ điều hành** (trên Windows thường là Cp1252), nên cùng một code chạy đúng trên Linux nhưng lỗi font trên Windows.
- Từ **Java 18** (JEP 400), encoding mặc định là **UTF-8** trên mọi hệ điều hành.
- Dù dùng Java mấy, nên **ghi rõ encoding**: `new InputStreamReader(in, StandardCharsets.UTF_8)`, `Files.readString(path, UTF_8)`.

## Cầu nối giữa hai họ

- **`InputStreamReader`**: bọc một `InputStream` (byte) thành `Reader` (ký tự), có giải mã theo encoding.
- **`OutputStreamWriter`**: bọc một `OutputStream` thành `Writer`.

Dùng khi bạn chỉ có byte stream nhưng nội dung là văn bản, ví dụ `System.in`, `socket.getInputStream()`, hoặc body của một HTTP response.

```java title="IoBasicsDemo.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public class IoBasicsDemo {
    public static void main(String[] args) throws IOException {
        String text = "Việt";
        byte[] utf8 = text.getBytes(StandardCharsets.UTF_8);
        System.out.println(text.length() + " ký tự, " + utf8.length + " byte UTF-8"); // 4 ký tự, 6 byte
        System.out.println(Arrays.toString(utf8));            // chữ ệ chiếm 3 byte

        // Giải mã sai encoding: lỗi font
        System.out.println(new String(utf8, StandardCharsets.ISO_8859_1));

        // Đọc từng byte: read() trả về 0..255, hoặc -1 khi hết dữ liệu
        try (InputStream in = new ByteArrayInputStream(utf8)) {
            int b, count = 0;
            while ((b = in.read()) != -1) count++;
            System.out.println("đọc được " + count + " byte");
        }

        // Đọc theo ký tự qua cầu nối InputStreamReader
        try (Reader reader = new InputStreamReader(new ByteArrayInputStream(utf8), StandardCharsets.UTF_8)) {
            int c;
            StringBuilder sb = new StringBuilder();
            while ((c = reader.read()) != -1) sb.append((char) c).append('|');
            System.out.println(sb);                           // V|i|ệ|t|
        }

        // Đọc theo mảng: nhanh hơn nhiều so với từng byte
        try (InputStream in = new ByteArrayInputStream(new byte[10_000]);
             OutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int n, total = 0;
            while ((n = in.read(buffer)) != -1) {             // n = số byte THỰC SỰ đọc được
                out.write(buffer, 0, n);                      // chỉ ghi n byte, không phải cả buffer
                total += n;
            }
            System.out.println("copy " + total + " byte");
        }

        // Java 9+: copy cả stream bằng một dòng
        try (InputStream in = new ByteArrayInputStream(utf8); var out = new ByteArrayOutputStream()) {
            in.transferTo(out);
            System.out.println(out.toString(StandardCharsets.UTF_8));
        }
    }
}
```

:::caution[Bẫy thường gặp]
- `read()` trả về `int` chứ không phải `byte`, vì cần thêm giá trị **-1** để báo hết dữ liệu (một byte chỉ có 256 giá trị, từ 0 tới 255).
- `read(buffer)` **không đảm bảo đọc đầy buffer**. Nó trả về số byte thực sự đọc được, và với mạng thì số này thường nhỏ hơn kích thước buffer. Luôn dùng giá trị trả về, như `out.write(buffer, 0, n)`.
- Đọc hoặc ghi **từng byte một** trên file là cực chậm, vì mỗi lần là một lời gọi xuống hệ điều hành. Đọc theo mảng hoặc dùng buffered stream (bài sau).
:::

## Đóng stream: try-with-resources

Stream giữ tài nguyên của hệ điều hành (file handle, socket). Quên đóng thì sẽ **rò rỉ tài nguyên**, lâu dần hết số file được phép mở ("Too many open files"). Từ Java 7, dùng **try-with-resources**: mọi object `AutoCloseable` khai báo trong ngoặc sẽ được đóng tự động, theo **thứ tự ngược** với lúc mở, kể cả khi có exception.

```java
try (InputStream in = new FileInputStream("a.txt");
     OutputStream out = new FileOutputStream("b.txt")) {
    in.transferTo(out);
}   // out đóng trước, rồi tới in
```

Nếu cả khối `try` lẫn `close()` cùng ném exception, exception của khối `try` được giữ lại, còn exception của `close()` được gắn vào dưới dạng **suppressed exception** (`e.getSuppressed()`). Xem thêm ở bài [try-catch-finally](../04-exception/01-try-catch-finally.md).

## Bảng tổng quan các class

| Mục đích | Byte | Ký tự |
|---|---|---|
| File | `FileInputStream` / `FileOutputStream` | `FileReader` / `FileWriter` |
| Mảng trong bộ nhớ | `ByteArrayInputStream` / `ByteArrayOutputStream` | `CharArrayReader` / `StringReader` / `StringWriter` |
| Buffer | `BufferedInputStream` / `BufferedOutputStream` | `BufferedReader` / `BufferedWriter` |
| Kiểu dữ liệu nguyên thủy | `DataInputStream` / `DataOutputStream` | |
| Object | `ObjectInputStream` / `ObjectOutputStream` | |
| In có định dạng | `PrintStream` (`System.out`) | `PrintWriter` |
| Truyền giữa các thread | `PipedInputStream` / `PipedOutputStream` | `PipedReader` / `PipedWriter` |

Với file, trong code mới thường dùng class `Files` của NIO (bài [Path và Files](./05-path-files.md)), ngắn gọn hơn nhiều.

## Tự kiểm tra

<details>
<summary>Đọc một file ảnh PNG bằng FileReader rồi ghi lại bằng FileWriter thì sao?</summary>

File ảnh bị hỏng. Reader cố giải mã các byte nhị phân thành ký tự theo encoding, những dãy byte không hợp lệ bị thay bằng ký tự thay thế, nên khi ghi lại thì các byte đã khác. Dữ liệu nhị phân phải dùng byte stream.
</details>

<details>
<summary>"Xin chào".length() trả về 8. Chuỗi này chiếm bao nhiêu byte khi encode bằng UTF-8?</summary>

10 byte. Chữ `à` chiếm 2 byte trong UTF-8, 7 ký tự ASCII còn lại mỗi ký tự 1 byte. Số ký tự và số byte là hai chuyện khác nhau.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ReadPredict.java"
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public class ReadPredict {
    public static void main(String[] args) throws IOException {
        InputStream one = new ByteArrayInputStream(new byte[]{(byte) 200});
        int b = one.read();
        System.out.println(b + " " + (byte) b + " " + one.read());                 // (1)

        InputStream in = new ByteArrayInputStream("abcdef".getBytes(StandardCharsets.UTF_8));
        byte[] buffer = new byte[4];
        System.out.println(in.read(buffer) + " " + new String(buffer, StandardCharsets.UTF_8)); // (2)
        System.out.println(in.read(buffer) + " " + new String(buffer, StandardCharsets.UTF_8)); // (3)
        System.out.println(in.read(buffer));                                       // (4)

        byte[] ascii = "Việt".getBytes(StandardCharsets.US_ASCII);
        System.out.println(ascii.length + " " + new String(ascii, StandardCharsets.UTF_8));     // (5)
        System.out.println("😀".length() + " " + "😀".getBytes(StandardCharsets.UTF_8).length);  // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
200 -56 -1
4 abcd
2 efcd
-1
4 Vi?t
2 4
```

- (1) `read()` trả về 0 tới 255. Ép sang `byte` thì 200 thành -56, vì `byte` có dấu.
- (3) Lần hai chỉ đọc được 2 byte. Hai ô cuối vẫn là dữ liệu **cũ** của lần trước, nên phải dùng đúng số byte đã đọc.
- (5) ASCII không có chữ `ệ` nên thay bằng `?`. Dữ liệu mất hẳn, không khôi phục được.
- (6) Emoji chiếm 2 `char` trong Java và 4 byte trong UTF-8.
</details>

### 2. Sửa lỗi

Văn bản tiếng Việt bị lỗi font ở vài chỗ ngẫu nhiên, dù đã dùng đúng UTF-8.

```java title="BrokenChunks.java"
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public class BrokenChunks {
    static String readAll(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        byte[] buffer = new byte[4];
        int n;
        while ((n = in.read(buffer)) != -1) {
            sb.append(new String(buffer, 0, n, StandardCharsets.UTF_8));
        }
        return sb.toString();
    }

    public static void main(String[] args) throws IOException {
        String text = "Tiếng Việt";
        String result = readAll(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
        System.out.println(result.equals(text) ? "Đọc đúng" : "Bị hỏng ký tự");
    }
}
```

<details>
<summary>Lời giải</summary>

Chữ `ế` chiếm 3 byte. Khi buffer kết thúc ở giữa chữ, mỗi nửa được giải mã riêng và hỏng cả hai. `InputStreamReader` nhớ phần byte còn dở để ghép với lần đọc sau.

Với buffer 8192 byte, lỗi này chỉ xuất hiện ở file dài, nên test với chuỗi ngắn không phát hiện được.

```java
import java.io.InputStreamReader;
import java.io.Reader;

Reader reader = new InputStreamReader(in, StandardCharsets.UTF_8);
char[] buffer = new char[4];
int n;
while ((n = reader.read(buffer)) != -1) {
    sb.append(buffer, 0, n);
}
```
</details>

### 3. Tự viết

Viết `copyLimited`: chép từ `in` sang `out`, trả về số byte. Vượt quá `max` byte thì ném `IOException`, dùng để chặn file upload quá lớn.

```java title="CopyLimited.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;

public class CopyLimited {
    static long copyLimited(InputStream in, OutputStream out, long max) throws IOException {
        return -1;    // TODO
    }

    /** Giả lập mạng chậm: mỗi lần chỉ trả về tối đa 7 byte. */
    static InputStream slow(byte[] data) {
        return new ByteArrayInputStream(data) {
            @Override public synchronized int read(byte[] b, int off, int len) { return super.read(b, off, Math.min(len, 7)); }
        };
    }

    static String tooBig(byte[] data, long max) {
        try {
            copyLimited(slow(data), new ByteArrayOutputStream(), max);
            return "không lỗi";
        } catch (IOException e) {
            return "bị chặn";
        }
    }

    public static void main(String[] args) throws IOException {
        byte[] data = new byte[20_000];
        for (int i = 0; i < data.length; i++) data[i] = (byte) i;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        check("số byte", 20_000L, copyLimited(slow(data), out, 20_000));
        check("nội dung giống hệt", true, Arrays.equals(data, out.toByteArray()));
        check("vượt 1 byte", "bị chặn", tooBig(data, 19_999));
        check("stream rỗng", 0L, copyLimited(slow(new byte[0]), out, 10));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Luôn dùng giá trị trả về của `read`. Nó có thể nhỏ hơn kích thước buffer dù chưa hết dữ liệu.
</details>

<details>
<summary>Lời giải</summary>

Kiểm tra trong lúc đọc, không tin vào kích thước mà client khai báo. Nếu đọc hết vào bộ nhớ rồi mới kiểm tra thì file lớn đã kịp gây `OutOfMemoryError`.

```java
byte[] buffer = new byte[8192];
long total = 0;
int n;
while ((n = in.read(buffer)) != -1) {
    total += n;
    if (total > max) throw new IOException("Vượt quá " + max + " byte");
    out.write(buffer, 0, n);
}
return total;
```
</details>

## Tóm tắt 30 giây

> Java IO đọc và ghi dữ liệu theo stream: tuần tự, một chiều. Byte stream (`InputStream`/`OutputStream`) dành cho dữ liệu nhị phân, character stream (`Reader`/`Writer`) dành cho văn bản và lo việc chuyển đổi byte và ký tự theo encoding. `InputStreamReader`/`OutputStreamWriter` là cầu nối giữa hai họ. Luôn ghi rõ encoding UTF-8, đọc theo mảng thay vì từng byte, và đóng stream bằng try-with-resources.

## Nguồn tham khảo

- [Jenkov: Java IO Overview](https://jenkov.com/tutorials/java-io/overview.html)
- [Jenkov: Java IO: Streams](https://jenkov.com/tutorials/java-io/streams.html)
- [Jenkov: Java IO: Readers and Writers](https://jenkov.com/tutorials/java-io/readers-writers.html)
- [Jenkov: Java InputStream](https://jenkov.com/tutorials/java-io/inputstream.html)
- [Jenkov: Java Reader](https://jenkov.com/tutorials/java-io/reader.html)
