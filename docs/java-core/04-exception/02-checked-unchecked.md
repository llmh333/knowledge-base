---
title: Checked vs unchecked exception
sidebar_label: Checked vs unchecked
description: Cây phân cấp Throwable, Error, checked và unchecked exception, cuộc tranh luận checked exception, thiết kế hệ thống exception riêng, @Transactional rollback.
tags: [exception]
---

## Câu hỏi tự hỏi

- Checked và unchecked exception khác nhau thế nào? Cho ví dụ mỗi loại.
- `Error` khác `Exception` thế nào? Có nên `catch (Throwable t)` không?
- Khi tự định nghĩa exception, nên kế thừa `Exception` hay `RuntimeException`?
- Mặc định `@Transactional` rollback với loại exception nào?

## Cây phân cấp `Throwable`

```mermaid
flowchart TB
  T[Throwable] --> E[Error<br/>lỗi nghiêm trọng của JVM]
  T --> X[Exception]
  X --> C["Checked exception<br/>IOException, SQLException,<br/>InterruptedException..."]
  X --> R["RuntimeException<br/>(unchecked)"]
  R --> R1["NullPointerException<br/>IllegalArgumentException<br/>IllegalStateException<br/>IndexOutOfBoundsException..."]
  E --> E1["OutOfMemoryError<br/>StackOverflowError<br/>NoClassDefFoundError"]
```

| Loại | Kế thừa từ | Trình biên dịch có bắt xử lý không | Ý nghĩa |
|---|---|---|---|
| **Checked** | `Exception` (nhưng không phải `RuntimeException`) | **Có**: phải `catch` hoặc khai báo `throws` | Lỗi từ môi trường bên ngoài mà chương trình đúng vẫn có thể gặp: mất mạng, thiếu file, database chết |
| **Unchecked** | `RuntimeException` | Không | Thường là **lỗi lập trình**: truyền `null`, sai chỉ số, sai trạng thái |
| **Error** | `Error` | Không | JVM gặp sự cố nghiêm trọng, ứng dụng gần như không thể tự phục hồi |

:::caution[Không bắt Error và Throwable]
`catch (Throwable t)` hay `catch (Error e)` sẽ bắt luôn cả `OutOfMemoryError` và `StackOverflowError`. Khi đó JVM đang ở trạng thái không ổn định, cố chạy tiếp chỉ làm mọi thứ tệ hơn. Chỉ bắt `Throwable` ở ranh giới ngoài cùng (ví dụ thread pool) để **ghi log rồi để nó chết**, không bao giờ để "nuốt" lỗi.
:::

## Checked exception: trình biên dịch ép bạn xử lý

```java title="CheckedUncheckedDemo.java"
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

public class CheckedUncheckedDemo {
    // Checked: bắt buộc khai báo throws, và bên gọi bắt buộc xử lý
    static String readConfig(String path) throws IOException {
        if (path.isBlank()) throw new IOException("Không tìm thấy file cấu hình");
        return "port=8080";
    }

    // Unchecked: không cần khai báo gì
    static int parsePort(String value) {
        if (value == null) throw new IllegalArgumentException("value không được null");
        return Integer.parseInt(value);   // có thể ném NumberFormatException (unchecked)
    }

    public static void main(String[] args) {
        try {
            System.out.println(readConfig(""));
        } catch (IOException e) {
            System.out.println("Checked: " + e.getMessage());
        }

        try {
            parsePort("abc");
        } catch (NumberFormatException e) {
            System.out.println("Unchecked: " + e.getMessage());
        }

        // Checked exception không đi qua được lambda của Stream: phải bọc lại
        List<String> paths = List.of("app.conf", "");
        try {
            paths.forEach(p -> {
                try {
                    readConfig(p);
                } catch (IOException e) {
                    throw new UncheckedIOException(e); // bọc thành unchecked, giữ nguyên cause
                }
            });
        } catch (UncheckedIOException e) {
            System.out.println("Bọc lại: " + e.getCause().getMessage());
        }
    }
}
```

## Cuộc tranh luận: có nên dùng checked exception?

