---
title: try-catch-finally và try-with-resources
sidebar_label: try-catch-finally
description: Exception lan truyền qua call stack, thứ tự catch, multi-catch, finally và các bẫy với return, try-with-resources và suppressed exception.
tags: [exception]
---

## Câu hỏi tự hỏi

- Khi một exception được ném ra, JVM xử lý nó như thế nào?
- `finally` có luôn chạy không? Trường hợp nào không chạy?
- Trong `try` có `return`, trong `finally` cũng có `return` thì method trả về gì?
- try-with-resources hoạt động thế nào? Suppressed exception là gì?

## Bản chất: exception đi ngược lên call stack

Khi một method ném exception, JVM **dừng ngay** method đó và tìm khối `catch` phù hợp, đi **ngược lên call stack**: method hiện tại, rồi method đã gọi nó, rồi method gọi method đó... Nếu lên tới đỉnh stack (`main` hoặc `run` của thread) mà không ai bắt, thread đó kết thúc và stack trace được in ra.

```mermaid
flowchart BT
  C["readFile() ném IOException"] -->|không catch, lan lên| B["loadConfig()"]
  B -->|không catch, lan lên| A["main() có catch IOException"]
  A --> H["Xử lý lỗi, chương trình chạy tiếp"]
```

Một method có hai lựa chọn với exception: **bắt và xử lý** (`catch`), hoặc **để nó lan lên** (khai báo `throws` nếu là checked exception). Chỉ nên bắt khi bạn **thật sự làm được gì đó** với lỗi: thử lại, dùng giá trị mặc định, đổi sang exception có ý nghĩa hơn. Bắt chỉ để in ra rồi bỏ qua thì tệ hơn là để nó lan lên.

## try-catch-finally

```java
try {
    // code có thể ném exception
} catch (FileNotFoundException e) {   // cụ thể hơn đặt trước
    ...
} catch (IOException | SQLException e) { // multi-catch (Java 7+): cùng một cách xử lý
    ...
} finally {
    // luôn chạy, dù có exception hay không: dùng để dọn dẹp tài nguyên
}
```

- JVM thử các khối `catch` **từ trên xuống** và dùng khối **đầu tiên khớp**. Đặt `catch (Exception e)` trước `catch (IOException e)` sẽ bị lỗi biên dịch, vì khối thứ hai không bao giờ được chạy tới.
- Trong multi-catch, biến `e` là ngầm định `final`, và các kiểu trong đó không được có quan hệ cha con với nhau.

### `finally` và `return`: những bẫy kinh điển

```java title="FinallyDemo.java"
public class FinallyDemo {
    static int returnInTry() {
        int x = 1;
        try {
            return x;          // giá trị trả về (1) được "chốt" tại đây
        } finally {
            x = 99;            // đổi biến cục bộ không ảnh hưởng giá trị đã chốt
            System.out.println("finally vẫn chạy, x = " + x);
        }
    }

    @SuppressWarnings("finally")
    static int returnInFinally() {
        try {
            throw new RuntimeException("lỗi quan trọng");
        } finally {
            return -1;         // ❌ ghi đè giá trị trả về VÀ nuốt mất exception
        }
    }

    static StringBuilder returnObject() {
        StringBuilder sb = new StringBuilder("a");
        try {
            return sb;         // chốt ĐỊA CHỈ của object
        } finally {
            sb.append("b");    // sửa nội dung object: bên gọi THẤY thay đổi
        }
    }

    public static void main(String[] args) {
        System.out.println(returnInTry());      // 1
        System.out.println(returnInFinally());  // -1, exception biến mất không dấu vết
        System.out.println(returnObject());     // ab
    }
}
```

Quy tắc: khi gặp `return` trong `try`, giá trị trả về được tính và lưu lại **trước**, rồi `finally` mới chạy. Nếu `finally` tự `return` hoặc ném exception, nó **thay thế** hoàn toàn kết quả cũ.

:::caution[finally KHÔNG chạy khi nào?]
- Gọi `System.exit()` trong `try` hoặc `catch`.
- JVM bị dừng đột ngột (bị kill, mất điện, JVM crash).
- Code trong `try` chạy vô hạn hoặc thread bị treo vĩnh viễn.
- Thread chạy nó là daemon thread và JVM tắt.
:::

### Exception trong finally che mất exception gốc

**Exception được ném ra cuối cùng sẽ là exception lan lên. Mọi exception trước đó đều biến mất.** Đây là lỗi rất hay gặp với code dọn dẹp tài nguyên kiểu cũ:

```java
InputStream in = null;
try {
    in = new FileInputStream("missing.txt");  // ném FileNotFoundException
} finally {
    in.close();  // in vẫn là null → NullPointerException che mất FileNotFoundException
}
```

Khi đọc log bạn chỉ thấy NPE, và mất cả buổi mới tìm ra nguyên nhân thật là thiếu file. try-with-resources giải quyết đúng vấn đề này.

## try-with-resources (Java 7+)

Mọi object cài đặt `AutoCloseable` (hoặc `Closeable`) đều có thể khai báo trong ngoặc của `try`. JVM **tự gọi `close()`** khi ra khỏi khối, dù có exception hay không.

```java title="TryWithResourcesDemo.java"
public class TryWithResourcesDemo {
    static class Resource implements AutoCloseable {
        private final String name;
        private final boolean failOnClose;

        Resource(String name, boolean failOnClose) {
            this.name = name;
            this.failOnClose = failOnClose;
            System.out.println("Mở " + name);
        }

        void use() { throw new IllegalStateException("Lỗi khi dùng " + name); }

        @Override
        public void close() {
            System.out.println("Đóng " + name);
            if (failOnClose) throw new IllegalStateException("Lỗi khi đóng " + name);
        }
    }

    public static void main(String[] args) {
        try (Resource db = new Resource("DB", false);
             Resource file = new Resource("File", true)) {   // đóng theo thứ tự NGƯỢC: File rồi DB
            file.use();
        } catch (IllegalStateException e) {
            System.out.println("Exception chính: " + e.getMessage());
            for (Throwable s : e.getSuppressed()) {           // exception lúc close không bị mất
                System.out.println("Bị suppressed: " + s.getMessage());
            }
        }
    }
}
```

Kết quả:

```
Mở DB
Mở File
Đóng File
Đóng DB
Exception chính: Lỗi khi dùng File
Bị suppressed: Lỗi khi đóng File
```

Ba điều cần nhớ:
1. **Đóng theo thứ tự ngược** với lúc mở, vì tài nguyên mở sau thường phụ thuộc tài nguyên mở trước (ví dụ `ResultSet` phụ thuộc `Statement`, `Statement` phụ thuộc `Connection`).
2. **Exception trong `try` là exception chính.** Exception khi `close()` không che mất nó, mà được gắn vào dưới dạng **suppressed** (lấy ra bằng `getSuppressed()`).
3. `close()` chạy **trước** khối `catch` và `finally` của chính câu lệnh try đó.

Từ Java 9, có thể dùng biến đã khai báo bên ngoài, miễn là biến đó `final` hoặc effectively final:

```java
Connection conn = dataSource.getConnection();
try (conn) { ... }
```

:::tip[Áp dụng thực tế]
Mọi thứ có `close()` đều nên mở bằng try-with-resources: file, stream, `Connection`, `PreparedStatement`, `ResultSet`, `Scanner`, `ExecutorService` (Java 19+), `Stream` mở từ `Files.lines(...)`. Trong Spring bạn ít phải tự làm việc này, vì `JdbcTemplate` hay `EntityManager` đã quản lý tài nguyên giúp bạn.
:::

## Tự kiểm tra

<details>
<summary>Một try có thể không có catch không?</summary>

Có. Cú pháp hợp lệ gồm `try-catch`, `try-finally`, `try-catch-finally`, và try-with-resources thì có thể đứng một mình không cần `catch` hay `finally`.
</details>

<details>
<summary>Trong catch ta throw một exception mới, finally cũng throw một exception khác. Bên gọi nhận được exception nào?</summary>

Exception từ `finally`. Exception ném ra trong `catch` bị mất hoàn toàn, kể cả không có trong suppressed. Chỉ try-with-resources mới tự gắn suppressed. Vì vậy code trong `finally` phải không bao giờ ném exception.
</details>

<details>
<summary>Tại sao trong try-with-resources, exception lúc close() lại là suppressed chứ không phải exception chính?</summary>