Java là ngôn ngữ phổ biến duy nhất có checked exception. Các ngôn ngữ sau này (C#, Kotlin, Scala) đều bỏ nó đi.

**Ủng hộ checked exception:**
- Trình biên dịch nhắc bạn không quên xử lý các lỗi có thể xảy ra.
- Chữ ký method nói rõ method có thể thất bại thế nào.

**Phản đối:**
- Phần lớn code ở giữa **không xử lý được** lỗi đó, mà chỉ bắt rồi ném lại hoặc thêm `throws`. Kết quả là `throws` lan khắp nơi hoặc các khối `catch` rỗng.
- Thêm một checked exception vào method sẽ buộc mọi nơi gọi phải sửa theo.
- Không dùng được tự nhiên với lambda và Stream (như ví dụ trên).
- Làm lộ chi tiết cài đặt: service khai báo `throws SQLException` nghĩa là ai cũng biết bên dưới dùng JDBC.

Dùng unchecked exception thì code gọn hơn và lỗi được xử lý tập trung ở vài nơi. Joshua Bloch trong *Effective Java* cũng khuyên **tránh dùng checked exception khi không cần thiết**.

:::tip[Xu hướng thực tế]
Hệ sinh thái Spring gần như hoàn toàn dùng **unchecked exception**. Ví dụ Spring tự đổi `SQLException` (checked) thành các lớp con của `DataAccessException` (unchecked) như `DuplicateKeyException`. Khi tự định nghĩa exception cho ứng dụng, **mặc định kế thừa `RuntimeException`**.

Chỉ dùng checked exception khi bên gọi **thật sự có thể và nên** xử lý lỗi đó ngay lập tức, và đó là một phần của luồng nghiệp vụ bình thường.
:::

## Thiết kế hệ thống exception cho ứng dụng

Tạo một exception gốc cho ứng dụng, rồi các exception con theo **loại lỗi** (thường tương ứng với cách phản hồi cho client):

```java
public abstract class AppException extends RuntimeException {
    private final String errorCode;
    protected AppException(String errorCode, String message, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
    }
    public String getErrorCode() { return errorCode; }
}

public class NotFoundException extends AppException { ... }        // → HTTP 404
public class BusinessRuleException extends AppException { ... }    // → HTTP 422 / 400
public class ExternalServiceException extends AppException { ... } // → HTTP 502
```

Lợi ích:
- Ai cần xử lý riêng từng loại thì bắt lớp con. Ai chỉ cần bắt "mọi lỗi của ứng dụng" thì bắt `AppException`.
- Một **global exception handler** (`@RestControllerAdvice` trong Spring) đổi từng loại thành HTTP status và response lỗi thống nhất.
- Không tạo một class exception riêng cho từng tình huống nhỏ: dùng `errorCode` để phân biệt.

## Liên hệ: `@Transactional` và checked exception

Mặc định Spring `@Transactional` **chỉ rollback với unchecked exception**. Method ném checked exception thì transaction vẫn **commit**. Đây là thêm một lý do để exception nghiệp vụ kế thừa `RuntimeException`. Chi tiết ở bài [Transaction](../12-jdbc/03-transaction-batch.md).

## Quy tắc `throws` khi override

Method override **không được khai báo thêm** checked exception mới hoặc rộng hơn so với method của lớp cha. Được phép khai báo ít hơn, hẹp hơn, hoặc thêm unchecked exception tùy ý. Lý do: code đang gọi qua kiểu lớp cha chỉ chuẩn bị xử lý những exception mà lớp cha khai báo.

## Tự kiểm tra

<details>
<summary>NullPointerException, IOException, OutOfMemoryError, NumberFormatException, InterruptedException: cái nào checked?</summary>

`IOException` và `InterruptedException` là checked. `NullPointerException` và `NumberFormatException` là unchecked (`RuntimeException`). `OutOfMemoryError` là `Error`.
</details>

<details>
<summary>Một method khai báo throws Exception. Có vấn đề gì?</summary>

Bên gọi buộc phải bắt `Exception`, tức là bắt luôn mọi `RuntimeException`, và không biết cụ thể method có thể gặp lỗi gì. Khai báo exception cụ thể nhất có thể, hoặc dùng unchecked exception.
</details>

<details>
<summary>Khi bắt InterruptedException, nên làm gì?</summary>

Không được nuốt nó. Hoặc để nó lan lên, hoặc khôi phục cờ ngắt bằng `Thread.currentThread().interrupt()` trước khi xử lý tiếp, để code ở tầng trên biết thread đã bị yêu cầu dừng. Chi tiết ở phần Concurrency.
</details>

## Thực hành

### 1. Đoán kết quả

Với mỗi trường hợp, nhánh nào chạy?

```java title="CatchPredict.java"
import java.io.FileNotFoundException;
import java.io.IOException;

public class CatchPredict {
    static void fail(int n) throws IOException {
        switch (n) {
            case 1 -> throw new FileNotFoundException();
            case 2 -> throw new IOException();
            case 3 -> Integer.parseInt("12a");
            case 4 -> { Object o = "x"; Integer i = (Integer) o; }
            case 5 -> throw new StackOverflowError();
            default -> { }
        }
    }

    public static void main(String[] args) {
        for (int n = 1; n <= 6; n++) {
            try {
                fail(n);
                System.out.println(n + " không lỗi");
            } catch (FileNotFoundException e) {
                System.out.println(n + " FileNotFound");
            } catch (IOException | IllegalArgumentException e) {
                System.out.println(n + " IO hoặc IllegalArgument");
            } catch (RuntimeException e) {
                System.out.println(n + " Runtime");
            } catch (Throwable t) {
                System.out.println(n + " Throwable");
            }
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1 FileNotFound
2 IO hoặc IllegalArgument
3 IO hoặc IllegalArgument
4 Runtime
5 Throwable
6 không lỗi
```

- Các nhánh `catch` được thử từ trên xuống, nhánh khớp đầu tiên thắng.
- (3) `NumberFormatException` là con của `IllegalArgumentException`.
- (4) `ClassCastException` là `RuntimeException`, không phải con của `IllegalArgumentException`.
- (5) `StackOverflowError` là `Error`, chỉ `Throwable` bắt được.

Đưa nhánh `IOException` lên trước `FileNotFoundException` thì lỗi biên dịch, vì nhánh sau không bao giờ tới được.
</details>

### 2. Sửa lỗi

Chương trình báo "không tìm thấy khách" cho **mọi** khách, kể cả khách có thật. Lỗi thật đang bị giấu. Tìm và sửa cả hai vấn đề.

```java title="SwallowedBug.java"
import java.util.HashMap;
import java.util.Map;

public class SwallowedBug {
    static class NotFoundException extends Exception {
        NotFoundException(String m) { super(m); }
    }

    static Map<Integer, String> names = new HashMap<>(Map.of(1, "An"));
    static Map<Integer, Integer> points;

    static String find(int id) throws NotFoundException {
        String name = names.get(id);
        if (name == null) throw new NotFoundException("Không có khách " + id);
        return name + " - " + points.getOrDefault(id, 0) + " điểm";
    }

    static String lookup(int id) {
        try {
            return find(id);
        } catch (Exception e) {
            return "không tìm thấy khách";
        }
    }

    public static void main(String[] args) {
        System.out.println(lookup(1) + " (mong đợi An - 0 điểm)");
        System.out.println(lookup(2) + " (mong đợi không tìm thấy khách)");
    }
}
```

<details>
<summary>Lời giải</summary>

`catch (Exception e)` bắt luôn `NullPointerException` do `points` chưa khởi tạo, rồi biến lỗi lập trình thành một câu trả lời trông hợp lệ. Chỉ bắt đúng loại mình biết cách xử lý. Khi đó lỗi thật lộ ra ngay lần chạy đầu, và sửa được `points`.

```java
static Map<Integer, Integer> points = new HashMap<>();

} catch (NotFoundException e) {
```
</details>

### 3. Tự viết

Viết `intSetting` đọc số nguyên từ cấu hình. Thiếu khóa thì dùng giá trị mặc định. Giá trị không phải số hoặc nằm ngoài khoảng thì ném `ConfigException` có tên khóa và giá trị sai.

```java title="ConfigReader.java"
import java.util.Map;

public class ConfigReader {
    static class ConfigException extends RuntimeException {
        ConfigException(String message, Throwable cause) { super(message, cause); }
    }

    static int intSetting(Map<String, String> config, String key, int defaultValue, int min, int max) {
        return defaultValue;    // TODO
    }

    static String error(Map<String, String> config) {
        try {
            return "giá trị " + intSetting(config, "port", 8080, 1, 65535);
        } catch (ConfigException e) {
            return e.getMessage() + (e.getCause() == null ? "" : " [có cause]");
        }
    }

    public static void main(String[] args) {
        check("thiếu khóa dùng mặc định", "giá trị 8080", error(Map.of()));
        check("đọc đúng, bỏ khoảng trắng", "giá trị 9000", error(Map.of("port", " 9000 ")));
        check("không phải số", "port=abc: không phải số nguyên [có cause]", error(Map.of("port", "abc")));
        check("ngoài khoảng", "port=70000: phải từ 1 tới 65535", error(Map.of("port", "70000")));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Chỉ bọc `parseInt` trong `try`, không bọc cả method.
- Truyền `NumberFormatException` gốc vào làm `cause`.
</details>

<details>
<summary>Lời giải</summary>

`ConfigException` là unchecked vì cấu hình sai thì không có cách phục hồi: chương trình nên dừng ngay khi khởi động, với thông báo đủ để sửa.

```java
String raw = config.get(key);
if (raw == null) return defaultValue;
int value;
try {
    value = Integer.parseInt(raw.strip());
} catch (NumberFormatException e) {
    throw new ConfigException(key + "=" + raw + ": không phải số nguyên", e);
}
if (value < min || value > max) {
    throw new ConfigException(key + "=" + raw + ": phải từ " + min + " tới " + max, null);
}
return value;
```
</details>

## Tóm tắt 30 giây

> Mọi exception kế thừa `Throwable`, chia thành `Error` (lỗi nghiêm trọng của JVM, không bắt) và `Exception`. Checked exception (kế thừa `Exception` nhưng không phải `RuntimeException`) bị trình biên dịch bắt phải xử lý. Unchecked (`RuntimeException`) thì không, và thường là lỗi lập trình. Xu hướng hiện nay, đặc biệt với Spring, là dùng unchecked exception và xử lý tập trung. Cẩn thận: `@Transactional` mặc định chỉ rollback với unchecked exception.

## Nguồn tham khảo

- [Jenkov: Exception Hierarchies](https://jenkov.com/tutorials/java-exception-handling/exception-hierarchies.html)
- [Jenkov: Checked or Unchecked Exceptions?](https://jenkov.com/tutorials/java-exception-handling/checked-or-unchecked-exceptions.html)