Vì exception trong thân `try` thường mới là **nguyên nhân gốc**, còn lỗi lúc đóng thường là hệ quả của lỗi đó. Giữ exception gốc làm exception chính giúp debug đúng hướng, mà vẫn không làm mất thông tin về lỗi lúc đóng.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="NestedPredict.java"
public class NestedPredict {
    static void step(int n) {
        try {
            System.out.print("A");
            if (n == 1) throw new IllegalStateException("một");
            if (n == 2) throw new IllegalArgumentException("hai");
            System.out.print("B");
        } catch (IllegalStateException e) {
            System.out.print("C");
            throw new RuntimeException("từ catch", e);
        } finally {
            System.out.print("D");
        }
        System.out.print("E");
    }

    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) {
            try {
                step(i);
                System.out.println(" ok");
            } catch (RuntimeException e) {
                System.out.println(" " + e.getMessage());
            }
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
ABDE ok
ACD từ catch
AD hai
```

- `n = 0`: không lỗi, chạy hết `try`, `finally`, rồi phần sau.
- `n = 1`: vào `catch`, `catch` ném exception mới. `D` in ra **trước** khi exception đó ra khỏi method, còn `E` không chạy.
- `n = 2`: không `catch` nào khớp, nhưng `finally` vẫn chạy.
</details>

### 2. Sửa lỗi

Khi tạo `output` bị lỗi, `input` không bao giờ được đóng. Sửa bằng try-with-resources.

```java title="ResourceLeak.java"
public class ResourceLeak {
    static class Resource implements AutoCloseable {
        final String name;
        Resource(String name, boolean fail) {
            if (fail) throw new IllegalStateException("Không mở được " + name);
            this.name = name;
            System.out.println("Mở " + name);
        }
        @Override public void close() { System.out.println("Đóng " + name); }
    }

    static void copy() {
        Resource input = new Resource("input", false);
        Resource output = new Resource("output", true);
        try {
            System.out.println("Đang chép");
        } finally {
            output.close();
            input.close();
        }
    }

    public static void main(String[] args) {
        try {
            copy();
        } catch (IllegalStateException e) {
            System.out.println("Lỗi: " + e.getMessage());
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Exception xảy ra **trước khi vào `try`**, nên `finally` không được tính tới. Ngay cả khi mở được cả hai, nếu `output.close()` ném lỗi thì `input.close()` cũng bị bỏ qua. Try-with-resources đóng mọi resource đã mở thành công, trong cả hai trường hợp.

```java
try (Resource input = new Resource("input", false);
     Resource output = new Resource("output", true)) {
    System.out.println("Đang chép");
}
```
</details>

### 3. Tự viết

Viết `Stopwatch` dùng được trong try-with-resources: khi đóng thì ghi lại tên và thời gian đã trôi qua. Đóng hai lần chỉ ghi một lần.

```java title="StopwatchDemo.java"
import java.util.ArrayList;
import java.util.List;
import java.util.function.LongSupplier;

public class StopwatchDemo {
    static final List<String> log = new ArrayList<>();

    static class Stopwatch implements AutoCloseable {
        Stopwatch(String name, LongSupplier clock) { }    // TODO
        @Override public void close() { }                 // TODO: log.add("tên: 30 ms")
    }

    public static void main(String[] args) {
        long[] now = {1000};
        try (Stopwatch s = new Stopwatch("đọc file", () -> now[0])) {
            now[0] += 30;
        }
        check("ghi thời gian", List.of("đọc file: 30 ms"), log);

        log.clear();
        try (Stopwatch s = new Stopwatch("lỗi", () -> now[0])) {
            now[0] += 5;
            throw new IllegalStateException("hỏng");
        } catch (IllegalStateException e) {
            log.add("bắt được");
        }
        check("vẫn ghi khi có lỗi, trước khi vào catch", List.of("lỗi: 5 ms", "bắt được"), log);

        log.clear();
        Stopwatch twice = new Stopwatch("hai lần", () -> now[0]);
        twice.close();
        twice.close();
        check("đóng hai lần chỉ ghi một lần", 1, log.size());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Lấy giờ bắt đầu trong constructor, lấy giờ kết thúc trong `close()`.
- Khai báo `close()` không có `throws`, để bên gọi không phải bắt `Exception`.
</details>

<details>
<summary>Lời giải</summary>

Resource được đóng **trước** khi vào `catch`. Việc đóng nhiều lần không gây lỗi là điều tài liệu của `AutoCloseable` khuyến nghị.

```java
private final String name;
private final LongSupplier clock;
private final long start;
private boolean closed = false;

Stopwatch(String name, LongSupplier clock) {
    this.name = name;
    this.clock = clock;
    this.start = clock.getAsLong();
}
@Override public void close() {
    if (closed) return;
    closed = true;
    log.add(name + ": " + (clock.getAsLong() - start) + " ms");
}
```
</details>

## Tóm tắt 30 giây

> Exception lan ngược lên call stack cho tới khi gặp `catch` phù hợp. Các `catch` được thử từ trên xuống, nên exception cụ thể phải đặt trước. `finally` luôn chạy trừ khi gọi `System.exit` hoặc JVM dừng đột ngột. Không được `return` hay ném exception trong `finally`, vì nó sẽ che mất kết quả và exception gốc. Mọi thứ cài đặt `AutoCloseable` nên mở bằng try-with-resources: tài nguyên được đóng theo thứ tự ngược, và exception lúc đóng được giữ lại dưới dạng suppressed.

## Nguồn tham khảo

- [Jenkov: Basic try-catch-finally Exception Handling in Java](https://jenkov.com/tutorials/java-exception-handling/basic-try-catch-finally.html)
- [Jenkov: Java Try With Resources](https://jenkov.com/tutorials/java-exception-handling/try-with-resources.html)
- [Jenkov: Catching Multiple Exceptions in Java 7](https://jenkov.com/tutorials/java-exception-handling/catching-multiple-exceptions.html)
- [Jenkov: Fail Safe Exception Handling](https://jenkov.com/tutorials/java-exception-handling/fail-safe-exception-handling.html)
